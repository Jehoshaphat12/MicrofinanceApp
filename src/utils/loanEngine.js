/**
 * Loan Calculation Engine — v4 policy (adopted from the Susu Savings Manager spec)
 *
 * calcVersion 4 (all NEW loans):
 *  - Money is computed in INTEGER PESewas; new-loan cash components are whole
 *    Ghana cedis (principal, total interest and every row).
 *  - Flat (default): total interest is contracted up front —
 *        whole term : principal × rate  (rounded half-up to a whole cedi)
 *        per month  : principal × rate × 12/365 × term_days
 *        per week   : principal × rate × term_days/7
 *        per year   : principal × rate × term_days/365
 *    EXCEPT frequency-matched quotes (monthly loan × per month, weekly loan ×
 *    per week): those use the EXACT period count — principal × rate × term,
 *    the schedule's own row count — so the same terms quote identically on
 *    weekly and monthly (2,000 / 4 periods / 10% → 2,800 either way) and a
 *    whole-period quote never drifts with the calendar. Mismatched combos
 *    (e.g. a monthly loan quoted per week) keep the day-count form above.
 *    Then principal and interest are split INDEPENDENTLY into equal whole-cedi
 *    shares; the final row receives the exact remaining principal/interest so
 *    the schedule always ties to the quoted totals.
 *  - Reducing balance: equal-payment solver over the actual day intervals
 *    (factor per rate basis), floored to whole cedis, final row reconciles.
 *  - Terms that would create zero/negative-principal rows are REJECTED with an
 *    explanatory error instead of producing nonsense.
 *
 * Legacy (no calcVersion): pesewa-precision schedules exactly as previously
 * produced — existing loans are never recalculated or rewritten; their stored
 * rows remain the contract and the engine only backfills missing periods.
 *
 * Due dates: date-only, one period after disbursement for period 1, monthly
 * steps clamp to end of month (31 Jan → 28 Feb → 31 Mar).
 */

export const LOAN_TYPES = [
  { value: "flat_rate_monthly", label: "Flat Rate – Monthly" },
  { value: "flat_rate_weekly",  label: "Flat Rate – Weekly"  },
  { value: "reducing_monthly",  label: "Reducing Balance – Monthly" },
  { value: "reducing_weekly",   label: "Reducing Balance – Weekly"  },
];

export const RATE_BASES = [
  { value: "whole_term", label: "Whole loan term" },
  { value: "per_week",   label: "Per week" },
  { value: "per_month",  label: "Per month" },
  { value: "per_year",   label: "Per year" },
];

// ── Integer pesewa helpers ─────────────────────────────────────────────────────
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const toP = (x) => Math.round((Number(x) || 0) * 100);          // GHS → pesewas
const fromP = (p) => Math.round(Number(p) || 0) / 100;          // pesewas → GHS
/** Half-up rounding of a pesewa value to the nearest whole cedi (100 pesewas). */
const halfUpCedi = (pesewas) => Math.round(pesewas / 100) * 100;

/** Parse any date-ish input safely → Date | null. */
function parseDate(v) {
  if (!v) return null;
  const d = v instanceof Date ? new Date(v.getTime()) : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Add n periods; monthly clamps to end of month; normalised to local midnight. */
function addPeriods(date, n, weekly) {
  const d = new Date(date.getTime());
  if (weekly) {
    d.setDate(d.getDate() + 7 * n);
  } else {
    const day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + n);
    const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, lastDay));
  }
  d.setHours(0, 0, 0, 0);
  return d;
}

const DAY_MS = 86400000;

/**
 * Generate a full repayment schedule.
 * @param {object} loan - { amount, rate, term, type, disbursed, calcVersion?, rateBasis? }
 * @returns {{schedule: Array, totalInterest: number, totalRepayable: number,
 *            installment: number, error?: string}}
 */
export function generateSchedule(loan) {
  const version = Number(loan?.calcVersion) || 0;
  if (version >= 4) return generateV4(loan);
  return generateLegacy(loan);
}

