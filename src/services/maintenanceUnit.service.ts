import * as unitDao from '../dao/maintenanceUnit.dao';
import { MaintenanceUnit } from '../types';

export function getAllUnits(): MaintenanceUnit[] {
  return unitDao.findAllUnits();
}

export function getUnitById(id: number): MaintenanceUnit | undefined {
  return unitDao.findUnitById(id);
}

export function createUnit(data: Omit<MaintenanceUnit, 'id' | 'created_at'>): MaintenanceUnit {
  const id = unitDao.createUnit(data);
  const unit = unitDao.findUnitById(id);
  if (!unit) throw new Error('创建管养单位失败');
  return unit;
}

export function updateUnit(id: number, data: Partial<Omit<MaintenanceUnit, 'id' | 'created_at'>>): MaintenanceUnit {
  const existing = unitDao.findUnitById(id);
  if (!existing) throw new Error('管养单位不存在');
  unitDao.updateUnit(id, data);
  const updated = unitDao.findUnitById(id);
  if (!updated) throw new Error('更新管养单位失败');
  return updated;
}

export function removeUnit(id: number): void {
  const existing = unitDao.findUnitById(id);
  if (!existing) throw new Error('管养单位不存在');
  unitDao.deleteUnit(id);
}
