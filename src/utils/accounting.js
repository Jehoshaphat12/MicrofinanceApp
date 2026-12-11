/**
 * Phase 1 accounting engine — derived statements from the app's real money
 * records (no journal to maintain, nothing entered twice).
 *
 * Cash basis: every figure below is derived from the records the app already
 * writes — savings transactions, loan payment obligations, income, expenses,
 * share transactions and Settings. The identity
 *
 *     Cash + Loans receivable  =  Member savings + Owner's capital + Retained earnings
 *
 * holds BY CONSTRUCTION because each money event moves both sides together:
 *
 *   deposit ............ cash +A            liability +A
 *   admin-cut deposit .. cash +A            income     +A        (member balance untouched)
 *   withdrawal ......... cash −A            liability  −A
 *   early-exit cut ..... cash  0            liability  −C  income +C   (cut row is not paid out)
 *   repayment .......... cash +R            receivable −(R−I)  income +I   (I = interest posted)
 *   disbursement ....... cash −P            receivable +P
 *   processing fee ..... cash +F            income     +F        (fee row = cash collected)
 *   share purchase ..... cash +S            income     +S        (both sides from the share tx; the row is a duplicate marker)
 *   share sale ......... cash −S            expense    +S        (derived "Share repurchases")
 *   manual cash income . cash +M            income     +M
 *   expense ............ cash −X            retained   −X
 *   owner's capital .... cash +K            capital    +K
 *
 * Member savings = credited deposits − ALL withdrawals: a deposit only credits
 * the member when it is not the 31st-slot cut, while every withdrawal row
 * (including an early-exit cut row) reduces what the member is owed. The raw
 * `customers.savings` field is never trusted — transactions are the truth.
 *
 * Non-cash income rows (Loan Interest, Savings Admin Cut, Loan Repayment,
 * Savings Deposit, Share Purchase) never touch Cash: their cash sides live in
 * repayment records, deposits/withdrawals and share transactions.
 */

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/** Income rows whose cash side is counted elsewhere (never in cash-from-income). */
const NON_CASH_INCOME = new Set([
  "Loan Interest",
  "Savings Admin Cut",
  "Loan Repayment",
  "Savings Deposit",
  "Share Purchase",
]);
/**
 * Not real income when booked manually. "Share Purchase" rows are excluded
 * because share income is DERIVED from the share transactions themselves —
 * the app writes both records for one event (and legacy seeds wrote only the
 * transaction), so counting the row would double-count app-created buys while
 * missing seed-only ones entirely.
 */
const NON_REVENUE_INCOME = new Set(["Loan Repayment", "Savings Deposit", "Share Purchase"]);

/** Slot-31 cut deposits and early-exit cut withdrawal rows. */
const isCutDesc = (d) => {
  const s = String(d || "");
  return s === "Admin Cut" || s.startsWith("[ADMIN CUT]");
};

/**
 * @param {Array} income              income rows        ({category, amount, date})
 * @param {Array} expenses            expense rows       ({category, amount, date})
 * @param {Array} savingsTransactions savings txs        ({type: 'deposit'|'withdrawal', amount, description})
 * @param {Array} shareTransactions   share txs          ({type: 'buy'|'sell', totalAmount})
 * @param {Array} loans               loans              ({status, amount, totalRepayable, balance})
 * @param {Object} settings           settings           ({openingCapital})
 * @returns derived balances, per-category P&L and the balance-sheet difference
 */
