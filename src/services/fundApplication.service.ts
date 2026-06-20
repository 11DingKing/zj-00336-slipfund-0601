import * as appDao from "../dao/fundApplication.dao";
import * as unitDao from "../dao/maintenanceUnit.dao";
import * as poolDao from "../dao/fundPool.dao";
import * as auditDao from "../dao/auditRecord.dao";
import * as disburseDao from "../dao/disbursementRecord.dao";
import * as planDao from "../dao/disbursementPlan.dao";
import * as recoveryDao from "../dao/surplusRecovery.dao";
import { withTransaction } from "../db/database";
import {
  FundApplication,
  ApplicationStatus,
  ReviewLevel,
  PlanNodeStatus,
} from "../types";

const SETTLE_PRECISION = 0.0001;

function currentFiscalYear(): number {
  return new Date().getFullYear();
}

export function getAllApplications(params?: {
  status?: ApplicationStatus;
  unit_id?: number;
  batch_no?: string;
}) {
  const apps = appDao.findAllApplications(params);
  return apps.map((app) => enrichApplication(app));
}

export function getApplicationById(id: number) {
  const app = appDao.findApplicationById(id);
  if (!app) return null;
  return enrichApplication(app);
}

function enrichApplication(app: FundApplication) {
  const unit = unitDao.findUnitById(app.unit_id);
  const audits = auditDao.findAuditsByApplication(app.id);
  const disbursements = disburseDao.findDisbursementsByApplication(app.id);
  const plans = planDao.findPlansByApplication(app.id);
  const recoveries = recoveryDao.findRecoveriesByApplication(app.id);
  const remaining = app.approved_amount
    ? app.approved_amount - app.disbursed_amount
    : 0;
  const totalPlanned = planDao.getTotalPlannedByApplication(app.id);
  const totalRecovered = recoveryDao.getTotalRecoveredByApplication(app.id);
  return {
    ...app,
    unit_name: unit?.name,
    audits,
    disbursements,
    plans,
    recoveries,
    remaining_balance: remaining,
    total_planned: totalPlanned,
    total_recovered: totalRecovered,
  };
}

export interface CreateAppDTO {
  unit_id: number;
  batch_no: string;
  title: string;
  renovation_scope: string;
  material_cost: number;
  construction_cost: number;
  inspection_cost: number;
  planned_start_date: string;
  planned_end_date: string;
}

export function createDraftApplication(dto: CreateAppDTO): FundApplication {
  const unit = unitDao.findUnitById(dto.unit_id);
  if (!unit) throw new Error("管养单位不存在");
  const total_budget =
    dto.material_cost + dto.construction_cost + dto.inspection_cost;
  const id = appDao.createApplication({
    ...dto,
    total_budget,
    status: ApplicationStatus.DRAFT,
  });
  const created = appDao.findApplicationById(id);
  if (!created) throw new Error("创建申报失败");
  return created;
}

export function updateDraft(
  id: number,
  dto: Partial<CreateAppDTO>,
): FundApplication {
  const existing = appDao.findApplicationById(id);
  if (!existing) throw new Error("申报不存在");
  if (existing.status !== ApplicationStatus.DRAFT)
    throw new Error("仅草拟状态可修改");
  const merged = { ...existing, ...dto };
  const total_budget =
    (dto.material_cost ?? existing.material_cost) +
    (dto.construction_cost ?? existing.construction_cost) +
    (dto.inspection_cost ?? existing.inspection_cost);
  appDao.updateApplication(id, { ...dto, total_budget });
  const updated = appDao.findApplicationById(id);
  if (!updated) throw new Error("更新失败");
  return updated;
}

export function submitApplication(id: number): FundApplication {
  return withTransaction(() => {
    const existing = appDao.findApplicationById(id);
    if (!existing) throw new Error("申报不存在");
    if (existing.status !== ApplicationStatus.DRAFT)
      throw new Error("仅草拟状态可提交");
    const available = poolDao.getAvailableQuota(currentFiscalYear());
    if (existing.total_budget > available + SETTLE_PRECISION) {
      throw new Error(
        `可用经费不足，当前可用额度：${available.toFixed(4)} 万元`,
      );
    }
    const success = poolDao.increaseAllocatedWithCheck(
      currentFiscalYear(),
      existing.total_budget,
    );
    if (!success) {
      const newAvailable = poolDao.getAvailableQuota(currentFiscalYear());
      throw new Error(
        `可用经费不足，当前可用额度：${newAvailable.toFixed(4)} 万元`,
      );
    }
    appDao.updateApplication(id, {
      status: ApplicationStatus.SUBMITTED,
      review_level: 1,
    });
    const updated = appDao.findApplicationById(id);
    if (!updated) throw new Error("提交失败");
    return updated;
  });
}

