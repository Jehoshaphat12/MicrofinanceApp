// Shared savings-cycle maths — the ONE place money is derived, so validation,
// on-screen balances, statements and printouts can never disagree.
export const CYCLE_SIZE = 31;

/** Where a member's current cycle stands + the balance every screen shows. */
export function getCycleState(txList) {
  const sorted = [...txList].sort(
    (a, b) => (a.date || "").localeCompare(b.date || "") || (a.created || "").localeCompare(b.created || "")
  );
  // Slots are counted PER cycle — each cycle books its own 31st-deposit cut
  // (same engine as withRunningBalance, so screens can never disagree).
  // Legacy txs (no cycleId) share bucket 0 = the pre-cycles sequential account.
  const slotsByCycle = new Map();
  let txBalance = 0; // deposits in, withdrawals out; a cycle's 31st deposit never credits the member
  let firstDep = null;
  let lastCid = 0;
  for (const tx of sorted) {
    if (tx.type === "deposit") {
      const cid = cycleIdOf(tx);
      lastCid = cid;
      const slots = slotsByCycle.get(cid) || 0;
      const isCutSlot = slots % CYCLE_SIZE === CYCLE_SIZE - 1;
      if (slots % CYCLE_SIZE === 0) firstDep = Number(tx.amount) || 0;
      if (!isCutSlot) txBalance += Number(tx.amount) || 0;
      slotsByCycle.set(cid, slots + 1);
    } else if (tx.type === "opening") {
      // Carried-in balance from before the app existed: credits the member's
      // balance but occupies NO cycle slot and is never a cash flow.
      txBalance += Number(tx.amount) || 0;
    } else {
      // A full withdrawal empties the balance but does NOT restart the cycle —
      // slots keep counting so the next deposit continues at the next slot.
      txBalance -= Number(tx.amount) || 0;
    }
  }
  const slotsInCycle = (slotsByCycle.get(lastCid) || 0) % CYCLE_SIZE;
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
  // Slots are counted PER cycle — each open cycle books its own 31st-deposit
  // cut. Legacy txs (no cycleId) share bucket 0 = today's sequential engine.
  const slotsByCycle = new Map();
  let bal = 0;
  return sorted.map((tx) => {
    if (tx.type === "deposit") {
      const cid = cycleIdOf(tx);
      const slots = slotsByCycle.get(cid) || 0;
      const isCutSlot = slots % CYCLE_SIZE === CYCLE_SIZE - 1;
      if (!isCutSlot) bal += Number(tx.amount) || 0;
      slotsByCycle.set(cid, slots + 1);
      return { ...tx, balanceAfter: bal };
    }
    if (tx.type === "opening") {
      bal += Number(tx.amount) || 0;
      return { ...tx, balanceAfter: bal };
    }
    bal -= Number(tx.amount) || 0;
    return { ...tx, balanceAfter: bal };
  });
}

/* ─── Concurrent cycles (up to 3 open, one slot amount each) ─── */

/** cycleId on a tx — absent/0 = the legacy sequential account. */
export const cycleIdOf = (tx) => (Number(tx?.cycleId) > 0 ? Number(tx.cycleId) : 0);

/** Explicit cycles stored on the customer record (`customers.cycles`). */
export function normalizeCycles(customer) {
  const arr = Array.isArray(customer?.cycles) ? customer.cycles : [];
  return arr
    .map((c) => ({
      no: Number(c?.no) || 0,
      amount: Number(c?.amount) || 0,
      status: c?.status === "completed" ? "completed" : "open",
      openedAt: c?.openedAt || null,
    }))
    .filter((c) => c.no > 0)
    .sort((a, b) => a.no - b.no)
    // Defensive de-dupe: two writes used to be able to record the same cycle
    // number twice, which rendered "two cycle 2" chips. Keep the first.
    .filter((c, i, list) => i === 0 || list[i - 1].no !== c.no);
}