export function computeAccounts({ income = [], expenses = [], savingsTransactions = [], shareTransactions = [], loans = [], settings = {} } = {}) {
  const sum = (rows, get) => round2(rows.reduce((a, r) => a + (Number(get(r)) || 0), 0));

  // ── Member savings (liability): credited deposits + carried-in opening
  //    − withdrawals. The opening balance is money from BEFORE the app —
  //    it belongs to the member but is never company cash. ──
  const deposits = savingsTransactions.filter((t) => t.type === "deposit");
  const withdrawals = savingsTransactions.filter((t) => t.type === "withdrawal");
  const openings = savingsTransactions.filter((t) => t.type === "opening");
  const creditedDeposits = sum(deposits.filter((t) => !isCutDesc(t.description)), (t) => t.amount);
  const openingTotal = sum(openings, (t) => t.amount);
  const allWithdrawals = sum(withdrawals, (t) => t.amount);
  const memberSavings = round2(creditedDeposits + openingTotal - allWithdrawals);

  // ── Loans (asset): outstanding PRINCIPAL, not the remaining obligation ──
  const live = loans.filter((l) => l.status === "active" || l.status === "closed");
  const interestIncome = sum(income.filter((r) => r.category === "Loan Interest"), (r) => r.amount);
  const repaymentsCash = round2(
    live.reduce((a, l) => {
      const total = Number(l.totalRepayable) || Number(l.amount) || 0;
      const bal = Number(l.balance) || 0;
      return a + Math.max(0, total - bal); // cash received = installments paid so far
    }, 0)
  );
  const principalRepaid = Math.max(0, round2(repaymentsCash - interestIncome));
  const principalDisbursed = sum(live, (l) => l.amount);
  const loansReceivable = Math.max(0, round2(principalDisbursed - principalRepaid));

  // ── Shares: cash flows from the share transactions themselves ──
  const shareBuys = sum(shareTransactions.filter((t) => t.type === "buy"), (t) => t.totalAmount);
  const shareSells = sum(shareTransactions.filter((t) => t.type === "sell"), (t) => t.totalAmount);
  // Fee rows live here too ('Loan Processing Fee' is cash-collected income) — never add them twice.
  const manualCashIncome = sum(income.filter((r) => !NON_CASH_INCOME.has(r.category)), (r) => r.amount);
  const totalDepositCash = sum(deposits, (t) => t.amount); // incl. cut deposits — the member handed it over
  const withdrawalCash = round2(
    sum(withdrawals.filter((t) => !isCutDesc(t.description)), (t) => t.amount) // early-exit cut row is not paid out
  );
  const totalExpensesPaid = sum(expenses, (e) => e.amount);

  // ── Cash roll-forward across every cash event ──
  const openingCapital = Number(settings.openingCapital) || 0;
  const cash = round2(
    openingCapital +
      totalDepositCash -
      withdrawalCash +
      repaymentsCash +
      shareBuys -
      shareSells +
      manualCashIncome -
      totalExpensesPaid -
      principalDisbursed
  );

  // ── P&L ──
  const incomeByCategory = {};
  for (const r of income) {
    if (NON_REVENUE_INCOME.has(r.category)) continue;
    incomeByCategory[r.category] = round2((incomeByCategory[r.category] || 0) + (Number(r.amount) || 0));
  }

  const expensesByCategory = {};
  for (const e of expenses) {
    expensesByCategory[e.category] = round2((expensesByCategory[e.category] || 0) + (Number(e.amount) || 0));
  }
  if (shareSells > 0) expensesByCategory["Share repurchases"] = shareSells; // derived: cash returned to members
  const totalExpenses = round2(Object.values(expensesByCategory).reduce((a, b) => a + b, 0));

  // Share income derived from the buy transactions (mirrors the repurchase
  // expense above) — pairs with shareBuys in cash so the sheet stays square.
  if (shareBuys > 0) incomeByCategory["Share Purchase"] = shareBuys;
  const totalIncome = round2(Object.values(incomeByCategory).reduce((a, b) => a + b, 0));
  const retainedEarnings = round2(totalIncome - totalExpenses);

  // ── Balance sheet ──
  const capital = round2(openingCapital);
  const totalAssets = round2(cash + loansReceivable);
  const totalLiabilities = round2(memberSavings);
  const totalEquity = round2(capital + retainedEarnings);
  const difference = round2(totalAssets - totalLiabilities - totalEquity);

  return {
    // balances
    cash, loansReceivable, memberSavings, capital, retainedEarnings,
    totalAssets, totalLiabilities, totalEquity, difference,
    booksBalanced: Math.abs(difference) < 0.005,
    // cash movement (for the cash-flow row / debugging)
    openingCapital, totalDepositCash, withdrawalCash, repaymentsCash,
    shareBuys, shareSells, manualCashIncome, totalExpensesPaid, principalDisbursed, principalRepaid,
    // P&L
    totalIncome, totalExpenses, incomeByCategory, expensesByCategory,
  };
}

export default computeAccounts;