export interface ReviewDTO {
  reviewer: string;
  action: "PASS" | "REDUCE" | "REJECT";
  reviewed_amount?: number;
  opinion?: string;
}

export function reviewApplication(id: number, dto: ReviewDTO): FundApplication {
  return withTransaction(() => {
    const existing = appDao.findApplicationById(id);
    if (!existing) throw new Error("申报不存在");
    if (
      existing.status !== ApplicationStatus.SUBMITTED &&
      existing.status !== ApplicationStatus.UNDER_REVIEW
    ) {
      throw new Error("当前状态不可审核");
    }
    const currentLevel = existing.review_level || 1;
    const originalAmount = existing.total_budget;
    let reviewedAmount: number | null = null;
    let reducedAmount: number | null = null;

    if (dto.action === "REJECT") {
      poolDao.decreaseAllocated(currentFiscalYear(), originalAmount);
      auditDao.createAuditRecord({
        application_id: id,
        review_level: currentLevel as ReviewLevel,
        reviewer: dto.reviewer,
        action: "REJECT",
        original_amount: originalAmount,
        reviewed_amount: null,
        reduced_amount: null,
        opinion: dto.opinion || "",
      });

      if (existing.disbursed_amount > SETTLE_PRECISION) {
        poolDao.increaseAllocated(
          currentFiscalYear(),
          existing.disbursed_amount,
        );
        recoveryDao.createRecovery({
          application_id: id,
          recovered_amount: existing.disbursed_amount,
          reason: "申报驳回，资金退回",
          operator: dto.reviewer,
        });
      }

      appDao.updateApplication(id, {
        status: ApplicationStatus.DRAFT,
        review_level: 0,
        approved_amount: null,
        disbursed_amount: 0,
      });
    } else if (dto.action === "REDUCE") {
      if (!dto.reviewed_amount || dto.reviewed_amount <= 0)
        throw new Error("核减需填写审核后金额");
      if (dto.reviewed_amount > originalAmount + SETTLE_PRECISION)
        throw new Error("审核后金额不能超过原申报金额");
      if (dto.reviewed_amount < existing.disbursed_amount - SETTLE_PRECISION) {
        throw new Error(
          `审核后金额（${dto.reviewed_amount.toFixed(4)} 万元）不能小于已拨付金额（${existing.disbursed_amount.toFixed(4)} 万元）`,
        );
      }
      reviewedAmount = dto.reviewed_amount;
      reducedAmount = originalAmount - reviewedAmount;
      if (reducedAmount > SETTLE_PRECISION) {
        poolDao.decreaseAllocated(currentFiscalYear(), reducedAmount);
      }
      auditDao.createAuditRecord({
        application_id: id,
        review_level: currentLevel as ReviewLevel,
        reviewer: dto.reviewer,
        action: "REDUCE",
        original_amount: originalAmount,
        reviewed_amount: reviewedAmount,
        reduced_amount: reducedAmount,
        opinion: dto.opinion || "",
      });
      if (currentLevel >= ReviewLevel.FINAL) {
        appDao.updateApplication(id, {
          status: ApplicationStatus.APPROVED,
          review_level: currentLevel,
          total_budget: reviewedAmount,
          approved_amount: reviewedAmount,
        });
      } else {
        appDao.updateApplication(id, {
          status: ApplicationStatus.UNDER_REVIEW,
          review_level: currentLevel + 1,
          total_budget: reviewedAmount,
        });
      }
    } else {
      reviewedAmount = originalAmount;
      auditDao.createAuditRecord({
        application_id: id,
        review_level: currentLevel as ReviewLevel,
        reviewer: dto.reviewer,
        action: "PASS",
        original_amount: originalAmount,
        reviewed_amount: reviewedAmount,
        reduced_amount: 0,
        opinion: dto.opinion || "",
      });
      if (currentLevel >= ReviewLevel.FINAL) {
        appDao.updateApplication(id, {
          status: ApplicationStatus.APPROVED,
          review_level: currentLevel,
          approved_amount: reviewedAmount,
        });
      } else {
        appDao.updateApplication(id, {
          status: ApplicationStatus.UNDER_REVIEW,
          review_level: currentLevel + 1,
        });
      }
    }
    const updated = appDao.findApplicationById(id);
    if (!updated) throw new Error("审核失败");
    return updated;
  });
}

