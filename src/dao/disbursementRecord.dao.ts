import { getDb } from '../db/database';
import { DisbursementRecord } from '../types';

export function findDisbursementsByApplication(applicationId: number): DisbursementRecord[] {
  return getDb().prepare(`
    SELECT * FROM disbursement_records WHERE application_id = ? ORDER BY id
  `).all(applicationId) as DisbursementRecord[];
}

export function createDisbursement(data: Omit<DisbursementRecord, 'id' | 'created_at'>): number {
  const stmt = getDb().prepare(`
    INSERT INTO disbursement_records
    (application_id, node_name, amount, voucher_no, remaining_balance, operator)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const result = stmt.run(
    data.application_id, data.node_name, data.amount, data.voucher_no,
    data.remaining_balance, data.operator
  );
  return Number(result.lastInsertRowid);
}
