/**
 * revenueAnalytics.js — company revenue reporting, client-side.
 *
 * Ported functionally from the reference implementation (analytics.py), adapted
 * to this app's PocketBase `income` collection as the authoritative ledger.
 *
 * Recognition rules (same principles as the reference):
 *  · Revenue = posted income EXCEPT member money: "Loan Repayment" (principal)
 *    and "Savings Deposit" (member deposits) are explicitly NOT income.
 *  · Negative entries are reversals — they subtract on their date.
 *  · All arithmetic is integer pesewas (no float drift).
 *  · Dates are calendar dates (YYYY-MM-DD); comparisons are date-only.
 *  · Source split: savings (admin cuts) · loans (interest & penalties) ·
 *    fees (application/membership/share/other).
 *
 * KPIs are always calendar-anchored (current month MTD, last month, YTD);
 * year/month filters apply to the report body.
 */
import { toPesewas, fromPesewas } from "./paymentRules.js";

/* ─── Category classification ─────────────────────────────────── */
export const EXCLUDED_CATEGORIES = ["Loan Repayment", "Savings Deposit"];

export const SOURCE_CATEGORIES = {
  savings: ["Savings Admin Cut"],
  loans: ["Loan Interest", "Fines & Penalties"],
  fees: ["Application Fees", "Membership Fees", "Share Purchase", "Other Income"],
};

export const SOURCE_OPTIONS = [
  { value: "all", label: "All income" },
  { value: "savings", label: "Savings admin cuts" },
  { value: "loans", label: "Loan interest & penalties" },
  { value: "fees", label: "Fees & other" },
];

/* ─── Date helpers (date-only strings, YYYY-MM-DD) ────────────── */
const pad = (n) => String(n).padStart(2, "0");