export interface PlanItemDTO {
  node_name: string;
  planned_amount: number;
  planned_date: string;
}

export function setDisbursementPlans(
  applicationId: number,
  plans: PlanItemDTO[],
) {
  return withTransaction(() => {
    const existing = appDao.findApplicationById(applicationId);
    if (!existing) throw new Error("申报不存在");
    if (
      existing.status !== ApplicationStatus.APPROVED &&
      existing.status !== ApplicationStatus.DISBURSING
    ) {
      throw new Error("仅已批复或拨付中状态可编辑拨付计划");
    }
    if (!existing.approved_amount) throw new Error("尚未批复");
    if (!plans || plans.length === 0) {
      throw new Error("请至少设置一个拨付节点");
    }
    const totalPlanned = plans.reduce((s, p) => s + (p.planned_amount || 0), 0);
    if (Math.abs(totalPlanned - existing.approved_amount) > SETTLE_PRECISION) {
      throw new Error(
        `拨付计划总额（${totalPlanned.toFixed(4)} 万元）必须等于批复金额（${existing.approved_amount.toFixed(4)} 万元）`,
      );
    }
    for (const p of plans) {
      if (!p.node_name || !p.node_name.trim()) {
        throw new Error("节点名称不能为空");
      }
      if (!p.planned_amount || p.planned_amount <= 0) {
        throw new Error(`节点 ${p.node_name} 的计划金额必须大于0`);
      }
      if (!p.planned_date) {
        throw new Error(`节点 ${p.node_name} 的计划时间不能为空`);
      }
    }
    planDao.deletePlansByApplication(applicationId);
    for (const p of plans) {
      planDao.createPlan({
        application_id: applicationId,
        node_name: p.node_name.trim(),
        planned_amount: p.planned_amount,
        planned_date: p.planned_date,
      });
    }
    const updated = appDao.findApplicationById(applicationId);
    if (!updated) throw new Error("设置失败");
    return enrichApplication(updated);
  });
}

export function addDisbursementPlan(applicationId: number, plan: PlanItemDTO) {
  return withTransaction(() => {
    const existing = appDao.findApplicationById(applicationId);
    if (!existing) throw new Error("申报不存在");
    if (
      existing.status !== ApplicationStatus.APPROVED &&
      existing.status !== ApplicationStatus.DISBURSING
    ) {
      throw new Error("仅已批复或拨付中状态可添加拨付计划");
    }
    if (!existing.approved_amount) throw new Error("尚未批复");
    if (!plan.node_name || !plan.node_name.trim()) {
      throw new Error("节点名称不能为空");
    }
    if (!plan.planned_amount || plan.planned_amount <= 0) {
      throw new Error("计划金额必须大于0");
    }
    if (!plan.planned_date) {
      throw new Error("计划时间不能为空");
    }
    const currentTotal = planDao.getTotalPlannedByApplication(applicationId);
    if (
      currentTotal + plan.planned_amount >
      existing.approved_amount + SETTLE_PRECISION
    ) {
      const remaining = existing.approved_amount - currentTotal;
      throw new Error(
        `超出批复金额，剩余可计划额度：${remaining.toFixed(4)} 万元`,
      );
    }
    const id = planDao.createPlan({
      application_id: applicationId,
      node_name: plan.node_name.trim(),
      planned_amount: plan.planned_amount,
      planned_date: plan.planned_date,
    });
    return planDao.findPlanById(id);
  });
}

