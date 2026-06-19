export enum ApplicationStatus {
  DRAFT = "草拟",
  SUBMITTED = "已提交",
  UNDER_REVIEW = "审核中",
  APPROVED = "已批复",
  DISBURSING = "拨付中",
  SETTLED = "已结清",
  TERMINATED = "已终止",
}

export enum PlanNodeStatus {
  PENDING = "待拨付",
  IN_PROGRESS = "拨付中",
  COMPLETED = "已完成",
}

export interface DisbursementPlan {
  id: number;
  application_id: number;
  node_name: string;
  planned_amount: number;
  planned_date: string;
  actual_amount: number;
  status: PlanNodeStatus;
  created_at: string;
  updated_at: string;
}

export interface SurplusRecoveryRecord {
  id: number;
  application_id: number;
  recovered_amount: number;
  reason: string;
  operator: string;
  created_at: string;
}

export enum ReviewLevel {
  PRIMARY = 1,
  SECONDARY = 2,
  FINAL = 3,
}

export interface MaintenanceUnit {
  id: number;
  name: string;
  region: string;
  contact_person: string;
  contact_phone: string;
  created_at: string;
}

export interface BudgetDetail {
  material_cost: number;
  construction_cost: number;
  inspection_cost: number;
}

export interface FundApplication {
  id: number;
  unit_id: number;
  batch_no: string;
  title: string;
  renovation_scope: string;
  material_cost: number;
  construction_cost: number;
  inspection_cost: number;
  total_budget: number;
  planned_start_date: string;
  planned_end_date: string;
  status: ApplicationStatus;
  approved_amount: number | null;
  disbursed_amount: number;
  review_level: number;
  created_at: string;
  updated_at: string;
}

export interface AuditRecord {
  id: number;
  application_id: number;
  review_level: ReviewLevel;
  reviewer: string;
  action: "PASS" | "REDUCE" | "REJECT";
  original_amount: number;
  reviewed_amount: number | null;
  reduced_amount: number | null;
  opinion: string;
  created_at: string;
}

export interface DisbursementRecord {
  id: number;
  application_id: number;
  node_name: string;
  amount: number;
  voucher_no: string;
  remaining_balance: number;
  operator: string;
  created_at: string;
}

export interface FundPool {
  id: number;
  fiscal_year: number;
  total_quota: number;
  allocated_amount: number;
  created_at: string;
  updated_at: string;
}

export interface UnitStats {
  unit_id: number;
  unit_name: string;
  application_count: number;
  total_applied: number;
  total_approved: number;
  approval_rate: number;
  total_disbursed: number;
  disbursement_rate: number;
  remaining_balance: number;
  total_planned: number;
  plan_execution_rate: number;
  total_recovered: number;
}

export interface BatchStats {
  batch_no: string;
  application_count: number;
  total_applied: number;
  total_approved: number;
  approval_rate: number;
  total_disbursed: number;
  disbursement_rate: number;
  remaining_balance: number;
  total_planned: number;
  plan_execution_rate: number;
  total_recovered: number;
}
