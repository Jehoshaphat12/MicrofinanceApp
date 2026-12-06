/**
 * mock-pb.js — zero-dependency PocketBase-compatible mock for LOCAL PREVIEW ONLY.
 *
 * Serves the REST surface the app uses (auth, list/create/update/delete,
 * SSE realtime) with seeded demo data so the UI can be reviewed without a
 * real PocketBase instance. NOT part of the production build.
 *
 *   node mock-pb.js        → listens on :8090
 */
import http from "node:http";

const PORT = process.env.MOCK_PB_PORT || process.env.PORT || 8090;

// Optional persistence: when DEMO_DATA_FILE is set (demo-server.js sets it),
// all writes are saved to that JSON file and reloaded on restart.
import { readFileSync, writeFileSync, existsSync, rmSync } from "node:fs";
const DATA_FILE = process.env.DEMO_DATA_FILE || "";

/* ─── id helper ──────────────────────────────────────────────── */
let seq = 1000;
const nid = (p) => `${p}${++seq}`;
const now = () => new Date().toISOString();
const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);

/* ─── seed data ──────────────────────────────────────────────── */
const users = [
  {
    id: "user0001", collectionId: "users", collectionName: "users",
    username: "demo", email: "demo@rant.com", password: "password",
    name: "Demo Admin", role: "admin",
    created: now(), updated: now(),
  },
];

const customers = [
  { id: "cust0001", memberId: "M-001", name: "Adjoa Owusu",    phone: "0244 555 0101", joined: "2024-02-20", savings: 100, shares: 600,   customAmount: 50,  status: "active",   nationalId: "GHA-291837461-5", address: "5 Ring Road East, Accra",   nextOfKin: "Kwesi Owusu · 0244 111 201", created: "2026-10-15T09:00:00.000Z", updated: now() },
  { id: "cust0002", memberId: "M-002", name: "Kwabena Osei",   phone: "0201 666 0202", joined: "2023-12-04", savings: 20,  shares: 250,   customAmount: 20,  status: "active",   nationalId: "GHA-736482910-3", address: "12 Nima Road, Accra",        nextOfKin: "Ama Osei · 0201 111 202",   created: "2026-09-18T09:00:00.000Z", updated: now() },
  { id: "cust0003", memberId: "M-003", name: "Afua Danso",     phone: "0555 777 0303", joined: "2024-04-12", savings: 200, shares: 1200,  customAmount: "",   status: "active",   nationalId: "GHA-482910376-8", address: "23 Kaneshie Lane, Accra",   nextOfKin: "Kofi Danso · 0555 111 203", created: "2026-09-30T09:00:00.000Z", updated: now() },
  { id: "cust0004", memberId: "M-004", name: "Kojo Antwi",     phone: "0277 888 0404", joined: "2023-09-01", savings: 0,   shares: 100,   customAmount: 10,  status: "active",   nationalId: "GHA-610293847-2", address: "8 Osu Badu Street, Accra",  nextOfKin: "Efua Antwi · 0277 111 204", created: "2026-10-12T09:00:00.000Z", updated: now() },
  { id: "cust0005", memberId: "M-005", name: "Akosua Bonsu",   phone: "0244 999 0505", joined: "2024-06-25", savings: 100, shares: 800,   customAmount: 100, status: "active",   nationalId: "GHA-357184920-6", address: "41 Madina Zone 1, Accra",   nextOfKin: "Yaw Bonsu · 0244 111 205",  created: "2026-08-22T09:00:00.000Z", updated: now() },
  { id: "cust0006", memberId: "M-006", name: "Kofi Dragbe",    phone: "0208 111 0606", joined: "2022-11-15", savings: 200, shares: 2500,  customAmount: "",   status: "active",   nationalId: "GHA-904756213-9", address: "2 Spintex Road, Accra",     nextOfKin: "Adjoa Dragbe · 0208 111 206", created: "2026-07-14T09:00:00.000Z", updated: now() },
  { id: "cust0007", memberId: "M-007", name: "Esi Quartey",    phone: "0550 222 0707", joined: "2023-03-08", savings: 0,   shares: 150,   customAmount: "",   status: "inactive", nationalId: "GHA-128394057-4", address: "17 Labone Crescent, Accra", nextOfKin: "Nii Quartey · 0550 111 207", created: "2026-06-30T09:00:00.000Z", updated: now() },
  { id: "cust0008", memberId: "M-008", name: "Sena Adjei",     phone: "0244 333 0808", joined: "2021-10-19", savings: 0,   shares: 1100,  customAmount: "",   status: "active",   nationalId: "GHA-573029168-1", address: "30 Tetteh Quarshie, Accra", nextOfKin: "Kojo Adjei · 0244 111 208", created: "2026-10-01T09:00:00.000Z", updated: now() },
];

