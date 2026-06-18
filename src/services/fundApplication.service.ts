import * as appDao from "../dao/fundApplication.dao";
import * as unitDao from "../dao/maintenanceUnit.dao";
import * as poolDao from "../dao/fundPool.dao";
import * as auditDao from "../dao/auditRecord.dao";
import * as disburseDao from "../dao/disbursementRecord.dao";
import { withTransaction } from "../db/database";
import { FundApplication, ApplicationStatus, ReviewLevel } from "../types";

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
  const remaining = app.approved_amount
    ? app.approved_amount - app.disbursed_amount
    : 0;
  return {
    ...app,
    unit_name: unit?.name,
    audits,
    disbursements,
    remaining_balance: remaining,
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
      appDao.updateApplication(id, {
        status: ApplicationStatus.DRAFT,
        review_level: 0,
      });
    } else if (dto.action === "REDUCE") {
      if (!dto.reviewed_amount || dto.reviewed_amount <= 0)
        throw new Error("核减需填写审核后金额");
      if (dto.reviewed_amount > originalAmount + SETTLE_PRECISION)
        throw new Error("审核后金额不能超过原申报金额");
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

export interface DisburseDTO {
  node_name: string;
  amount: number;
  voucher_no: string;
  operator: string;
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
    const newStatus =
      Math.abs(newRemaining) <= SETTLE_PRECISION
        ? ApplicationStatus.SETTLED
        : ApplicationStatus.DISBURSING;
    appDao.updateApplication(id, { status: newStatus });
    const updated = appDao.findApplicationById(id);
    if (!updated) throw new Error("拨付失败");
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
  return {
    fiscal_year: year,
    total_quota: pool?.total_quota ?? 0,
    allocated_amount: pool?.allocated_amount ?? 0,
    available_quota: available,
  };
}
