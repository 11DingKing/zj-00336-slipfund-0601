import * as appDao from '../dao/fundApplication.dao';
import * as unitDao from '../dao/maintenanceUnit.dao';
import * as planDao from '../dao/disbursementPlan.dao';
import * as recoveryDao from '../dao/surplusRecovery.dao';
import { BatchStats, UnitStats } from '../types';

export function getStatsByUnit(): UnitStats[] {
  const units = unitDao.findAllUnits();
  const allApps = appDao.findAllApplications();
  return units.map(unit => {
    const apps = allApps.filter(a => a.unit_id === unit.id);
    const total_applied = apps.reduce((s, a) => s + a.total_budget, 0);
    const approvedApps = apps.filter(a => a.approved_amount != null);
    const total_approved = approvedApps.reduce((s, a) => s + (a.approved_amount || 0), 0);
    const total_disbursed = approvedApps.reduce((s, a) => s + a.disbursed_amount, 0);
    const approval_rate = total_applied > 0 ? Math.round((total_approved / total_applied) * 10000) / 100 : 0;
    const disbursement_rate = total_approved > 0 ? Math.round((total_disbursed / total_approved) * 10000) / 100 : 0;
    const remaining_balance = total_approved - total_disbursed;

    const total_planned = approvedApps.reduce((s, a) => s + planDao.getTotalPlannedByApplication(a.id), 0);
    const plan_execution_rate = total_planned > 0 ? Math.round((total_disbursed / total_planned) * 10000) / 100 : 0;

    const total_recovered = apps.reduce((s, a) => s + recoveryDao.getTotalRecoveredByApplication(a.id), 0);

    return {
      unit_id: unit.id,
      unit_name: unit.name,
      application_count: apps.length,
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
  });
}

export function getStatsByBatch(): BatchStats[] {
  const batchNos = appDao.findBatchNos();
  const allApps = appDao.findAllApplications();
  return batchNos.map(batch => {
    const apps = allApps.filter(a => a.batch_no === batch);
    const total_applied = apps.reduce((s, a) => s + a.total_budget, 0);
    const approvedApps = apps.filter(a => a.approved_amount != null);
    const total_approved = approvedApps.reduce((s, a) => s + (a.approved_amount || 0), 0);
    const total_disbursed = approvedApps.reduce((s, a) => s + a.disbursed_amount, 0);
    const approval_rate = total_applied > 0 ? Math.round((total_approved / total_applied) * 10000) / 100 : 0;
    const disbursement_rate = total_approved > 0 ? Math.round((total_disbursed / total_approved) * 10000) / 100 : 0;
    const remaining_balance = total_approved - total_disbursed;

    const total_planned = approvedApps.reduce((s, a) => s + planDao.getTotalPlannedByApplication(a.id), 0);
    const plan_execution_rate = total_planned > 0 ? Math.round((total_disbursed / total_planned) * 10000) / 100 : 0;

    const total_recovered = apps.reduce((s, a) => s + recoveryDao.getTotalRecoveredByApplication(a.id), 0);

    return {
      batch_no: batch,
      application_count: apps.length,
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
  });
}

export function getDashboardSummary() {
  const allApps = appDao.findAllApplications();
  const total_applications = allApps.length;
  const byStatus = allApps.reduce((acc, a) => {
    acc[a.status] = (acc[a.status] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);
  const total_applied = allApps.reduce((s, a) => s + a.total_budget, 0);
  const approvedApps = allApps.filter(a => a.approved_amount != null);
  const total_approved = approvedApps.reduce((s, a) => s + (a.approved_amount || 0), 0);
  const total_disbursed = approvedApps.reduce((s, a) => s + a.disbursed_amount, 0);
  const total_settled = allApps.filter(a => a.status === '已结清').reduce((s, a) => s + (a.approved_amount || 0), 0);
  const total_terminated = allApps.filter(a => a.status === '已终止').length;

  const total_planned = approvedApps.reduce((s, a) => s + planDao.getTotalPlannedByApplication(a.id), 0);
  const plan_execution_rate = total_planned > 0 ? Math.round((total_disbursed / total_planned) * 10000) / 100 : 0;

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
