/**
 * Strict installment collection rules (v4 policy) + integer pesewa math.
 *
 * The unit of collection is ONE complete scheduled installment:
 *  - only the next unpaid row (by period) may be paid;
 *  - the amount must equal that row's remaining obligation EXACTLY
 *    (remaining principal + remaining scheduled interest) — no part-payments,
 *    no skipped rows, no over- or under-payment;
 *  - paying unlocks the next row, so several installments can be collected
 *    in sequence on the same day.
 *
 * All comparisons happen in INTEGER pesewas (100 = GHS 1.00) so a float
 * can never round a payment a pesewa off.
 */

/** GHS amount → integer pesewas. */
export const toPesewas = (amount) => Math.round((Number(amount) || 0) * 100);

/** Integer pesewas → GHS amount (2-dp float, boundary conversion only). */
export const fromPesewas = (pesewas) => Math.round(Number(pesewas) || 0) / 100;

/** Rows in period order. */
export const sortByPeriod = (items) =>
  [...(items || [])].sort((a, b) => Number(a.period) - Number(b.period));

/** The one and only payable row: the first row that is not fully paid. */
export function nextPayableRow(items) {
  return sortByPeriod(items).find((r) => r.status !== "paid") || null;
}

/** Exact amount still due on a row, in integer pesewas. */
export function amountDuePesewas(row) {
  const inst = toPesewas(row?.installment);
  const paid = toPesewas(row?.paidAmount || 0);
  return Math.max(0, inst - paid);
}

/**
 * Validate a payment against the strict rules.
 * @returns {{ok: true, row: object, duePesewas: number} |
 *           {ok: false, error: string, duePesewas?: number}}
 */
export function validateInstallmentPayment(items, scheduleItemId, amount) {
  const sorted = sortByPeriod(items);
  const row = sorted.find((r) => r.id === scheduleItemId);
  if (!row) return { ok: false, error: "Period not found" };
  if (row.status === "paid") return { ok: false, error: "Period already paid" };

  const next = sorted.find((r) => r.status !== "paid");
  if (next && next.id !== row.id) {
    return {
      ok: false,
      error: `Only the next unpaid installment can be paid (period ${next.period} of ${sorted.length}).`,
      duePesewas: amountDuePesewas(next),
    };
  }

  const due = amountDuePesewas(row);
  const paid = toPesewas(amount);
  if (paid !== due) {
    return {
      ok: false,
      error: `Amount must be exactly GHS ${(due / 100).toFixed(2)} — the scheduled principal plus interest for this installment.`,
      duePesewas: due,
    };
  }
  return { ok: true, row, duePesewas: due, index: sorted.indexOf(row), sorted };
}

/**
 * Allocation of a completed installment: its OWN remaining principal and
 * remaining interest — single-row, no cross-row waterfall.
 * Legacy part-paid rows split their remainder in the row's own ratio.
 * @returns {{principal: number, interest: number}} GHS amounts
 */
export function allocationFor(row, duePesewas) {
  const instP = toPesewas(row?.installment);
  const due = Number(duePesewas) || 0;
  if (instP <= 0) return { principal: 0, interest: 0 };

  // Principal share of the amount being collected, remainder to interest → ties exactly
  const principalP = Math.round((due * toPesewas(row?.principal)) / instP);
  const interestP = due - principalP;
  return { principal: fromPesewas(principalP), interest: fromPesewas(interestP) };
}
