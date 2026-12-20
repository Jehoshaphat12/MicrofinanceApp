import React, { createContext, useState, useContext, useEffect } from 'react';
import pb from '../services/pocketbase';
import { generateSchedule } from '../utils/loanEngine';
import { validateInstallmentPayment, allocationFor, toPesewas, fromPesewas, sortByPeriod } from '../utils/paymentRules';
import { fmtCur } from '../utils/formatters';
import { logAction } from '../utils/auditLog';
import { getCycleState, CYCLE_SIZE, openCyclesFor, routeCycle, cycleIdOf, nextCycleNo, normalizeCycles, planWithdrawalAttach } from '../utils/savingsCycles';
import { planImport } from '../utils/importMembers';
import { feeOf } from '../utils/processingFee';

const AppContext = createContext();

// Unique-looking receipt number, e.g. RCP-2026-K3F9A2X
const makeReceiptNo = () =>
  `RCP-${new Date().getFullYear()}-${Date.now().toString(36).toUpperCase().slice(-6)}${Math.floor(Math.random() * 36).toString(36).toUpperCase()}`;

export function AppProvider({ children }) {
  const [customers, setCustomers]               = useState([]);
  const [loanCustomers, setLoanCustomers]       = useState([]);
  const [loans, setLoans]                       = useState([]);
  const [employees, setEmployees]               = useState([]);
  const [income, setIncome]                     = useState([]);
  const [expenses, setExpenses]                 = useState([]);
  const [settings, setSettings]                 = useState(null);
  const [cashSessions, setCashSessions]         = useState([]);
  const [pendingApprovals, setPendingApprovals] = useState([]);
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

  // loadAllData({ silent: true }) refreshes data without flipping the page into the spinner
  const loadAllData = async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    const [cRes, lRes, eRes, iRes, xRes, sRes, sTxRes, shTxRes, lpRes, csRes, paRes, lcRes] = await Promise.allSettled([
      pb.getCustomers(), pb.getLoans(), pb.getEmployees(),
      pb.getIncome(), pb.getExpenses(), pb.getSettings(),
      pb.getSavingsTransactions(), pb.getShareTransactions(), pb.getAllLoanPayments(),
      pb.getCashSessions(), pb.getPendingApprovals(), pb.getLoanCustomers(),
    ]);
    if (cRes.status  === 'fulfilled' && cRes.value.success)    setCustomers(cRes.value.data);
    if (lcRes.status === 'fulfilled' && lcRes.value.success)   setLoanCustomers(lcRes.value.data);
    if (lRes.status  === 'fulfilled' && lRes.value.success)    setLoans(lRes.value.data);
    if (eRes.status  === 'fulfilled' && eRes.value.success)    setEmployees(eRes.value.data);
    if (iRes.status  === 'fulfilled' && iRes.value.success)    setIncome(iRes.value.data);
    if (xRes.status  === 'fulfilled' && xRes.value.success)    setExpenses(xRes.value.data);
    // Settings: only update if we got a real record (don't null it out if call fails)
    if (sRes.status  === 'fulfilled' && sRes.value.success && sRes.value.data) setSettings(sRes.value.data);
    if (sTxRes.status === 'fulfilled' && sTxRes.value.success) setSavingsTx(sTxRes.value.data);
    if (shTxRes.status === 'fulfilled' && shTxRes.value.success) setShareTx(shTxRes.value.data);
    if (lpRes.status === 'fulfilled' && lpRes.value.success) setLoanPayments(lpRes.value.data);
    if (csRes.status === 'fulfilled' && csRes.value.success) setCashSessions(csRes.value.data);
    if (paRes.status === 'fulfilled' && paRes.value.success) setPendingApprovals(paRes.value.data);
    setLoading(false);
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
    setCashSessions([]); setPendingApprovals([]);
  };

  // ── Customers ─────────────────────────────────────────────────────────────────
  const addCustomer      = async (d, f=null) => {
    // Every new registration carries an explicit registry tag; the balance
    // starts locked so a savings balance can only change through the
    // password-gated editor on the member's details page.
    const payload = { balanceLocked: true, ...d };
    const r = await pb.createCustomer(payload, f);
    if (!r.success) return r;
    let rec = r.data;
    // Opening savings balance — money the member already held before the app.
    // Booked as a special "opening" transaction: member balance yes, cash no.
    const opening = Number(d.openingBalance);
    let txDone = false;
    if (opening > 0) {
      const today = new Date().toISOString().slice(0, 10);
      const tx = await pb.createSavingsTransaction({
        customerId: rec.id, memberId: rec.memberId, customerName: rec.name,
        type: 'opening', amount: opening, balanceAfter: opening,
        date: today, created: new Date().toISOString(), updated: new Date().toISOString(),
        description: 'Opening balance (carried in from before the app)',
      });
      if (tx.success) {
        txDone = true;
        const up = await pb.updateCustomer(rec.id, { savings: Math.round(opening * 100) / 100 });
        if (up.success) rec = up.data;
      }
    }
    setCustomers(p => [rec, ...p]);
    // Pull the fresh tx list so the opening balance shows immediately
    // (the realtime subscription alone can lag on first paint).
    if (txDone) {
      const all = await pb.getSavingsTransactions();
      if (all.success) setSavingsTx(all.data);
    }
    await logAction('CUSTOMER_CREATED', 'customers', rec.id, { name: d.name, memberId: d.memberId, book: 'savings', opening: opening > 0 ? opening : 0 });
    return { success: true, data: rec };
  };
  // ── Bulk import from an old copy of the app (Settings → file upload) ──
  // planImport owns the rules: skip when phone AND name both match an
  // existing member; keep a free old memberId, otherwise assign the next
  // M-###. Each row reuses addCustomer, so the old balance books as an
  // opening transaction (books stay balanced) and every member is audited.
  const importOldCustomers = async (rows) => {
    const fresh = await pb.getCustomers();
    const list = (fresh.success ? fresh.data : customers) || [];
    const plan = planImport(rows, list);
    let failed = 0;
    for (const row of plan.toImport) {
      const r = await addCustomer({
        name: row.name,
        phone: String(row.phone || ""),
        memberId: row.finalMemberId,
        registry: "savings",
        joined: row.joined || new Date().toISOString().slice(0, 10),
        status: row.status === "inactive" ? "inactive" : "active",
        address: row.address || "",
        nationalId: row.nationalId || "",
        nextOfKin: row.nextOfKin || "",
        ...(Number(row.customAmount) > 0 ? { customAmount: Number(row.customAmount) } : {}),
        openingBalance: Number(row.savings) || 0,
      });
      if (r.success) list.push(r.data); // same-file duplicates dedupe too
      else failed += 1;
    }
    const imported = plan.toImport.length - failed;
    await logAction("CUSTOMERS_IMPORTED", "customers", "", { imported, skipped: plan.skipped, failed });
    return { success: failed === 0, imported, skipped: plan.skipped, failed };
  };

  // Loan Customers book — own collection, own L- sequence, no savings side.
  const addLoanCustomer  = async (d, f=null) => {
    const payload = { ...d };
    const r = await pb.createLoanCustomer(payload, f);
    if (!r.success) return r;
    const rec = r.data;
    setLoanCustomers(p => [rec, ...p]);
    await logAction('CUSTOMER_CREATED', 'loan_customers', rec.id, { name: d.name, memberId: d.memberId, book: 'loan' });
    return { success: true, data: rec };
  };
  const updateCustomer   = async (id, d, f=null) => { const r = await pb.updateCustomer(id, d, f); if (r.success) setCustomers(p => p.map(c => c.id===id ? r.data : c)); return r; };
  const updateLoanCustomer = async (id, d, f=null) => { const r = await pb.updateLoanCustomer(id, d, f); if (r.success) setLoanCustomers(p => p.map(c => c.id===id ? r.data : c)); return r; };
  const deactivateCustomer = async (id, book = 'savings') => {
    if (book === 'loan') {
      const c = loanCustomers.find(x=>x.id===id);
      const r = await pb.updateLoanCustomer(id, { status: 'inactive' });
      if (r.success) { setLoanCustomers(p => p.map(x => x.id===id ? {...x, status:'inactive'} : x)); await logAction('CUSTOMER_DEACTIVATED', 'loan_customers', id, { name: c?.name }); }
      return r;
    }
    const c = customers.find(x=>x.id===id); const r = await pb.updateCustomer(id, { status: 'inactive' }); if (r.success) { setCustomers(p => p.map(c => c.id===id ? {...c, status:'inactive'} : c)); await logAction('CUSTOMER_DEACTIVATED', 'customers', id, { name: c?.name }); } return r;
  };
  const reactivateCustomer = async (id, book = 'savings') => {
    if (book === 'loan') {
      const c = loanCustomers.find(x=>x.id===id);
      const r = await pb.updateLoanCustomer(id, { status: 'active' });
      if (r.success) { setLoanCustomers(p => p.map(x => x.id===id ? {...x, status:'active'} : x)); await logAction('CUSTOMER_REACTIVATED', 'loan_customers', id, { name: c?.name }); }
      return r;
    }
    const c = customers.find(x=>x.id===id); const r = await pb.updateCustomer(id, { status: 'active' }); if (r.success) { setCustomers(p => p.map(c => c.id===id ? {...c, status:'active'} : c)); await logAction('CUSTOMER_REACTIVATED', 'customers', id, { name: c?.name }); } return r;
  };
  // Permanent delete (only offered on already-deactivated members). Money
  // records block it — orphaned transactions would corrupt derived balances.
  const deleteCustomerRecord = async (id, book = 'savings') => {
    if (book === 'loan') {
      const c = loanCustomers.find(x=>x.id===id);
      if (!c) return { success: false, error: 'Customer not found' };
      if (c.status === 'active') return { success: false, error: 'Deactivate the customer first' };
      const held = loans.filter(l => l.customerId === id);
      if (held.length) return { success: false, error: `Cannot delete — ${c.name} has ${held.length} loan record${held.length>1?'s':''} on file` };
      const r = await pb.deleteLoanCustomer(id);
      if (r.success) { setLoanCustomers(p => p.filter(x => x.id!==id)); await logAction('CUSTOMER_DELETED', 'loan_customers', id, { name: c.name, memberId: c.memberId }); }
      return r;
    }
    const c = customers.find(x=>x.id===id);
    if (!c) return { success: false, error: 'Customer not found' };
    if (c.status === 'active') return { success: false, error: 'Deactivate the customer first' };
    const txs = savingsTransactions.filter(t => t.customerId === id);
    const shx = shareTransactions.filter(t => t.customerId === id);
    if (txs.length || shx.length) {
      return { success: false, error: `Cannot delete — ${c.name} has ${txs.length} savings and ${shx.length} share transaction${(txs.length+shx.length)>1?'s':''} on file` };
    }
    const r = await pb.deleteCustomer(id);
    if (r.success) { setCustomers(p => p.filter(x => x.id!==id)); await logAction('CUSTOMER_DELETED', 'customers', id, { name: c.name, memberId: c.memberId }); }
    return r;
  };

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

  // ── Whole-schedule weekly split ────────────────────────────────────────────
  // Converts EVERY remaining monthly installment into 4 equal weekly payments
  // (due the 7th, 14th, 21st and 28th of its month). Totals never move: each
  // month's principal and interest are divided in integer pesewas so
  // Σ weekly = the original installment to the pesewa. Paid rows untouched.
  const splitScheduleWeekly = async (loanId) => {
    try {
      const loan = loans.find(l => l.id === loanId);
      if (!loan) return { success: false, error: 'Loan not found' };
      if (loan.status !== 'active') return { success: false, error: 'Only active loans can be split' };
      if (loan.scheduleSplit) return { success: false, error: 'This schedule is already split into weekly payments' };
      if (!String(loan.type || '').endsWith('_monthly')) return { success: false, error: 'Only monthly schedules can be split into weekly payments' };

      const sch = await pb.getLoanSchedule(loanId);
      if (!sch.success) return { success: false, error: sch.error || 'Could not load the schedule' };
      const items = sortByPeriod(sch.data);
      const toSplit = items.filter(i => i.status !== 'paid' && i.source !== 'weekly');
      if (!toSplit.length) return { success: false, error: 'No unpaid monthly installments left to split' };

      const kept = items.filter(i => i.status === 'paid' || i.source === 'weekly');
      const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

      // Obligation remaining after the last row that stays put.
      let running = kept.length
        ? Number(kept[kept.length - 1].balance) || 0
        : round2(toSplit.reduce((s, r) => s + Number(r.installment || 0), 0));
      let nextPeriod = kept.length ? Number(kept[kept.length - 1].period) || 0 : 0;
      const newRows = [];
      let months = 0;
      const pad = (n) => String(n).padStart(2, '0');

      for (const row of toSplit) {
        let P = toPesewas(row.principal);
        let A = toPesewas(row.installment);
        const I = toPesewas(row.interest);
        if (A !== P + I) A = P + I; // never trust a drifted installment
        const baseP = Math.floor(P / 4), remP = P - baseP * 4;
        const baseA = Math.floor(A / 4), remA = A - baseA * 4;
        const ym = String(row.dueDate || '').slice(0, 7);
        for (let k = 0; k < 4; k++) {
          const p = baseP + (k < remP ? 1 : 0);
          const a = baseA + (k < remA ? 1 : 0);
          const i = a - p; // ≥ 0 because A ≥ P
          running = Math.max(0, round2(running - fromPesewas(a)));
          newRows.push({
            period: ++nextPeriod,
            dueDate: ym ? `${ym}-${pad(7 + k * 7)}` : row.dueDate,
            principal: fromPesewas(p), interest: fromPesewas(i),
            installment: fromPesewas(a), balance: running,
            status: 'pending', paidAmount: 0,
            loanId, loanRef: loan.loanId, source: 'weekly',
            created: new Date().toISOString(), updated: new Date().toISOString(),
          });
        }
        months++;
      }

      // Invariant: the split must reproduce every pesewa of the old schedule.
      const oldSum = toSplit.reduce((s, r) => s + toPesewas(r.installment), 0);
      const newSum = newRows.reduce((s, r) => s + toPesewas(r.installment), 0);
      if (oldSum !== newSum) return { success: false, error: 'Split would change the total — aborted (nothing was written)' };

      // 1) Remove the old monthly rows (a failure here is recoverable: the
      //    schedule self-heal restores missing periods on the next load).
      for (const row of toSplit) {
        const del = await pb.deleteScheduleItem(row.id);
        if (!del.success) return { success: false, error: del.error || 'Could not remove a monthly installment — split aborted' };
      }
      // 2) Book the weekly rows (createScheduleItems rolls back on failure).
      const created = await pb.createScheduleItems(newRows);
      if (!created.success) return { success: false, error: created.error || 'Could not create the weekly installments' };
      // 3) Mark the loan so the button can never run twice.
      await updateLoan(loanId, { scheduleSplit: 'weekly' });
      await logAction('SCHEDULE_SPLIT_WEEKLY', 'loans', loanId, {
        loanId: loan.loanId, months, weeklyRows: newRows.length,
        oldTotal: fromPesewas(oldSum), newTotal: fromPesewas(newSum),
      });
      return { success: true, data: { months, weeks: newRows.length } };
    } catch (e) {
      return { success: false, error: String(e?.data?.message || e?.message || e) };
    }
  };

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
  // ── Old withdrawals → cycle placement (self-heal, per member) ──
  // History is NEVER converted into cycle records any more — the first
  // deposit opens a fresh Cycle 1 instead (see recordSavingsDeposit). The
  // only repair left: withdrawals recorded before cycle tagging
  // (cycleId = 0) on members who DO have records get attached to the cycle
  // active on their date. Writes only cycleId on transactions — never
  // amounts or balances, never customers.cycles.
  const ensureCyclesForCustomer = async (customerId, opts = {}) => {
    const { reload = true, customer: preCustomer, custTx: preTx } = opts;
    try {
      let c = preCustomer || ((await pb.getCustomers()).data || []).find((x) => x.id === customerId);
      if (!c) return { success: false, error: 'Customer not found', converted: 0 };
      let custTx =
        preTx || ((await pb.getSavingsTransactions()).data || []).filter((t) => t.customerId === customerId);
      const attach = planWithdrawalAttach(c, custTx);
      if (!attach) return { success: true, converted: 0, tagged: 0, customer: c, custTx };
      for (const p of attach.patches) {
        const r = await pb.updateSavingsTransaction(p.id, { cycleId: p.cycleId });
        if (!r.success) return { success: false, error: r.error || 'Could not tag cycle history', converted: 0 };
        const t = custTx.find((x) => x.id === p.id);
        if (t) t.cycleId = p.cycleId; // caller's list stays in sync (same object refs)
      }
      if (reload) await loadAllData({ silent: true });
      return { success: true, converted: 0, tagged: attach.patches.length, customer: c, custTx };
    } catch (e) {
      return { success: false, error: e.message, converted: 0 };
    }
  };

  const recordSavingsDeposit = async (customerId, amount, description, date, opts = {}) => {
    try {
      // Fresh read per chunk: the auto-split loop runs several saves inside one
      // submit, and the React state closure would otherwise re-use a stale balance.
      const c = ((await pb.getCustomers()).data || []).find(x => x.id === customerId);
      if (!c) return { success: false, error: 'Customer not found' };

      // Fresh fetch: React state can lag mid multi-slot auto-split.
      const txList = (await pb.getSavingsTransactions()).data || [];
      const custTx = txList.filter(t => t.customerId === customerId);

      // Attach repair for members who already have records (untagged
      // withdrawals → the cycle active on their date). No history conversion —
      // a member without records starts a FRESH Cycle 1 below.
      const conv = await ensureCyclesForCustomer(customerId, { reload: false, customer: c, custTx });
      if (!conv.success) return { success: false, error: conv.error };

      // FIRST cycle ever: the custom amount must exist before a cycle can
      // open — the deposit splits by it and the cycle records it as the slot
      // size. The UIs collect it in a prompt and re-submit; this is the guard.
      if (normalizeCycles(c).length === 0 && !(Number(c.customAmount) > 0)) {
        return { success: false, needsCustomAmountConfirm: true };
      }

      // Route to the picked cycle. A cycle that filled up mid auto-split falls
      // back to hybrid routing: amount match → first open cycle → nothing.
      const picked = opts.cycleNo != null && Number(opts.cycleNo) > 0 ? Number(opts.cycleNo) : null;
      const openNow = openCyclesFor(c, custTx);
      const pickedOpen = picked != null && openNow.some(cy => cy.no === picked);
      let cycleNo = routeCycle(c, custTx, amount, pickedOpen ? picked : null);

      // No open cycle → THIS deposit opens the next one. The FIRST cycle a
      // member ever gets opens at their customAmount (the guard above makes
      // sure it exists; the save path sizes the deposit chunks by it too);
      // after a completed cycle the next deposit opens the following one at
      // the deposit amount (unchanged — later cycles are set via New cycle).
      let openedCycle = null;
      if (cycleNo == null) {
        const no = nextCycleNo(c, custTx);
        const slot = normalizeCycles(c).length === 0 && Number(c.customAmount) > 0
          ? Number(c.customAmount)
          : Number(amount) || 0;
        const cycles = [...normalizeCycles(c), { no, amount: slot, status: 'open', openedAt: new Date().toISOString() }];
        const ur = await pb.updateCustomer(customerId, { cycles });
        if (!ur.success) return ur;
        // PocketBase silently DROPS unknown fields: if `customers.cycles`
        // doesn't exist in the schema yet, the cycle would never persist and
        // every deposit would fall back to flat uncycled history (rows 1..N
        // with no chips). Fail loudly instead of recording a broken cycle.
        if (!Array.isArray(ur.data?.cycles)) {
          return {
            success: false,
            error: 'Schema out of date: the "cycles" field is missing on customers — run the PocketBase updater (update-pocketbase-schema) first.',
          };
        }
        c.cycles = cycles;
        cycleNo = no;
        openedCycle = { no, amount: slot };
      }

      // Which slot is this deposit in the ROUTED cycle? (that cycle's 31st
      // deposit is the admin cut — auto-split sizes chunks to the cycle amount)
      const cycleTx = custTx.filter(t => cycleIdOf(t) === (cycleNo ?? 0));
      const cyc = getCycleState(cycleTx);
      const isAdminCut = cyc.slotsInCycle === CYCLE_SIZE - 1; // slot #31 of this cycle

      // The balance always comes from EVERY transaction — one account balance.
      const acct = getCycleState(custTx);
      const newBal = isAdminCut ? acct.txBalance : acct.txBalance + Number(amount);
      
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
        performedByName: user?.name ?? user?.username ?? 'Unknown',
        ...(cycleNo ? { cycleId: cycleNo } : {})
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
      
      await logAction('SAVINGS_DEPOSIT', 'savings_transactions', customerId, { amount, newBalance: newBal, isAdminCut, openedCycle: openedCycle?.no, customer: c?.name });
      await loadAllData({ silent: true });
      return {
        success: true,
        newBalance: newBal,
        isAdminCut,
        ...(openedCycle ? { openedCycle, warning: `Cycle ${openedCycle.no} opened at ${fmtCur(openedCycle.amount)} per deposit` } : {}),
      };
    } catch (e) { return { success: false, error: e.message }; }
  };

  const recordSavingsWithdrawal = async (customerId, amount, description, date, opts = {}) => {
    try {
      const c = customers.find(x => x.id === customerId);
      if (!c) return { success: false, error: 'Customer not found' };

      // Reservation = the SUM of every open cycle's slot amount. Members with
      // no open cycle (pre-cycles history included) reserve nothing — their
      // balance is fully available until a cycle opens.
      const txList = (await pb.getSavingsTransactions()).data || [];
      const custTx = txList.filter(t => t.customerId === customerId);
      const cyc = getCycleState(custTx);
      const openCuts = openCyclesFor(c, custTx);
      // Validate against the transaction-derived balance — the exact number the hero
      // shows. The raw savings field can drift on imported/legacy data; the screen
      // must never disagree with what is actually withdrawable.
      const balance = cyc.txBalance;
      const cut = openCuts.reduce((sum, cy) => sum + (Number(cy.amount) || 0), 0);
      const available = Math.max(0, balance - cut);
      const typed = Number(amount);
      // Cycle-view withdrawals carry the cycle the member had open; teller /
      // approval paths pass none and keep the original (untagged) behaviour.
      const cycleNo = Number(opts.cycleNo) > 0 ? Number(opts.cycleNo) : null;
      const cycleTag = cycleNo ? { cycleId: cycleNo } : {};
      const isFullBalance = balance > 0 && Math.abs(typed - balance) < 0.001;
      // ANY full-balance request on an open cycle asks the admin about the cut
      const promptable = isFullBalance && openCuts.length > 0 && cut > 0;
      // Cut-zone partial (member view only): the payout would leave the
      // reserved cut as the only money behind (balance − typed ≤ cut) without
      // being a full-balance request — the admin decides whether what's left
      // sweeps to admin income or stays in the cycle as client balance.
      const partialZone =
        cycleNo != null && cut > 0 && balance - cut > 0.001 &&
        typed >= balance - cut - 0.001 && typed < balance - 0.001;
      const cutsList = openCuts.map(cy => ({
        label: cy.legacy ? `Cycle ${cy.labelNo}` : `Cycle ${cy.no}`,
        amount: Number(cy.amount) || 0,
        count: cy.count,
      }));

      // Full-balance request on an open cycle: the admin decides about the cut
      if (promptable && opts.includeCut == null) {
        return {
          success: false, needsCutConfirm: true, mode: 'full', cycleNo, cut, balance, payout: balance - cut, slotsInCycle: cyc.slotsInCycle,
          cuts: cutsList,
        };
      }

      // Cut-zone partial: pay the typed amount; the remainder is the question
      if (partialZone && opts.includeCut == null) {
        return {
          success: false, needsCutConfirm: true, mode: 'partial', cycleNo, cut, balance,
          residual: balance - typed, payout: typed, slotsInCycle: cyc.slotsInCycle,
          cuts: cutsList,
        };
      }

      // Anything above the available balance stays protected
      // (6–30 slot full withdrawals keep being blocked by the reservation)
      const sanctioned = (promptable || partialZone) && opts.includeCut != null;
      if (typed > available + 0.001 && !sanctioned) {
        return {
          success: false,
          error: cut > 0
            ? `Insufficient available balance. ${fmtCur(cut)} is reserved for admin's cut until the 31st deposit.`
            : `Insufficient available balance. Only ${fmtCur(balance)} is available.`,
        };
      }

      const user = pb.getCurrentUser();
      const txDate = date || new Date().toISOString().split('T')[0];
      const newBal = Math.max(0, balance - typed);

      // Include: pay balance − cut, sweep the cut out of savings into income (balance → 0; the cycle stays open and continues)
      if (promptable && opts.includeCut === true) {
        const payout = balance - cut;
        const r = await pb.updateCustomer(customerId, { savings: 0 });
        if (!r.success) return r;
        await pb.createSavingsTransaction({ customerId, customerName: c.name, memberId: c.memberId, type: 'withdrawal', amount: payout, description: description || 'Savings withdrawal', date: txDate, balanceAfter: cut, performedBy: user?.id ?? '', performedByName: user?.name ?? user?.username ?? 'Unknown', ...cycleTag });
        await pb.createSavingsTransaction({ customerId, customerName: c.name, memberId: c.memberId, type: 'withdrawal', amount: cut, description: '[ADMIN CUT] Early exit cut — included by admin', date: txDate, balanceAfter: 0, performedBy: user?.id ?? '', performedByName: user?.name ?? user?.username ?? 'Unknown', ...cycleTag });
        await pb.createIncome({ category: 'Savings Admin Cut', amount: cut, description: `Early exit cut - ${c.name} (${c.memberId})`, date: txDate });
        setCustomers(p => p.map(x => x.id === customerId ? { ...x, savings: 0 } : x));
        await logAction('SAVINGS_WITHDRAWAL', 'savings_transactions', customerId, { amount: typed, payout, adminCut: cut, includeCut: true, newBalance: 0, customer: c?.name });
        await loadAllData({ silent: true });
        return { success: true, newBalance: 0, cutApplied: cut, payout };
      }

      // Cut-zone partial include: pay exactly what was requested; sweep the
      // remaining balance (≤ the reserved cut) to admin income.
      if (partialZone && opts.includeCut === true) {
        const payout = typed;
        const residual = balance - typed;
        const r = await pb.updateCustomer(customerId, { savings: Math.max(0, balance - payout - residual) });
        if (!r.success) return r;
        await pb.createSavingsTransaction({ customerId, customerName: c.name, memberId: c.memberId, type: 'withdrawal', amount: payout, description: description || 'Savings withdrawal', date: txDate, balanceAfter: residual, performedBy: user?.id ?? '', performedByName: user?.name ?? user?.username ?? 'Unknown', ...cycleTag });
        await pb.createSavingsTransaction({ customerId, customerName: c.name, memberId: c.memberId, type: 'withdrawal', amount: residual, description: '[ADMIN CUT] Early exit cut — included by admin', date: txDate, balanceAfter: 0, performedBy: user?.id ?? '', performedByName: user?.name ?? user?.username ?? 'Unknown', ...cycleTag });
        await pb.createIncome({ category: 'Savings Admin Cut', amount: residual, description: `Early exit cut - ${c.name} (${c.memberId})`, date: txDate });
        setCustomers(p => p.map(x => x.id === customerId ? { ...x, savings: Math.max(0, balance - payout - residual) } : x));
        await logAction('SAVINGS_WITHDRAWAL', 'savings_transactions', customerId, { amount: typed, payout, adminCut: residual, includeCut: true, partial: true, newBalance: 0, customer: c?.name });
        await loadAllData({ silent: true });
        return { success: true, newBalance: 0, cutApplied: residual, payout };
      }

      // Normal path: partials, between-cycle withdrawals, and exclude-cut full withdrawals
      const r = await pb.updateCustomer(customerId, { savings: newBal });
      if (!r.success) return r;
      await pb.createSavingsTransaction({ customerId, customerName: c.name, memberId: c.memberId, type: 'withdrawal', amount: typed, description: description || 'Savings withdrawal', date: txDate, balanceAfter: newBal, performedBy: user?.id ?? '', performedByName: user?.name ?? user?.username ?? 'Unknown', ...cycleTag });
      setCustomers(p => p.map(x => x.id === customerId ? { ...x, savings: newBal } : x));
      await logAction('SAVINGS_WITHDRAWAL', 'savings_transactions', customerId, { amount: typed, newBalance: newBal, adminCutIncluded: promptable || partialZone ? opts.includeCut === true : undefined, customer: c?.name });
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

  // ── Teller desk: cash drawer + supervisor approvals ────────────────────────
  const openCashSession = async ({ openingFloat }) => {
    const user = pb.getCurrentUser();
    const r = await pb.createCashSession({
      tellerId: user?.id ?? '', tellerName: user?.name ?? user?.username ?? 'Unknown',
      date: new Date().toISOString().split('T')[0],
      openingFloat: Number(openingFloat || 0),
      status: 'open', countedCash: 0, variance: 0, note: '',
      openedAt: new Date().toISOString(), closedAt: '',
    });
    if (r.success) {
      setCashSessions(p => [r.data, ...p]);
      await logAction('CASH_DRAWER_OPENED', 'cash_sessions', r.data.id, { float: Number(openingFloat || 0) });
    }
    return r;
  };

  const closeCashSession = async (id, { countedCash, variance, note = '' }) => {
    const r = await pb.updateCashSession(id, {
      status: 'closed', countedCash: Number(countedCash || 0), variance: Number(variance || 0),
      note, closedAt: new Date().toISOString(),
    });
    if (r.success) {
      setCashSessions(p => p.map(s => s.id === id ? r.data : s));
      await logAction('CASH_DRAWER_CLOSED', 'cash_sessions', id, { counted: Number(countedCash || 0), variance: Number(variance || 0) });
    }
    return r;
  };

  const submitTellerApproval = async (payload) => {
    const user = pb.getCurrentUser();
    const r = await pb.createPendingApproval({
      ...payload,
      tellerId: user?.id ?? '', tellerName: user?.name ?? user?.username ?? 'Unknown',
      status: 'pending', decidedBy: '', decidedByName: '', decidedAt: '', receiptNo: '',
    });
    if (r.success) {
      setPendingApprovals(p => [r.data, ...p]);
      await logAction('APPROVAL_REQUESTED', 'pending_approvals', r.data.id, { type: payload.type, amount: payload.amount, member: payload.memberName });
    }
    return r;
  };

  // Approve = post the transaction now; reject = close without touching money.
  const decideApproval = async (approval, decision) => {
    const user = pb.getCurrentUser();
    const stamp = { decidedBy: user?.id ?? '', decidedByName: user?.name ?? user?.username ?? 'Unknown', decidedAt: new Date().toISOString() };
    if (decision === 'rejected') {
      const r = await pb.updatePendingApproval(approval.id, { ...stamp, status: 'rejected' });
      if (r.success) {
        setPendingApprovals(p => p.map(a => a.id === approval.id ? r.data : a));
        await logAction('APPROVAL_REJECTED', 'pending_approvals', approval.id, { type: approval.type, amount: approval.amount });
      }
      return r;
    }
    let exec;
    if (approval.type === 'deposit') exec = await recordSavingsDeposit(approval.customerId, Number(approval.amount), approval.note, new Date().toISOString().split('T')[0]);
    else if (approval.type === 'withdrawal') exec = await recordSavingsWithdrawal(approval.customerId, Number(approval.amount), approval.note, new Date().toISOString().split('T')[0]);
    else exec = await recordLoanPayment(approval.loanId, Number(approval.amount), approval.scheduleItemId, approval.note);
    if (!exec?.success) return { success: false, error: exec?.error || 'Could not post the approved transaction' };
    const r = await pb.updatePendingApproval(approval.id, { ...stamp, status: 'approved', receiptNo: exec.receiptNo || '' });
    if (r.success) setPendingApprovals(p => p.map(a => a.id === approval.id ? r.data : a));
    await logAction('APPROVAL_APPROVED', 'pending_approvals', approval.id, { type: approval.type, amount: approval.amount, receiptNo: exec.receiptNo || '' });
    return { success: true, exec };
  };

  const value = {
    isAuthenticated, loading, login, logout, currentUser,
    userRole: currentUser?.role ?? 'admin',
    customers, loanCustomers, loans, employees, income, expenses, settings, savingsTransactions, shareTransactions, loanPayments,
    cashSessions, pendingApprovals,
    addCustomer, importOldCustomers, addLoanCustomer, updateCustomer, updateLoanCustomer, deactivateCustomer, reactivateCustomer, deleteCustomerRecord,
    addLoan, updateLoan, approveLoan, rejectLoan, closeLoan, recordLoanPayment, splitScheduleWeekly,
    recordSavingsDeposit, recordSavingsWithdrawal, updateSavingsTransaction,
    ensureCyclesForCustomer,
    openCashSession, closeCashSession, submitTellerApproval, decideApproval,
    buyShares, sellShares,
    addEmployee, updateEmployee, dismissEmployee, reinstateEmployee,
    addIncome, addExpense, deleteIncome, deleteExpense,
    updateSettings,
    refreshData: loadAllData,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components -- context hook, not a component
export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}