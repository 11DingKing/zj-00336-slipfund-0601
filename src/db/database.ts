import Database from "better-sqlite3";
import path from "path";

const DB_PATH = path.join(process.cwd(), "slipfund.db");

let db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma("journal_mode = WAL");
    db.pragma("foreign_keys = ON");
  }
  return db;
}

export function beginTransaction(): void {
  getDb().exec("BEGIN IMMEDIATE");
}

export function commitTransaction(): void {
  getDb().exec("COMMIT");
}

export function rollbackTransaction(): void {
  getDb().exec("ROLLBACK");
}

export function withTransaction<T>(fn: () => T): T {
  beginTransaction();
  try {
    const result = fn();
    commitTransaction();
    return result;
  } catch (e) {
    rollbackTransaction();
    throw e;
  }
}

export function initDatabase(): void {
  const database = getDb();

  database.exec(`
    CREATE TABLE IF NOT EXISTS maintenance_units (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      region TEXT NOT NULL,
      contact_person TEXT NOT NULL,
      contact_phone TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS fund_pool (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fiscal_year INTEGER NOT NULL UNIQUE,
      total_quota REAL NOT NULL DEFAULT 0,
      allocated_amount REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS fund_applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      unit_id INTEGER NOT NULL,
      batch_no TEXT NOT NULL,
      title TEXT NOT NULL,
      renovation_scope TEXT NOT NULL,
      material_cost REAL NOT NULL DEFAULT 0,
      construction_cost REAL NOT NULL DEFAULT 0,
      inspection_cost REAL NOT NULL DEFAULT 0,
      total_budget REAL NOT NULL DEFAULT 0,
      planned_start_date TEXT NOT NULL,
      planned_end_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT '草拟',
      approved_amount REAL,
      disbursed_amount REAL NOT NULL DEFAULT 0,
      review_level INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (unit_id) REFERENCES maintenance_units(id)
    );

    CREATE TABLE IF NOT EXISTS audit_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      application_id INTEGER NOT NULL,
      review_level INTEGER NOT NULL,
      reviewer TEXT NOT NULL,
      action TEXT NOT NULL,
      original_amount REAL NOT NULL,
      reviewed_amount REAL,
      reduced_amount REAL,
      opinion TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (application_id) REFERENCES fund_applications(id)
    );

    CREATE TABLE IF NOT EXISTS disbursement_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      application_id INTEGER NOT NULL,
      node_name TEXT NOT NULL,
      amount REAL NOT NULL,
      voucher_no TEXT NOT NULL,
      remaining_balance REAL NOT NULL,
      operator TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (application_id) REFERENCES fund_applications(id)
    );

    CREATE TABLE IF NOT EXISTS disbursement_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      application_id INTEGER NOT NULL,
      node_name TEXT NOT NULL,
      planned_amount REAL NOT NULL,
      planned_date TEXT NOT NULL,
      actual_amount REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT '待拨付',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (application_id) REFERENCES fund_applications(id)
    );

    CREATE TABLE IF NOT EXISTS surplus_recovery_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      application_id INTEGER NOT NULL,
      recovered_amount REAL NOT NULL,
      reason TEXT NOT NULL,
      operator TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (application_id) REFERENCES fund_applications(id)
    );

    CREATE INDEX IF NOT EXISTS idx_applications_unit ON fund_applications(unit_id);
    CREATE INDEX IF NOT EXISTS idx_applications_batch ON fund_applications(batch_no);
    CREATE INDEX IF NOT EXISTS idx_applications_status ON fund_applications(status);
    CREATE INDEX IF NOT EXISTS idx_audit_app ON audit_records(application_id);
    CREATE INDEX IF NOT EXISTS idx_disburse_app ON disbursement_records(application_id);
    CREATE INDEX IF NOT EXISTS idx_plan_app ON disbursement_plans(application_id);
    CREATE INDEX IF NOT EXISTS idx_recovery_app ON surplus_recovery_records(application_id);
  `);
}
