import { getDb } from '../db/database';
import { FundApplication, ApplicationStatus } from '../types';

export function findAllApplications(params?: { status?: ApplicationStatus; unit_id?: number; batch_no?: string }): FundApplication[] {
  let sql = 'SELECT * FROM fund_applications WHERE 1=1';
  const args: any[] = [];
  if (params?.status) { sql += ' AND status = ?'; args.push(params.status); }
  if (params?.unit_id) { sql += ' AND unit_id = ?'; args.push(params.unit_id); }
  if (params?.batch_no) { sql += ' AND batch_no = ?'; args.push(params.batch_no); }
  sql += ' ORDER BY id DESC';
  return getDb().prepare(sql).all(...args) as FundApplication[];
}

export function findApplicationById(id: number): FundApplication | undefined {
  return getDb().prepare('SELECT * FROM fund_applications WHERE id = ?').get(id) as FundApplication | undefined;
}

export function createApplication(data: Omit<FundApplication, 'id' | 'created_at' | 'updated_at' | 'approved_amount' | 'disbursed_amount' | 'review_level'>): number {
  const stmt = getDb().prepare(`
    INSERT INTO fund_applications
    (unit_id, batch_no, title, renovation_scope, material_cost, construction_cost, inspection_cost,
     total_budget, planned_start_date, planned_end_date, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const result = stmt.run(
    data.unit_id, data.batch_no, data.title, data.renovation_scope,
    data.material_cost, data.construction_cost, data.inspection_cost,
    data.total_budget, data.planned_start_date, data.planned_end_date, data.status
  );
  return Number(result.lastInsertRowid);
}

export function updateApplication(id: number, data: Partial<Omit<FundApplication, 'id' | 'created_at'>>): void {
  const fields = Object.keys(data).map(k => `${k} = ?`).join(', ');
  const values = Object.values(data);
  const stmt = getDb().prepare(`
    UPDATE fund_applications SET ${fields}, updated_at = datetime('now', 'localtime') WHERE id = ?
  `);
  stmt.run(...values, id);
}

export function updateStatus(id: number, status: ApplicationStatus): void {
  getDb().prepare(`
    UPDATE fund_applications SET status = ?, updated_at = datetime('now', 'localtime') WHERE id = ?
  `).run(status, id);
}

export function addDisbursed(id: number, amount: number): void {
  getDb().prepare(`
    UPDATE fund_applications SET disbursed_amount = disbursed_amount + ?, updated_at = datetime('now', 'localtime') WHERE id = ?
  `).run(amount, id);
}

export function deleteApplication(id: number): void {
  getDb().prepare('DELETE FROM fund_applications WHERE id = ?').run(id);
}

export function findBatchNos(): string[] {
  const rows = getDb().prepare('SELECT DISTINCT batch_no FROM fund_applications ORDER BY batch_no').all() as { batch_no: string }[];
  return rows.map(r => r.batch_no);
}
