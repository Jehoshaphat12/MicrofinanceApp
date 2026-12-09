import React, { createContext, useState, useContext, useEffect } from 'react';
import pb from '../services/pocketbase';
import { generateSchedule } from '../utils/loanEngine';
import { validateInstallmentPayment, allocationFor, toPesewas, fromPesewas, sortByPeriod } from '../utils/paymentRules';
import { fmtCur } from '../utils/formatters';
import { logAction } from '../utils/auditLog';
import { getCycleState, CYCLE_SIZE } from '../utils/savingsCycles';
import { feeOf } from '../utils/processingFee';

const AppContext = createContext();

// Unique-looking receipt number, e.g. RCP-2026-K3F9A2X
const makeReceiptNo = () =>
  `RCP-${new Date().getFullYear()}-${Date.now().toString(36).toUpperCase().slice(-6)}${Math.floor(Math.random() * 36).toString(36).toUpperCase()}`;

export function AppProvider({ children }) {
  const [customers, setCustomers]               = useState([]);
  const [loans, setLoans]                       = useState([]);
  const [employees, setEmployees]               = useState([]);
  const [income, setIncome]                     = useState([]);
  const [expenses, setExpenses]                 = useState([]);
  const [settings, setSettings]                 = useState(null);
  const [savingsTransactions, setSavingsTx]     = useState([]);
  const [shareTransactions, setShareTx]         = useState([]);
  const [loanPayments, setLoanPayments]         = useState([]);
  const [loading, setLoading]                   = useState(true);
  const [isAuthenticated, setIsAuthenticated]   = useState(false);
  const [currentUser, setCurrentUser]           = useState(null);

  const upsertById = (list, rec) => {
  const arr = Array.isArray(list) ? list : [];
  return arr.some(x => x.id === rec.id)
    ? arr.map(x => (x.id === rec.id ? rec : x))
    : [rec, ...arr];
};

  // ── Bootstrap ────────────────────────────────────────────────────────────────
  useEffect(() => {
    const init = async () => {
      const auth = pb.isAuthenticated();
      setIsAuthenticated(auth);
      if (auth) { setCurrentUser(pb.getCurrentUser()); await loadAllData(); }
      else setLoading(false);
    };
    init();

    const unsubC = pb.subscribeToCollection('customers', (e) => {
  //     if (e.action === 'create') {
  //   setCustomers(p => {
  //     // Check if the record already exists in the list before adding
  //     if (p.find(c => c.id === e.record.id)) return p; 
  //     return [e.record, ...p];
  //   });
  // }
      if (e.action === 'update') setCustomers(p => p.map(c => c.id === e.record.id ? e.record : c));
      if (e.action === 'delete') setCustomers(p => p.filter(c => c.id !== e.record.id));
    });
    const unsubL = pb.subscribeToCollection('loans', (e) => {
        // if (e.action === 'create') setLoans(p => (p.some(l => l.id === e.record.id) ? p : [e.record, ...p]));
        if (e.action === 'create') setLoans(p => upsertById(p, e.record));
    //   if (e.action === 'create') setLoans(p => [e.record, ...p]);
      if (e.action === 'update') setLoans(p => p.map(l => l.id === e.record.id ? e.record : l));
      if (e.action === 'delete') setLoans(p => p.filter(l => l.id !== e.record.id));
    });    
    
    
    // Inside AppProvider's useEffect:
    const unsubS = pb.subscribeToCollection('savings_transactions', (e) => {
      if (e.action === 'create') setSavingsTx(p => upsertById(p, e.record));
      if (e.action === 'update') setSavingsTx(p => p.map(t => t.id === e.record.id ? e.record : t));
      if (e.action === 'delete') setSavingsTx(p => p.filter(t => t.id !== e.record.id));
    });
    
    const unsubI = pb.subscribeToCollection('income', (e) => {
      if (e.action === 'create') setIncome(p => upsertById(p, e.record));
      if (e.action === 'update') setIncome(p => p.map(t => t.id === e.record.id ? e.record : t));
      if (e.action === 'delete') setIncome(p => p.filter(t => t.id !== e.record.id));
    });

    const unsubX = pb.subscribeToCollection('expenses', (e) => {
      if (e.action === 'create') setExpenses(p => upsertById(p, e.record));
      if (e.action === 'update') setExpenses(p => p.map(t => t.id === e.record.id ? e.record : t));
      if (e.action === 'delete') setExpenses(p => p.filter(t => t.id !== e.record.id));
    });

    return () => {
      unsubC?.then(u => u?.());
      unsubL?.then(u => u?.());
      unsubS?.then(u => u?.());
      unsubI?.then(u => u?.());
      unsubX?.then(u => u?.());
    };
  }, []);

  // loadAllData({ silent: true }) refreshes data without flipping the page into the spinner
  const loadAllData = async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    const [cRes, lRes, eRes, iRes, xRes, sRes, sTxRes, shTxRes, lpRes] = await Promise.allSettled([
      pb.getCustomers(), pb.getLoans(), pb.getEmployees(),
      pb.getIncome(), pb.getExpenses(), pb.getSettings(),
      pb.getSavingsTransactions(), pb.getShareTransactions(), pb.getAllLoanPayments(),
    ]);
    if (cRes.status  === 'fulfilled' && cRes.value.success)    setCustomers(cRes.value.data);
    if (lRes.status  === 'fulfilled' && lRes.value.success)    setLoans(lRes.value.data);
    if (eRes.status  === 'fulfilled' && eRes.value.success)    setEmployees(eRes.value.data);
    if (iRes.status  === 'fulfilled' && iRes.value.success)    setIncome(iRes.value.data);
    if (xRes.status  === 'fulfilled' && xRes.value.success)    setExpenses(xRes.value.data);
    // Settings: only update if we got a real record (don't null it out if call fails)
    if (sRes.status  === 'fulfilled' && sRes.value.success && sRes.value.data) setSettings(sRes.value.data);
    if (sTxRes.status === 'fulfilled' && sTxRes.value.success) setSavingsTx(sTxRes.value.data);
    if (shTxRes.status === 'fulfilled' && shTxRes.value.success) setShareTx(shTxRes.value.data);
    if (lpRes.status === 'fulfilled' && lpRes.value.success) setLoanPayments(lpRes.value.data);
    setLoading(false);
  };

  // ── Auth ──────────────────────────────────────────────────────────────────────
  const login = async (u, p) => {
    const r = await pb.login(u, p);
    if (r.success) { setIsAuthenticated(true); setCurrentUser(pb.getCurrentUser()); await loadAllData(); }
    return r;
  };
  const logout = () => {
    pb.logout(); setIsAuthenticated(false); setCurrentUser(null);
    setCustomers([]); setLoans([]); setEmployees([]);
    setIncome([]); setExpenses([]); setSettings(null);
    setSavingsTx([]); setShareTx([]); setLoanPayments([]);
  };

  // ── Customers ─────────────────────────────────────────────────────────────────
  const addCustomer      = async (d, f=null) => { const r = await pb.createCustomer(d, f); if (r.success) { setCustomers(p => [r.data, ...p]); await logAction('CUSTOMER_CREATED', 'customers', r.data.id, { name: d.name, memberId: d.memberId }); } return r; };
  const updateCustomer   = async (id, d, f=null) => { const r = await pb.updateCustomer(id, d, f); if (r.success) setCustomers(p => p.map(c => c.id===id ? r.data : c)); return r; };
  const deactivateCustomer = async (id) => { const c = customers.find(x=>x.id===id); const r = await pb.updateCustomer(id, { status: 'inactive' }); if (r.success) { setCustomers(p => p.map(c => c.id===id ? {...c, status:'inactive'} : c)); await logAction('CUSTOMER_DEACTIVATED', 'customers', id, { name: c?.name }); } return r; };
  const reactivateCustomer = async (id) => { const c = customers.find(x=>x.id===id); const r = await pb.updateCustomer(id, { status: 'active' }); if (r.success) { setCustomers(p => p.map(c => c.id===id ? {...c, status:'active'} : c)); await logAction('CUSTOMER_REACTIVATED', 'customers', id, { name: c?.name }); } return r; };

  // ── Loans ─────────────────────────────────────────────────────────────────────
  const addLoan    = async (d) => { const r = await pb.createLoan(d); if (r.success) setLoans(p => upsertById(p, r.data)); return r; };
  const updateLoan = async (id, d) => { const r = await pb.updateLoan(id, d); if (r.success) setLoans(p => p.map(l => l.id===id ? r.data : l)); return r; };
  const approveLoan = async (id, opts = {}) => {
    const loan = loans.find(l => l.id === id);
    if (!loan) return { success: false, error: 'Loan not found' };
    // Idempotent: a double-click or a retry must not create a second schedule
    if (loan.status === 'active') return { success: true, already: true };
    const fee = feeOf(loan);
    // A loan with a fee must be confirmed through the fee dialog first
    if (fee > 0 && !opts.feeConfirmed) {
      return { success: false, error: 'This loan has a processing fee — confirm the fee collection before approving.' };
    }
    const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

    // Store the disbursement date as a real ISO date (never a display string)
    const loanStart = loan.disbursed && !Number.isNaN(new Date(loan.disbursed).getTime())
      ? new Date(loan.disbursed)
      : new Date();
    const disbursed = loanStart.toISOString();

    const { schedule, totalRepayable, error: schedError } = generateSchedule({ ...loan, disbursed });
    if (!schedule.length) {
      return { success: false, error: schedError || 'Could not generate a repayment schedule (check amount, rate and term).' };
    }
    const total = round2(totalRepayable);

    // The schedule's Balance column = total still owed after that installment,
    // so after paying periods 1..k the loan balance equals row k's balance.
    let running = total;
    const items = schedule.map((s, i) => {
      running = i === schedule.length - 1 ? 0 : round2(running - Number(s.installment));
      return { ...s, balance: running, loanId: id, loanRef: loan.loanId };
    });

    // Create the schedule BEFORE activating the loan, and only the periods that
    // are missing (repairs loans whose earlier approval partially failed).
    const existingRes = await pb.getLoanSchedule(id);
    const existingPeriods = new Set(
      (existingRes.success ? existingRes.data : []).map(x => Number(x.period))
    );
    const toCreate = items.filter(s => !existingPeriods.has(Number(s.period)));
    let createdRows = [];
    if (toCreate.length) {
      const created = await pb.createScheduleItems(toCreate);
      if (!created.success) {
        return { success: false, error: created.error || 'Could not create the repayment schedule' };
      }
      createdRows = created.data || [];
    }

    const r = await updateLoan(id, {
      status: 'active', disbursed, balance: total, totalRepayable: total,
      ...(fee > 0
        ? { feeCollected: true, feeCollectedDate: new Date().toISOString().split('T')[0] }
        : {}),
    });
    if (!r.success) {
      // Roll back the rows we just created so a retry starts clean
      await Promise.all(createdRows.map(row => pb.deleteScheduleItem(row.id)));
      return r;
    }
    // Confirmed processing fee → company income (loan is already active here;
    // a failure is surfaced to the caller instead of failing the approval)
    let feeIncomeError = null;
    if (fee > 0) {
      const inc = await pb.createIncome({
        category: 'Loan Processing Fee',
        amount: fee,
        description: `Processing fee – ${loan.customer} (${loan.loanId})`,
        date: new Date().toISOString().split('T')[0],
      });
      if (inc.success) await loadAllData({ silent: true });
      else feeIncomeError = inc.error || 'unknown error';
    }
    await logAction('LOAN_APPROVED', 'loans', id, {
      loanId: loan.loanId, amount: loan.amount, totalRepayable: total, customer: loan.customer,
      ...(fee > 0 ? { processingFee: fee } : {}),
    });
    return feeIncomeError ? { success: true, feeIncomeError } : r;
  };
  // Manually close a loan that is fully paid but still marked active
  const closeLoan = async (id) => {
    const loan = loans.find(l => l.id === id);
    if (!loan) return { success: false, error: 'Loan not found' };
    // Settle any leftover schedule rows first so a closed loan never shows pending periods
    const sch = await pb.getLoanSchedule(id);
    if (sch.success) {
      const today = new Date().toISOString().split('T')[0];
      for (const row of sch.data.filter(r => r.status !== 'paid')) {
        await pb.updateScheduleItem(row.id, {
          status: 'paid',
          paidDate: today,
          balance: 0,
          paidAmount: Number(row.paidAmount || 0) || Number(row.installment || 0),
        });
      }
    }
    const r = await updateLoan(id, { status: 'closed', balance: 0 });
    if (r.success) await logAction('LOAN_CLOSED', 'loans', id, { loanId: loan.loanId, customer: loan.customer, previousBalance: loan.balance });
    return r;
  };
  const rejectLoan  = async (id) => { const loan = loans.find(l=>l.id===id); const r = await updateLoan(id, { status: 'rejected' }); if (r.success) await logAction('LOAN_REJECTED', 'loans', id, { loanId: loan?.loanId, customer: loan?.customer }); return r; };

  const recordLoanPayment = async (loanId, amount, scheduleItemId, description) => {
    try {
      const loan = loans.find(l => l.id === loanId);
      if (!loan) return { success: false, error: 'Loan not found' };
      if (!scheduleItemId) return { success: false, error: 'No schedule period selected' };

      const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
      const today = new Date().toISOString().split('T')[0];

      const sch = await pb.getLoanSchedule(loanId);
      if (!sch.success) return { success: false, error: 'Could not load schedule' };
      const items = sortByPeriod(sch.data);

      // ── Strict collection (v4): the NEXT unpaid installment, for its EXACT ──
      // amount = remaining principal + remaining scheduled interest. No partial
      // payments, no skipped rows, no over/underpayment. Rows are never deleted.
      const v = validateInstallmentPayment(items, scheduleItemId, amount);
      if (!v.ok) return { success: false, error: v.error };
      const item = v.row;
      const idx = v.index;

      const owedP = toPesewas(loan.balance);
      const dueP = v.duePesewas;
      // Drift guard: healLoanSchedule keeps these equal; if they ever diverge, stop.
      if (dueP > owedP + 1) {
        return { success: false, error: 'Schedule and balance are out of sync — close and reopen this loan, then try again.' };
      }

      const paid = fromPesewas(dueP);
      const balanceBefore = fromPesewas(owedP);
      const newBalanceP = Math.max(0, owedP - dueP);
      const newBalance = fromPesewas(newBalanceP);
      const closed = newBalanceP === 0;

      // Allocation: this installment's own remaining principal + scheduled interest
      const { principal: principalPart, interest: interestPart } = allocationFor(item, dueP);

      // ── Mark the installment paid ────────────────────────────────────────────
      const res = await pb.updateScheduleItem(item.id, {
        status: 'paid',
        paidDate: today,
        paidAmount: round2(Number(item.installment)),
        balance: newBalance,
      });
      if (res?.success === false) return { success: false, error: res.error || 'Could not update schedule' };

      // Safety: debt fully cleared → settle any leftover open rows (never delete)
      if (closed) {
        for (let i = idx + 1; i < items.length; i++) {
          const row = items[i];
          if (row.status === 'paid') continue;
          await pb.updateScheduleItem(row.id, {
            status: 'paid',
            paidDate: today,
            paidAmount: round2(Number(row.installment)),
            balance: 0,
          });
        }
      }

      const status = closed ? 'closed' : 'active';
      const lu = await pb.updateLoan(loanId, { balance: newBalance, status });
      if (lu?.success === false) return { success: false, error: lu.error || 'Could not update loan' };

      // ── Ledger entry (one row per payment, never edited) ──────────────────
      const user = pb.getCurrentUser();
      const entry = {
        receiptNo: makeReceiptNo(),
        loanId,
        loanRef: loan.loanId,
        customerId: loan.customerId,
        customer: loan.customer,
        scheduleId: item.id,
        period: Number(item.period),
        amount: paid,
        principalPart,
        interestPart,
        balanceBefore,
        balanceAfter: newBalance,
        date: today,
        tellerId: user?.id ?? '',
        tellerName: user?.name ?? user?.username ?? 'Unknown',
        note: description || '',
      };
      let led = await pb.createLoanPayment(entry);
      if (!led.success) {            // retry once with a fresh receipt number
        entry.receiptNo = makeReceiptNo();
        led = await pb.createLoanPayment(entry);
      }

      // Only the INTEREST is income. The principal is the member returning capital.
      if (interestPart > 0) {
        await pb.createIncome({
          category: 'Loan Interest',
          amount: interestPart,
          description: `Interest – ${loan.loanId} (${entry.receiptNo})`,
          date: today,
        });
      }

      setLoans(p => p.map(l => l.id === loanId ? { ...l, balance: newBalance, status } : l));
      await logAction('LOAN_PAYMENT', 'loans', loanId, {
        amount: paid, principalPart, interestPart, newBalance,
        receiptNo: entry.receiptNo, customer: loan.customer, loanId: loan.loanId,
      });
      await loadAllData({ silent: true });
      return {
        success: true, newBalance, closed,
        receiptNo: entry.receiptNo, principalPart, interestPart,
        warning: led.success ? null : `Payment saved, but the ledger entry failed: ${led.error}`,
      };
    } catch (e) { return { success: false, error: e.message }; }
  };



  

  // // ── Savings ───────────────────────────────────────────────────────────────────
  // const recordSavingsDeposit = async (customerId, amount, description) => {
  //   try {
  //     const c = customers.find(x => x.id === customerId);
  //     if (!c) return { success: false, error: 'Customer not found' };
  //     const newBal = Number(c.savings || 0) + Number(amount);
  //     const r = await pb.updateCustomer(customerId, { savings: newBal });
  //     if (!r.success) return r;
  //     const user = pb.getCurrentUser();
  //     await pb.createSavingsTransaction({ customerId, customerName: c.name, memberId: c.memberId, type: 'deposit', amount: Number(amount), description: description || 'Savings deposit', date: new Date().toISOString().split('T')[0], balanceAfter: newBal, performedBy: user?.id ?? '', performedByName: user?.name ?? user?.username ?? 'Unknown' });
  //     setCustomers(p => p.map(x => x.id === customerId ? { ...x, savings: newBal } : x));
  //     await logAction('SAVINGS_DEPOSIT', 'savings_transactions', customerId, { amount, newBalance: newBal, customer: c?.name });
  //     await loadAllData();
  //     return { success: true, newBalance: newBal };
  //   } catch (e) { return { success: false, error: e.message }; }
  // };

  // const recordSavingsWithdrawal = async (customerId, amount, description) => {
  //   try {
  //     const c = customers.find(x => x.id === customerId);
  //     if (!c) return { success: false, error: 'Customer not found' };
  //     if (Number(amount) > Number(c.savings || 0)) return { success: false, error: 'Insufficient savings balance' };
  //     const newBal = Number(c.savings || 0) - Number(amount);
  //     const r = await pb.updateCustomer(customerId, { savings: newBal });
  //     if (!r.success) return r;
  //     const user = pb.getCurrentUser();
  //     await pb.createSavingsTransaction({ customerId, customerName: c.name, memberId: c.memberId, type: 'withdrawal', amount: Number(amount), description: description || 'Savings withdrawal', date: new Date().toISOString().split('T')[0], balanceAfter: newBal, performedBy: user?.id ?? '', performedByName: user?.name ?? user?.username ?? 'Unknown' });
  //     setCustomers(p => p.map(x => x.id === customerId ? { ...x, savings: newBal } : x));
  //     await logAction('SAVINGS_WITHDRAWAL', 'savings_transactions', customerId, { amount, newBalance: newBal, customer: c?.name });
  //     await loadAllData();
  //     return { success: true, newBalance: newBal };
  //   } catch (e) { return { success: false, error: e.message }; }
  // };


    // ── Savings ───────────────────────────────────────────────────────────────────
  const recordSavingsDeposit = async (customerId, amount, description, date) => {
    try {
      // Fresh read per chunk: the auto-split loop runs several saves inside one
      // submit, and the React state closure would otherwise re-use a stale balance.
      const c = ((await pb.getCustomers()).data || []).find(x => x.id === customerId);
      if (!c) return { success: false, error: 'Customer not found' };

      // Which slot is this deposit in the member's current cycle?
      // (fresh fetch: React state can lag mid multi-slot auto-split)
      const txList = (await pb.getSavingsTransactions()).data || [];
      const cyc = getCycleState(txList.filter(t => t.customerId === customerId));
      const isAdminCut = cyc.slotsInCycle === CYCLE_SIZE - 1; // this deposit is slot #31

      // If it's the 31st deposit, it does NOT go to the client's savings.
      // Balance is derived from transactions — the same number every screen shows.
      const newBal = isAdminCut ? cyc.txBalance : cyc.txBalance + Number(amount);
      
      if (!isAdminCut) {
        const r = await pb.updateCustomer(customerId, { savings: newBal });
        if (!r.success) return r;
      }

      const user = pb.getCurrentUser();
      await pb.createSavingsTransaction({ 
        customerId, 
        customerName: c.name, 
        memberId: c.memberId, 
        type: 'deposit', 
        amount: Number(amount), 
        description: isAdminCut ? (description ? `[ADMIN CUT] ${description}` : 'Admin Cut') : (description || 'Savings deposit'), 
        date: date || new Date().toISOString().split('T')[0],
        balanceAfter: newBal, 
        performedBy: user?.id ?? '', 
        performedByName: user?.name ?? user?.username ?? 'Unknown' 
      });

      // NEW: Add the admin cut to the income collection
      if (isAdminCut) {
        await pb.createIncome({
          category: 'Savings Admin Cut',
          amount: Number(amount),
          description: `31st deposit cut - ${c.name} (${c.memberId})`,
          date: date || new Date().toISOString().split('T')[0]
        });
      }

      if (!isAdminCut) {
        setCustomers(p => p.map(x => x.id === customerId ? { ...x, savings: newBal } : x));
      }
      
      await logAction('SAVINGS_DEPOSIT', 'savings_transactions', customerId, { amount, newBalance: newBal, isAdminCut, customer: c?.name });
      await loadAllData({ silent: true });
      return { success: true, newBalance: newBal, isAdminCut };
    } catch (e) { return { success: false, error: e.message }; }
  };

  const recordSavingsWithdrawal = async (customerId, amount, description, date, opts = {}) => {
    try {
      const c = customers.find(x => x.id === customerId);
      if (!c) return { success: false, error: 'Customer not found' };

      // Cycle-aware cut: one slot — configured amount, else the cycle's first actual deposit
      const txList = (await pb.getSavingsTransactions()).data || [];
      const cyc = getCycleState(txList.filter(t => t.customerId === customerId));
      // Validate against the transaction-derived balance — the exact number the hero
      // shows. The raw savings field can drift on imported/legacy data; the screen
      // must never disagree with what is actually withdrawable.
      const balance = cyc.txBalance;
      const cut = cyc.inCycle ? (Number(c.customAmount) > 0 ? Number(c.customAmount) : (cyc.firstDep || 0)) : 0;
      const available = Math.max(0, balance - cut);
      const typed = Number(amount);
      const isFullBalance = balance > 0 && Math.abs(typed - balance) < 0.001;
      // ANY full-balance request on an open cycle asks the admin about the cut
      const promptable = isFullBalance && cyc.inCycle && cut > 0;

      // Full-balance request on an open cycle: the admin decides about the cut
      if (promptable && opts.includeCut == null) {
        return { success: false, needsCutConfirm: true, cut, balance, payout: balance - cut, slotsInCycle: cyc.slotsInCycle };
      }

      // Anything above the available balance stays protected
      // (6–30 slot full withdrawals keep being blocked by the reservation)
      if (typed > available + 0.001 && !(promptable && opts.includeCut != null)) {
        return { success: false, error: `Insufficient available balance. ${fmtCur(cut)} is reserved for admin's cut until the 31st deposit.` };
      }

      const user = pb.getCurrentUser();
      const txDate = date || new Date().toISOString().split('T')[0];
      const newBal = Math.max(0, balance - typed);

      // Include: pay balance − cut, sweep the cut out of savings into income (balance → 0; the cycle stays open and continues)
      if (promptable && opts.includeCut === true) {
        const payout = balance - cut;
        const r = await pb.updateCustomer(customerId, { savings: 0 });
        if (!r.success) return r;
        await pb.createSavingsTransaction({ customerId, customerName: c.name, memberId: c.memberId, type: 'withdrawal', amount: payout, description: description || 'Savings withdrawal', date: txDate, balanceAfter: cut, performedBy: user?.id ?? '', performedByName: user?.name ?? user?.username ?? 'Unknown' });
        await pb.createSavingsTransaction({ customerId, customerName: c.name, memberId: c.memberId, type: 'withdrawal', amount: cut, description: '[ADMIN CUT] Early exit cut — included by admin', date: txDate, balanceAfter: 0, performedBy: user?.id ?? '', performedByName: user?.name ?? user?.username ?? 'Unknown' });
        await pb.createIncome({ category: 'Savings Admin Cut', amount: cut, description: `Early exit cut - ${c.name} (${c.memberId})`, date: txDate });
        setCustomers(p => p.map(x => x.id === customerId ? { ...x, savings: 0 } : x));
        await logAction('SAVINGS_WITHDRAWAL', 'savings_transactions', customerId, { amount: typed, payout, adminCut: cut, includeCut: true, newBalance: 0, customer: c?.name });
        await loadAllData({ silent: true });
        return { success: true, newBalance: 0, cutApplied: cut, payout };
      }

      // Normal path: partials, between-cycle withdrawals, and exclude-cut full withdrawals
      const r = await pb.updateCustomer(customerId, { savings: newBal });
      if (!r.success) return r;
      await pb.createSavingsTransaction({ customerId, customerName: c.name, memberId: c.memberId, type: 'withdrawal', amount: typed, description: description || 'Savings withdrawal', date: txDate, balanceAfter: newBal, performedBy: user?.id ?? '', performedByName: user?.name ?? user?.username ?? 'Unknown' });
      setCustomers(p => p.map(x => x.id === customerId ? { ...x, savings: newBal } : x));
      await logAction('SAVINGS_WITHDRAWAL', 'savings_transactions', customerId, { amount: typed, newBalance: newBal, adminCutIncluded: promptable ? false : undefined, customer: c?.name });
      await loadAllData({ silent: true });
      return { success: true, newBalance: newBal };
    } catch (e) { return { success: false, error: e.message }; }
  };


    const updateSavingsTransaction = async (txId, newAmount, newDesc, customerId, oldAmount) => {
    try {
      const c = customers.find(x => x.id === customerId);
      if (!c) return { success: false, error: 'Customer not found' };

      // Admin-cut rows are tied to income records — editing them would desync the books
      const beforeTx = (await pb.getSavingsTransactions()).data || [];
      const target = beforeTx.find(t => t.id === txId);
      if (target && String(target.description || '').startsWith('[ADMIN CUT]')) {
        return { success: false, error: "Admin cut transactions can't be edited — they are tied to income records." };
      }

      // 1. Update the transaction record
      const txRes = await pb.updateSavingsTransaction(txId, { 
        amount: Number(newAmount), 
        description: newDesc 
      });
      if (!txRes.success) return txRes;

      // 2. Re-derive the balance from transactions so the field can never drift
      const afterTx = (await pb.getSavingsTransactions()).data || [];
      const newBal = getCycleState(afterTx.filter(t => t.customerId === customerId)).txBalance;

      const custRes = await pb.updateCustomer(customerId, { savings: newBal });
      if (!custRes.success) return custRes;

      setCustomers(p => p.map(x => x.id === customerId ? { ...x, savings: newBal } : x));
      await logAction('SAVINGS_EDITED', 'savings_transactions', txId, { oldAmount, newAmount, customer: c.name });
      await loadAllData({ silent: true });
      return { success: true };
    } catch (e) { return { success: false, error: e.message }; }
  };

  // ── Shares ────────────────────────────────────────────────────────────────────
  const buyShares = async (customerId, numShares, sharePrice) => {
    try {
      const c = customers.find(x => x.id === customerId);
      if (!c) return { success: false, error: 'Customer not found' };
      const cost = numShares * sharePrice;
      const newVal = Number(c.shares || 0) + cost;
      const r = await pb.updateCustomer(customerId, { shares: newVal });
      if (!r.success) return r;
      await pb.createShareTransaction({ customerId, customerName: c.name, type: 'buy', numShares: Number(numShares), pricePerShare: sharePrice, totalAmount: cost, date: new Date().toISOString().split('T')[0] });
      await pb.createIncome({ category: 'Share Purchase', amount: cost, description: `Share purchase – ${c.name} (${numShares} shares)`, date: new Date().toISOString().split('T')[0] });
      setCustomers(p => p.map(x => x.id === customerId ? { ...x, shares: newVal } : x));
      await logAction('SHARES_BUY', 'share_transactions', customerId, { numShares, cost, customer: c?.name });
      await loadAllData();
      return { success: true };
    } catch (e) { return { success: false, error: e.message }; }
  };
  const sellShares = async (customerId, numShares, sharePrice) => {
    try {
      const c = customers.find(x => x.id === customerId);
      if (!c) return { success: false, error: 'Customer not found' };
      const proceeds = numShares * sharePrice;
      if (proceeds > Number(c.shares || 0)) return { success: false, error: 'Cannot sell more shares than owned' };
      const newVal = Number(c.shares || 0) - proceeds;
      const r = await pb.updateCustomer(customerId, { shares: newVal });
      if (!r.success) return r;
      await pb.createShareTransaction({ customerId, customerName: c.name, type: 'sell', numShares: Number(numShares), pricePerShare: sharePrice, totalAmount: proceeds, date: new Date().toISOString().split('T')[0] });
      await pb.createExpense({ category: 'Share Sale', amount: proceeds, description: `Share sale – ${c.name} (${numShares} shares)`, date: new Date().toISOString().split('T')[0] });
      setCustomers(p => p.map(x => x.id === customerId ? { ...x, shares: newVal } : x));
      await logAction('SHARES_SELL', 'share_transactions', customerId, { numShares, proceeds, customer: c?.name });
      await loadAllData();
      return { success: true };
    } catch (e) { return { success: false, error: e.message }; }
  };

  // ── Employees ─────────────────────────────────────────────────────────────────
  // const addEmployee    = async (d, f=null) => { const r = await pb.createEmployee(d, f); if (r.success) { setEmployees(p => [r.data, ...p]); await logAction('EMPLOYEE_ADDED', 'employees', r.data.id, { name: d.name, role: d.role }); } return r; };
