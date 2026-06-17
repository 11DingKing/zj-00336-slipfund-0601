import { getDb } from '../db/database';
import { MaintenanceUnit } from '../types';

export function findAllUnits(): MaintenanceUnit[] {
  return getDb().prepare('SELECT * FROM maintenance_units ORDER BY id').all() as MaintenanceUnit[];
}

export function findUnitById(id: number): MaintenanceUnit | undefined {
  return getDb().prepare('SELECT * FROM maintenance_units WHERE id = ?').get(id) as MaintenanceUnit | undefined;
}

export function createUnit(data: Omit<MaintenanceUnit, 'id' | 'created_at'>): number {
  const stmt = getDb().prepare(`
    INSERT INTO maintenance_units (name, region, contact_person, contact_phone)
    VALUES (?, ?, ?, ?)
  `);
  const result = stmt.run(data.name, data.region, data.contact_person, data.contact_phone);
  return Number(result.lastInsertRowid);
}

export function updateUnit(id: number, data: Partial<Omit<MaintenanceUnit, 'id' | 'created_at'>>): void {
  const fields = Object.keys(data).map(k => `${k} = ?`).join(', ');
  const values = Object.values(data);
  const stmt = getDb().prepare(`UPDATE maintenance_units SET ${fields} WHERE id = ?`);
  stmt.run(...values, id);
}

export function deleteUnit(id: number): void {
  getDb().prepare('DELETE FROM maintenance_units WHERE id = ?').run(id);
}