export function updateDisbursementPlan(
  planId: number,
  plan: Partial<PlanItemDTO>,
) {
  return withTransaction(() => {
    const existing = planDao.findPlanById(planId);
    if (!existing) throw new Error("拨付计划不存在");
    const app = appDao.findApplicationById(existing.application_id);
    if (!app) throw new Error("申报不存在");
    if (
      app.status !== ApplicationStatus.APPROVED &&
      app.status !== ApplicationStatus.DISBURSING
    ) {
      throw new Error("仅已批复或拨付中状态可编辑拨付计划");
    }
    if (existing.status === PlanNodeStatus.COMPLETED) {
      throw new Error("已完成的节点不可修改");
    }
    if (existing.actual_amount > 0 && plan.planned_amount != null) {
      if (plan.planned_amount < existing.actual_amount - SETTLE_PRECISION) {
        throw new Error(
          `计划金额不能低于已拨付金额（${existing.actual_amount.toFixed(4)} 万元）`,
        );
      }
    }
    const otherPlans = planDao
      .findPlansByApplication(existing.application_id)
      .filter((p) => p.id !== planId);
    const otherTotal = otherPlans.reduce((s, p) => s + p.planned_amount, 0);
    const newPlannedAmount = plan.planned_amount ?? existing.planned_amount;
    if (
      app.approved_amount &&
      otherTotal + newPlannedAmount > app.approved_amount + SETTLE_PRECISION
    ) {
      const remaining = app.approved_amount - otherTotal;
      throw new Error(
        `超出批复金额，剩余可计划额度：${remaining.toFixed(4)} 万元`,
      );
    }
    planDao.updatePlan(planId, {
      node_name: plan.node_name?.trim() ?? existing.node_name,
      planned_amount: newPlannedAmount,
      planned_date: plan.planned_date ?? existing.planned_date,
    });
    return planDao.findPlanById(planId);
  });
}

export function deleteDisbursementPlan(planId: number): void {
  return withTransaction(() => {
    const existing = planDao.findPlanById(planId);
    if (!existing) throw new Error("拨付计划不存在");
    if (existing.actual_amount > 0) {
      throw new Error("已有拨付记录的节点不可删除");
    }
    planDao.deletePlan(planId);
  });
}

export interface DisburseDTO {
  node_name: string;
  amount: number;
  voucher_no: string;
  operator: string;
  plan_id?: number;
}

export function disburse(id: number, dto: DisburseDTO) {
  return withTransaction(() => {
    const existing = appDao.findApplicationById(id);
    if (!existing) throw new Error("申报不存在");
    if (
      existing.status !== ApplicationStatus.APPROVED &&
      existing.status !== ApplicationStatus.DISBURSING
    ) {
      throw new Error("仅已批复或拨付中状态可拨付");
    }
    if (!existing.approved_amount) throw new Error("尚未批复");
    const remaining = existing.approved_amount - existing.disbursed_amount;
    if (dto.amount > remaining + SETTLE_PRECISION) {
      throw new Error(
        `本次拨付超出剩余额度，剩余可用：${remaining.toFixed(4)} 万元`,
      );
    }
    if (dto.amount <= 0) throw new Error("拨付金额必须大于0");

    const plans = planDao.findPlansByApplication(id);
    let warnings: string[] = [];

    if (plans.length > 0) {
      if (dto.plan_id) {
        const targetPlan = plans.find((p) => p.id === dto.plan_id);
        if (!targetPlan) {
          throw new Error("指定的拨付计划节点不存在");
        }
        const nodeRemaining =
          targetPlan.planned_amount - targetPlan.actual_amount;
        if (dto.amount > nodeRemaining + SETTLE_PRECISION) {
          warnings.push(
            `本次拨付超出节点【${targetPlan.node_name}】计划金额，节点剩余计划：${nodeRemaining.toFixed(4)} 万元`,
          );
        }
        planDao.addActualAmount(dto.plan_id, dto.amount);
        const updatedPlan = planDao.findPlanById(dto.plan_id);
        if (updatedPlan) {
          if (
            Math.abs(updatedPlan.actual_amount - updatedPlan.planned_amount) <=
            SETTLE_PRECISION
          ) {
            planDao.updatePlanStatus(dto.plan_id, PlanNodeStatus.COMPLETED);
          } else if (updatedPlan.actual_amount > 0) {
            planDao.updatePlanStatus(dto.plan_id, PlanNodeStatus.IN_PROGRESS);
          }
        }
      } else {
        const pendingPlans = plans.filter(
          (p) => p.status !== PlanNodeStatus.COMPLETED,
        );
        if (pendingPlans.length > 0) {
          warnings.push(
            `警告：未指定拨付计划节点，本次拨付不与计划进度挂钩。存在 ${pendingPlans.length} 个待完成节点。`,
          );
        }
      }
    }

    const newRemaining = remaining - dto.amount;
    disburseDao.createDisbursement({
      application_id: id,
      node_name: dto.node_name,
      amount: dto.amount,
      voucher_no: dto.voucher_no,
      remaining_balance: newRemaining,
      operator: dto.operator,
    });
    appDao.addDisbursed(id, dto.amount);

    if (Math.abs(newRemaining) <= SETTLE_PRECISION) {
      appDao.updateApplication(id, { status: ApplicationStatus.SETTLED });
    } else {
      appDao.updateApplication(id, { status: ApplicationStatus.DISBURSING });
    }

    const updated = appDao.findApplicationById(id);
    if (!updated) throw new Error("拨付失败");
    const enriched = enrichApplication(updated);
    return {
      ...enriched,
      warnings: warnings.length > 0 ? warnings : undefined,
    };
  });
}