// Loan A — active, first installment already paid (schedule obligations tie out)
const loanA = {
  id: "loan0001", loanId: "L-2026-KR82M1", customerId: "cust0003", customer: "Afua Danso",
  amount: 5000, balance: 4709, rate: 13, term: 6, type: "flat_rate_monthly",
  purpose: "Stock for provisions shop", security: "Shop equipment",
  status: "active", disbursed: "2026-11-11T09:00:00.000Z", totalRepayable: 5650,
  calcVersion: 4, rateBasis: "whole_term", created: "2026-11-05T09:00:00.000Z", updated: now(),
};
// Loan B — active, nothing paid yet
const loanB = {
  id: "loan0002", loanId: "L-2026-PQ41TZ", customerId: "cust0001", customer: "Adjoa Owusu",
  amount: 2500, balance: 2800, rate: 12, term: 6, type: "flat_rate_monthly",
  purpose: "School fees", security: "Salary advance guarantee",
  status: "active", disbursed: "2026-11-20T09:00:00.000Z", totalRepayable: 2800,
  calcVersion: 4, rateBasis: "whole_term", created: "2026-11-18T09:00:00.000Z", updated: now(),
};
// Loan C — pending application (no schedule yet)
const loanC = {
  id: "loan0003", loanId: "L-2026-MB90AA", customerId: "cust0005", customer: "Akosua Bonsu",
  amount: 1200, balance: 1200, rate: 2, term: 6, type: "flat_rate_monthly",
  purpose: "Transport okada repair", security: "Bicycle + guarantor",
  status: "pending", disbursed: null, totalRepayable: null,
  calcVersion: 4, rateBasis: "per_month", created: "2026-12-01T09:00:00.000Z", updated: now(),
};
// Loan D — closed, fully repaid
const loanD = {
  id: "loan0004", loanId: "L-2026-XR55QQ", customerId: "cust0002", customer: "Kwabena Osei",
  amount: 1000, balance: 0, rate: 10, term: 3, type: "flat_rate_monthly",
  purpose: "Restocking", security: "None",
  status: "closed", disbursed: "2026-08-04T09:00:00.000Z", totalRepayable: 1100,
  calcVersion: 4, rateBasis: "whole_term", created: "2026-08-01T09:00:00.000Z", updated: now(),
};
const loans = [loanA, loanB, loanC, loanD];