const addEmployee = async (d, f = null) => {
  // 1. Create the login account first
  const userResult = await pb.createUserAccount({
    username: d.username,       // you'll add this to the form
    password: d.password,       // temporary password
    name: d.name,
    role: d.systemRole,         // teller | auditor | manager
    email: `${(d.username)}@ran.com`,
  });

  if (!userResult.success) {
    return { success: false, error: `Login account failed: ${userResult.error}` };
  }

  // 2. Create the employee record, linked to the new user
  const empData = { ...d, userId: userResult.data.id };
  const r = await pb.createEmployee(empData, f);

  if (!r.success) {
    // Rollback — delete the user account if employee creation failed
    await pb.deleteUserAccount(userResult.data.id);
    return r;
  }

  setEmployees(p => [r.data, ...p]);
  await logAction('EMPLOYEE_ADDED', 'employees', r.data.id, { name: d.name, role: d.systemRole });
  return r;
};
  const updateEmployee = async (id, d, f=null) => { const r = await pb.updateEmployee(id, d, f); if (r.success) setEmployees(p => p.map(e => e.id===id ? r.data : e)); return r; };
  // const dismissEmployee = async (id) => { const emp = employees.find(e=>e.id===id); const r = await pb.updateEmployee(id, { status: 'past' }); if (r.success) { setEmployees(p => p.map(e => e.id===id ? {...e, status:'past'} : e)); await logAction('EMPLOYEE_DISMISSED', 'employees', id, { name: emp?.name }); } return r; };
  const dismissEmployee = async (id) => {
  const emp = employees.find(e => e.id === id);
  const r = await pb.updateEmployee(id, { status: 'past' });

  if (r.success) {
    setEmployees(p => p.map(e => e.id === id ? { ...e, status: 'past' } : e));
    await logAction('EMPLOYEE_DISMISSED', 'employees', id, { name: emp?.name });

    // Deactivate their login account too
    if (emp?.userId) {
      await pb.updateUserAccount(emp.userId, { verified: false });
    }
  }
  return r;
};
  const reinstateEmployee = async (id) => {
  const emp = employees.find(e => e.id === id);
  const r = await pb.updateEmployee(id, { status: 'current' });

  if (r.success) {
    setEmployees(p => p.map(e => e.id === id ? { ...e, status: 'current' } : e));
    await logAction('EMPLOYEE_REINSTATED', 'employees', id, { name: emp?.name });

    // Reactivate their login account too
    if (emp?.userId) {
      await pb.updateUserAccount(emp.userId, { verified: true });
    }
  }
  return r;
};
  // const reinstateEmployee = async (id) => { const r = await pb.updateEmployee(id, { status: 'current' }); if (r.success) setEmployees(p => p.map(e => e.id===id ? {...e, status:'current'} : e)); return r; };

  // ── Accounting ────────────────────────────────────────────────────────────────
  const addIncome    = async (d) => { const r = await pb.createIncome(d);  if (r.success) { setIncome(p => [r.data, ...p]); await logAction('INCOME_ADDED', 'income', r.data.id, { amount: d.amount, category: d.category }); } return r; };
  const addExpense   = async (d) => { const r = await pb.createExpense(d); if (r.success) { setExpenses(p => [r.data, ...p]); await logAction('EXPENSE_ADDED', 'expenses', r.data.id, { amount: d.amount, category: d.category }); } return r; };
  const deleteIncome  = async (id) => { const r = await pb.deleteIncome(id);  if (r.success) setIncome(p => p.filter(i => i.id !== id)); return r; };
  const deleteExpense = async (id) => { const r = await pb.deleteExpense(id); if (r.success) setExpenses(p => p.filter(e => e.id !== id)); return r; };

  // ── Settings ──────────────────────────────────────────────────────────────────
  const updateSettings = async (id, data) => { const r = await pb.updateSettings(id, data); if (r.success) { setSettings(r.data); await logAction('SETTINGS_UPDATED', 'settings', id, { fields: Object.keys(data).join(', ') }); } return r; };

  // Auto-logout after 30 minutes of inactivity
