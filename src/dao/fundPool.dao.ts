import { getDb } from "../db/database";
import { FundPool } from "../types";

export function findPoolByYear(fiscalYear: number): FundPool | undefined {
  return getDb()
    .prepare("SELECT * FROM fund_pool WHERE fiscal_year = ?")
    .get(fiscalYear) as FundPool | undefined;
}

export function findPoolByYearWithLock(
  fiscalYear: number,
): FundPool | undefined {
  return getDb()
    .prepare("SELECT * FROM fund_pool WHERE fiscal_year = ?")
    .get(fiscalYear) as FundPool | undefined;
}

export function upsertPool(fiscalYear: number, totalQuota: number): void {
  const existing = findPoolByYear(fiscalYear);
  if (existing) {
    getDb()
      .prepare(
        `
      UPDATE fund_pool SET total_quota = ?, updated_at = datetime('now', 'localtime') WHERE fiscal_year = ?
    `,
      )
      .run(totalQuota, fiscalYear);
  } else {
    getDb()
      .prepare(
        `
      INSERT INTO fund_pool (fiscal_year, total_quota) VALUES (?, ?)
    `,
      )
      .run(fiscalYear, totalQuota);
  }
}

export function increaseAllocated(fiscalYear: number, amount: number): void {
  getDb()
    .prepare(
      `
    UPDATE fund_pool SET allocated_amount = allocated_amount + ?, updated_at = datetime('now', 'localtime')
    WHERE fiscal_year = ?
  `,
    )
    .run(amount, fiscalYear);
}

export function increaseAllocatedWithCheck(
  fiscalYear: number,
  amount: number,
): boolean {
  const result = getDb()
    .prepare(
      `
    UPDATE fund_pool 
    SET allocated_amount = allocated_amount + ?, updated_at = datetime('now', 'localtime')
    WHERE fiscal_year = ? AND (total_quota - (allocated_amount + ?)) >= -0.0001
  `,
    )
    .run(amount, fiscalYear, amount);
  return result.changes > 0;
}

export function decreaseAllocated(fiscalYear: number, amount: number): void {
  getDb()
    .prepare(
      `
    UPDATE fund_pool SET allocated_amount = MAX(0, allocated_amount - ?), updated_at = datetime('now', 'localtime')
    WHERE fiscal_year = ?
  `,
    )
    .run(amount, fiscalYear);
}

export function getAvailableQuota(fiscalYear: number): number {
  const pool = findPoolByYear(fiscalYear);
  if (!pool) return 0;
  return pool.total_quota - pool.allocated_amount;
}