// Flat schedule for A: 833/108/941 ×5 + 835/110/945 (engine example C)
const schedA = [
  { period: 1, dueDate: "2026-12-11", installment: 941, principal: 833, interest: 108, paidAmount: 941, status: "paid",  paidDate: "2026-12-01", balance: 4709 },
  { period: 2, dueDate: "2027-01-11", installment: 941, principal: 833, interest: 108, paidAmount: 0,   status: "pending", paidDate: "", balance: 3768 },
  { period: 3, dueDate: "2027-02-11", installment: 941, principal: 833, interest: 108, paidAmount: 0,   status: "pending", paidDate: "", balance: 2827 },
  { period: 4, dueDate: "2027-03-11", installment: 941, principal: 833, interest: 108, paidAmount: 0,   status: "pending", paidDate: "", balance: 1886 },
  { period: 5, dueDate: "2027-04-11", installment: 941, principal: 833, interest: 108, paidAmount: 0,   status: "pending", paidDate: "", balance: 945 },
  { period: 6, dueDate: "2027-05-11", installment: 945, principal: 835, interest: 110, paidAmount: 0,   status: "pending", paidDate: "", balance: 0 },
];
// Flat schedule for B: principal 416×5+420, interest 50×5+50 → 466×5 + 470
const schedB = [
  { period: 1, dueDate: "2026-12-20", installment: 466, principal: 416, interest: 50, paidAmount: 0, status: "pending", paidDate: "", balance: 2334 },
  { period: 2, dueDate: "2027-01-20", installment: 466, principal: 416, interest: 50, paidAmount: 0, status: "pending", paidDate: "", balance: 1868 },
  { period: 3, dueDate: "2027-02-20", installment: 466, principal: 416, interest: 50, paidAmount: 0, status: "pending", paidDate: "", balance: 1402 },
  { period: 4, dueDate: "2027-03-20", installment: 466, principal: 416, interest: 50, paidAmount: 0, status: "pending", paidDate: "", balance: 936 },
  { period: 5, dueDate: "2027-04-20", installment: 466, principal: 416, interest: 50, paidAmount: 0, status: "pending", paidDate: "", balance: 470 },
  { period: 6, dueDate: "2027-05-20", installment: 470, principal: 420, interest: 50, paidAmount: 0, status: "pending", paidDate: "", balance: 0 },
];
const loan_schedules = [
  ...schedA.map((r, i) => ({ id: `schA${i + 1}`, loanId: loanA.id, loanRef: loanA.loanId, created: now(), updated: now(), ...r })),
  ...schedB.map((r, i) => ({ id: `schB${i + 1}`, loanId: loanB.id, loanRef: loanB.loanId, created: now(), updated: now(), ...r })),
];

const loan_payments = [
  {
    id: "pay0001", receiptNo: "RCP-000001", loanId: loanA.id, loanRef: loanA.loanId,
    customerId: loanA.customerId, customer: loanA.customer, scheduleId: "schA1", period: 1,
    amount: 941, principalPart: 833, interestPart: 108, balanceBefore: 5650, balanceAfter: 4709,
    date: "2026-12-01", tellerId: "user0001", tellerName: "Demo Admin", note: "Repayment – period 1",
    created: now(), updated: now(),
  },
];

const guarantors = [];

const employees = [
  { id: "emp0001", empId: "E-001", name: "Ernest Amoako", role: "Loan Officer",   dept: "Operations", phone: "0244 000 111", joined: "2024-02-01", status: "current", created: "2024-02-01T09:00:00.000Z", updated: now() },
  { id: "emp0002", empId: "E-002", name: "Adjoa Badu",   role: "Teller",         dept: "Front Desk", phone: "0201 222 333", joined: "2024-06-15", status: "current", created: "2024-06-15T09:00:00.000Z", updated: now() },
  { id: "emp0003", empId: "E-003", name: "Michael Osei", role: "Accountant",     dept: "Finance",    phone: "0555 444 555", joined: "2023-03-10", status: "current", created: "2023-03-10T09:00:00.000Z", updated: now() },
  { id: "emp0004", empId: "E-004", name: "Selina Dapaah",role: "Collection Agent", dept: "Operations", phone: "0277 666 777", joined: "2022-09-01", status: "past",    created: "2022-09-01T09:00:00.000Z", updated: now() },
];

const income = [
  { id: "inc0001", date: daysAgo(2),  category: "Loan Interest",    description: "Interest – L-2026-KR82M1 (RCP-000001)", amount: 108,  created: now(), updated: now() },
  { id: "inc0002", date: daysAgo(5),  category: "Loan Interest",    description: "Interest – L-2026-XR55QQ",              amount: 33,   created: now(), updated: now() },
  { id: "inc0003", date: daysAgo(9),  category: "Application Fees", description: "New applications",                      amount: 150,  created: now(), updated: now() },
  { id: "inc0004", date: daysAgo(14), category: "Membership Fees",  description: "Monthly memberships",                   amount: 400,  created: now(), updated: now() },
  { id: "inc0005", date: daysAgo(20), category: "Share Purchase",   description: "Transfer fees",                         amount: 75,   created: now(), updated: now() },
];
const expenses = [
  { id: "exp0001", date: daysAgo(3),  category: "Salaries",   description: "Staff salaries – December", amount: 3200, created: now(), updated: now() },
  { id: "exp0002", date: daysAgo(8),  category: "Utilities",  description: "Electricity + internet",    amount: 260,  created: now(), updated: now() },
  { id: "exp0003", date: daysAgo(12), category: "Rent",       description: "Office rent – November",    amount: 800,  created: now(), updated: now() },
  { id: "exp0004", date: daysAgo(18), category: "Stationery", description: "Receipt books + toner",     amount: 95,   created: now(), updated: now() },
];

