/**
 * Schedule self-heal for existing loans.
 *
 * Earlier versions of approveLoan created schedule rows with a parallel
 * Promise.all that could partially fail — leaving an ACTIVE loan with holes
 * in its schedule (e.g. periods 1, 2, 5 present but 3 and 4 missing), plus
 * a loan record missing `disbursed` / `totalRepayable` and a balance that no
 * longer ties out with the schedule.
 *
 * `healLoanSchedule(loan)` runs cheaply on every schedule load:
 *  1. Backfills missing periods (NEVER deletes rows).
 *  2. Derives a missing disbursed date from the existing due-date cadence.
 *  3. Sets totalRepayable = Σ installments.
 *  4. Recomputes balance = totalRepayable − payments recorded (ledger/rows).
 *  5. Re-expresses pending row balances in the "obligation remaining" view
 *     so they tie out with the loan-level balance.
 *
 * Returns { items, patch, changed }:
 *  - `items`  – the full schedule (already repaired, safe to render)
 *  - `patch`  – loan fields the CALLER must persist via context updateLoan
 *               (so React state stays in sync with a single write)
 * Row-level writes are persisted here directly.
 */

import pb from "../services/pocketbase";
import { generateSchedule } from "./loanEngine";
import { logAction } from "./auditLog";

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

const isWeeklyType = (t) => String(t || "").includes("weekly");

/** firstDue − 1 period (used when the loan never stored a disbursement date). */
function deriveStartFromFirstDue(firstDueIso, weekly) {
  const d = new Date(firstDueIso);
  if (Number.isNaN(d.getTime())) return null;
  if (weekly) {
    d.setDate(d.getDate() - 7);
  } else {
    const day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() - 1);
    const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, lastDay));
  }
  d.setHours(0, 0, 0, 0);
  return d;
}

export async function healLoanSchedule(loan) {
  if (!loan?.id) return { items: [], patch: null, changed: false };

  const res = await pb.getLoanSchedule(loan.id);
  if (!res.success) return { items: [], patch: null, changed: false };

  const items = [...res.data].sort((a, b) => Number(a.period) - Number(b.period));
  const status = loan.status;

  // Pending/rejected loans have no schedule yet; closed loans only need display fields.
  if (status !== "active" && status !== "closed") return { items, patch: null, changed: false };

  const patch = {};
  const rowWrites = [];
  let rowsChanged = false;
  const backfilled = [];

  // ── 1. Work out the disbursement date (loan field → existing due-date cadence) ──
  const loanStart = loan.disbursed && !Number.isNaN(new Date(loan.disbursed).getTime())
    ? new Date(loan.disbursed)
    : null;
  const firstDue = items[0]?.dueDate && !Number.isNaN(new Date(items[0].dueDate).getTime())
    ? items[0].dueDate
    : null;
  const start = loanStart || (firstDue ? deriveStartFromFirstDue(firstDue, isWeeklyType(loan.type)) : null);

  // ── 2. Backfill missing periods (active loans only) ──
  const term = Math.max(items.length, Number(loan.term) || 0);
  if (status === "active" && start && Number(loan.amount) > 0 && term > 0) {
    const have = new Set(items.map((i) => Number(i.period)));
    const missing = [];
    for (let p = 1; p <= term; p++) if (!have.has(p)) missing.push(p);

    if (missing.length) {
      const { schedule: full, error } = generateSchedule({
        amount: loan.amount,
        rate: loan.rate,
        term,
        type: loan.type,
        disbursed: start.toISOString(),
        calcVersion: loan.calcVersion,   // legacy loans backfill with their own version
        rateBasis: loan.rateBasis,
      });
      const toCreate = error || !full.length
        ? [] // cannot safely rebuild this loan's rows — leave existing rows untouched
        : full
            .filter((s) => missing.includes(s.period))
            .map((s) => ({ ...s, loanId: loan.id, loanRef: loan.loanId }));

      for (const row of toCreate) {
        // Sequential create (with the retry/rollback built into createScheduleItems)
        const c = await pb.createScheduleItems([row]);
        if (c.success && c.data?.[0]) {
          items.push(c.data[0]);
          backfilled.push(row.period);
          rowsChanged = true;
        }
      }
      items.sort((a, b) => Number(a.period) - Number(b.period));
    }
  }

  // ── 3. Loan-level display/consistency fields ──
  if ((!loan.disbursed || Number.isNaN(new Date(loan.disbursed).getTime())) && start) {
    patch.disbursed = start.toISOString();
  }

  const total = round2(items.reduce((s, x) => s + Number(x.installment || 0), 0));
  if (total > 0 && round2(Number(loan.totalRepayable) || 0) !== total) {
    patch.totalRepayable = total;
  }

  // ── 4. Balance = total repayable − everything actually paid ──
  //      (trust whichever source recorded MORE: ledger or schedule rows)
  let balanceTarget = round2(Number(loan.balance) || 0);
  if (status === "active" && total > 0) {
    const led = await pb.getLoanPayments(loan.id);
    const ledgerSum = led.success
      ? round2(led.data.reduce((s, p) => s + Number(p.amount || 0), 0))
      : 0;
    const rowSum = round2(items.reduce((s, x) => s + Number(x.paidAmount || 0), 0));
    const paidSum = Math.max(ledgerSum, rowSum);
    balanceTarget = Math.max(0, round2(total - paidSum));
    if (Math.abs(balanceTarget - round2(Number(loan.balance) || 0)) > 0.01) {
      patch.balance = balanceTarget;
    }
  }

  // ── 5. Pending rows: balance = obligation remaining after that period ──
  //      Walk pending rows in order; the last pending row must land on 0.
  if (status === "active") {
    let obs = balanceTarget;
    for (const row of items) {
      if (row.status === "paid") continue;
      const rem = Math.max(0, round2(Number(row.installment || 0) - Number(row.paidAmount || 0)));
      obs = Math.max(0, round2(obs - rem));
      if (Math.abs(obs - round2(Number(row.balance) || 0)) > 0.01) {
        row.balance = obs;
        rowWrites.push(pb.updateScheduleItem(row.id, { balance: obs }));
        rowsChanged = true;
      }
    }
  }

  // ── Persist row writes (sequential — avoids partial-failure under rate limits) ──
  for (const w of rowWrites) await w;

  const changed = rowsChanged || Object.keys(patch).length > 0;
  if (rowsChanged) {
    await logAction("SCHEDULE_HEALED", "loans", loan.id, {
      loanId: loan.loanId,
      backfilledPeriods: backfilled.join(", ") || "none",
      totalRepayable: patch.totalRepayable ?? loan.totalRepayable,
      balance: patch.balance ?? loan.balance,
    });
  }

  return { items, patch, changed };
}