useEffect(() => {
  if (!isAuthenticated) return;

  let timer;
  const reset = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      logout();
      alert("Session expired due to inactivity. Please log in again.");
    }, 30 * 60 * 1000); // 30 minutes
  };

  // Reset timer on any user interaction
  const events = ["mousedown", "keydown", "touchstart", "scroll"];
  events.forEach(e => window.addEventListener(e, reset));
  reset(); // start the timer

  return () => {
    clearTimeout(timer);
    events.forEach(e => window.removeEventListener(e, reset));
  };
}, [isAuthenticated]);

  const value = {
    isAuthenticated, loading, login, logout, currentUser,
    userRole: currentUser?.role ?? 'admin',
    customers, loans, employees, income, expenses, settings, savingsTransactions, shareTransactions, loanPayments,
    addCustomer, updateCustomer, deactivateCustomer, reactivateCustomer,
    addLoan, updateLoan, approveLoan, rejectLoan, closeLoan, recordLoanPayment,
    recordSavingsDeposit, recordSavingsWithdrawal, updateSavingsTransaction,
    buyShares, sellShares,
    addEmployee, updateEmployee, dismissEmployee, reinstateEmployee,
    addIncome, addExpense, deleteIncome, deleteExpense,
    updateSettings,
    refreshData: loadAllData,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}