// Savings transactions — coherent running cycles (every balance matches its field)
const savings_transactions = [
  // Adjoa Owusu — 4 slots × 50, then a 100 withdrawal → balance 100 (cut reserved at 50)
  { id: "stx0001", customerId: "cust0001", customerName: "Adjoa Owusu",   memberId: "M-001", type: "deposit",    amount: 50,  date: daysAgo(20), description: "Weekly deposit",        balanceAfter: 50,  created: now(), updated: now() },
  { id: "stx0002", customerId: "cust0001", customerName: "Adjoa Owusu",   memberId: "M-001", type: "deposit",    amount: 50,  date: daysAgo(15), description: "Weekly deposit",        balanceAfter: 100, created: now(), updated: now() },
  { id: "stx0003", customerId: "cust0001", customerName: "Adjoa Owusu",   memberId: "M-001", type: "deposit",    amount: 50,  date: daysAgo(10), description: "Weekly deposit",        balanceAfter: 150, created: now(), updated: now() },
  { id: "stx0004", customerId: "cust0001", customerName: "Adjoa Owusu",   memberId: "M-001", type: "deposit",    amount: 50,  date: daysAgo(5),  description: "Weekly deposit",        balanceAfter: 200, created: now(), updated: now() },
  { id: "stx0005", customerId: "cust0001", customerName: "Adjoa Owusu",   memberId: "M-001", type: "withdrawal", amount: 100, date: daysAgo(2),  description: "Emergency school fees", balanceAfter: 100, created: now(), updated: now() },
  // Kwabena Osei — single slot
  { id: "stx0006", customerId: "cust0002", customerName: "Kwabena Osei",  memberId: "M-002", type: "deposit",    amount: 20,  date: daysAgo(6),  description: "Market day savings",    balanceAfter: 20,  created: now(), updated: now() },
  // Afua Danso — two slots, no per-deposit setting (first-deposit fallback applies)
  { id: "stx0007", customerId: "cust0003", customerName: "Afua Danso",    memberId: "M-003", type: "deposit",    amount: 100, date: daysAgo(12), description: "Weekly deposit",        balanceAfter: 100, created: now(), updated: now() },
  { id: "stx0008", customerId: "cust0003", customerName: "Afua Danso",    memberId: "M-003", type: "deposit",    amount: 100, date: daysAgo(4),  description: "Weekly deposit",        balanceAfter: 200, created: now(), updated: now() },
  // Akosua Bonsu — one slot
  { id: "stx0009", customerId: "cust0005", customerName: "Akosua Bonsu",  memberId: "M-005", type: "deposit",    amount: 100, date: daysAgo(8),  description: "Weekly deposit",        balanceAfter: 100, created: now(), updated: now() },
  // Kofi Dragbe — one slot
  { id: "stx0010", customerId: "cust0006", customerName: "Kofi Dragbe",   memberId: "M-006", type: "deposit",    amount: 200, date: daysAgo(16), description: "Harvest savings",       balanceAfter: 200, created: now(), updated: now() },
];

const share_transactions = [
  { id: "shx0001", date: daysAgo(15), customerId: "cust0006", customerName: "Kofi Dragbe",   type: "buy",  numShares: 2, pricePerShare: 50000, totalAmount: 100000, created: now(), updated: now() },
  { id: "shx0002", date: daysAgo(10), customerId: "cust0003", customerName: "Afua Danso",    type: "buy",  numShares: 1, pricePerShare: 50000, totalAmount: 50000,  created: now(), updated: now() },
  { id: "shx0003", date: daysAgo(6),  customerId: "cust0008", customerName: "Sena Adjei",    type: "sell", numShares: 1, pricePerShare: 50000, totalAmount: 50000,  created: now(), updated: now() },
  { id: "shx0004", date: daysAgo(2),  customerId: "cust0005", customerName: "Akosua Bonsu",  type: "buy",  numShares: 1, pricePerShare: 50000, totalAmount: 50000,  created: now(), updated: now() },
];