// ══════════════════════════════════════════════════════════════════════════════
// VERSION 4 — whole-cedi contract schedule (current policy for new loans)
// ══════════════════════════════════════════════════════════════════════════════
function generateV4(loan) {
  const amountGHS = Number(loan?.amount);
  const rate = Number(loan?.rate);
  const term = Math.max(0, Math.floor(Number(loan?.term)));
  const type = String(loan?.type || "");
  const rateBasis = loan?.rateBasis || "whole_term";
  const isWeekly = type.includes("weekly");
  const isReducing = type.includes("reducing");
  const fail = (error) => ({ schedule: [], totalInterest: 0, totalRepayable: 0, installment: 0, error });

  if (!(amountGHS > 0)) return fail("Enter a loan amount greater than zero.");
  if (!(term > 0)) return fail("Enter the number of installments (at least 1).");
  if (!Number.isFinite(rate) || rate < 0) return fail("Enter a valid interest rate.");
  if (rate > 100) return fail("Interest rate must be between 0 and 100.");

  const principalP = toP(amountGHS);
  // New-loan cash components are whole Ghana cedis
  if (principalP % 100 !== 0) return fail("Principal must be a whole cedi amount (e.g. 5000, not 5000.50).");

  const startDate = parseDate(loan?.disbursed) || new Date();
  const dates = [];
  for (let i = 1; i <= term; i++) dates.push(addPeriods(startDate, i, isWeekly));
  const termDays = Math.max(1, Math.round((dates[term - 1].getTime() - startDate.getTime()) / DAY_MS));

  const r = rate / 100;
  const rows = [];

  if (!isReducing) {
    // ── Flat: contract the total interest up front ──
    let totalIntP;
    if (rateBasis === "per_week") {
      // Frequency-matched flat quotes use the EXACT period count (P·r·term — the
      // same `term` rows the schedule generates): identical terms quote the same
      // total on weekly and monthly (2,000 / 4 periods / 10% → 2,800 either way).
      // A monthly loan quoted per week keeps the day-count form.
      totalIntP = type === "flat_rate_weekly"
        ? halfUpCedi(principalP * r * Math.max(1, Number(term) || 1))
        : halfUpCedi(principalP * r * (termDays / 7));   // rate % per week × exact weeks
    } else if (rateBasis === "per_month") {
      totalIntP = type === "flat_rate_monthly"
        ? halfUpCedi(principalP * r * Math.max(1, Number(term) || 1))
        : halfUpCedi(principalP * r * (12 / 365) * termDays);
    } else if (rateBasis === "per_year") {
      totalIntP = halfUpCedi(principalP * r * (termDays / 365));
    } else {
      totalIntP = halfUpCedi(principalP * r); // whole term
    }

    // Principal and interest split INDEPENDENTLY into equal whole-cedi shares;
    // the final row receives the exact remaining amounts.
    const pShare = Math.floor(principalP / term / 100) * 100;
    const iShare = Math.floor(totalIntP / term / 100) * 100;

    if (pShare < 100) {
      return fail(
        `Principal too small: each of the ${term} installments must carry at least GHS 1 of principal — enter at least GHS ${term}.`
      );
    }

    let balP = principalP;
    let intLeftP = totalIntP;
    for (let i = 1; i <= term; i++) {
      let p, it;
      if (i === term) {
        p = balP;
        it = intLeftP;
      } else {
        p = pShare;
        it = iShare;
      }
      balP -= p;
      intLeftP -= it;
      if (i === term) balP = 0;
      rows.push({
        period: i,
        dueDate: dates[i - 1].toISOString(),
        principal: fromP(p),
        interest: fromP(it),
        installment: fromP(p + it),
        balance: 0, // filled by the app layer (obligation view)
        status: "pending",
        paidAmount: 0,
        paidDate: null,
      });
    }
    const totalInterest = fromP(totalIntP);
    return {
      schedule: rows,
      totalInterest,
      totalRepayable: fromP(principalP + totalIntP),
      installment: rows[0].installment,
    };
  }

  // ── Reducing balance: equal-payment solver over actual day intervals ──
  const factor =
    rateBasis === "whole_term" ? (termDays > 0 ? r / termDays : 0) :
    rateBasis === "per_week"   ? r / 7 :
    rateBasis === "per_month"  ? r * (12 / 365) :
                                 r / 365; // per_year

  // Present value of one whole-cedi payment per interval:
  // cumulative growth prices the payment, per-interval growth prices each row's interest.
  let cumulative = 1;
  let pv = 0;
  const intervalGrowth = [];
  let prevTime = startDate.getTime();
  for (let i = 0; i < term; i++) {
    const days = Math.max(1, Math.round((dates[i].getTime() - prevTime) / DAY_MS));
    prevTime = dates[i].getTime();
    const g = 1 + factor * days;
    intervalGrowth.push(g);
    cumulative *= g;
    pv += 1 / cumulative;
  }
  const exactP = principalP / pv;
  // Floor to whole cedis — a floored payment never over-amortizes, so the
  // final row always has principal left to reconcile.
  const paymentP = Math.floor(exactP / 100) * 100;
  if (paymentP < 100) return fail("The installment would be below GHS 1 — reduce the term or check the rate.");

  let balP = principalP;
  for (let i = 0; i < term; i++) {
    const periodInterestP = halfUpCedi(balP * (intervalGrowth[i] - 1));
    if (i < term - 1) {
      const principalPart = paymentP - periodInterestP;
      if (principalPart <= 0) {
        return fail(
          "This rate/term combination would leave zero principal in an installment — reduce the rate or the number of installments."
        );
      }
      balP -= principalPart;
      if (balP < 0) return fail("Unable to amortize this rate/term combination — adjust the terms.");
      rows.push({
        period: i + 1,
        dueDate: dates[i].toISOString(),
        principal: fromP(principalPart),
        interest: fromP(periodInterestP),
        installment: fromP(paymentP),
        balance: 0,
        status: "pending",
        paidAmount: 0,
        paidDate: null,
      });
    } else {
      // Final row: exact remaining principal + interest on it, reconciled
      const p = Math.max(0, balP);
      const it = halfUpCedi(p * (intervalGrowth[i] - 1));
      rows.push({
        period: i + 1,
        dueDate: dates[i].toISOString(),
        principal: fromP(p),
        interest: fromP(it),
        installment: fromP(p + it),
        balance: 0,
        status: "pending",
        paidAmount: 0,
        paidDate: null,
      });
      balP = 0;
    }
  }

  const totalRepayableP = rows.reduce((s, x) => s + toP(x.installment), 0);
  return {
    schedule: rows,
    totalInterest: fromP(totalRepayableP - principalP),
    totalRepayable: fromP(totalRepayableP),
    installment: rows[0].installment,
  };
}

