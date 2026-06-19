import { getDb } from '../db/database';
import { SurplusRecoveryRecord } from '../types';

export function findRecoveriesByApplication(applicationId: number): SurplusRecoveryRecord[] {
  return getDb().prepare(`
    SELECT * FROM surplus_recovery_records WHERE application_id = ? ORDER BY id
  `).all(applicationId) as SurplusRecoveryRecord[];
}

export function findAllRecoveries(): SurplusRecoveryRecord[] {
  return getDb().prepare(`
    SELECT * FROM surplus_recovery_records ORDER BY id DESC
  `).all() as SurplusRecoveryRecord[];
}

export function createRecovery(data: Omit<SurplusRecoveryRecord, 'id' | 'created_at'>): number {
  const stmt = getDb().prepare(`
    INSERT INTO surplus_recovery_records
    (application_id, recovered_amount, reason, operator)
    VALUES (?, ?, ?, ?)
  `);
  const result = stmt.run(
    data.application_id, data.recovered_amount, data.reason, data.operator
  );
  return Number(result.lastInsertRowid);
}

export function getTotalRecoveredByApplication(applicationId: number): number {
  const row = getDb().prepare(`
    SELECT COALESCE(SUM(recovered_amount), 0) as total FROM surplus_recovery_records WHERE application_id = ?
  `).get(applicationId) as { total: number };
  return row.total;
}

export function getTotalRecovered(): number {
  const row = getDb().prepare(`
    SELECT COALESCE(SUM(recovered_amount), 0) as total FROM surplus_recovery_records
  `).get() as { total: number };
  return row.total;
}