const settings = [
  {
    id: "set0001", institutionName: "Rant Services Investments", currency: "GHS",
    loansPrintName: "", savingsPrintName: "",
    loansPrintLogo: "", savingsPrintLogo: "",
    loanInterestRate: 18, sharePrice: 50000, phone: "030 255 0100",
    email: "info@rantservices.com", address: "1 Independence Ave, Accra",
    created: now(), updated: now(),
  },
];

const audit_logs = [
  { id: "log0001", action: "LOAN_APPROVED",        entity: "loans",     entityId: "loan0001", details: JSON.stringify({ loanId: "L-2026-KR82M1", customer: "Afua Danso" }), performedBy: "Demo Admin", performedByRole: "admin",   created: new Date(Date.now() - 21 * 86400000).toISOString(), updated: now() },
  { id: "log0002", action: "SAVINGS_DEPOSIT",      entity: "savings",   entityId: "cust0001", details: JSON.stringify({ amount: 50, customer: "Adjoa Owusu" }),          performedBy: "Demo Admin", performedByRole: "admin",   created: new Date(Date.now() - 12 * 86400000).toISOString(), updated: now() },
  { id: "log0003", action: "LOAN_PAYMENT",         entity: "loans",     entityId: "loan0001", details: JSON.stringify({ amount: 941, receiptNo: "RCP-000001" }),        performedBy: "Demo Admin", performedByRole: "admin",   created: new Date(Date.now() - 1 * 86400000).toISOString(),  updated: now() },
  { id: "log0004", action: "EMPLOYEE_ADDED",       entity: "employees", entityId: "emp0002",  details: JSON.stringify({ name: "Adjoa Badu" }),                              performedBy: "Demo Admin", performedByRole: "admin",   created: new Date(Date.now() - 100 * 86400000).toISOString(), updated: now() },
  { id: "log0005", action: "SHARES_BUY",           entity: "shares",    entityId: "shx0001",  details: JSON.stringify({ shares: 2, customer: "Kofi Dragbe" }),              performedBy: "Demo Admin", performedByRole: "admin",   created: new Date(Date.now() - 15 * 86400000).toISOString(), updated: now() },
  { id: "log0006", action: "INCOME_ADDED",         entity: "income",    entityId: "inc0001",  details: JSON.stringify({ amount: 108, category: "Loan Interest" }),          performedBy: "Demo Admin", performedByRole: "admin",   created: new Date(Date.now() - 2 * 86400000).toISOString(),  updated: now() },
  { id: "log0007", action: "EXPENSE_ADDED",        entity: "expenses",  entityId: "exp0001",  details: JSON.stringify({ amount: 3200, category: "Salaries" }),               performedBy: "Demo Admin", performedByRole: "admin",   created: new Date(Date.now() - 3 * 86400000).toISOString(),  updated: now() },
  { id: "log0008", action: "CUSTOMER_CREATED",     entity: "customers", entityId: "cust0005", details: JSON.stringify({ name: "Akosua Bonsu" }),                             performedBy: "Demo Admin", performedByRole: "admin",   created: new Date(Date.now() - 190 * 86400000).toISOString(), updated: now() },
  { id: "log0009", action: "CUSTOMER_DEACTIVATED", entity: "customers", entityId: "cust0007", details: JSON.stringify({ name: "Esi Quartey" }),                                performedBy: "Demo Admin", performedByRole: "admin",   created: new Date(Date.now() - 30 * 86400000).toISOString(), updated: now() },
  { id: "log0010", action: "SETTINGS_UPDATED",     entity: "settings",  entityId: "set0001",  details: JSON.stringify({ field: "sharePrice" }),                             performedBy: "Demo Admin", performedByRole: "admin",   created: new Date(Date.now() - 45 * 86400000).toISOString(), updated: now() },
];

const DB = {
  users, customers, loans, loan_schedules, loan_payments, guarantors,
  employees, income, expenses, savings_transactions, share_transactions,
  settings, audit_logs,
};

