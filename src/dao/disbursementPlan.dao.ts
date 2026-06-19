import { getDb } from '../db/database';
import { DisbursementPlan, PlanNodeStatus } from '../types';

export function findPlansByApplication(applicationId: number): DisbursementPlan[] {
  return getDb().prepare(`
    SELECT * FROM disbursement_plans WHERE application_id = ? ORDER BY id
  `).all(applicationId) as DisbursementPlan[];
}

export function findPlanById(id: number): DisbursementPlan | undefined {
  return getDb().prepare('SELECT * FROM disbursement_plans WHERE id = ?').get(id) as DisbursementPlan | undefined;
}

export function createPlan(data: Omit<DisbursementPlan, 'id' | 'actual_amount' | 'status' | 'created_at' | 'updated_at'>): number {
  const stmt = getDb().prepare(`
    INSERT INTO disbursement_plans
    (application_id, node_name, planned_amount, planned_date)
    VALUES (?, ?, ?, ?)
  `);
  const result = stmt.run(
    data.application_id, data.node_name, data.planned_amount, data.planned_date
  );
  return Number(result.lastInsertRowid);
}

export function updatePlan(id: number, data: Partial<Omit<DisbursementPlan, 'id' | 'application_id' | 'created_at' | 'updated_at'>>): void {
  const fields = Object.keys(data).map(k => `${k} = ?`).join(', ');
  const values = Object.values(data);
  const stmt = getDb().prepare(`
    UPDATE disbursement_plans SET ${fields}, updated_at = datetime('now', 'localtime') WHERE id = ?
  `);
  stmt.run(...values, id);
}

export function addActualAmount(id: number, amount: number): void {
  getDb().prepare(`
    UPDATE disbursement_plans SET actual_amount = actual_amount + ?, updated_at = datetime('now', 'localtime') WHERE id = ?
  `).run(amount, id);
}

export function updatePlanStatus(id: number, status: PlanNodeStatus): void {
  getDb().prepare(`
    UPDATE disbursement_plans SET status = ?, updated_at = datetime('now', 'localtime') WHERE id = ?
  `).run(status, id);
}

export function deletePlan(id: number): void {
  getDb().prepare('DELETE FROM disbursement_plans WHERE id = ?').run(id);
}

export function deletePlansByApplication(applicationId: number): void {
  getDb().prepare('DELETE FROM disbursement_plans WHERE application_id = ?').run(applicationId);
}

export function getTotalPlannedByApplication(applicationId: number): number {
  const row = getDb().prepare(`
    SELECT COALESCE(SUM(planned_amount), 0) as total FROM disbursement_plans WHERE application_id = ?
  `).get(applicationId) as { total: number };
  return row.total;
}
