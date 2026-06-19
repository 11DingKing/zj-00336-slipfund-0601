import { initDatabase, getDb } from "./database";

initDatabase();
const db = getDb();

db.exec(`DELETE FROM surplus_recovery_records;
  DELETE FROM disbursement_plans;
  DELETE FROM disbursement_records;
  DELETE FROM audit_records;
  DELETE FROM fund_applications;
  DELETE FROM maintenance_units;
  DELETE FROM fund_pool;`);

const insertUnit = db.prepare(`
  INSERT INTO maintenance_units (name, region, contact_person, contact_phone) VALUES (?, ?, ?, ?)
`);
const units = [
  ["西湖区道路管养中心", "西湖区", "张建国", "13800001111"],
  ["上城区市政养护所", "上城区", "李卫华", "13800002222"],
  ["滨江区交通设施站", "滨江区", "王德福", "13800003333"],
  ["拱墅区公路管理段", "拱墅区", "赵明远", "13800004444"],
];
const unitIds: number[] = [];
units.forEach((u) => {
  const r = insertUnit.run(u[0], u[1], u[2], u[3]);
  unitIds.push(Number(r.lastInsertRowid));
});

const fiscalYear = new Date().getFullYear();
db.prepare(
  "INSERT INTO fund_pool (fiscal_year, total_quota, allocated_amount) VALUES (?, ?, ?)",
).run(fiscalYear, 2000, 0);