/**
 * Cycles that can still take a deposit — drives the deposit picker, the
 * withdrawal reservation and the 3-open-cycle cap. Members with no open
 * cycle get [] here: their next deposit opens the next cycle itself
 * (see recordSavingsDeposit) — pre-cycles history never fakes a cycle.
 */
export function openCyclesFor(customer, txList) {
  const deps = (txList || []).filter((t) => t?.type === "deposit");
  const out = [];

  const explicit = normalizeCycles(customer);
  if (explicit.length) {
    const counts = {};
    for (const tx of deps) {
      const cid = cycleIdOf(tx);
      counts[cid] = (counts[cid] || 0) + 1;
    }
    for (const cy of explicit) {
      const count = counts[cy.no] || 0;
      if (cy.status !== "completed" && count < CYCLE_SIZE) {
        out.push({ no: cy.no, labelNo: cy.no, amount: cy.amount, count, legacy: false });
      }
    }
  }
  return out;
}

/**
 * Which cycle a deposit belongs to: an explicit pick always wins (unless that
 * cycle filled up mid auto-split — then fall back), otherwise hybrid routing —
 * the open cycle whose slot amount matches the typed amount, else the first
 * open cycle. `null` = no open cycle; the caller opens the next one with
 * this deposit (legacy history never absorbs new money).
 */
export function routeCycle(customer, txList, amount, explicitNo) {
  if (explicitNo != null) return Number(explicitNo);
  const open = openCyclesFor(customer, txList);
  if (!open.length) return null;
  const amt = Number(amount) || 0;
  if (amt > 0) {
    const match = open.find((cy) => Math.abs(cy.amount - amt) < 0.005);
    if (match) return match.no;
  }
  return open[0].no;
}

/**
 * Number for the next cycle. Considers BOTH the explicit cycles on the
 * customer record AND any cycle number already tagged on transactions — so a
 * number can never be handed out twice (that's how a second "cycle 2" used to
 * appear next to an active cycle 2). Pre-cycles history (untagged txs) never
 * consumes numbers: it carries in as balance, so a member's first real cycle
 * is always Cycle 1.
 */
export function nextCycleNo(customer, txList = []) {
  const explicitMax = normalizeCycles(customer).reduce((m, c) => Math.max(m, c.no), 0);
  const taggedMax = (txList || []).reduce((m, t) => Math.max(m, cycleIdOf(t)), 0);
  return Math.max(explicitMax, taggedMax) + 1;
}

/** Total carried-in (opening) balance across a transaction list. */
export const openingBalanceOf = (txs) =>
  (txs || [])
    .filter((t) => t.type === "opening")
    .reduce((s, t) => s + Number(t.amount || 0), 0);

/**
 * Withdrawals recorded before cycle tagging (cycleId = 0) on members who
 * already have cycle records: attach each to the cycle that was active at
 * its date (latest cycle opened on/before the tx, else the first cycle).
 * Display-only repair of WHERE old withdrawals sit — amounts untouched.
 * Returns null when there is nothing to attach (incl. members with no
 * records at all — their bucket-0 rows already show via the history view).
 */
export function planWithdrawalAttach(customer, txList) {
  const cycles = normalizeCycles(customer);
  if (!cycles.length) return null;
  const pending = (txList || []).filter((t) => t && t.type === "withdrawal" && cycleIdOf(t) === 0);
  if (!pending.length) return null;
  const ordered = [...cycles].sort((a, b) =>
    String(a.openedAt || "").localeCompare(String(b.openedAt || ""))
  );
  const patches = pending.map((tx) => {
    const d = String(tx.date || tx.created || "").slice(0, 10);
    let target = ordered[0];
    for (const cy of ordered) {
      const o = String(cy.openedAt || "").slice(0, 10);
      if (o && d && o <= d) target = cy;
      else break;
    }
    return { id: tx.id, cycleId: target.no };
  });
  return { patches };
}
