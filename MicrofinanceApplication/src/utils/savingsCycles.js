// Shared savings-cycle maths — the ONE place money is derived, so validation,
// on-screen balances, statements and printouts can never disagree.
export const CYCLE_SIZE = 31;

/** Where a member's current cycle stands + the balance every screen shows. */
export function getCycleState(txList) {
  const sorted = [...txList].sort(
    (a, b) => (a.date || "").localeCompare(b.date || "") || (a.created || "").localeCompare(b.created || "")
  );
  let slots = 0;
  let firstDep = null;
  let txBalance = 0; // deposits in, withdrawals out; the 31st deposit never credits the member
  for (const tx of sorted) {
    if (tx.type === "deposit") {
      const isCutSlot = slots % CYCLE_SIZE === CYCLE_SIZE - 1;
      if (slots % CYCLE_SIZE === 0) firstDep = Number(tx.amount) || 0;
      if (!isCutSlot) txBalance += Number(tx.amount) || 0;
      slots++;
    } else {
      txBalance -= Number(tx.amount) || 0;
      if (tx.balanceAfter != null && Number(tx.balanceAfter) <= 0) {
        slots = 0; // full withdrawal → cycle restarts
        firstDep = null;
      }
    }
  }
  const slotsInCycle = slots % CYCLE_SIZE;
  return { slotsInCycle, inCycle: slotsInCycle > 0, firstDep, txBalance };
}

/**
 * Annotate transactions with a running balance computed from the transactions
 * themselves (same rules as getCycleState) — used by tables and printouts so
 * they never show a stale raw balanceAfter field.
 */
export function withRunningBalance(txList) {
  const sorted = [...txList].sort(
    (a, b) => (a.date || "").localeCompare(b.date || "") || (a.created || "").localeCompare(b.created || "")
  );
  let slots = 0;
  let bal = 0;
  return sorted.map((tx) => {
    if (tx.type === "deposit") {
      const isCutSlot = slots % CYCLE_SIZE === CYCLE_SIZE - 1;
      if (!isCutSlot) bal += Number(tx.amount) || 0;
      slots++;
      return { ...tx, balanceAfter: bal };
    }
    bal -= Number(tx.amount) || 0;
    if (tx.balanceAfter != null && Number(tx.balanceAfter) <= 0) slots = 0;
    return { ...tx, balanceAfter: bal };
  });
}
