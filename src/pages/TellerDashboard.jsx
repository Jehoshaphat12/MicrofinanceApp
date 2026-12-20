import { useState, useMemo } from "react";
import { useApp } from "../contexts/AppContext";
import { styles } from "../utils/styles";
import Icon from "../components/common/Icon";
import { printReceipt, printSavingsReceipt } from "../utils/exportExcel";
import { buildRepaymentReceipt } from "../utils/receipts";
import { fmtDate } from "../utils/formatters";
import pb from "../services/pocketbase";
import { normalizeCycles } from "../utils/savingsCycles";

/**
 * Teller Desk — the industry-standard teller home.
 * Replaces the admin Dashboard for users with the `teller` role:
 * quick actions (deposit / withdrawal / loan repayment), cash drawer
 * (opening float → end-of-day count), daily limits, and supervisor
 * approvals for over-threshold transactions.
 */

const todayStr = () => new Date().toISOString().split("T")[0];

const TX_TYPES = [
  { id: "deposit",    label: "Deposit",        color: "#10b981", icon: "arrow-up" },
  { id: "withdrawal", label: "Withdrawal",     color: "#ef4444", icon: "arrow-down" },
  { id: "repayment",  label: "Loan Repayment", color: "#2d76ff", icon: "loans" },
];

export default function TellerDashboard({ showToast }) {
  const {
    currentUser, settings, customers, loanCustomers, loans, savingsTransactions, loanPayments,
    cashSessions, pendingApprovals,
    recordSavingsDeposit, recordSavingsWithdrawal, recordLoanPayment,
    openCashSession, closeCashSession, submitTellerApproval, updateCustomer,
  } = useApp();

  // ── Transaction window state ──
  const [txOpen, setTxOpen] = useState(false);           // savings deposit / withdrawal modal
  const [repayOpen, setRepayOpen] = useState(false);     // loan repayment modal (separate)
  const [txType, setTxType] = useState("deposit");
  const [memberQ, setMemberQ] = useState("");
  const [cust, setCust] = useState(null);
  const [loan, setLoan] = useState(null);
  const [payItem, setPayItem] = useState(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  // First-cycle gate at the desk: set when the picked member has savings
  // history but no custom amount — the teller enters the slot size here.
  const [deskPrompt, setDeskPrompt] = useState(null); // { value }

  // ── Receipt + drawer state ──
  const [receipt, setReceipt] = useState(null);
  const [drawerMode, setDrawerMode] = useState(null); // "open" | "close"
  const [floatVal, setFloatVal] = useState("");
  const [countVal, setCountVal] = useState("");

  const tellerId = currentUser?.id || "";
  const today = todayStr();
  const [todayTab, setTodayTab] = useState("savings"); // savings (dep/wd) ↔ loans (repayments)
  const fmtCur = (n) =>
    `${settings?.currency || "GHS"} ${Number(n || 0).toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  // ── Today's transactions (this teller only) ──
  const myTx = useMemo(() => {
    const s = savingsTransactions
      .filter((t) => t.date === today && (t.performedBy || "") === tellerId)
      .map((t) => ({
        id: t.id, kind: t.type, member: t.customerName, memberId: t.memberId,
        amount: Number(t.amount || 0), balance: t.balanceAfter, receipt: "—",
        created: t.created || `${t.date}T00:00:00`,
        raw: t,
      }));
    const p = loanPayments
      .filter((x) => String(x.date || "") === today && (x.tellerId || "") === tellerId)
      .map((x) => ({
        id: x.id, kind: "repayment", member: x.customer, memberId: "",
        amount: Number(x.amount || 0), balance: x.balanceAfter, receipt: x.receiptNo || "—",
        created: x.created || `${x.date}T00:00:00`,
        raw: x,
      }));
    return [...s, ...p].sort((a, b) => String(b.created).localeCompare(String(a.created)));
  }, [savingsTransactions, loanPayments, tellerId, today]);

  // Toggle view: savings (deposits & withdrawals) ↔ loans (repayments)
  const shownTx = myTx.filter((t) =>
    todayTab === "savings"
      ? t.kind === "deposit" || t.kind === "withdrawal"
      : t.kind === "repayment"
  );

  const deposits = myTx.filter((t) => t.kind === "deposit").reduce((n, t) => n + t.amount, 0);
  const withdrawals = myTx.filter((t) => t.kind === "withdrawal").reduce((n, t) => n + t.amount, 0);
  const repayments = myTx.filter((t) => t.kind === "repayment").reduce((n, t) => n + t.amount, 0);
  const processedTotal = deposits + withdrawals + repayments;

  // ── Cash drawer ──
  const openSession = cashSessions.find((s) => s.tellerId === tellerId && s.date === today && s.status === "open");
  const closedSession = cashSessions.find((s) => s.tellerId === tellerId && s.date === today && s.status === "closed");
  const expectedCash = openSession
    ? Number(openSession.openingFloat || 0) + deposits + repayments - withdrawals
    : null;

  // ── Controls (settings-driven) ──
  const limit = Number(settings?.tellerDailyLimit || 0);
  const threshold = Number(settings?.tellerApprovalThreshold || 0);
  const pendingMine = pendingApprovals.filter((a) => a.status === "pending" && a.tellerId === tellerId);

  // ── Member search ──
  // Repayment modal reads the loan_customers book; every savings modal reads
  // the customers book. Two separate books — no member crosses over.
  const memberMatches = useMemo(() => {
    const q = memberQ.trim().toLowerCase();
    const base = repayOpen
      ? (loanCustomers || [])
      : (customers || []);
    const list = q
      ? base.filter((c) => (c.name || "").toLowerCase().includes(q) || (c.memberId || "").toLowerCase().includes(q))
      : base;
    return list.slice(0, 6);
  }, [memberQ, customers, loanCustomers, repayOpen]);

  const activeLoans = cust ? loans.filter((l) => l.customerId === cust.id && l.status === "active") : [];

  // ── Open the transaction window ──
  // Deposit/withdrawal share the savings modal; repayment opens its OWN modal.
  const openTx = (type) => {
    setTxType(type);
    setMemberQ(""); setCust(null); setLoan(null); setPayItem(null);
    setAmount(""); setNote("");
    if (type === "repayment") {
      setTxOpen(false);
      setRepayOpen(true);
    } else {
      setRepayOpen(false);
      setTxOpen(true);
    }
  };

  const pickMember = (c) => {
    setCust(c); setLoan(null); setPayItem(null); setMemberQ(""); setAmount("");
  };

  const pickLoan = async (l) => {
    setLoan(l); setPayItem(null); setAmount("");
    const r = await pb.getLoanSchedule(l.id);
    const items = (r.success ? r.data : []).slice().sort((a, b) => a.period - b.period);
    const next = items.find((i) => i.status !== "paid");
    if (!next) {
      showToast?.("This loan has no unpaid period");
      setLoan(null);
      return;
    }
    setPayItem(next);
    setAmount(String(next.installment));
  };

  // ── Submit ──
  const submitTx = async (skipGate) => {
    const amt = Number(amount);
    if (!cust) return showToast?.("Select a member first");
    if (!(amt > 0)) return showToast?.("Enter a valid amount");
    if (limit > 0 && processedTotal + amt > limit) {
      return showToast?.(`Daily limit reached — today you've processed ${fmtCur(processedTotal)} of ${fmtCur(limit)}`);
    }

    // Over threshold → supervisor approval queue (nothing executes yet)
    if (threshold > 0 && amt > threshold) {
      if (txType === "repayment" && (!loan || !payItem)) return showToast?.("Select a loan first");
      setBusy(true);
      const r = await submitTellerApproval({
        type: txType,
        customerId: cust.id, memberId: cust.memberId || "", memberName: cust.name || "",
        loanId: loan?.id || "", loanRef: loan?.loanId || "",
        scheduleItemId: payItem?.id || "",
        amount: amt, note: note || "",
      });
      setBusy(false);
      if (!r.success) return showToast?.(r.error || "Could not submit for approval");
      showToast?.(`Sent to supervisor for approval — ${fmtCur(amt)}`);
      setTxOpen(false);
      return;
    }

    // Within limits → execute now
    if (txType === "repayment") {
      if (!loan || !payItem) return showToast?.("Select a loan first");
      if (Math.abs(amt - Number(payItem.installment)) > 0.005) {
        return showToast?.(`Repayment must be the exact due amount (${fmtCur(payItem.installment)})`);
      }
    }
    // First-ever cycle deposit with no custom amount → the teller sets the
    // slot size here (same rule as the admin deposit modal) before recording.
    if (txType === "deposit" && !skipGate) {
      const liveC = (customers || []).find((c) => c.id === cust.id) || cust;
      const hasCycles = normalizeCycles(liveC).length > 0;
      const noCustom = !(Number(liveC.customAmount) > 0);
      if (!hasCycles && noCustom) {
        setDeskPrompt({ value: "" });
        return;
      }
    }
    setBusy(true);
    let res;
    if (txType === "deposit") res = await recordSavingsDeposit(cust.id, amt, note, today);
    else if (txType === "withdrawal") res = await recordSavingsWithdrawal(cust.id, amt, note, today);
    else res = await recordLoanPayment(loan.id, amt, payItem.id, note);
    setBusy(false);
    if (!res?.success) {
      // Defensive: a fresh read says the gate still applies (state was stale).
      if (res?.needsCustomAmountConfirm) {
        setDeskPrompt({ value: "" });
        return;
      }
      return showToast?.(res?.error || "Transaction failed");
    }

    const rc = res.receiptNo || `RCP-${Date.now().toString().slice(-7)}`;
    setReceipt({
      title: txType === "repayment" ? "Loan Repayment Receipt" : txType === "deposit" ? "Deposit Receipt" : "Withdrawal Receipt",
      // Savings receipts print as the ORIGINAL two-copy deposit-time
      // document (printSavingsReceipt); repayments keep the card receipt.
      ...(txType !== "repayment"
        ? {
            rich: {
              isDeposit: txType === "deposit",
              member: { name: cust.name, memberId: cust.memberId || "" },
              amount: amt,
              newBalance: Number(res.newBalance ?? 0),
              description: note || "",
              date: fmtDate(today),
            },
          }
        : {}),
      fields: [
        { label: "Receipt No", value: rc },
        { label: "Member", value: `${cust.name} (${cust.memberId})` },
        ...(txType === "repayment" ? [{ label: "Loan", value: loan.loanId }, { label: "Period", value: String(payItem.period) }] : []),
        { label: "Amount", value: fmtCur(amt) },
        {
          label: txType === "repayment" ? "Loan Balance After" : "Savings Balance After",
          value: fmtCur(res.newBalance ?? 0),
        },
        { label: "Teller", value: currentUser?.name || "" },
        { label: "Date", value: new Date().toLocaleString() },
        ...(res.warning ? [{ label: "Note", value: res.warning }] : []),
      ],
      footer: "Thank you for your transaction",
      institutionName: settings?.institutionName || "Microfinance",
      logo: txType === "repayment" ? (settings?.loansPrintLogo || "") : (settings?.savingsPrintLogo || ""),
    });
    setTxOpen(false);
    setRepayOpen(false);
    showToast?.(`${txType === "repayment" ? "Repayment" : txType === "deposit" ? "Deposit" : "Withdrawal"} of ${fmtCur(amt)} processed`);
  };

  // Desk gate confirm: write the custom amount, then re-run the deposit
  // (skipGate — the server read inside recordSavingsDeposit is now fresh).
  const confirmDeskAmount = async () => {
    const v = deskPrompt?.value;
    if (!(Number(v) > 0)) return showToast?.("Enter a valid amount");
    setBusy(true);
    const r = await updateCustomer(cust.id, { customAmount: Number(v) });
    setBusy(false);
    if (!r.success) return showToast?.(r.error || "Could not set custom amount");
    setDeskPrompt(null);
    await submitTx(true);
  };

  // ── Drawer open / close ──
  const doOpenDrawer = async () => {
    const f = Number(floatVal);
    if (!(f >= 0) || floatVal === "") return showToast?.("Enter the opening float");
    setBusy(true);
    const r = await openCashSession({ openingFloat: f });
    setBusy(false);
    if (!r.success) return showToast?.(r.error || "Could not open drawer");
    setDrawerMode(null); setFloatVal("");
    showToast?.(`Drawer opened — float ${fmtCur(f)}`);
  };

  const doCloseDrawer = async () => {
    const counted = Number(countVal);
    if (countVal === "" || !(counted >= 0)) return showToast?.("Enter the counted cash");
    const variance = Math.round((counted - expectedCash) * 100) / 100;
    setBusy(true);
    const r = await closeCashSession(openSession.id, { countedCash: counted, variance, note: "" });
    setBusy(false);
    if (!r.success) return showToast?.(r.error || "Could not close drawer");
    setDrawerMode(null); setCountVal("");
    showToast?.(
      variance === 0
        ? `Drawer closed — balanced at ${fmtCur(counted)}`
        : `Drawer closed — ${variance < 0 ? "short" : "over"} by ${fmtCur(Math.abs(variance))}`,
    );
  };

  const dateLabel = new Date().toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" });
  const overThreshold = threshold > 0 && Number(amount || 0) > threshold;

  return (
    <div data-testid="teller-dashboard">
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap", marginBottom: 20 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: "var(--text-primary)" }}>Teller Desk</h2>
          <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--text-subtle)" }}>
            {dateLabel} · {currentUser?.name}
          </p>
        </div>
      </div>

      {/* KPI row */}
      <div className="stats-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 16, marginBottom: 20 }}>
        <div style={styles.statCard}>
          <div style={styles.statLabel}>Processed Today</div>
          <div style={styles.statValue}>{fmtCur(processedTotal)}</div>
          <div style={styles.statSub}>{myTx.length} transaction{myTx.length === 1 ? "" : "s"}</div>
        </div>
        <div style={styles.statCard}>
          <div style={styles.statLabel}>Cash in Drawer</div>
          <div style={{ ...styles.statValue, color: "#001878" }}>
            {openSession ? fmtCur(expectedCash) : "—"}
          </div>
          <div style={styles.statSub}>{openSession ? "Drawer open" : closedSession ? "Drawer closed" : "Not opened yet"}</div>
        </div>
        <div style={styles.statCard}>
          <div style={styles.statLabel}>Awaiting Approval</div>
          <div style={{ ...styles.statValue, color: pendingMine.length ? "#d97706" : "var(--text-primary)" }}>
            {pendingMine.length}
          </div>
          <div style={styles.statSub}>{pendingMine.length ? "with supervisor" : "nothing pending"}</div>
        </div>
        <div style={styles.statCard}>
          <div style={styles.statLabel}>Daily Limit</div>
          <div style={styles.statValue}>{limit > 0 ? fmtCur(processedTotal) : "No limit"}</div>
          <div style={styles.statSub}>{limit > 0 ? `of ${fmtCur(limit)}` : "set in Settings"}</div>
        </div>
      </div>

      {/* Quick actions */}
      <div style={{ ...styles.card, display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center", marginBottom: 20 }}>
        <span style={{ fontWeight: 700, color: "var(--text-primary)", marginRight: 4 }}>Quick actions</span>
        {TX_TYPES.map((t) => (
          <button
            key={t.id}
            data-testid={`teller-action-${t.id}`}
            onClick={() => openTx(t.id)}
            style={{ ...styles.btnPrimary, background: t.color, boxShadow: "none" }}
          >
            <Icon name={t.icon} size={16} /> {t.label}
          </button>
        ))}
      </div>

      {/* Drawer + pending approvals */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16, marginBottom: 20 }}>
        {/* Cash drawer */}
        <div style={styles.card} data-testid="teller-drawer-panel">
          <h3 style={styles.cardTitle}>Cash Drawer</h3>
          {openSession ? (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", fontSize: 14 }}>
                <span style={{ color: "var(--text-muted)" }}>Opening float</span>
                <strong>{fmtCur(openSession.openingFloat)}</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", fontSize: 14, borderBottom: "1px solid var(--border-lighter)" }}>
                <span style={{ color: "var(--text-muted)" }}>Cash in / out today</span>
                <strong style={{ color: "#10b981" }}>+{fmtCur(deposits + repayments)}</strong>{" "}
                <strong style={{ color: "#ef4444" }}>−{fmtCur(withdrawals)}</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", padding: "12px 0", fontSize: 15 }}>
                <span style={{ color: "var(--text-primary)", fontWeight: 700 }}>Expected cash</span>
                <strong style={{ color: "#001878", fontSize: 17 }}>{fmtCur(expectedCash)}</strong>
              </div>
              <button
                data-testid="teller-close-drawer"
                onClick={() => { setCountVal(""); setDrawerMode("close"); }}
                style={{ ...styles.btnPrimary, width: "100%" }}
              >
                End of day count
              </button>
            </div>
          ) : closedSession ? (
            <div data-testid="teller-drawer-closed">
              <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", fontSize: 14 }}>
                <span style={{ color: "var(--text-muted)" }}>Counted cash</span>
                <strong>{fmtCur(closedSession.countedCash)}</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", fontSize: 14 }}>
                <span style={{ color: "var(--text-muted)" }}>Variance</span>
                <strong style={{ color: Number(closedSession.variance) === 0 ? "#178361" : "#d97706" }}>
                  {Number(closedSession.variance) === 0 ? "Balanced" : fmtCur(Math.abs(closedSession.variance))}
                  {Number(closedSession.variance) !== 0 && (Number(closedSession.variance) < 0 ? " short" : " over")}
                </strong>
              </div>
              <p style={{ margin: "8px 0 0", fontSize: 12, color: "var(--text-subtle)" }}>
                Drawer closed at {new Date(closedSession.closedAt || closedSession.updated || 0).toLocaleTimeString()}
              </p>
            </div>
          ) : (
            <div>
              <p style={{ margin: "0 0 12px", fontSize: 14, color: "var(--text-muted)" }}>
                Declare your opening float to start the day's cash till.
              </p>
              <button
                data-testid="teller-open-drawer"
                onClick={() => { setFloatVal(""); setDrawerMode("open"); }}
                style={{ ...styles.btnPrimary, width: "100%" }}
              >
                Open drawer
              </button>
            </div>
          )}
        </div>

        {/* Pending approvals (own) */}
        <div style={styles.card} data-testid="teller-pending-list">
          <h3 style={styles.cardTitle}>Awaiting Supervisor Approval</h3>
          {pendingMine.length === 0 ? (
            <p style={{ margin: 0, fontSize: 14, color: "var(--text-subtle)" }}>
              Nothing pending. Transactions over {threshold > 0 ? fmtCur(threshold) : "the threshold"} will appear here.
            </p>
          ) : (
            pendingMine.map((a) => (
              <div key={a.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0", borderBottom: "1px solid var(--border-lighter)", gap: 10 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)", textTransform: "capitalize" }}>
                    {a.type} · {fmtCur(a.amount)}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>
                    {a.memberName}{a.loanRef ? ` · ${a.loanRef}` : ""}
                  </div>
                </div>
                <span style={{ ...styles.badge, background: "#d9770622", color: "#d97706", flexShrink: 0 }}>Pending</span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Today's transactions — toggle: savings ↔ loans */}
      <div style={styles.card}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
          <h3 style={{ ...styles.cardTitle, margin: 0 }}>My Transactions Today</h3>
          <div className="tabs-container">
            <button
              className={`tab-btn ${todayTab === "savings" ? "active" : ""}`}
              data-testid="teller-today-tab-savings"
              onClick={() => setTodayTab("savings")}
            >
              Savings
            </button>
            <button
              className={`tab-btn ${todayTab === "loans" ? "active" : ""}`}
              data-testid="teller-today-tab-loans"
              onClick={() => setTodayTab("loans")}
            >
              Loans
            </button>
          </div>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table style={styles.table} data-testid="teller-today-table">
            <thead>
              <tr>
                <th style={styles.th}>Type</th>
                <th style={styles.th}>Member</th>
                <th style={styles.th}>Amount</th>
                <th style={styles.th}>Balance After</th>
                <th style={styles.th}>Receipt</th>
                <th style={styles.th}>Print</th>
              </tr>
            </thead>
            <tbody>
              {shownTx.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ ...styles.td, textAlign: "center", color: "var(--text-subtle)", padding: 28 }}>
                    {todayTab === "savings"
                      ? "No savings transactions yet today"
                      : "No repayments yet today"}
                  </td>
                </tr>
              ) : (
                shownTx.map((t) => (
                  <tr key={`${t.kind}-${t.id}`}>
                    <td style={styles.td}>
                      <span
                        style={{
                          ...styles.badge,
                          background: t.kind === "deposit" ? "#10b98122" : t.kind === "withdrawal" ? "#ef444422" : "#2d76ff22",
                          color: t.kind === "deposit" ? "#10b981" : t.kind === "withdrawal" ? "#ef4444" : "#2d76ff",
                          textTransform: "capitalize",
                        }}
                      >
                        {t.kind}
                      </span>
                    </td>
                    <td style={{ ...styles.td, fontWeight: 600, color: "var(--text-primary)" }}>
                      {t.member}{t.memberId ? ` (${t.memberId})` : ""}
                    </td>
                    <td style={{ ...styles.td, fontWeight: 700 }}>{fmtCur(t.amount)}</td>
                    <td style={styles.td}>{fmtCur(t.balance)}</td>
                    <td style={styles.td}>{t.receipt}</td>
                    <td style={styles.td}>
                      <button
                        className="btn-export"
                        style={{ padding: "6px 10px", fontSize: 12 }}
                        data-testid={`teller-today-print-${t.kind}-${t.id}`}
                        onClick={() =>
                          t.kind === "repayment"
                            ? printReceipt(buildRepaymentReceipt(t.raw, settings))
                            : printSavingsReceipt({
                                institutionName: settings?.savingsPrintName || settings?.institutionName || "Microfinance",
                                institutionAddress: settings?.address || "",
                                institutionPhone: settings?.phone || "",
                                logo: settings?.savingsPrintLogo || "",
                                isDeposit: t.raw.type !== "withdrawal",
                                member: { name: t.raw.customerName || t.member || "", memberId: t.raw.memberId || t.memberId || "" },
                                amount: Number(t.raw.amount || 0),
                                newBalance: Number(t.raw.balanceAfter || 0),
                                description: t.raw.description || "",
                                date: fmtDate(t.raw.date || t.raw.created),
                              })
                        }
                      >
                        <Icon name="printer" size={13} /> Print
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Transaction window ── */}
      {txOpen && (
        <div style={styles.overlay} data-testid="teller-tx-modal" onClick={() => setTxOpen(false)}>
          <div style={{ ...styles.modal, maxWidth: 480, position: "relative" }} onClick={(e) => e.stopPropagation()}>
            {/* First-cycle gate: block the deposit until a slot size exists */}
            {deskPrompt && (
              <div
                data-testid="customamount-prompt"
                style={{ position: "absolute", inset: 0, background: "var(--bg-primary)", borderRadius: 12, zIndex: 5, display: "flex", flexDirection: "column", justifyContent: "center", padding: 20 }}
              >
                <h3 style={{ ...styles.modalTitle, margin: "0 0 6px" }}>Set custom amount</h3>
                <p style={{ fontSize: 13, color: "var(--text-muted)", margin: "0 0 12px" }}>
                  {cust?.name} has no custom amount yet. Enter the slot size for this member's first cycle deposit.
                </p>
                <label style={styles.label}>Custom amount</label>
                <input
                  type="number"
                  min="1"
                  step="any"
                  autoFocus
                  data-testid="customamount-input"
                  value={deskPrompt.value}
                  onChange={(e) => setDeskPrompt({ ...deskPrompt, value: e.target.value })}
                  onKeyDown={(e) => { if (e.key === "Enter") confirmDeskAmount(); }}
                  style={{ ...styles.input, marginBottom: 12 }}
                />
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    data-testid="customamount-confirm"
                    disabled={busy}
                    onClick={confirmDeskAmount}
                    style={{ ...styles.btnPrimary, flex: 1 }}
                  >
                    Confirm
                  </button>
                  <button
                    onClick={() => setDeskPrompt(null)}
                    style={{ flex: 1, padding: "10px 14px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--bg-secondary)", color: "var(--text-secondary)", fontWeight: 700, cursor: "pointer" }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <h3 style={{ ...styles.modalTitle, margin: 0 }}>New Transaction</h3>
              <button aria-label="Close" onClick={() => setTxOpen(false)} style={styles.modalClose}>
                <Icon name="x" size={18} />
              </button>
            </div>

            {/* Type segmented control — savings only (repayment has its own modal) */}
            <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
              {TX_TYPES.filter((t) => t.id !== "repayment").map((t) => (
                <button
                  key={t.id}
                  onClick={() => { setTxType(t.id); setLoan(null); setPayItem(null); setAmount(""); }}
                  style={{
                    flex: 1, padding: "9px 6px", borderRadius: 10, fontSize: 13, fontWeight: 700,
                    border: "1px solid var(--border)",
                    background: txType === t.id ? t.color : "var(--bg-secondary)",
                    color: txType === t.id ? "#fff" : "var(--text-secondary)",
                    cursor: "pointer",
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Member picker */}
            {!cust ? (
              <div style={{ marginBottom: 14 }}>
                <label style={styles.label}>Member</label>
                <div className="search-box" style={{ ...styles.searchBox, marginBottom: 8 }}>
                  <Icon name="search" size={15} />
                  <input
                    style={styles.searchInput}
                    placeholder="Search member name or ID…"
                    value={memberQ}
                    onChange={(e) => setMemberQ(e.target.value)}
                    data-testid="teller-tx-member"
                    autoFocus
                  />
                </div>
                <div style={{ maxHeight: 180, overflowY: "auto", border: "1px solid var(--border)", borderRadius: 10 }}>
                  {memberMatches.length === 0 ? (
                    <div style={{ padding: 14, fontSize: 13, color: "var(--text-subtle)" }}>No members found</div>
                  ) : (
                    memberMatches.map((c) => (
                      <button
                        key={c.id}
                        onClick={() => pickMember(c)}
                        data-testid="teller-tx-member-option"
                        style={{
                          display: "flex", justifyContent: "space-between", width: "100%", padding: "10px 12px",
                          background: "transparent", border: "none", borderBottom: "1px solid var(--border-lighter)",
                          cursor: "pointer", fontSize: 14, textAlign: "left", color: "var(--text-primary)",
                        }}
                      >
                        <span style={{ fontWeight: 600 }}>{c.name}</span>
                        <span style={{ color: "var(--text-subtle)", fontSize: 12 }}>{c.memberId}</span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            ) : (
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "var(--bg-secondary)", borderRadius: 10, padding: "10px 12px", marginBottom: 14 }}>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)" }}>{cust.name}</div>
                  <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>{cust.memberId}</div>
                </div>
                <button
                  onClick={() => { setCust(null); setLoan(null); setPayItem(null); setAmount(""); }}
                  style={{ ...styles.btnSm, background: "transparent", color: "var(--text-muted)", border: "1px solid var(--border)" }}
                >
                  Change
                </button>
              </div>
            )}

            {/* Amount */}
            <div style={{ marginBottom: 14 }}>
              <label style={styles.label}>Amount</label>
              <input
                type="number"
                min="0"
                step="0.01"
                style={styles.input}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                data-testid="teller-tx-amount"
                placeholder="0.00"
              />
              {overThreshold && (
                <div style={{ fontSize: 12, color: "#d97706", marginTop: 4 }}>
                  Over {fmtCur(threshold)} — this will be sent to a supervisor for approval.
                </div>
              )}
              {limit > 0 && (
                <div style={{ fontSize: 12, color: "var(--text-subtle)", marginTop: 4 }}>
                  Today: {fmtCur(processedTotal)} of {fmtCur(limit)} daily limit
                </div>
              )}
            </div>

            {/* Note */}
            <div style={{ marginBottom: 18 }}>
              <label style={styles.label}>Note (optional)</label>
              <input
                style={styles.input}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                data-testid="teller-tx-note"
                placeholder="Narration…"
              />
            </div>

            <div style={styles.modalActions}>
              <button style={styles.btnSecondary} onClick={() => setTxOpen(false)}>Cancel</button>
              <button
                data-testid="teller-tx-submit"
                onClick={submitTx}
                disabled={busy}
                style={{ ...styles.btnPrimary, opacity: busy ? 0.6 : 1 }}
              >
                {busy ? "Processing…" : overThreshold ? "Submit for approval" : txType === "deposit" ? "Accept deposit" : "Pay out"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Loan repayment window — SEPARATE modal; member search reads the
             loan_customers book only ── */}
      {repayOpen && (
        <div style={styles.overlay} data-testid="teller-repay-modal" onClick={() => setRepayOpen(false)}>
          <div style={{ ...styles.modal, maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <h3 style={{ ...styles.modalTitle, margin: 0 }}>Loan Repayment</h3>
              <button aria-label="Close" onClick={() => setRepayOpen(false)} style={styles.modalClose}>
                <Icon name="x" size={18} />
              </button>
            </div>

            {/* Member picker — loan book only */}
            {!cust ? (
              <div style={{ marginBottom: 14 }}>
                <label style={styles.label}>Member</label>
                <div className="search-box" style={{ ...styles.searchBox, marginBottom: 8 }}>
                  <Icon name="search" size={15} />
                  <input
                    style={styles.searchInput}
                    placeholder="Search loan customer name or ID…"
                    value={memberQ}
                    onChange={(e) => setMemberQ(e.target.value)}
                    data-testid="teller-repay-member"
                    autoFocus
                  />
                </div>
                <div style={{ maxHeight: 180, overflowY: "auto", border: "1px solid var(--border)", borderRadius: 10 }}>
                  {memberMatches.length === 0 ? (
                    <div style={{ padding: 14, fontSize: 13, color: "var(--text-subtle)" }}>No loan customers found</div>
                  ) : (
                    memberMatches.map((c) => (
                      <button
                        key={c.id}
                        onClick={() => pickMember(c)}
                        data-testid="teller-repay-member-option"
                        style={{
                          display: "flex", justifyContent: "space-between", width: "100%", padding: "10px 12px",
                          background: "transparent", border: "none", borderBottom: "1px solid var(--border-lighter)",
                          cursor: "pointer", fontSize: 14, textAlign: "left", color: "var(--text-primary)",
                        }}
                      >
                        <span style={{ fontWeight: 600 }}>{c.name}</span>
                        <span style={{ color: "var(--text-subtle)", fontSize: 12 }}>{c.memberId}</span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            ) : (
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "var(--bg-secondary)", borderRadius: 10, padding: "10px 12px", marginBottom: 14 }}>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)" }}>{cust.name}</div>
                  <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>{cust.memberId}</div>
                </div>
                <button
                  onClick={() => { setCust(null); setLoan(null); setPayItem(null); setAmount(""); }}
                  style={{ ...styles.btnSm, background: "transparent", color: "var(--text-muted)", border: "1px solid var(--border)" }}
                >
                  Change
                </button>
              </div>
            )}

            {/* Loan picker */}
            {cust && (
              <div style={{ marginBottom: 14 }}>
                <label style={styles.label}>Loan</label>
                {!loan ? (
                  activeLoans.length === 0 ? (
                    <p style={{ margin: 0, fontSize: 13, color: "var(--text-subtle)" }}>This member has no active loans.</p>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      {activeLoans.map((l) => (
                        <button
                          key={l.id}
                          onClick={() => pickLoan(l)}
                          data-testid="teller-repay-loan-option"
                          style={{
                            display: "flex", justifyContent: "space-between", padding: "10px 12px", borderRadius: 10,
                            border: "1px solid var(--border)", background: "var(--bg-secondary)", cursor: "pointer",
                            fontSize: 14, color: "var(--text-primary)",
                          }}
                        >
                          <strong>{l.loanId}</strong>
                          <span style={{ color: "var(--text-subtle)" }}>balance {fmtCur(l.balance)}</span>
                        </button>
                      ))}
                    </div>
                  )
                ) : (
                  <div style={{ background: "var(--bg-secondary)", borderRadius: 10, padding: "10px 12px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)" }}>{loan.loanId}</div>
                      {payItem && (
                        <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>
                          Period {payItem.period} · due {new Date(payItem.dueDate).toLocaleDateString()} · exact {fmtCur(payItem.installment)}
                        </div>
                      )}
                    </div>
                    <button
                      onClick={() => { setLoan(null); setPayItem(null); setAmount(""); }}
                      style={{ ...styles.btnSm, background: "transparent", color: "var(--text-muted)", border: "1px solid var(--border)" }}
                    >
                      Change
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Amount */}
            <div style={{ marginBottom: 14 }}>
              <label style={styles.label}>Amount</label>
              <input
                type="number"
                min="0"
                step="0.01"
                style={styles.input}
                value={amount}
                readOnly={!!payItem}
                onChange={(e) => setAmount(e.target.value)}
                data-testid="teller-repay-amount"
                placeholder="0.00"
              />
              {payItem && (
                <div style={{ fontSize: 12, color: "var(--text-subtle)", marginTop: 4 }}>
                  Exact installment — repayments follow the loan schedule.
                </div>
              )}
              {overThreshold && (
                <div style={{ fontSize: 12, color: "#d97706", marginTop: 4 }}>
                  Over {fmtCur(threshold)} — this will be sent to a supervisor for approval.
                </div>
              )}
              {limit > 0 && (
                <div style={{ fontSize: 12, color: "var(--text-subtle)", marginTop: 4 }}>
                  Today: {fmtCur(processedTotal)} of {fmtCur(limit)} daily limit
                </div>
              )}
            </div>

            {/* Note */}
            <div style={{ marginBottom: 18 }}>
              <label style={styles.label}>Note (optional)</label>
              <input
                style={styles.input}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                data-testid="teller-repay-note"
                placeholder="Narration…"
              />
            </div>

            <div style={styles.modalActions}>
              <button style={styles.btnSecondary} onClick={() => setRepayOpen(false)}>Cancel</button>
              <button
                data-testid="teller-repay-submit"
                onClick={submitTx}
                disabled={busy}
                style={{ ...styles.btnPrimary, opacity: busy ? 0.6 : 1 }}
              >
                {busy ? "Processing…" : overThreshold ? "Submit for approval" : "Record repayment"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Receipt ── */}
      {receipt && (
        <div style={styles.overlay} data-testid="teller-receipt" onClick={() => setReceipt(null)}>
          <div style={{ ...styles.modal, maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ ...styles.modalTitle, textAlign: "center" }}>{receipt.title}</h3>
            <table style={{ ...styles.table, marginBottom: 8 }}>
              <tbody>
                {receipt.fields.map((f) => (
                  <tr key={f.label}>
                    <td style={{ ...styles.td, color: "var(--text-muted)" }}>{f.label}</td>
                    <td style={{ ...styles.td, textAlign: "right", fontWeight: 700, color: "var(--text-primary)" }}>{f.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div style={styles.modalActions}>
              <button
                className="btn-export"
                onClick={() =>
                  receipt.rich
                    ? printSavingsReceipt({
                        institutionName: settings?.savingsPrintName || settings?.institutionName || "Microfinance",
                        institutionAddress: settings?.address || "",
                        institutionPhone: settings?.phone || "",
                        logo: settings?.savingsPrintLogo || "",
                        ...receipt.rich,
                      })
                    : printReceipt(receipt)
                }
              >
                <Icon name="download" size={15} /> Print
              </button>
              <button style={styles.btnPrimary} onClick={() => setReceipt(null)}>Done</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Drawer open / close modal ── */}
      {drawerMode && (
        <div style={styles.overlay} data-testid="teller-drawer-modal" onClick={() => setDrawerMode(null)}>
          <div style={{ ...styles.modal, maxWidth: 400 }} onClick={(e) => e.stopPropagation()}>
            <h3 style={styles.modalTitle}>
              {drawerMode === "open" ? "Open drawer — opening float" : "End of day — count cash"}
            </h3>
            {drawerMode === "close" && (
              <div style={{ background: "var(--bg-secondary)", borderRadius: 10, padding: "10px 12px", marginBottom: 14, display: "flex", justifyContent: "space-between", fontSize: 14 }}>
                <span style={{ color: "var(--text-muted)" }}>System expects</span>
                <strong style={{ color: "#001878" }}>{fmtCur(expectedCash)}</strong>
              </div>
            )}
            <label style={styles.label}>{drawerMode === "open" ? "Opening float" : "Counted cash"}</label>
            <input
              type="number"
              min="0"
              step="0.01"
              style={styles.input}
              value={drawerMode === "open" ? floatVal : countVal}
              onChange={(e) => (drawerMode === "open" ? setFloatVal(e.target.value) : setCountVal(e.target.value))}
              data-testid={drawerMode === "open" ? "teller-float-input" : "teller-count-input"}
              placeholder="0.00"
              autoFocus
            />
            {drawerMode === "close" && countVal !== "" && (
              <div style={{ marginTop: 10, fontSize: 14, color: "var(--text-muted)" }}>
                Variance:{" "}
                <strong style={{ color: Math.round((Number(countVal) - expectedCash) * 100) / 100 === 0 ? "#001878" : "#d97706" }}>
                  {fmtCur(Math.abs(Math.round((Number(countVal) - expectedCash) * 100) / 100))}
                  {Math.round((Number(countVal) - expectedCash) * 100) / 100 !== 0 &&
                    (Number(countVal) < expectedCash ? " short" : " over")}
                </strong>
              </div>
            )}
            <div style={styles.modalActions}>
              <button style={styles.btnSecondary} onClick={() => setDrawerMode(null)}>Cancel</button>
              <button
                data-testid={drawerMode === "open" ? "teller-float-submit" : "teller-count-submit"}
                onClick={drawerMode === "open" ? doOpenDrawer : doCloseDrawer}
                disabled={busy}
                style={{ ...styles.btnPrimary, opacity: busy ? 0.6 : 1 }}
              >
                {busy ? "Working…" : drawerMode === "open" ? "Open drawer" : "Close drawer"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