// Seed snapshot powers the demo reset endpoint
const SEED = JSON.parse(JSON.stringify(DB));

function loadPersisted() {
  if (!DATA_FILE || !existsSync(DATA_FILE)) return;
  try {
    const saved = JSON.parse(readFileSync(DATA_FILE, "utf8"));
    for (const k of Object.keys(DB)) if (Array.isArray(saved[k])) DB[k] = saved[k];
    console.log(`[mock-pb] loaded persisted data from ${DATA_FILE}`);
  } catch (e) {
    console.error(`[mock-pb] could not load ${DATA_FILE}: ${e.message}`);
  }
}
function persist() {
  if (!DATA_FILE) return;
  try { writeFileSync(DATA_FILE, JSON.stringify(DB, null, 2)); }
  catch (e) { console.error(`[mock-pb] persist failed: ${e.message}`); }
}
loadPersisted();

/* ─── query helpers ──────────────────────────────────────────── */
function parseFilter(filter) {
  if (!filter) return null;
  const conds = [];
  for (const part of String(filter).split("&&")) {
    const m = part.trim().match(/^([A-Za-z_][\w]*)\s*=\s*(?:"([^"]*)"|'([^']*)')$/);
    if (m) conds.push({ field: m[1], value: m[2] ?? m[3] });
  }
  return conds.length ? conds : null;
}
function applyFilter(items, filter) {
  const conds = parseFilter(filter);
  if (!conds) return items;
  return items.filter((r) => conds.every((c) => String(r[c.field] ?? "") === c.value));
}
function applySort(items, sort) {
  if (!sort) return items;
  const keys = String(sort).split(",").map((s) => s.trim()).filter(Boolean);
  return [...items].sort((a, b) => {
    for (const k of keys) {
      const desc = k.startsWith("-");
      const f = desc ? k.slice(1) : k;
      const av = a[f], bv = b[f];
      if (av === bv) continue;
      const cmp = av == null ? -1 : bv == null ? 1 : String(av) < String(bv) ? -1 : 1;
      return desc ? -cmp : cmp;
    }
    return 0;
  });
}

/* ─── body parsing ───────────────────────────────────────────── */
function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
  });
}
async function parseBody(req) {
  const buf = await readBody(req);
  if (!buf.length) return {};
  const ct = req.headers["content-type"] || "";
  if (ct.includes("application/json")) {
    try { return JSON.parse(buf.toString("utf8")); } catch { return {}; }
  }
  if (ct.includes("multipart/form-data")) {
    const text = buf.toString("utf8");
    const out = {};
    const re = /name="([^"]+)"(?:; filename="([^"]*)")?\r\n(?:[^\r\n]+\r\n)*?\r\n([\s\S]*?)\r\n--/g;
    let m;
    while ((m = re.exec(text))) {
      if (m[2]) continue; // skip files (preview never needs the bytes)
      out[m[1]] = m[3];
    }
    return out;
  }
  try { return JSON.parse(buf.toString("utf8")); } catch { return {}; }
}
function coerce(data) {
  const out = {};
  for (const [k, v] of Object.entries(data)) {
    if (v === "true") out[k] = true;
    else if (v === "false") out[k] = false;
    else if (typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v) && !/^\d{4}-\d{2}-\d{2}/.test(v)) out[k] = Number(v);
    else out[k] = v;
  }
  return out;
}

/* ─── SSE realtime ───────────────────────────────────────────── */
const sseClients = new Set();
function startSse(req, res) {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "Access-Control-Allow-Origin": "*",
  });
  const cid = `mockclient_${Math.random().toString(36).slice(2)}`;
  res.write(`retry: 2000\nevent: PB_CONNECT\ndata: ${cid}\n\n`);
  sseClients.add(res);
  const ping = setInterval(() => { try { res.write(": ping\n\n"); } catch { /* client gone */ } }, 20000);
  req.on("close", () => { clearInterval(ping); sseClients.delete(res); });
}

