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
  {
    id: "user0002", collectionId: "users", collectionName: "users",
    username: "teller", email: "teller@rant.com", password: "password",
    name: "Tina Teller", role: "teller",
    created: now(), updated: now(),
  },
];

const customers = [
  { id: "cust0001", memberId: "M-001", name: "Adjoa Owusu",    phone: "0244 555 0101", joined: "2024-02-20", photo: "seed.svg", savings: 100, shares: 600,   customAmount: 50,  registry: "both", status: "active",   nationalId: "GHA-291837461-5", address: "5 Ring Road East, Accra",   nextOfKin: "Kwesi Owusu · 0244 111 201", created: "2026-10-15T09:00:00.000Z", updated: now() },
  { id: "cust0002", memberId: "M-002", name: "Kwabena Osei",   phone: "0201 666 0202", joined: "2023-12-04", photo: "missing.svg", savings: 20,  shares: 250,   customAmount: 20,  registry: "both", status: "active",   nationalId: "GHA-736482910-3", address: "12 Nima Road, Accra",        nextOfKin: "Ama Osei · 0201 111 202",   created: "2026-09-18T09:00:00.000Z", updated: now() },
  { id: "cust0003", memberId: "M-003", name: "Afua Danso",     phone: "0555 777 0303", joined: "2024-04-12", savings: 200, shares: 1200,  customAmount: "",   status: "active",   nationalId: "GHA-482910376-8", address: "23 Kaneshie Lane, Accra",   nextOfKin: "Kofi Danso · 0555 111 203", created: "2026-09-30T09:00:00.000Z", updated: now() },
  { id: "cust0004", memberId: "M-004", name: "Kojo Antwi",     phone: "0277 888 0404", joined: "2023-09-01", savings: 0,   shares: 100,   customAmount: 10,  registry: "both", status: "active",   nationalId: "GHA-610293847-2", address: "8 Osu Badu Street, Accra",  nextOfKin: "Efua Antwi · 0277 111 204", created: "2026-10-12T09:00:00.000Z", updated: now() },
  { id: "cust0005", memberId: "M-005", name: "Akosua Bonsu",   phone: "0244 999 0505", joined: "2024-06-25", savings: 100, shares: 800,   customAmount: 100, status: "active",   nationalId: "GHA-357184920-6", address: "41 Madina Zone 1, Accra",   nextOfKin: "Yaw Bonsu · 0244 111 205",  created: "2026-08-22T09:00:00.000Z", updated: now() },
  { id: "cust0006", memberId: "M-006", name: "Kofi Dragbe",   phone: "0208 111 0606", joined: "2022-11-15", savings: 200, shares: 2500,  customAmount: "",   status: "active",   registry: "loan", nationalId: "GHA-904756213-9", address: "2 Spintex Road, Accra",     nextOfKin: "Adjoa Dragbe · 0208 111 206", created: "2026-07-14T09:00:00.000Z", updated: now() },
  { id: "cust0007", memberId: "M-007", name: "Esi Quartey",    phone: "0550 222 0707", joined: "2023-03-08", savings: 0,   shares: 150,   customAmount: "",   status: "inactive", nationalId: "GHA-128394057-4", address: "17 Labone Crescent, Accra", nextOfKin: "Nii Quartey · 0550 111 207", created: "2026-06-30T09:00:00.000Z", updated: now() },
  { id: "cust0008", memberId: "M-008", name: "Sena Adjei",     phone: "0244 333 0808", joined: "2021-10-19", savings: 0,   shares: 1100,  customAmount: "",   status: "active",   nationalId: "GHA-573029168-1", address: "30 Tetteh Quarshie, Accra", nextOfKin: "Kojo Adjei · 0244 111 208", created: "2026-10-01T09:00:00.000Z", updated: now() },
];

