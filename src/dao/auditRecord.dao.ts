import { getDb } from '../db/database';
import { AuditRecord } from '../types';

export function findAuditsByApplication(applicationId: number): AuditRecord[] {
  return getDb().prepare(`
    SELECT * FROM audit_records WHERE application_id = ? ORDER BY id
  `).all(applicationId) as AuditRecord[];
}

export function createAuditRecord(data: Omit<AuditRecord, 'id' | 'created_at'>): number {
  const stmt = getDb().prepare(`
    INSERT INTO audit_records
    (application_id, review_level, reviewer, action, original_amount, reviewed_amount, reduced_amount, opinion)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const result = stmt.run(
    data.application_id, data.review_level, data.reviewer, data.action,
    data.original_amount, data.reviewed_amount, data.reduced_amount, data.opinion
  );
  return Number(result.lastInsertRowid);
}