/* ─── HTTP server ────────────────────────────────────────────── */
export async function handleApi(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const path = decodeURIComponent(url.pathname);
  const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "*",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
  };
  if (req.method === "OPTIONS") { res.writeHead(204, cors); return res.end(); }
  const send = (status, obj) => {
    const body = obj === undefined ? "" : JSON.stringify(obj);
    res.writeHead(status, { "Content-Type": "application/json", ...cors });
    res.end(body);
  };

  try {
    // Realtime SSE
    if (req.method === "GET" && path === "/api/realtime") return startSse(req, res);
    if (req.method === "POST" && path === "/api/realtime") { await readBody(req); return send(200, {}); }

    // Auth
    let m = path.match(/^\/api\/collections\/([^/]+)\/auth-with-password$/);
    if (req.method === "POST" && m) {
      const body = await parseBody(req);
      const rec = DB.users.find(
        (u) => (u.username === body.identity || u.email === body.identity) && u.password === body.password
      );
      if (!rec) return send(400, { code: 400, message: "Failed to authenticate.", data: {} });
      const { password: _password, ...safe } = rec;
      return send(200, { token: `mock.${rec.id}.token`, record: { ...safe, collectionId: "users", collectionName: "users" } });
    }

    // Records
    m = path.match(/^\/api\/collections\/([^/]+)\/records(?:\/([^/]+))?$/);
    if (m) {
      const col = m[1];
      const id = m[2];
      if (!DB[col]) return send(404, { code: 404, message: `Collection "${col}" not found.`, data: {} });

      if (req.method === "GET" && !id) {
        let items = applyFilter(DB[col], url.searchParams.get("filter"));
        items = applySort(items, url.searchParams.get("sort"));
        const page = Math.max(1, Number(url.searchParams.get("page") || 1));
        const perPage = Math.max(1, Math.min(500, Number(url.searchParams.get("perPage") || 30)));
        const totalItems = items.length;
        const totalPages = Math.max(1, Math.ceil(totalItems / perPage));
        const start = (page - 1) * perPage;
        return send(200, { page, perPage, totalItems, totalPages, items: items.slice(start, start + perPage) });
      }
      if (req.method === "GET" && id) {
        const rec = DB[col].find((r) => r.id === id);
        return rec ? send(200, rec) : send(404, { code: 404, message: "Not found.", data: {} });
      }
      if (req.method === "POST") {
        const body = coerce(await parseBody(req));
        const rec = { id: nid(col.slice(0, 3)), created: now(), updated: now(), ...body };
        DB[col].unshift(rec);
        persist();
        return send(200, rec);
      }
      if (req.method === "PATCH" && id) {
        const i = DB[col].findIndex((r) => r.id === id);
        if (i < 0) return send(404, { code: 404, message: "Not found.", data: {} });
        const body = coerce(await parseBody(req));
        delete body.id; delete body.created;
        DB[col][i] = { ...DB[col][i], ...body, updated: now() };
        persist();
        return send(200, DB[col][i]);
      }
      if (req.method === "DELETE" && id) {
        const i = DB[col].findIndex((r) => r.id === id);
        if (i < 0) return send(404, { code: 404, message: "Not found.", data: {} });
        DB[col].splice(i, 1);
        persist();
        res.writeHead(204, cors);
        return res.end();
      }
    }

    // Demo reset: restore the original seed data
    if (req.method === "POST" && path === "/api/__demo/reset") {
      for (const k of Object.keys(DB)) DB[k] = JSON.parse(JSON.stringify(SEED[k] || []));
      if (DATA_FILE && existsSync(DATA_FILE)) { try { rmSync(DATA_FILE); } catch { /* already gone */ } }
      return send(200, { ok: true, message: "Demo data reset to seed." });
    }

    if (path === "/api/health" || path === "/") return send(200, { status: "ok", mock: "pocketbase" });
    send(404, { code: 404, message: `Mock: no route for ${req.method} ${path}`, data: {} });
  } catch (e) {
    send(500, { code: 500, message: e.message, data: {} });
  }
}

// ── Standalone runner (node mock-pb.js) ──────────────────────────
import { fileURLToPath } from "node:url";
import path from "node:path";
const isMain = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  http.createServer(handleApi).listen(PORT, "0.0.0.0", () => {
    console.log(`[mock-pb] PocketBase mock listening on http://0.0.0.0:${PORT}`);
    console.log(`[mock-pb] login → username "demo" / password "password"`);
  });
}