// Loan A — active, first installment already paid (schedule obligations tie out)
const loanA = {
  id: "loan0001", loanId: "L-2026-KR82M1", customerId: "cust0003", customer: "Afua Danso",
  amount: 5000, balance: 4709, rate: 13, term: 6, type: "flat_rate_monthly",
  purpose: "Stock for provisions shop", security: "Shop equipment",
  status: "active", disbursed: "2026-11-11T09:00:00.000Z", totalRepayable: 5650,
  feeType: "flat", feeValue: 50, feeCollected: true, feeCollectedDate: "2026-11-11",
  calcVersion: 4, rateBasis: "whole_term", created: "2026-11-05T09:00:00.000Z", updated: now(),
};
// Loan B — active, nothing paid yet
const loanB = {
  id: "loan0002", loanId: "L-2026-PQ41TZ", customerId: "cust0001", customer: "Adjoa Owusu",
  amount: 2500, balance: 2800, rate: 12, term: 6, type: "flat_rate_monthly",
  purpose: "School fees", security: "Salary advance guarantee",
  status: "active", disbursed: "2026-11-20T09:00:00.000Z", totalRepayable: 2800,
  feeType: "flat", feeValue: 50, feeCollected: true, feeCollectedDate: "2026-11-20",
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
// Loan Customers book — a SEPARATE register from `customers` (the savings
// book). Own IDs, own counter. Same-id twins of savings members who also
// borrow: one record per book, a record is never tagged "both".
const loan_customers = [
  { id: "cust0001", memberId: "M-001", name: "Adjoa Owusu",    phone: "0244 555 0101", joined: "2024-02-20", photo: "seed.svg", status: "active", nationalId: "GHA-291837461-5", address: "5 Ring Road East, Accra",   nextOfKin: "Kwesi Owusu · 0244 111 201", created: "2026-10-15T09:00:00.000Z", updated: now() },
  { id: "cust0002", memberId: "M-002", name: "Kwabena Osei",   phone: "0201 666 0202", joined: "2023-12-04", photo: "missing.svg", status: "active", nationalId: "GHA-736482910-3", address: "12 Nima Road, Accra",        nextOfKin: "Ama Osei · 0201 111 202",   created: "2026-09-18T09:00:00.000Z", updated: now() },
  { id: "cust0003", memberId: "M-003", name: "Afua Danso",     phone: "0555 777 0303", joined: "2024-04-12", photo: "seed.svg", status: "active", nationalId: "GHA-482910376-8", address: "23 Kaneshie Lane, Accra",   nextOfKin: "Kofi Danso · 0555 111 203", created: "2026-09-30T09:00:00.000Z", updated: now() },
  { id: "cust0005", memberId: "M-005", name: "Akosua Bonsu",   phone: "0244 999 0505", joined: "2024-06-25", photo: "seed.svg", status: "active", nationalId: "GHA-357184920-6", address: "41 Madina Zone 1, Accra",   nextOfKin: "Yaw Bonsu · 0244 111 205",  created: "2026-08-22T09:00:00.000Z", updated: now() },
  // Loan-ONLY member: exists in the loan book, has never held savings —
  // the fixture that proves savings pickers can't see this group.
  { id: "lcust0001", memberId: "L-001", name: "Selorm Agbeko",  phone: "0255 444 0909", joined: "2025-01-10", status: "active", nationalId: "GHA-661122334-7", address: "5 Ridge Close, Accra",      nextOfKin: "Ama Agbeko · 0255 111 909", created: "2026-11-02T09:00:00.000Z", updated: now() },
];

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
  { id: "inc0005", date: daysAgo(20), category: "Share Purchase",  description: "Transfer fees",                      amount: 75,   created: now(), updated: now() },
  // Processing fees collected on the two active seeded loans — must match the
  // feeCollected snapshots on loanA/loanB so P&L, cash and the books agree.
  { id: "inc0006", date: "2026-11-11", category: "Loan Processing Fee", description: "Processing fee – Afua Danso (L-2026-KR82M1)",  amount: 50, created: now(), updated: now() },
  { id: "inc0007", date: "2026-11-20", category: "Loan Processing Fee", description: "Processing fee – Adjoa Owusu (L-2026-PQ41TZ)", amount: 50, created: now(), updated: now() },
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
    id: "set0001", institutionName: "Kovon Enterprise", currency: "GHS",
    loansPrintName: "Kovon Micro-Credit Enterprise", savingsPrintName: "Kovon Susu Enterprise",
    loansPrintLogo: "data:image/png;base64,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", savingsPrintLogo: "data:image/png;base64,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",
    loanInterestRate: 18, sharePrice: 50000, phone: "030 255 0100",
    openingCapital: 0,
    processingFeeType: "flat", processingFeeValue: 0,
    tellerDailyLimit: 5000, tellerApprovalThreshold: 1000,
    email: "info@kovon.com", address: "1 Independence Ave, Accra",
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
  users, customers, loan_customers, loans, loan_schedules, loan_payments, guarantors,
  employees, income, expenses, savings_transactions, share_transactions,
  settings, audit_logs, cash_sessions: [], pending_approvals: [],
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
    // File downloads (PocketBase file API) — serves the seeded member photo
    // and 404s unknown names so the UI's image-fallback path is testable.
    let fm = req.method === "GET" && path.match(/^\/api\/files\/[^/]+\/[^/]+\/(.+)$/);
    if (fm) {
      if (fm[1] === "seed.svg") {
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><rect width="48" height="48" rx="24" fill="#178361"/><circle cx="24" cy="18" r="8" fill="#ffffff"/><path d="M8 44c0-9 7-14 16-14s16 5 16 14" fill="#ffffff"/></svg>';
        res.writeHead(200, { "Content-Type": "image/svg+xml", ...cors });
        return res.end(svg);
      }
      return send(404, { code: 404, message: "File not found.", data: {} });
    }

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