export function todayStr(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function monthStart(year, month /*1-12*/) {
  return `${year}-${pad(month)}-01`;
}
export function nextMonthStart(year, month) {
  return month === 12 ? `${year + 1}-01-01` : `${year}-${pad(month + 1)}-01`;
}
function daysInMonth(year, month /*1-12*/) {
  return new Date(year, month, 0).getDate();
}
/** Same month/day in another year, clamping Feb 29 → Feb 28 (reference rule). */
export function alignedCutoff(year, asOf) {
  const [, m, d] = asOf.split("-").map(Number);
  const day = Math.min(d, daysInMonth(year, m));
  return `${year}-${pad(m)}-${pad(day)}`;
}

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/* ─── Strict integer filter validation (reference: integer_arg) ── */
export function integerArg(value, name, minimum, maximum) {
  const s = String(value);
  if (!/^[0-9]+$/.test(s)) throw new Error(`Invalid ${name}.`);
  const n = Number(s);
  if (!(minimum <= n && n <= maximum)) {
    throw new Error(`${name} must be between ${minimum} and ${maximum}.`);
  }
  return n;
}

/* ─── Scope: source filter + as-of window ─────────────────────── */
export function revenueRows(income, source = "all") {
  // Normalise the recognition day FIRST: `date` when present, otherwise the
  // record's `created` (same rule as the Dashboard's recDay), truncated to a
  // YYYY-MM-DD day string. A row written without `date` — or with a full
  // timestamp — must land in the same month here as it does on the Dashboard,
  // instead of silently vanishing from this report or being cut off by the
  // as-of comparison.
  const rows = (income || []).map((r) => ({
    ...r,
    date: String(r?.date || r?.created || "").slice(0, 10),
  }));
  if (source === "all") {
    return rows.filter((r) => !EXCLUDED_CATEGORIES.includes(r?.category));
  }
  const cats = SOURCE_CATEGORIES[source] || [];
  return rows.filter((r) => cats.includes(r?.category));
}

/** Sum rows in [start, end) bounded by asOf (inclusive), in integer pesewas. */
function sumWindow(rows, start, end, asOf) {
  let cents = 0;
  let entries = 0;
  for (const r of rows) {
    const d = r?.date;
    if (!d || d < start || d >= end || d > asOf) continue;
    cents += toPesewas(r.amount);
    entries += 1;
  }
  return { amountP: cents, amount: fromPesewas(cents), entries };
}

/** Month-to-date window for the month containing `asOf`. */
function currentMonthWindow(asOf) {
  const [y, m] = asOf.split("-").map(Number);
  return { y, m, start: monthStart(y, m), end: nextMonthStart(y, m) };
}

/* ─── Change / delta (reference: change()) ────────────────────── */
export function change(currentP, previousP) {
  const deltaP = currentP - previousP;
  return {
    deltaP,
    delta: fromPesewas(deltaP),
    percent: previousP ? Math.round((deltaP * 10000) / previousP) / 100 : null,
  };
}

/* ─── KPIs — always calendar-anchored ─────────────────────────── */
export function kpis(income, asOf = todayStr(), source = "all") {
  const rows = revenueRows(income, source);
  const { y, m, start, end } = currentMonthWindow(asOf);

  const current = sumWindow(rows, start, end, asOf);

  const prevM = m === 1 ? 12 : m - 1;
  const prevY = m === 1 ? y - 1 : y;
  const last = sumWindow(rows, monthStart(prevY, prevM), nextMonthStart(prevY, prevM), asOf);

  const ytd = sumWindow(rows, monthStart(y, 1), monthStart(y + 1, 1), asOf);

  return {
    current_month: {
      ...current,
      period: `${y}-${pad(m)}`,
      label: `${MONTHS_LONG[m - 1]} ${y}`,
    },
    last_month: {
      ...last,
      period: `${prevY}-${pad(prevM)}`,
      label: `${MONTHS_LONG[prevM - 1]} ${prevY}`,
    },
    current_ytd: { ...ytd, year: y },
    month_comparison: change(current.amountP, last.amountP),
  };
}

/* ─── Monthly series — always all 12 months ───────────────────── */
export function monthlySeries(income, year, asOf = todayStr(), source = "all") {
  const rows = revenueRows(income, source);
  return Array.from({ length: 12 }, (_, i) => {
    const m = i + 1;
    const w = sumWindow(rows, monthStart(year, m), nextMonthStart(year, m), asOf);
    return {
      month: m,
      label: MONTHS_SHORT[i],
      labelLong: MONTHS_LONG[i],
      period: `${year}-${pad(m)}`,
      amountP: w.amountP,
      amount: w.amount,
      entries: w.entries,
      isFuture: monthStart(year, m) > asOf,
    };
  });
}

/* ─── Historical years — from earliest revenue year ───────────── */
export function historicalYears(income, asOf = todayStr(), source = "all") {
  const rows = revenueRows(income, source);
  const currentYear = Number(asOf.slice(0, 4));
  let earliest = currentYear;
  for (const r of rows) {
    if (r?.date && r.date <= asOf) {
      const y = Number(r.date.slice(0, 4));
      if (y && y < earliest) earliest = y;
    }
  }
  // At least five recent choices, even for a brand-new installation
  const first = Math.max(1, Math.min(earliest, currentYear - 4));
  const out = [];
  for (let y = currentYear; y >= first; y--) {
    const w = sumWindow(rows, monthStart(y, 1), monthStart(y + 1, 1), asOf);
    out.push({
      year: y,
      amountP: w.amountP,
      amount: w.amount,
      entries: w.entries,
      isYtd: y === currentYear,
    });
  }
  return out;
}

/* ─── Full report (reference: revenue_report) ─────────────────── */
export const PAGE_SIZE = 25;

export function revenueReport(income, filters = {}, asOf = todayStr()) {
  const currentYear = Number(asOf.slice(0, 4));
  const year = integerArg(filters.year ?? currentYear, "year", 1, Math.min(currentYear, 9998));
  const compareYear = integerArg(
    filters.compareYear ?? Math.max(1, year - 1),
    "compare_year",
    1,
    Math.min(currentYear, 9998)
  );
  const month = integerArg(
    filters.month ?? (year === currentYear ? Number(asOf.slice(5, 7)) : 1),
    "month",
    1,
    12
  );
  const page = integerArg(filters.page ?? 1, "page", 1, 1000000);
  const mode = filters.comparison ?? "full_year";
  if (!["full_year", "ytd"].includes(mode)) {
    throw new Error("comparison must be full_year or ytd.");
  }
  const source = filters.source ?? "all";
  if (!Object.prototype.hasOwnProperty.call({ all: 1, savings: 1, loans: 1, fees: 1 }, source)) {
    throw new Error("Choose all, savings, loans or fees income.");
  }

  const rows = revenueRows(income, source);

  const selected = sumWindow(rows, monthStart(year, 1), monthStart(year + 1, 1), asOf);
  const compare = sumWindow(rows, monthStart(compareYear, 1), monthStart(compareYear + 1, 1), asOf);

  // Comparison basis: full years (each bounded by asOf) or equivalent YTD
  // (both years measured through the same month/day — Feb 29 clamped).
  const cutoff = mode === "ytd" ? alignedCutoff(year, asOf) : asOf;
  const compareCutoff = mode === "ytd" ? alignedCutoff(compareYear, asOf) : asOf;
  const comparisonSelected = sumWindow(
    rows,
    monthStart(year, 1),
    monthStart(year + 1, 1),
    cutoff < asOf ? cutoff : asOf
  );
  const comparisonPrevious = sumWindow(
    rows,
    monthStart(compareYear, 1),
    monthStart(compareYear + 1, 1),
    compareCutoff < asOf ? compareCutoff : asOf
  );

  const selectedMonth = sumWindow(rows, monthStart(year, month), nextMonthStart(year, month), asOf);
  const comparisonMonth = sumWindow(
    rows,
    monthStart(compareYear, month),
    nextMonthStart(compareYear, month),
    asOf
  );

  // Paginated ledger for the selected month, newest first
  const monthRows = rows
    .filter((r) => r?.date && r.date >= monthStart(year, month) && r.date < nextMonthStart(year, month) && r.date <= asOf)
    .sort(
      (a, b) =>
        String(b.date).localeCompare(String(a.date)) ||
        String(b.created || "").localeCompare(String(a.created || "")) ||
        String(b.id || "").localeCompare(String(a.id || ""))
    );
  const totalEntries = monthRows.length;
  const pages = Math.max(1, Math.ceil(totalEntries / PAGE_SIZE));
  const safePage = Math.min(page, pages);
  const entries = monthRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  // Category breakdown for the selected year (better-analysis addition)
  const yearRows = rows.filter(
    (r) => r?.date && r.date >= monthStart(year, 1) && r.date < monthStart(year + 1, 1) && r.date <= asOf
  );
  const byCategory = new Map();
  for (const r of yearRows) {
    const key = r.category || "Other";
    const cur = byCategory.get(key) || { amountP: 0, entries: 0 };
    cur.amountP += toPesewas(r.amount);
    cur.entries += 1;
    byCategory.set(key, cur);
  }
  const categories = [...byCategory.entries()]
    .map(([name, v]) => ({ name, amountP: v.amountP, amount: fromPesewas(v.amountP), entries: v.entries }))
    .sort((a, b) => b.amountP - a.amountP);

  return {
    source,
    asOf,
    currency: "GHS",
    financialYear: "January–December",
    kpis: kpis(income, asOf, source),
    availableYears: historicalYears(income, asOf, source).map((y) => y.year),
    selected: { ...selected, year, isYtd: year === currentYear },
    compare: { ...compare, year: compareYear, isYtd: compareYear === currentYear },
    comparison: {
      mode,
      selected: comparisonSelected,
      previous: comparisonPrevious,
      cutoff: mode === "ytd" ? (cutoff < asOf ? cutoff : asOf) : null,
      compareCutoff: mode === "ytd" ? (compareCutoff < asOf ? compareCutoff : asOf) : null,
      ...change(comparisonSelected.amountP, comparisonPrevious.amountP),
    },
    monthly: monthlySeries(income, year, asOf, source),
    compareMonthly: monthlySeries(income, compareYear, asOf, source),
    historicalYears: historicalYears(income, asOf, source),
    month: {
      ...selectedMonth,
      number: month,
      label: MONTHS_LONG[month - 1],
      year,
      compareAmountP: comparisonMonth.amountP,
      compareAmount: comparisonMonth.amount,
      ...change(selectedMonth.amountP, comparisonMonth.amountP),
    },
    categories,
    entries,
    pagination: {
      page: safePage,
      pageSize: PAGE_SIZE,
      total: totalEntries,
      pages,
    },
  };
}