export interface TerminateDTO {
  operator: string;
  reason?: string;
}

export function terminateApplication(id: number, dto: TerminateDTO) {
  return withTransaction(() => {
    const existing = appDao.findApplicationById(id);
    if (!existing) throw new Error("申报不存在");
    if (
      existing.status !== ApplicationStatus.APPROVED &&
      existing.status !== ApplicationStatus.DISBURSING
    ) {
      throw new Error("仅已批复或拨付中状态可终止");
    }
    if (!existing.approved_amount) throw new Error("尚未批复");

    const surplus = existing.approved_amount - existing.disbursed_amount;
    if (surplus > SETTLE_PRECISION) {
      poolDao.decreaseAllocated(currentFiscalYear(), surplus);
      recoveryDao.createRecovery({
        application_id: id,
        recovered_amount: surplus,
        reason: dto.reason || "项目终止",
        operator: dto.operator,
      });
    }

    appDao.updateApplication(id, { status: ApplicationStatus.TERMINATED });

    const updated = appDao.findApplicationById(id);
    if (!updated) throw new Error("终止失败");
    return enrichApplication(updated);
  });
}

export function settleApplication(id: number, dto: { operator: string }) {
  return withTransaction(() => {
    const existing = appDao.findApplicationById(id);
    if (!existing) throw new Error("申报不存在");
    if (
      existing.status !== ApplicationStatus.APPROVED &&
      existing.status !== ApplicationStatus.DISBURSING
    ) {
      throw new Error("仅已批复或拨付中状态可结清");
    }
    if (!existing.approved_amount) throw new Error("尚未批复");

    const surplus = existing.approved_amount - existing.disbursed_amount;
    if (surplus > SETTLE_PRECISION) {
      poolDao.decreaseAllocated(currentFiscalYear(), surplus);
      recoveryDao.createRecovery({
        application_id: id,
        recovered_amount: surplus,
        reason: "项目结清",
        operator: dto.operator,
      });
    }

    appDao.updateApplication(id, { status: ApplicationStatus.SETTLED });

    const updated = appDao.findApplicationById(id);
    if (!updated) throw new Error("结清失败");
    return enrichApplication(updated);
  });
}

export function removeApplication(id: number): void {
  const existing = appDao.findApplicationById(id);
  if (!existing) throw new Error("申报不存在");
  if (existing.status !== ApplicationStatus.DRAFT)
    throw new Error("仅草拟状态可删除");
  appDao.deleteApplication(id);
}

export function getPoolInfo() {
  const year = currentFiscalYear();
  const pool = poolDao.findPoolByYear(year);
  const available = poolDao.getAvailableQuota(year);
  const total_recovered = recoveryDao.getTotalRecovered();
  return {
    fiscal_year: year,
    total_quota: pool?.total_quota ?? 0,
    allocated_amount: pool?.allocated_amount ?? 0,
    available_quota: available,
    total_recovered,
  };
}