function insertApp(data: any) {
  const stmt = db.prepare(`
    INSERT INTO fund_applications
    (unit_id, batch_no, title, renovation_scope, material_cost, construction_cost,
     inspection_cost, total_budget, planned_start_date, planned_end_date, status,
     approved_amount, disbursed_amount, review_level)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  return Number(
    stmt.run(
      data.unit_id,
      data.batch_no,
      data.title,
      data.renovation_scope,
      data.material_cost,
      data.construction_cost,
      data.inspection_cost,
      data.total_budget,
      data.planned_start_date,
      data.planned_end_date,
      data.status,
      data.approved_amount,
      data.disbursed_amount,
      data.review_level,
    ).lastInsertRowid,
  );
}

function insertAudit(data: any) {
  db.prepare(
    `
    INSERT INTO audit_records
    (application_id, review_level, reviewer, action, original_amount, reviewed_amount, reduced_amount, opinion)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `,
  ).run(
    data.application_id,
    data.review_level,
    data.reviewer,
    data.action,
    data.original_amount,
    data.reviewed_amount,
    data.reduced_amount,
    data.opinion,
  );
}

function insertDisburse(data: any) {
  db.prepare(
    `
    INSERT INTO disbursement_records
    (application_id, node_name, amount, voucher_no, remaining_balance, operator)
    VALUES (?, ?, ?, ?, ?, ?)
  `,
  ).run(
    data.application_id,
    data.node_name,
    data.amount,
    data.voucher_no,
    data.remaining_balance,
    data.operator,
  );
}

const app1Id = insertApp({
  unit_id: unitIds[0],
  batch_no: "FH-2026-001",
  title: "西湖文教区斑马线防滑改造（第一批）",
  renovation_scope: "文三路、学院路、文一路沿线共32条斑马线",
  material_cost: 96,
  construction_cost: 128,
  inspection_cost: 8,
  total_budget: 232,
  planned_start_date: "2026-03-01",
  planned_end_date: "2026-05-31",
  status: "草拟",
  approved_amount: null,
  disbursed_amount: 0,
  review_level: 0,
});

const app2Id = insertApp({
  unit_id: unitIds[1],
  batch_no: "FH-2026-001",
  title: "上城区核心商圈斑马线防滑改造",
  renovation_scope: "延安路、解放路、平海路沿线共28条斑马线",
  material_cost: 84,
  construction_cost: 105,
  inspection_cost: 7,
  total_budget: 196,
  planned_start_date: "2026-03-10",
  planned_end_date: "2026-05-20",
  status: "已提交",
  approved_amount: null,
  disbursed_amount: 0,
  review_level: 1,
});

const app3Id = insertApp({
  unit_id: unitIds[2],
  batch_no: "FH-2026-001",
  title: "滨江高新区主干道斑马线防滑改造",
  renovation_scope: "江南大道、滨兴路、网商路沿线共45条斑马线",
  material_cost: 135,
  construction_cost: 180,
  inspection_cost: 12,
  total_budget: 327,
  planned_start_date: "2026-02-20",
  planned_end_date: "2026-06-15",
  status: "审核中",
  approved_amount: null,
  disbursed_amount: 0,
  review_level: 2,
});
insertAudit({
  application_id: app3Id,
  review_level: 1,
  reviewer: "初审-李科",
  action: "PASS",
  original_amount: 327,
  reviewed_amount: 327,
  reduced_amount: 0,
  opinion: "资料齐全，材料规格符合要求，同意提交复审",
});

const app4Id = insertApp({
  unit_id: unitIds[0],
  batch_no: "FH-2026-002",
  title: "西湖景区周边斑马线防滑改造",
  renovation_scope: "北山街、南山路、杨公堤沿线共56条斑马线",
  material_cost: 168,
  construction_cost: 210,
  inspection_cost: 14,
  total_budget: 378,
  planned_start_date: "2026-04-01",
  planned_end_date: "2026-07-31",
  status: "已批复",
  approved_amount: 378,
  disbursed_amount: 0,
  review_level: 3,
});
insertAudit({
  application_id: app4Id,
  review_level: 1,
  reviewer: "初审-李科",
  action: "PASS",
  original_amount: 392,
  reviewed_amount: 392,
  reduced_amount: 0,
  opinion: "景区人流量大，建议尽快实施",
});
insertAudit({
  application_id: app4Id,
  review_level: 2,
  reviewer: "复审-王处",
  action: "REDUCE",
  original_amount: 392,
  reviewed_amount: 378,
  reduced_amount: 14,
  opinion: "核减检测费，景区已有定点检测机构",
});
insertAudit({
  application_id: app4Id,
  review_level: 3,
  reviewer: "终审-张局",
  action: "PASS",
  original_amount: 378,
  reviewed_amount: 378,
  reduced_amount: 0,
  opinion: "同意批复",
});

const app5Id = insertApp({
  unit_id: unitIds[3],
  batch_no: "FH-2026-001",
  title: "拱墅区老旧小区斑马线防滑改造",
  renovation_scope: "大关小区、朝晖小区、德胜小区周边共38条斑马线",
  material_cost: 114,
  construction_cost: 142,
  inspection_cost: 10,
  total_budget: 266,
  planned_start_date: "2026-01-15",
  planned_end_date: "2026-04-30",
  status: "拨付中",
  approved_amount: 266,
  disbursed_amount: 160,
  review_level: 3,
});
insertAudit({
  application_id: app5Id,
  review_level: 1,
  reviewer: "初审-李科",
  action: "PASS",
  original_amount: 266,
  reviewed_amount: 266,
  reduced_amount: 0,
  opinion: "老旧小区需优先保障",
});
insertAudit({
  application_id: app5Id,
  review_level: 2,
  reviewer: "复审-王处",
  action: "PASS",
  original_amount: 266,
  reviewed_amount: 266,
  reduced_amount: 0,
  opinion: "同意",
});
insertAudit({
  application_id: app5Id,
  review_level: 3,
  reviewer: "终审-张局",
  action: "PASS",
  original_amount: 266,
  reviewed_amount: 266,
  reduced_amount: 0,
  opinion: "同意批复",
});
insertDisburse({
  application_id: app5Id,
  node_name: "开工预付款（30%）",
  amount: 80,
  voucher_no: "PZ-2026-0120",
  remaining_balance: 186,
  operator: "财务-刘会计",
});
insertDisburse({
  application_id: app5Id,
  node_name: "材料进场款（30%）",
  amount: 80,
  voucher_no: "PZ-2026-0245",
  remaining_balance: 106,
  operator: "财务-刘会计",
});

const app6Id = insertApp({
  unit_id: unitIds[1],
  batch_no: "FH-2025-004",
  title: "上城区秋涛路沿线斑马线防滑改造",
  renovation_scope: "秋涛路、清江路沿线共22条斑马线",
  material_cost: 66,
  construction_cost: 82,
  inspection_cost: 6,
  total_budget: 154,
  planned_start_date: "2025-09-01",
  planned_end_date: "2025-12-15",
  status: "已结清",
  approved_amount: 154,
  disbursed_amount: 154,
  review_level: 3,
});
insertAudit({
  application_id: app6Id,
  review_level: 1,
  reviewer: "初审-李科",
  action: "PASS",
  original_amount: 154,
  reviewed_amount: 154,
  reduced_amount: 0,
  opinion: "资料齐全",
});
insertAudit({
  application_id: app6Id,
  review_level: 2,
  reviewer: "复审-王处",
  action: "PASS",
  original_amount: 154,
  reviewed_amount: 154,
  reduced_amount: 0,
  opinion: "同意",
});
insertAudit({
  application_id: app6Id,
  review_level: 3,
  reviewer: "终审-张局",
  action: "PASS",
  original_amount: 154,
  reviewed_amount: 154,
  reduced_amount: 0,
  opinion: "同意批复",
});
insertDisburse({
  application_id: app6Id,
  node_name: "开工预付款（30%）",
  amount: 46.2,
  voucher_no: "PZ-2025-0908",
  remaining_balance: 107.8,
  operator: "财务-刘会计",
});
insertDisburse({
  application_id: app6Id,
  node_name: "竣工验收款（70%）",
  amount: 107.8,
  voucher_no: "PZ-2025-1220",
  remaining_balance: 0,
  operator: "财务-刘会计",
});

function insertPlan(data: any) {
  db.prepare(
    `
    INSERT INTO disbursement_plans
    (application_id, node_name, planned_amount, planned_date, actual_amount, status)
    VALUES (?, ?, ?, ?, ?, ?)
  `,
  ).run(
    data.application_id,
    data.node_name,
    data.planned_amount,
    data.planned_date,
    data.actual_amount,
    data.status,
  );
}

insertPlan({
  application_id: app4Id,
  node_name: "开工预付款",
  planned_amount: 113.4,
  planned_date: "2026-04-05",
  actual_amount: 0,
  status: "待拨付",
});
insertPlan({
  application_id: app4Id,
  node_name: "材料进场款",
  planned_amount: 113.4,
  planned_date: "2026-05-15",
  actual_amount: 0,
  status: "待拨付",
});
insertPlan({
  application_id: app4Id,
  node_name: "中期进度款",
  planned_amount: 75.6,
  planned_date: "2026-06-20",
  actual_amount: 0,
  status: "待拨付",
});
insertPlan({
  application_id: app4Id,
  node_name: "竣工验收款",
  planned_amount: 75.6,
  planned_date: "2026-08-10",
  actual_amount: 0,
  status: "待拨付",
});

insertPlan({
  application_id: app5Id,
  node_name: "开工预付款（30%）",
  planned_amount: 79.8,
  planned_date: "2026-01-20",
  actual_amount: 80,
  status: "已完成",
});
insertPlan({
  application_id: app5Id,
  node_name: "材料进场款（30%）",
  planned_amount: 79.8,
  planned_date: "2026-02-25",
  actual_amount: 80,
  status: "已完成",
});
insertPlan({
  application_id: app5Id,
  node_name: "中期进度款（20%）",
  planned_amount: 53.2,
  planned_date: "2026-04-01",
  actual_amount: 0,
  status: "待拨付",
});
insertPlan({
  application_id: app5Id,
  node_name: "竣工验收款（20%）",
  planned_amount: 53.2,
  planned_date: "2026-05-10",
  actual_amount: 0,
  status: "待拨付",
});

insertPlan({
  application_id: app6Id,
  node_name: "开工预付款（30%）",
  planned_amount: 46.2,
  planned_date: "2025-09-05",
  actual_amount: 46.2,
  status: "已完成",
});
insertPlan({
  application_id: app6Id,
  node_name: "竣工验收款（70%）",
  planned_amount: 107.8,
  planned_date: "2025-12-15",
  actual_amount: 107.8,
  status: "已完成",
});

db.prepare(
  "UPDATE fund_pool SET allocated_amount = ? WHERE fiscal_year = ?",
).run(378 + 266 + 154, fiscalYear);

console.log("✅ 示例数据初始化完成");
console.log(`   - 管养单位：${unitIds.length} 家`);
console.log(
  `   - 经费申报：6 笔（草拟/已提交/审核中/已批复/拨付中/已结清各 1 笔）`,
);
console.log(`   - 年度经费池：2000 万元，已分配 ${378 + 266 + 154} 万元`);
