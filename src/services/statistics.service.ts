import * as appDao from "../dao/fundApplication.dao";
import * as unitDao from "../dao/maintenanceUnit.dao";
import * as planDao from "../dao/disbursementPlan.dao";
import * as recoveryDao from "../dao/surplusRecovery.dao";
import {
  BatchStats,
  UnitStats,
  ApplicationStatus,
  FundApplication,
} from "../types";

const EFFECTIVE_STATUSES = [
  ApplicationStatus.APPROVED,
  ApplicationStatus.DISBURSING,
  ApplicationStatus.SETTLED,
  ApplicationStatus.TERMINATED,
];

const NON_DRAFT_STATUSES = [
  ApplicationStatus.SUBMITTED,
  ApplicationStatus.UNDER_REVIEW,
  ApplicationStatus.APPROVED,
  ApplicationStatus.DISBURSING,
  ApplicationStatus.SETTLED,
  ApplicationStatus.TERMINATED,
];

function getEffectiveApps(apps: FundApplication[]): FundApplication[] {
  return apps.filter((a) => EFFECTIVE_STATUSES.includes(a.status));
}

function getNonDraftApps(apps: FundApplication[]): FundApplication[] {
  return apps.filter((a) => NON_DRAFT_STATUSES.includes(a.status));
}

function calculateStats(apps: FundApplication[]) {
  const nonDraftApps = getNonDraftApps(apps);
  const effectiveApps = getEffectiveApps(apps);

  const total_applied = nonDraftApps.reduce((s, a) => s + a.total_budget, 0);
  const total_approved = effectiveApps.reduce(
    (s, a) => s + (a.approved_amount || 0),
    0,
  );
  const total_disbursed = effectiveApps.reduce(
    (s, a) => s + a.disbursed_amount,
    0,
  );

  const approval_denominator = effectiveApps.reduce(
    (s, a) => s + a.total_budget,
    0,
  );
  const approval_rate =
    approval_denominator > 0
      ? Math.round((total_approved / approval_denominator) * 10000) / 100
      : 0;

  const disbursement_rate =
    total_approved > 0
      ? Math.min(
          100,
          Math.round((total_disbursed / total_approved) * 10000) / 100,
        )
      : 0;

  const remaining_balance = total_approved - total_disbursed;

  const total_planned = effectiveApps.reduce(
    (s, a) => s + planDao.getTotalPlannedByApplication(a.id),
    0,
  );
  const plan_execution_rate =
    total_planned > 0
      ? Math.min(
          100,
          Math.round((total_disbursed / total_planned) * 10000) / 100,
        )
      : 0;

  const total_recovered = apps.reduce(
    (s, a) => s + recoveryDao.getTotalRecoveredByApplication(a.id),
    0,
  );

  return {
    application_count: nonDraftApps.length,
    total_applied,
    total_approved,
    approval_rate,
    total_disbursed,
    disbursement_rate,
    remaining_balance,
    total_planned,
    plan_execution_rate,
    total_recovered,
  };
}

export function getStatsByUnit(): UnitStats[] {
  const units = unitDao.findAllUnits();
  const allApps = appDao.findAllApplications();
  return units.map((unit) => {
    const apps = allApps.filter((a) => a.unit_id === unit.id);
    const stats = calculateStats(apps);
    return {
      unit_id: unit.id,
      unit_name: unit.name,
      ...stats,
    };
  });
}

export function getStatsByBatch(): BatchStats[] {
  const batchNos = appDao.findBatchNos();
  const allApps = appDao.findAllApplications();
  return batchNos.map((batch) => {
    const apps = allApps.filter((a) => a.batch_no === batch);
    const stats = calculateStats(apps);
    return {
      batch_no: batch,
      ...stats,
    };
  });
}

export function getDashboardSummary() {
  const allApps = appDao.findAllApplications();
  const total_applications = allApps.length;
  const byStatus = allApps.reduce(
    (acc, a) => {
      acc[a.status] = (acc[a.status] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );

  const nonDraftApps = getNonDraftApps(allApps);
  const effectiveApps = getEffectiveApps(allApps);

  const total_applied = nonDraftApps.reduce((s, a) => s + a.total_budget, 0);
  const total_approved = effectiveApps.reduce(
    (s, a) => s + (a.approved_amount || 0),
    0,
  );
  const total_disbursed = effectiveApps.reduce(
    (s, a) => s + a.disbursed_amount,
    0,
  );
  const total_settled = effectiveApps
    .filter((a) => a.status === ApplicationStatus.SETTLED)
    .reduce((s, a) => s + (a.approved_amount || 0), 0);
  const total_terminated = effectiveApps.filter(
    (a) => a.status === ApplicationStatus.TERMINATED,
  ).length;

  const total_planned = effectiveApps.reduce(
    (s, a) => s + planDao.getTotalPlannedByApplication(a.id),
    0,
  );
  const plan_execution_rate =
    total_planned > 0
      ? Math.min(
          100,
          Math.round((total_disbursed / total_planned) * 10000) / 100,
        )
      : 0;

  const total_recovered = recoveryDao.getTotalRecovered();

  return {
    total_applications,
    status_distribution: byStatus,
    total_applied,
    total_approved,
    total_disbursed,
    total_settled,
    total_terminated,
    remaining_balance: total_approved - total_disbursed,
    total_planned,
    plan_execution_rate,
    total_recovered,
  };
}