// ══════════════════════════════════════════════════════════════════════════════
// LEGACY — pesewa-precision schedules (loans booked before calcVersion 4)
// Never rewritten: used only to backfill or preview pre-v4 loans.
// ══════════════════════════════════════════════════════════════════════════════
function generateLegacy(loan) {
  const amount = Number(loan?.amount);
  const rate = Number(loan?.rate);
  const term = Math.max(0, Math.floor(Number(loan?.term)));
  const type = String(loan?.type || "");
  const isWeekly = type.includes("weekly");
  const isReducing = type.includes("reducing");

  if (!(amount > 0) || !(term > 0)) {
    return { schedule: [], totalInterest: 0, totalRepayable: 0, installment: 0 };
  }

  const periodsPerYear = isWeekly ? 52 : 12;
  const annualRate = (Number.isFinite(rate) ? rate : 0) / 100;
  const periodRate = annualRate / periodsPerYear;
  const startDate = parseDate(loan?.disbursed) || new Date();

  const schedule = [];
  let totalInterest = 0;

  if (isReducing) {
    let installment;
    if (periodRate === 0) {
      installment = amount / term;
    } else {
      const growth = Math.pow(1 + periodRate, term);
      installment = (amount * periodRate * growth) / (growth - 1);
    }
    installment = round2(installment);

    let balance = amount;
    for (let i = 1; i <= term; i++) {
      let interest = round2(balance * periodRate);
      let principalPart = round2(installment - interest);
      let inst = installment;

      if (i === term) {
        principalPart = round2(balance);
        if (principalPart > installment) {
          interest = round2(balance * periodRate);
          inst = round2(principalPart + interest);
        } else {
          interest = Math.max(0, round2(installment - principalPart));
          inst = installment;
        }
      } else if (principalPart > balance) {
        principalPart = round2(balance);
        inst = round2(principalPart + interest);
      }
      balance = round2(balance - principalPart);
      if (i === term) balance = 0;

      totalInterest = round2(totalInterest + interest);
      schedule.push({
        period: i,
        dueDate: addPeriods(startDate, i, isWeekly).toISOString(),
        principal: principalPart,
        interest,
        installment: inst,
        balance: Math.max(0, balance),
        status: "pending",
        paidAmount: 0,
        paidDate: null,
      });
    }
    return {
      schedule,
      totalInterest,
      totalRepayable: round2(amount + totalInterest),
      installment: schedule[0]?.installment ?? installment,
    };
  }

  const totalInt = round2(amount * annualRate * (term / periodsPerYear));
  const interestPerPeriod = round2(totalInt / term);
  const principalPerPeriod = round2(amount / term);
  let balance = amount;
  let interestLeft = totalInt;

  for (let i = 1; i <= term; i++) {
    let principalPart = principalPerPeriod;
    let interest = interestPerPeriod;
    if (i === term) {
      principalPart = round2(balance);
      interest = round2(interestLeft);
    }
    balance = round2(balance - principalPart);
    interestLeft = round2(interestLeft - interest);
    if (i === term) balance = 0;

    totalInterest = round2(totalInterest + interest);
    schedule.push({
      period: i,
      dueDate: addPeriods(startDate, i, isWeekly).toISOString(),
      principal: principalPart,
      interest,
      installment: round2(principalPart + interest),
      balance: Math.max(0, balance),
      status: "pending",
      paidAmount: 0,
      paidDate: null,
    });
  }
  return {
    schedule,
    totalInterest,
    totalRepayable: round2(amount + totalInterest),
    installment: schedule[0].installment,
  };
}

/** Quick preview: installment amount (first row) without a full schedule call site. */
export function calcInstallment(amount, rate, term, type, opts = {}) {
  if (!amount || rate === null || rate === undefined || rate === "" || !term || !type) return null;
  const r = generateSchedule({
    amount, rate, term, type,
    calcVersion: opts.calcVersion,
    rateBasis: opts.rateBasis,
    disbursed: opts.disbursed || new Date().toISOString(),
  });
  return r.schedule.length ? r.installment : null;
}
