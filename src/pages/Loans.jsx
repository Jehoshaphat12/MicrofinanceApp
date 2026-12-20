import { useState, useRef, useEffect } from "react";
import { useApp } from "../contexts/AppContext.jsx";
import Icon from "../components/common/Icon.jsx";
import StatusBadge from "../components/common/StatusBadge.jsx";
import { styles } from "../utils/styles";
import { fmtCur, fmtDate, fmtDateOnly } from "../utils/formatters";
import { healLoanSchedule } from "../utils/scheduleHeal";
import { LoadingSpinner } from "../App";
import { LOAN_TYPES, RATE_BASES, generateSchedule } from "../utils/loanEngine";
import MemberSelect from "../components/common/MemberSelect.jsx";
import { exportExcel, beginPrint, printReceipt, printLoanApplicationForm, printLoanSchedule, printLoanPaymentHistory, printGuarantorForm } from "../utils/exportExcel";
import { buildRepaymentReceipt } from "../utils/receipts";
import { feeOf, feeLabel } from "../utils/processingFee";
import PrintPicker from "../components/common/PrintPicker.jsx";
import pb from "../services/pocketbase";
import PhotoUpload, { getPhotoUrl } from "../components/common/PhotoUpload.jsx";
import ConfirmDialog from "../components/common/ConfirmDialog.jsx";
import { logAction } from "../utils/auditLog";
import "./loansMobile.css";
import "./loansTx.css";

// Loan IDs are minted outside the component: the React purity lint rule
// rejects Date.now inside component functions even when the call only ever
// runs from the submit handler, so the generator lives at module scope.
const makeLoanId = () =>
  `L-${new Date().getFullYear()}-${Date.now().toString(36).toUpperCase().slice(-6)}`;

// Responsive table container style (allows horizontal scroll on mobile)
const tableContainerStyle = {
  overflowX: "auto",
  WebkitOverflowScrolling: "touch",
  marginBottom: 0,
};

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
// Total the member must repay (principal + interest). Uses the stored figure;
// falls back to regenerating the schedule with the loan's own calculation version.
const totalDue = (l) => {
  const stored = Number(l?.totalRepayable);
  if (stored > 0) return stored;
  if (l && Number(l.amount) > 0 && Number(l.term) > 0) {
    // Anchor to the loan's own timeline (disbursed → created → now) so the
    // figure never drifts from the schedule preview built on the same anchor.
    const anchor = l.disbursed || l.created || new Date().toISOString();
    const r = generateSchedule({ ...l, disbursed: anchor });
    if (r.totalRepayable > 0) return round2(r.totalRepayable);
  }
  return Number(l?.amount) || 0;
};
const progressOf = (l) => {
  const t = totalDue(l);
  return t > 0 ? Math.max(0, Math.min(100, Math.round(((t - Number(l.balance || 0)) / t) * 100))) : 0;
};

// ─── Repayment Schedule ────────────────────────────────────────────────────────
function ScheduleTable({ loanId, loan, showToast, onPaymentDone, compact = false }) {
  const [schedule, setSchedule] = useState(null);
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState(false); // pending → projected schedule, nothing booked
  const [payModal, setPayModal] = useState(null);
  const [paying, setPaying] = useState(false);
  const [splitConfirm, setSplitConfirm] = useState(false);
  const [splitting, setSplitting] = useState(false);
  const { recordLoanPayment, closeLoan, settings, updateLoan, splitScheduleWeekly } = useApp();

  // Strict collection: the exact amount due on the selected row (read-only)
  const payDue = payModal
    ? Math.max(
        0,
        Math.round((Number(payModal.installment) - Number(payModal.paidAmount || 0)) * 100) / 100
      )
    : 0;

  const load = async () => {
    setLoading(true);
    try {
      // Pending loan → build the projected schedule client-side from the same
      // quote the application form showed. Nothing is written to the server;
      // approval books the final schedule (due dates from the disbursement day).
      if (loan.status === "pending") {
        const q = generateSchedule({
          ...loan,
          disbursed: loan.created || new Date().toISOString(),
        });
        setPreview(true);
        if (q.schedule.length) {
          let running = q.totalRepayable;
          setSchedule(
            q.schedule.map((s, i) => {
              running =
                i === q.schedule.length - 1 ? 0 : round2(running - Number(s.installment));
              return { ...s, balance: running };
            })
          );
        } else {
          setSchedule([]);
        }
        return;
      }
      setPreview(false);
      // Self-heal: backfills periods lost to earlier bugs and repairs the loan's
      // totals/balance so what you see is the schedule the member really owes.
      const { items, patch } = await healLoanSchedule(loan);
      if (patch && Object.keys(patch).length) await updateLoan(loan.id, patch);
      setSchedule(items);
    } catch {
      setSchedule([]);
    } finally {
      setLoading(false);
    }
  };

  // ── Whole-schedule weekly split (admin money action) ──────────────────────
  const pendingMonthly = (schedule || []).filter(
    (s) => s.status !== "paid" && s.source !== "weekly"
  );
  const canSplit =
    !preview &&
    loan.status === "active" &&
    !loan.scheduleSplit &&
    String(loan.type || "").endsWith("_monthly") &&
    pendingMonthly.length > 0;

  const handleSplit = async () => {
    setSplitting(true);
    const r = await splitScheduleWeekly(loanId);
    setSplitting(false);
    setSplitConfirm(false);
    if (r.success) {
      showToast(
        `${pendingMonthly.length} monthly installment${pendingMonthly.length > 1 ? "s" : ""} split into ${r.data.weeks} weekly payments — totals unchanged`,
        "success"
      );
      await load();
      onPaymentDone?.();
    } else {
      showToast(r.error || "Split failed", "error");
    }
  };

  const handlePayPrint = async () => {
    if (!(payDue > 0)) return;
    const printWin = beginPrint(480, 720);
    setPaying(true);
    const r = await recordLoanPayment(
      loanId,
      payDue,
      payModal.id,
      `Repayment – period ${payModal.period}`
    );
    if (r.success) {
      printReceipt({
        title: "LOAN REPAYMENT RECEIPT",
        institutionName: settings?.loansPrintName || settings?.institutionName,
        logo: settings?.loansPrintLogo || "",
        fields: [
          { label: "Receipt No", value: r.receiptNo },
          { label: "Loan ID", value: loan.loanId },
          { label: "Member", value: loan.customer },
          { label: "Period", value: `${payModal.period} of ${loan.term}` },
          { label: "Due Date", value: fmtDateOnly(payModal.dueDate) },
          { label: "Amount Paid", value: fmtCur(payDue) },
          { label: "New Balance", value: fmtCur(r.newBalance) },
          { label: "Date", value: new Date().toLocaleDateString() },
        ],
        win: printWin,
      });
      if (r.warning) showToast(r.warning, "error");
      else showToast(`Payment recorded! Receipt ${r.receiptNo}`);
      setPayModal(null);
      await load();
      onPaymentDone?.();
    } else {
      if (printWin) { try { printWin.close(); } catch { /* window already closed */ } }
      showToast(r.error || "Payment failed", "error");
    }
    setPaying(false);
  };
  const handlePay = async () => {
    if (!(payDue > 0)) return;
    setPaying(true);
    const r = await recordLoanPayment(
      loanId,
      payDue,
      payModal.id,
      `Repayment – period ${payModal.period}`
    );
    if (r.success) {
      if (r.warning) showToast(r.warning, "error");
      else showToast(`Payment recorded! Receipt ${r.receiptNo}`);
      setPayModal(null);
      await load();
      onPaymentDone?.();
    } else {
      showToast(r.error || "Payment failed", "error");
    }
    setPaying(false);
  };

  const handleCloseLoan = async () => {
    const r = await closeLoan(loanId);
    if (r.success) showToast("Loan closed");
    else showToast(r.error || "Could not close loan", "error");
  };

  if (schedule === null)
    return (
      <button style={{ ...styles.btnSm, marginTop: 8 }} onClick={load}>
        Load Repayment Schedule
      </button>
    );
  if (loading) return <p style={{ color: "var(--text-subtle)", padding: 12 }}>Loading…</p>;
  if (schedule.length === 0)
    return (
      <p style={{ color: "var(--text-subtle)", padding: 12 }}>
        {preview
          ? "Could not build the schedule preview — check the amount, rate and term."
          : "No schedule yet. Approve loan to auto-generate."}
      </p>
    );

  const today = new Date().toISOString();
  const paid = schedule.filter((s) => s.status === "paid").length;
  const od = schedule.filter(
    (s) => s.status === "pending" && s.dueDate < today
  ).length;
  // Only the next unpaid period can be paid
  const nextPendingId = [...schedule]
    .sort((a, b) => Number(a.period) - Number(b.period))
    .find((x) => x.status === "pending")?.id;

  const fullyPaid =
    schedule.length > 0 && schedule.every((x) => x.status === "paid");
  const needsClosing =
    loan.status === "active" && (fullyPaid || Number(loan.balance) <= 0.01);

  return (
    <div style={{ marginTop: 8 }}>
      {needsClosing && (
        <div
          style={{
            background: "#fef3c7",
            border: "1px solid #fcd34d",
            borderRadius: 10,
            padding: "10px 14px",
            marginBottom: 10,
            fontSize: 13,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          <span style={{ color: "#92400e" }}>
            {fullyPaid
              ? "Every installment is paid, but this loan is still marked active."
              : "The balance is zero, but this loan is still marked active."}
          </span>
          <button
            style={{ ...styles.btnSm, background: "#E8EDFC", color: "#001878" }}
            onClick={handleCloseLoan}
          >
            Mark as closed
          </button>
        </div>
      )}
      {preview && (
        <div
          style={{
            background: "#eff6ff",
            border: "1px solid #bfdbfe",
            borderRadius: 10,
            padding: "10px 14px",
            marginBottom: 10,
            fontSize: 13,
            color: "#1e40af",
          }}
        >
          Preview — built from the application quote; nothing is booked yet. On
          approval the final schedule is written to the server and due dates
          count from the disbursement day.
        </div>
      )}
      {!preview && (
        <div style={{ display: "flex", gap: 10, marginBottom: 10 }}>
          <span
            style={{
              background: "#E8EDFC",
              color: "#001878",
              padding: "2px 10px",
              borderRadius: 20,
              fontSize: 12,
              fontWeight: 600,
            }}
          >
            {paid} paid
          </span>
          {od > 0 && (
            <span
              style={{
                background: "#fee2e2",
                color: "#991b1b",
                padding: "2px 10px",
                borderRadius: 20,
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              {od} overdue
            </span>
          )}
          <span style={{ color: "var(--text-subtle)", fontSize: 12 }}>
            {schedule.length - paid} remaining
          </span>
        </div>
      )}

      {canSplit && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginBottom: 12,
            flexWrap: "wrap",
          }}
        >
          <button
            data-testid="split-weekly-btn"
            style={splitConfirm ? styles.btnSecondary : styles.btnPrimary}
            disabled={splitting}
            onClick={() => (splitConfirm ? handleSplit() : setSplitConfirm(true))}
          >
            {splitting
              ? "Splitting…"
              : splitConfirm
              ? `Confirm: split ${pendingMonthly.length} installment${pendingMonthly.length > 1 ? "s" : ""} into 4 weekly payments each`
              : "Split remaining into weekly payments"}
          </button>
          {splitConfirm && !splitting && (
            <button
              style={styles.btnSecondary}
              onClick={() => setSplitConfirm(false)}
            >
              Cancel
            </button>
          )}
          <span style={{ color: "var(--text-subtle)", fontSize: 12 }}>
            Each remaining month becomes 4 equal payments (7th, 14th, 21st, 28th) — totals unchanged
          </span>
        </div>
      )}

      {compact ? (
        <div className="ln-sched">
          {schedule.map((s) => {
            const isOd = !preview && s.status === "pending" && s.dueDate < today;
            const canPay =
              s.status === "pending" &&
              s.id === nextPendingId &&
              loan.status === "active";
            return (
              <div
                key={s.id || `preview-${s.period}`}
                className={`ln-sch-row${isOd ? " overdue" : ""}`}
              >
                <div
                  className={`ln-sch-no${s.status === "paid" ? " paid" : isOd ? " overdue" : ""}`}
                >
                  {s.period}
                </div>
                <div className="ln-sch-body">
                  <div className="ln-sch-date">{fmtDateOnly(s.dueDate)}</div>
                  <div className="ln-sch-amount">{fmtCur(s.installment)}</div>
                </div>
                {s.status === "paid" ? (
                  <span className="ln-sch-status paid">Paid</span>
                ) : isOd ? (
                  <span className="ln-sch-status overdue">Overdue</span>
                ) : canPay ? (
                  <button className="ln-pay-btn" onClick={() => setPayModal(s)}>
                    Pay
                  </button>
                ) : (
                  <span className="ln-sch-status pending">
                    {preview ? "Scheduled" : "Pending"}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      ) : (
      <div style={tableContainerStyle}>
        <table style={{ ...styles.table, fontSize: 13, minWidth: "800px" }}>
          <thead>
            <tr>
              {[
                "#",
                "Due Date",
                "Principal",
                "Interest",
                "Installment",
                "Balance",
                "Status",
                "",
              ].map((h) => (
                <th key={h} style={{ ...styles.th, fontSize: 12, whiteSpace: "nowrap" }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {schedule.map((s) => {
              const isOd = !preview && s.status === "pending" && s.dueDate < today;
              return (
                <tr
                  key={s.id || `preview-${s.period}`}
                  style={{
                    ...styles.tr,
                    background:
                      s.status === "paid" ? "#f0fdf4" : isOd ? "#fff7ed" : "white",
                  }}
                >
                  <td data-label="Period" style={{ ...styles.td, whiteSpace: "nowrap" }}>{s.period}</td>
                  <td
                    data-label="Due date"
                    style={{
                      ...styles.td,
                      color: isOd ? "#ef4444" : "inherit",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {fmtDateOnly(s.dueDate)}
                  </td>
                  <td data-label="Principal" style={{ ...styles.td, whiteSpace: "nowrap" }}>
                    {fmtCur(s.principal)}
                  </td>
                  <td data-label="Interest" style={{ ...styles.td, whiteSpace: "nowrap" }}>
                    {fmtCur(s.interest)}
                  </td>
                  <td
                    data-label="Installment"
                    style={{
                      ...styles.td,
                      fontWeight: 700,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {fmtCur(s.installment)}
                  </td>
                  <td data-label="Balance" style={{ ...styles.td, whiteSpace: "nowrap" }}>
                    {fmtCur(s.balance)}
                  </td>
                  <td data-label="Status" style={{ ...styles.td, whiteSpace: "nowrap" }}>
                    <span
                      style={{
                        background:
                          s.status === "paid"
                            ? "#d1fae5"
                            : isOd
                            ? "#fee2e2"
                            : "#f3f4f6",
                        color:
                          s.status === "paid"
                            ? "#065f46"
                            : isOd
                            ? "#991b1b"
                            : "#6b7280",
                        padding: "2px 8px",
                        borderRadius: 12,
                        fontSize: 11,
                        fontWeight: 600,
                        textTransform: "capitalize",
                      }}
                    >
                      {preview ? "scheduled" : isOd ? "overdue" : s.status}
                    </span>
                  </td>
                  <td className="ln-cell-action" style={{ ...styles.td, whiteSpace: "nowrap" }}>
                    {s.status === "pending" && s.id === nextPendingId && loan.status === "active" && (
                      <button
                        style={{
                          ...styles.btnSm,
                          background: "#E8EDFC",
                          color: "#001878",
                          padding: "2px 8px",
                          fontSize: 12,
                        }}
                        onClick={() => setPayModal(s)}
                      >
                        Pay
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      )}

      {payModal && (
        <div style={styles.overlay} onClick={() => setPayModal(null)}>
          <div
            style={{ ...styles.modal, maxWidth: 500 }}
            onClick={(e) => e.stopPropagation()}
          >
            <button style={styles.modalClose} onClick={() => setPayModal(null)}>
              <Icon name="x" size={18} />
            </button>
            <h2 style={styles.modalTitle}>
              Record Payment — Period {payModal.period}
            </h2>
            <div
              style={{
                background: "var(--bg-app)",
                borderRadius: 10,
                padding: 14,
                marginBottom: 16,
                fontSize: 13,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "var(--text-muted)" }}>Due date</span>
                <strong>{fmtDateOnly(payModal.dueDate)}</strong>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  marginTop: 6,
                }}
              >
                <span style={{ color: "var(--text-muted)" }}>Scheduled installment</span>
                <strong>{fmtCur(payModal.installment)}</strong>
              </div>
            </div>
            <label style={styles.label}>Amount due — exact, read-only</label>
            <div
              style={{
                ...styles.input,
                background: "var(--bg-app)",
                fontWeight: 800,
                fontSize: 17,
                display: "flex",
                alignItems: "center",
                cursor: "default",
              }}
            >
              {fmtCur(payDue)}
            </div>
            <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 6 }}>
              Balance owed: {fmtCur(loan.balance)}. This collects the installment's full
              principal plus scheduled interest and unlocks the next one — several
              installments can be collected in sequence.
            </p>
            <div style={styles.modalActions}>
              <button style={styles.btnSecondary} onClick={() => setPayModal(null)}>
                Cancel
              </button>
              <button
                style={{ ...styles.btnPrimary, opacity: paying ? 0.7 : 1 }}
                onClick={handlePayPrint}
                disabled={paying}
              >
                {paying ? "Processing…" : "Confirm & Print Receipt"}
              </button>
              <button
                style={{ ...styles.btnPrimary, opacity: paying ? 0.7 : 1 }}
                onClick={handlePay}
                disabled={paying}
              >
                {paying ? "Processing…" : "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Payment History (ledger) ──────────────────────────────────────────────────
function PaymentHistory({ loan, compact = false }) {
  const { settings } = useApp();
  const [rows, setRows] = useState(null);

  useEffect(() => {
    let alive = true;
    pb.getLoanPayments(loan.id).then((r) => {
      if (alive) setRows(r.success ? r.data : []);
    });
    return () => { alive = false; };
  }, [loan.id]);

  const reprint = (p) =>
    printReceipt({
      title: "LOAN REPAYMENT RECEIPT (COPY)",
      institutionName: settings?.loansPrintName || settings?.institutionName,
      logo: settings?.loansPrintLogo || "",
      fields: [
        { label: "Receipt No", value: p.receiptNo },
        { label: "Loan ID", value: p.loanRef || loan.loanId },
        { label: "Member", value: p.customer || loan.customer },
        { label: "Period", value: String(p.period) },
        { label: "Amount Paid", value: fmtCur(p.amount) },
        { label: "Balance After", value: fmtCur(p.balanceAfter) },
        { label: "Received By", value: p.tellerName || "—" },
        { label: "Date", value: fmtDate(p.created) },
      ],
    });

  if (rows === null)
    return <p style={{ color: "var(--text-subtle)", padding: 12 }}>Loading…</p>;
  if (rows.length === 0)
    return (
      <p style={{ color: "var(--text-subtle)", padding: 12 }}>
        No payments recorded in the ledger yet.
      </p>
    );

  const totalPaid = rows.reduce((s, p) => s + Number(p.amount || 0), 0);
  const totalInterest = rows.reduce((s, p) => s + Number(p.interestPart || 0), 0);

  return (
    <div>
      <div style={{ display: "flex", gap: 10, marginBottom: 10, flexWrap: "wrap" }}>
        <span style={{ background: "#E8EDFC", color: "#001878", padding: "2px 10px", borderRadius: 20, fontSize: 12, fontWeight: 600 }}>
          {rows.length} payment{rows.length > 1 ? "s" : ""} · {fmtCur(totalPaid)}
        </span>
        <span style={{ color: "var(--text-subtle)", fontSize: 12, alignSelf: "center" }}>
          of which interest {fmtCur(totalInterest)}
        </span>
      </div>
      {compact ? (
        <div>
          {rows.map((p) => (
            <div key={p.id} className="ln-paycard">
              <div className="ln-pay-icon">↓</div>
              <div className="ln-pay-body">
                <div className="ln-pay-ref">
                  {p.receiptNo} · Period {p.period}
                </div>
                <div className="ln-pay-date">{fmtDate(p.created)}</div>
              </div>
              <div className="ln-pay-figures">
                <div className="ln-pay-amt">+{fmtCur(p.amount)}</div>
                <div className="ln-pay-bal">Bal {fmtCur(p.balanceAfter)}</div>
              </div>
              <button
                className="ln-pay-print"
                aria-label="Print receipt"
                onClick={() => reprint(p)}
              >
                <Icon name="printer" size={13} />
              </button>
            </div>
          ))}
        </div>
      ) : (
      <div style={tableContainerStyle}>
        <table style={{ ...styles.table, fontSize: 13, minWidth: "820px" }}>
          <thead>
            <tr>
              {["Receipt No", "Date", "Period", "Amount", "Principal", "Interest", "Balance After", "Received By", ""].map((h) => (
                <th key={h} style={{ ...styles.th, fontSize: 12, whiteSpace: "nowrap" }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} style={styles.tr}>
                <td data-label="Receipt" style={{ ...styles.td, whiteSpace: "nowrap" }}>{p.receiptNo}</td>
                <td data-label="Date" style={{ ...styles.td, whiteSpace: "nowrap" }}>{fmtDate(p.created)}</td>
                <td data-label="Period" style={styles.td}>{p.period}</td>
                <td data-label="Amount" style={{ ...styles.td, fontWeight: 700, whiteSpace: "nowrap" }}>{fmtCur(p.amount)}</td>
                <td data-label="Principal" style={{ ...styles.td, whiteSpace: "nowrap" }}>{fmtCur(p.principalPart)}</td>
                <td data-label="Interest" style={{ ...styles.td, whiteSpace: "nowrap" }}>{fmtCur(p.interestPart)}</td>
                <td data-label="Balance" style={{ ...styles.td, whiteSpace: "nowrap" }}>{fmtCur(p.balanceAfter)}</td>
                <td data-label="Received by" style={{ ...styles.td, whiteSpace: "nowrap" }}>{p.tellerName || "—"}</td>
                <td className="ln-cell-action" style={styles.td}>
                  <button style={{ ...styles.btnSm, padding: "2px 8px", fontSize: 12 }} onClick={() => reprint(p)}>
                    <Icon name="printer" size={13} /> Receipt
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}
    </div>
  );
}

// ─── Guarantors Panel (full details + photo) ───────────────────────────────────
const EMPTY_G = {
  name: "",
  phone: "",
  email: "",
  address: "",
  occupation: "",
  relationship: "",
  nationalId: "",
};

function GuarantorsPanel({ loanId }) {
  const [guarantors, setGuarantors] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(EMPTY_G);
  const [photoFile, setPhotoFile] = useState(null);
  const [confirm, setConfirm] = useState(null);

  const set = (k, v) => setForm((p) => ({ ...p, [k]: v }));

  const load = async () => {
    const r = await pb.getGuarantors(loanId);
    setGuarantors(r.success ? r.data : []);
  };

  // Auto-load when the panel opens — no "Load Guarantors" click required
  useEffect(() => {
    let alive = true;
    pb.getGuarantors(loanId).then((r) => {
      if (alive) setGuarantors(r.success ? r.data : []);
    });
    return () => { alive = false; };
  }, [loanId]);

  const handlePhotoChange = (file) => {
    setPhotoFile(file);
  };

  const add = async () => {
    if (!form.name || !form.phone) return;
    setAdding(true);

    const formData = new FormData();
    Object.keys(form).forEach((key) => {
      if (form[key]) formData.append(key, form[key]);
    });
    formData.append("loanId", loanId);

    if (photoFile) {
      formData.append("photo", photoFile);
    }

    await pb.createGuarantor(formData);

    await load();
    setForm(EMPTY_G);
    setPhotoFile(null);
    setShowForm(false);
    setAdding(false);
  };

  const remove = async (id) => {
    await pb.deleteGuarantor(id);
    await load();
  };

  if (guarantors === null)
    return (
      <button style={{ ...styles.btnSm, marginTop: 8 }} onClick={load}>
        Load Guarantors
      </button>
    );

  return (
    <div style={{ marginTop: 8 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 10,
        }}
      >
        <h4
          style={{
            fontSize: 13,
            fontWeight: 700,
            color: "var(--text-secondary)",
            margin: 0,
          }}
        >
          Guarantors ({guarantors.length})
        </h4>
        <button
          style={{ ...styles.btnSm, background: "#E8EDFC", color: "#001878" }}
          onClick={() => setShowForm((f) => !f)}
        >
          {showForm ? "Cancel" : "+ Add Guarantor"}
        </button>
      </div>

      {/* Existing guarantors list */}
      {guarantors.map((g) => (
        <div
          key={g.id}
          style={{
            background: "var(--bg-app)",
            borderRadius: 10,
            padding: "10px 12px",
            marginBottom: 10,
            display: "flex",
            gap: 10,
            alignItems: "flex-start",
          }}
        >
          {/* Photo thumbnail */}
          {g.photo ? (
            <img
              src={getPhotoUrl(g, "photo")}
              alt={g.name}
              style={{
                width: 42,
                height: 50,
                objectFit: "cover",
                borderRadius: 6,
                border: "1.5px solid #e5e7eb",
                flexShrink: 0,
              }}
            />
          ) : (
            <div
              style={{
                width: 42,
                height: 50,
                background: "#001878",
                borderRadius: 6,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#fff",
                fontWeight: 800,
                fontSize: 16,
                flexShrink: 0,
              }}
            >
              {g.name?.[0]?.toUpperCase() || "?"}
            </div>
          )}
          {/* Details */}
          <div style={{ flex: 1, fontSize: 13 }}>
            <div style={{ fontWeight: 700 }}>{g.name}</div>
            <div style={{ color: "var(--text-muted)", fontSize: 12, marginTop: 2 }}>
              {g.phone}
              {g.relationship ? ` · ${g.relationship}` : ""}
              {g.occupation ? ` · ${g.occupation}` : ""}
            </div>
            {g.email && (
              <div style={{ color: "var(--text-subtle)", fontSize: 11 }}>{g.email}</div>
            )}
            {g.nationalId && (
              <div style={{ color: "var(--text-subtle)", fontSize: 11 }}>
                ID: {g.nationalId}
              </div>
            )}
            {g.address && (
              <div style={{ color: "var(--text-subtle)", fontSize: 11 }}>{g.address}</div>
            )}
          </div>
          <button
            style={{
              ...styles.btnSm,
              background: "#fee2e2",
              color: "#991b1b",
              padding: "2px 8px",
              flexShrink: 0,
            }}
            onClick={() =>
              setConfirm({
                message: `Remove guarantor ${g.name}?`,
                action: () => remove(g.id),
              })
            }
          >
            Remove
          </button>
        </div>
      ))}
      {confirm && (
        <ConfirmDialog
          message={confirm.message}
          onConfirm={() => {
            confirm.action();
            setConfirm(null);
          }}
          onCancel={() => setConfirm(null)}
        />
      )}

      {/* Add guarantor form */}
      {showForm && (
        <div
          style={{
            background: "#eff6ff",
            border: "1px solid #bfdbfe",
            borderRadius: 12,
            padding: 16,
            marginTop: 8,
          }}
        >
          <h5
            style={{
              fontSize: 13,
              fontWeight: 700,
              color: "#001878",
              margin: "0 0 12px",
            }}
          >
            New Guarantor Details
          </h5>

          <div
            style={{
              display: "flex",
              gap: 16,
              alignItems: "flex-start",
              marginBottom: 12,
            }}
          >
            {/* Photo upload */}
            <div style={{ flexShrink: 0 }}>
              <PhotoUpload
                currentPhotoUrl={null}
                onChange={handlePhotoChange}
                size={80}
                label="Guarantor Photo"
              />
            </div>

            {/* Text fields */}
            <div
              style={{
                flex: 1,
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "0 12px",
              }}
            >
              {[
                { label: "Full Name *", key: "name", col: 2 },
                { label: "Phone Number *", key: "phone" },
                { label: "Email Address", key: "email", type: "email" },
                { label: "National ID / Ghana Card", key: "nationalId" },
                { label: "Occupation / Employer", key: "occupation" },
                { label: "Relationship to Customer", key: "relationship" },
                { label: "Residential Address", key: "address", col: 2 },
              ].map((f) => (
                <div
                  key={f.key}
                  style={{
                    marginBottom: 10,
                    gridColumn: f.col === 2 ? "1/-1" : undefined,
                  }}
                >
                  <label style={{ ...styles.label, fontSize: 12 }}>
                    {f.label}
                  </label>
                  <input
                    type={f.type || "text"}
                    style={{ ...styles.input, padding: "7px 10px", fontSize: 13 }}
                    value={form[f.key]}
                    onChange={(e) => set(f.key, e.target.value)}
                  />
                </div>
              ))}
            </div>
          </div>

          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <button
              style={styles.btnSecondary}
              onClick={() => {
                setShowForm(false);
                setForm(EMPTY_G);
              }}
            >
              Cancel
            </button>
            <button
              style={{ ...styles.btnPrimary, opacity: adding ? 0.7 : 1 }}
              onClick={add}
              disabled={adding}
            >
              {adding ? "Saving…" : "Save Guarantor"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Payments-ledger period filters (mirrors the Savings transactions tab) ──
const dstr = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const TX_PERIOD_OPTIONS = [
  { value: "all", label: "All time" },
  { value: "this_week", label: "This week" },
  { value: "last_week", label: "Last week" },
  { value: "this_month", label: "This month" },
  { value: "last_month", label: "Last month" },
  { value: "this_year", label: "This year" },
  { value: "last_year", label: "Last year" },
  { value: "custom", label: "Custom range…" },
];
function txPeriodRange(p) {
  const now = new Date();
  const y = now.getFullYear(), m = now.getMonth(), d = now.getDate();
  const dow = (now.getDay() + 6) % 7; // Monday = 0
  switch (p) {
    case "this_week":  return { from: dstr(new Date(y, m, d - dow)), to: dstr(now) };
    case "last_week":  return { from: dstr(new Date(y, m, d - dow - 7)), to: dstr(new Date(y, m, d - dow - 1)) };
    case "this_month": return { from: dstr(new Date(y, m, 1)), to: dstr(now) };
    case "last_month": return { from: dstr(new Date(y, m - 1, 1)), to: dstr(new Date(y, m, 0)) };
    case "this_year":  return { from: `${y}-01-01`, to: dstr(now) };
    case "last_year":  return { from: `${y - 1}-01-01`, to: `${y - 1}-12-31` };
    default:           return { from: "", to: "" };
  }
}

// ─── Main Loans Page ───────────────────────────────────────────────────────────
export default function Loans({ showToast }) {
  const { loans, loanCustomers, settings, approveLoan, rejectLoan, addLoan, updateLoan, loanPayments, loading, userRole } =
    useApp();
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("active");
  const [txSearch, setTxSearch] = useState("");
  const [txPeriod, setTxPeriod] = useState("all");
  const [txRangeFrom, setTxRangeFrom] = useState("");
  const [txRangeTo, setTxRangeTo] = useState("");
  const [detailModalLoan, setDetailModalLoan] = useState(null); // full‑screen detail modal
  const [showNewLoan, setShowNewLoan] = useState(false);
  const [editingLoan, setEditingLoan] = useState(null); // pending application being edited
  const [loanForm, setLoanForm] = useState({
    type: "flat_rate_monthly",
    rateBasis: "whole_term",
    rate: "",
    term: "",
    amount: "",
    purpose: "",
    security: "",
    customerId: "",
    feeType: "flat",
    feeValue: "0",
  });
  const [feeConfirmId, setFeeConfirmId] = useState(null); // pending fee-confirm approval
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [refresh, setRefresh] = useState(0);
  const [payRefresh, setPayRefresh] = useState(0);
  const [printPicker, setPrintPicker] = useState(null);
  const [isMobile, setIsMobile] = useState(false);
  const [discardConfirm, setDiscardConfirm] = useState(false); // unsaved-changes prompt
  const formSnapshotRef = useRef(null); // pristine form JSON for dirty detection

  // Responsive detection for full‑screen modal
  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  // Back-on-Escape while the full-page loan form is open (member dropdown
  // swallows its own Escape while open; native selects are left alone).
  useEffect(() => {
    if (!showNewLoan) return;
    const onKey = (e) => {
      if (e.key !== "Escape" || e.target?.tagName === "SELECT") return;
      const dirty =
        formSnapshotRef.current != null &&
        JSON.stringify(loanForm) !== formSnapshotRef.current;
      if (dirty) setDiscardConfirm(true);
      else {
        setShowNewLoan(false);
        setEditingLoan(null);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [showNewLoan, loanForm]);

  if (loading) return <LoadingSpinner />;

  const loansList = Array.from(new Map((loans || []).map((l) => [l.id, l])).values());
  const detailLoan = detailModalLoan
  ? loansList.find((l) => l.id === detailModalLoan.id) || detailModalLoan
  : null;
  const feeConfirmLoan = feeConfirmId
    ? loansList.find((l) => l.id === feeConfirmId) || null
    : null;
  // Loan picker reads the loan_customers book only — savings members never
  // appear on a loan form.
  const custList = (loanCustomers || []).filter((c) => c?.status === "active");
  const filtered = loansList.filter(
    (l) =>
      l?.status === tab &&
      (l?.customer?.toLowerCase().includes(search.toLowerCase()) ||
        l?.loanId?.toLowerCase().includes(search.toLowerCase()))
  );

  const getCount = (s) => loansList.filter((l) => l?.status === s).length;
  const payRange = txPeriod === "custom" ? { from: txRangeFrom, to: txRangeTo } : txPeriodRange(txPeriod);
  const filteredPayments = (loanPayments || [])
    .filter((p) => {
      const d = String(p?.date || p?.created || "").slice(0, 10);
      if (payRange.from && d < payRange.from) return false;
      if (payRange.to && d > payRange.to) return false;
      const q = txSearch.toLowerCase();
      return (
        (p.customer || "").toLowerCase().includes(q) ||
        (p.loanRef || "").toLowerCase().includes(q) ||
        (p.receiptNo || "").toLowerCase().includes(q) ||
        (p.tellerName || "").toLowerCase().includes(q)
      );
    })
    .sort((a, b) =>
      String(b.date || b.created || "").localeCompare(String(a.date || a.created || "")) ||
      String(b.created || "").localeCompare(String(a.created || ""))
    );
  const totalActive = loansList
    .filter((l) => l?.status === "active")
    .reduce((s, l) => s + (l?.balance || 0), 0);
  const totalPending = loansList
    .filter((l) => l?.status === "pending")
    .reduce((s, l) => s + (l?.amount || 0), 0);

  const handleApprove = (id) => {
    const loan = loansList.find((l) => l.id === id);
    // A loan with a fee always goes through the fee-confirm dialog first;
    // fee = 0 approves directly, exactly as before the feature existed.
    if (feeOf(loan) > 0) {
      setFeeConfirmId(id);
      return;
    }
    runApprove(id, false);
  };

  const runApprove = async (id, feeConfirmed) => {
    const loan = loansList.find((l) => l.id === id);
    const fee = feeOf(loan);
    const r = await approveLoan(id, { feeConfirmed });
    if (r.success) {
      showToast(
        fee > 0
          ? `Loan approved! Processing fee ${fmtCur(fee)} recorded as income.`
          : "Loan approved! Schedule generated."
      );
      if (r.feeIncomeError)
        showToast(`Fee income could not be recorded: ${r.feeIncomeError}`, "error");
      setRefresh((n) => n + 1);
    } else showToast(r.error || "Failed", "error");
  };

  const handleReject = async (id) => {
    const r = await rejectLoan(id);
    if (r.success) showToast("Application rejected");
    else showToast(r.error || "Failed", "error");
  };

  const handleNewLoan = async () => {
    if (!loanForm.customerId || !loanForm.amount)
      return showToast("Select member and enter amount", "error");
    if (Number(loanForm.amount) <= 0 || Number(loanForm.amount) % 1 !== 0)
      return showToast("Principal must be a whole cedi amount (e.g. 5000)", "error");
    const feeValue = Number(loanForm.feeValue ?? 0);
    if (!Number.isFinite(feeValue) || feeValue < 0)
      return showToast("Processing fee cannot be negative", "error");
    if (loanForm.feeType === "percent" && feeValue > 100)
      return showToast("Processing fee % cannot exceed 100", "error");
    // Rate: empty → institution default; a typed value must be 0–100
    // (a typed 0% must stay 0% — it used to silently become the default).
    const defaultRate = Number(settings?.loanInterestRate) || 18;
    let rate;
    if (loanForm.rate === "" || loanForm.rate == null) rate = defaultRate;
    else {
      rate = Number(loanForm.rate);
      if (!Number.isFinite(rate) || rate < 0 || rate > 100)
        return showToast("Rate must be a number between 0 and 100", "error");
    }
    // Term: empty → 12 periods; a typed value must be a whole number ≥ 1
    const term =
      loanForm.term === "" || loanForm.term == null ? 12 : Number(loanForm.term);
    if (!Number.isInteger(term) || term < 1)
      return showToast("Term must be a whole number of periods (e.g. 6)", "error");

    // ── EDIT PATH: save changes to a still-pending application ──
    if (editingLoan) {
      const live = loans.find((x) => x.id === editingLoan.id);
      if (!live || live.status !== "pending")
        return showToast("This loan is no longer pending — edits are only allowed before approval.", "error");
      if (submittingRef.current) return;
      submittingRef.current = true;
      const custE = custList.find((c) => c.id === loanForm.customerId);
      setSubmitting(true);
      // Anchor the quote to the application's own timeline so the stored total
      // always equals the schedule preview the detail view rebuilds.
      const anchorE = live.disbursed || live.created || new Date().toISOString();
      const snapE = generateSchedule({
        amount: Number(loanForm.amount),
        rate,
        term,
        type: loanForm.type,
        rateBasis: loanForm.rateBasis || "whole_term",
        calcVersion: 4,
        disbursed: anchorE,
      });
      const snapTotalE = snapE.schedule.length
        ? round2(snapE.totalRepayable)
        : Number(loanForm.amount);
      const patch = {
        customerId: loanForm.customerId,
        customer: custE?.name || live.customer,
        amount: Number(loanForm.amount),
        balance: Number(loanForm.amount), // pending convention: owed = principal
        rate,
        rateBasis: loanForm.rateBasis || "whole_term",
        calcVersion: 4,
        term,
        type: loanForm.type,
        purpose: loanForm.purpose,
        security: loanForm.security,
        feeType: loanForm.feeType === "percent" ? "percent" : "flat",
        feeValue,
        totalRepayable: snapTotalE,
      };
      const rU = await updateLoan(live.id, patch);
      submittingRef.current = false;
      setSubmitting(false);
      if (rU.success) {
        await logAction("LOAN_UPDATED", "loans", live.id, {
          loanId: live.loanId,
          customer: patch.customer,
          amountFrom: live.amount, amountTo: patch.amount,
          rateFrom: live.rate, rateTo: rate,
          termFrom: live.term, termTo: term,
          typeFrom: live.type, typeTo: patch.type,
          totalRepayable: snapTotalE,
        });
        showToast("Loan application updated!");
        closeNewLoan();
      } else showToast(rU.error || "Failed to update", "error");
      return;
    }

    // Snapshot the exact quote this form is showing, so the pending Loan
    // Details can never display a different total repayable than the admin
    // saw here (approval later overwrites it with the booked schedule total).
    const snap = generateSchedule({
      amount: Number(loanForm.amount),
      rate,
      term,
      type: loanForm.type,
      rateBasis: loanForm.rateBasis || "whole_term",
      calcVersion: 4,
      disbursed: new Date().toISOString(),
    });
    const snapTotal = snap.schedule.length
      ? round2(snap.totalRepayable)
      : Number(loanForm.amount);
    if (submittingRef.current) return;
    submittingRef.current = true;
    const cust = custList.find((c) => c.id === loanForm.customerId);
    setSubmitting(true);
    const newId = makeLoanId();
    const r = await addLoan({
      loanId: newId,
      customerId: loanForm.customerId,
      customer: cust.name,
      amount: Number(loanForm.amount),
      balance: Number(loanForm.amount),
      rate,
      rateBasis: loanForm.rateBasis || "whole_term",
      calcVersion: 4,
      term,
      type: loanForm.type,
      purpose: loanForm.purpose,
      security: loanForm.security,
      feeType: loanForm.feeType === "percent" ? "percent" : "flat",
      feeValue,
      totalRepayable: snapTotal,
      status: "pending",
      disbursed: null,
    });
    submittingRef.current = false;
    setSubmitting(false);
    if (r.success) {
      showToast("Loan application submitted!");
      closeNewLoan();
      setLoanForm({
        type: "flat_rate_monthly",
        rateBasis: "whole_term",
        rate: "",
        term: "",
        amount: "",
        purpose: "",
        security: "",
        customerId: "",
        feeType: "flat",
        feeValue: "0",
      });
      setTab("pending");
    } else showToast(r.error || "Failed", "error");
  };

  // Seed the fee fields from the Settings default every time the form opens,
  // so an admin change to Settings shows up on the next application.
  // The pristine form — built fresh on every open so a cancelled edit can
  // never leak its values into the next New Loan session.
  const pristineLoanForm = () => ({
    type: "flat_rate_monthly",
    rateBasis: "whole_term",
    rate: "",
    term: "",
    amount: "",
    purpose: "",
    security: "",
    customerId: "",
    feeType: settings?.processingFeeType === "percent" ? "percent" : "flat",
    feeValue: String(Number(settings?.processingFeeValue ?? 0)),
  });

  const openNewLoan = () => {
    const fresh = pristineLoanForm();
    formSnapshotRef.current = JSON.stringify(fresh);
    setLoanForm(fresh);
    setEditingLoan(null);
    setDiscardConfirm(false);
    setShowNewLoan(true);
  };

  const closeNewLoan = () => {
    setShowNewLoan(false);
    setEditingLoan(null);
    setDiscardConfirm(false);
  };

  // Back / Cancel: silent when nothing was typed, confirm when there are
  // unsaved changes ("confirm only when dirty" — agreed behaviour).
  const requestCloseForm = () => {
    const dirty =
      formSnapshotRef.current != null &&
      JSON.stringify(loanForm) !== formSnapshotRef.current;
    if (dirty) setDiscardConfirm(true);
    else closeNewLoan();
  };

  // ── Edit a pending application: the same form, prefilled with the loan's own
  // figures (not the Settings fee default). Only pending loans qualify — once
  // approved, nothing about the application may change. ──
  const openEditLoan = (l) => {
    if (l?.status !== "pending") return;
    setDetailModalLoan(null); // never leave a stale schedule preview behind
    const prefill = {
      type: l.type || "flat_rate_monthly",
      rateBasis: l.rateBasis || "whole_term",
      rate: l.rate == null ? "" : String(l.rate),
      term: l.term == null ? "" : String(l.term),
      amount: l.amount == null ? "" : String(l.amount),
      purpose: l.purpose || "",
      security: l.security || "",
      customerId: l.customerId || "",
      feeType: l.feeType === "percent" ? "percent" : "flat",
      feeValue: String(Number(l.feeValue ?? 0)),
    };
    formSnapshotRef.current = JSON.stringify(prefill);
    setLoanForm(prefill);
    setEditingLoan(l);
    setDiscardConfirm(false);
    setShowNewLoan(true);
  };

  const handlePrintForm = async (loan) => {
    const win = beginPrint(820, 1100);
    try {
      const cust = loanCustomers?.find((c) => c.id === loan.customerId) || {
        name: loan.customer,
      };
      const gr = await pb.getGuarantors(loan.id);
      printLoanApplicationForm({
        institutionName: settings?.loansPrintName || settings?.institutionName,
        institutionAddress: settings?.address,
        institutionPhone: settings?.phone,
        logo: settings?.loansPrintLogo || "",
        loan,
        customer: cust,
        guarantors: gr.success ? gr.data : [],
        win,
      });
    } catch {
      try { win.close(); } catch { /* window already closed */ }
    }
  };

  // ── Print menu: load schedule / payments / guarantors on demand ─────────
  const loadLoanDocs = async (loan) => {
    const [sch, pay, guar] = await Promise.all([
      pb.getLoanSchedule(loan.id).catch(() => ({ success: false })),
      pb.getLoanPayments(loan.id).catch(() => ({ success: false })),
      pb.getGuarantors(loan.id).catch(() => ({ success: false })),
    ]);
    return {
      schedule: sch.success ? sch.data : [],
      payments: pay.success ? pay.data : [],
      guarantors: guar.success ? guar.data : [],
    };
  };

  const loanPrintSettings = () => ({
    institutionName: settings?.loansPrintName || settings?.institutionName,
    institutionAddress: settings?.address,
    institutionPhone: settings?.phone,
    loansPrintLogo: settings?.loansPrintLogo || "",
  });

  const loanPrintMenu = (loan) => [
    { label: "Loan application form", icon: "file-text", onClick: () => handlePrintForm(loan) },
    {
      label: "Payment schedule",
      icon: "calendar",
      onClick: () => {
        const win = beginPrint(560, 800);
        loadLoanDocs(loan)
          .then((d) => printLoanSchedule({ loan, schedule: d.schedule, settings: loanPrintSettings(), win }))
          .catch(() => { try { win.close(); } catch { /* window already closed */ } });
      },
    },
    {
      label: "Payment history",
      icon: "coins",
      onClick: () => {
        const win = beginPrint(560, 800);
        loadLoanDocs(loan)
          .then((d) => printLoanPaymentHistory({ loan, payments: d.payments, settings: loanPrintSettings(), win }))
          .catch(() => { try { win.close(); } catch { /* window already closed */ } });
      },
    },
    {
      label: "Guarantor form",
      icon: "users",
      onClick: () => {
        const win = beginPrint(560, 820);
        loadLoanDocs(loan)
          .then((d) =>
            printGuarantorForm({
              loan,
              customer: loanCustomers?.find((c) => c.id === loan.customerId) || { name: loan.customer },
              guarantors: d.guarantors,
              settings: loanPrintSettings(),
              win,
            })
          )
          .catch(() => { try { win.close(); } catch { /* window already closed */ } });
      },
    },
  ];

  const handleExport = () => {
    if (tab === "transactions") {
      exportExcel(
        [
          {
            name: "Loan Transactions",
            data: filteredPayments.map((p) => ({
              Date: p.date || "",
              Receipt: p.receiptNo || "",
              Member: p.customer || "",
              "Loan ID": p.loanRef || "",
              Amount: p.amount,
              Principal: p.principalPart,
              Interest: p.interestPart,
              "Balance After": p.balanceAfter,
              Teller: p.tellerName || "",
            })),
          },
        ],
        "loan_transactions"
      );
      showToast("Exporting…");
      return;
    }
    exportExcel(
      [
        {
          name: "Loans",
          data: loansList.map((l) => ({
            "Loan ID": l.loanId,
            Member: l.customer,
            Type: l.type || "—",
            Amount: l.amount,
            Balance: l.balance,
            Rate: l.rate,
            Term: l.term,
            Status: l.status,
            Disbursed: fmtDate(l.disbursed) || "—",
            Purpose: l.purpose || "—",
          })),
        },
      ],
      "loans_export"
    );
    showToast("Exporting…");
  };

  // Live quote with the v4 policy — shows exactly what would be booked
  const previewQuote =
    loanForm.amount && loanForm.rate !== "" && loanForm.term && loanForm.type
      ? generateSchedule({
          amount: Number(loanForm.amount),
          rate: Number(loanForm.rate),
          term: Number(loanForm.term),
          type: loanForm.type,
          rateBasis: loanForm.rateBasis || "whole_term",
          calcVersion: 4,
          disbursed: new Date().toISOString(),
        })
      : null;
  const previewInstallment =
    previewQuote && previewQuote.schedule.length ? previewQuote.installment : null;
  const previewTotal =
    previewQuote && previewQuote.schedule.length ? previewQuote.totalRepayable : null;
  const previewError = previewQuote && previewQuote.error ? previewQuote.error : null;

  // Full‑screen modal styles
  const overlayStyle = isMobile
    ? { ...styles.overlay, alignItems: "stretch", padding: 0, backgroundColor: "rgba(0,0,0,0.6)" }
    : styles.overlay;

  const modalStyle = isMobile
    ? {
        position: "relative",
        width: "100%",
        height: "100%",
        maxHeight: "100vh",
        margin: 0,
        borderRadius: 0,
        backgroundColor: "#fff",
        overflowY: "auto",
        padding: "20px 16px 32px",
        boxShadow: "none",
      }
    : {
        ...styles.modal,
        maxWidth: 900,
        maxHeight: "90vh",
        overflowY: "auto",
      };

  return (
    <div>
      <PrintPicker
        open={!!printPicker}
        title={printPicker?.title || "Select document to print"}
        items={printPicker?.items || []}
        onClose={() => setPrintPicker(null)}
      />
      {/* The loans list is replaced entirely while the full-page form is open */}
      {!showNewLoan && (
      <>
      {isMobile ? (
        <>
          {/* ═════════ MOBILE LIST VIEW (≤767px) ═════════ */}
          <div className="ln-stats">
            <div className="ln-stat">
              <div className="sm-label">Active book</div>
              <div className="sm-value">{fmtCur(totalActive)}</div>
            </div>
            <div className="ln-stat">
              <div className="sm-label">Active loans</div>
              <div className="sm-value">{getCount("active")}</div>
            </div>
            <div className="ln-stat">
              <div className="sm-label">Pending</div>
              <div className="sm-value amber">{getCount("pending")}</div>
            </div>
          </div>

          <div className="ln-tabs">
            {["active", "pending", "closed", "rejected", "transactions"].map((t) => (
              <button
                key={t}
                className={`ln-pill ${tab === t ? "active" : ""}`}
                onClick={() => setTab(t)}
                data-testid={t === "transactions" ? "tab-loans-transactions" : undefined}
              >
                {t === "transactions"
                  ? `Transactions (${(loanPayments || []).length})`
                  : `${t.charAt(0).toUpperCase() + t.slice(1)} (${getCount(t)})`}
              </button>
            ))}
          </div>

          <div className="ln-search">
            <Icon name="search" size={14} />
            <input
              placeholder="Search member or loan ID…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="ln-list-head">
            <span>
              {tab === "transactions"
                ? "Payments"
                : `${tab.charAt(0).toUpperCase() + tab.slice(1)} loans`}
            </span>
            <span className="ln-head-right">
              <button className="ln-icon-btn" aria-label="Export Excel" onClick={handleExport}>
                <Icon name="download" size={13} />
              </button>
              <span className="count">
                {tab === "transactions" ? filteredPayments.length : filtered.length}
              </span>
            </span>
          </div>

          {tab === "transactions" ? (
            <div data-testid="loans-transactions">
              {filteredPayments.length === 0 ? (
                <div style={{ textAlign: "center", padding: "38px 18px", color: "var(--text-subtle)", fontSize: 13, fontWeight: 600 }}>
                  No payments found.
                </div>
              ) : (
                filteredPayments.map((p) => (
                  <div key={p.id} className="ln-paycard">
                    <div className="ln-pay-icon">↓</div>
                    <div className="ln-pay-body">
                      <div className="ln-pay-ref">{p.customer || "—"}</div>
                      <div className="ln-pay-date">
                        {p.loanRef || "—"} · {p.receiptNo || "—"}
                      </div>
                    </div>
                    <div className="ln-pay-figures">
                      <div className="ln-pay-amt">+{fmtCur(p.amount)}</div>
                      <div className="ln-pay-bal">{fmtDate(p.date || p.created)}</div>
                    </div>
                    <button
                      className="ln-pay-print"
                      aria-label="Print receipt"
                      data-testid={`loan-tx-print-${p.id}`}
                      onClick={() => printReceipt(buildRepaymentReceipt(p, settings))}
                    >
                      <Icon name="printer" size={13} />
                    </button>
                  </div>
                ))
              )}
            </div>
          ) : filtered.length === 0 ? (
            <div style={{ textAlign: "center", padding: "38px 18px", color: "var(--text-subtle)", fontSize: 13, fontWeight: 600 }}>
              No loans found
            </div>
          ) : (
            filtered.map((l) => {
              const progress = progressOf(l);
              const a =
                l.status === "active"
                  ? { value: fmtCur(l.balance), label: "Balance" }
                  : l.status === "pending" || l.status === "rejected"
                  ? { value: fmtCur(l.amount), label: "Requested" }
                  : { value: fmtCur(l.amount), label: "Fully repaid" };
              return (
                <div key={l.id} className="ln-card" onClick={() => setDetailModalLoan(l)}>
                  <div className="ln-main">
                    <div className="ln-top">
                      <span className="ln-name">{l.customer}</span>
                      <span className={`ln-status ${l.status}`}>{l.status}</span>
                    </div>
                    <div className="ln-meta">
                      {l.loanId} · {l.rate}% · {l.term}
                      {String(l.type || "").includes("weekly") ? "wk" : "mo"}
                    </div>
                    <div className="ln-amount-block">
                      <span className="ln-amount">{a.value}</span>
                      <span className="ln-amount-label">{a.label}</span>
                    </div>
                    {l.status === "active" && (
                      <div className="ln-progress">
                        <div className="ln-progress-fill" style={{ width: `${progress}%` }} />
                      </div>
                    )}
                  </div>
                  <span className="ln-chev">›</span>
                </div>
              );
            })
          )}

          <div className="ln-action-bar">
            <button className="ln-act-btn new-loan" onClick={openNewLoan}>
              <span className="sign">＋</span> New loan
            </button>
          </div>
        </>
      ) : (
      <>
      {getCount("pending") > 0 && (
        <div style={{ ...styles.alert, marginBottom: 20 }}>
          <Icon name="alert" size={16} />
          <span style={{ marginLeft: 8 }}>
            {getCount("pending")} application
            {getCount("pending") > 1 ? "s" : ""} awaiting approval —{" "}
            {fmtCur(totalPending)} requested
          </span>
        </div>
      )}

      <div className="stats-grid" style={{ marginBottom: 24 }}>
        {[
          { label: "Active Loan Book", value: fmtCur(totalActive), color: "#001878" },
          { label: "Active Loans", value: getCount("active"), color: "#001878" },
          { label: "Pending Approval", value: getCount("pending"), color: "#ef4444" },
          { label: "Closed Loans", value: getCount("closed"), color: "#0A4FD6" },
        ].map((s, i) => (
          <div key={i} style={styles.statCard}>
            <p style={styles.statLabel}>{s.label}</p>
            <p style={{ ...styles.statValue, color: s.color }}>{s.value}</p>
          </div>
        ))}
      </div>

      <div className="page-actions">
        <div className="search-box">
          <Icon name="search" size={16} />
          <input
            style={styles.searchInput}
            placeholder="Search member or loan ID…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <button style={styles.btnSecondary} onClick={handleExport}>
            <Icon name="download" size={14} /> Export Excel
          </button>
          <button style={styles.btnPrimary} onClick={openNewLoan}>
            <Icon name="plus" size={16} /> New Loan
          </button>
        </div>
      </div>

      <div style={styles.tabs}>
        {["active", "pending", "closed", "rejected", "transactions"].map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            style={{ ...styles.tab, ...(tab === t ? styles.tabActive : {}) }}
            data-testid={t === "transactions" ? "tab-loans-transactions" : undefined}
          >
            {t === "transactions"
              ? `Transactions (${(loanPayments || []).length})`
              : `${t.charAt(0).toUpperCase() + t.slice(1)} (${getCount(t)})`}
          </button>
        ))}
      </div>

      {/* ── Payments ledger (mirrors Savings → Transactions) ── */}
      {tab === "transactions" && (
        <div data-testid="loans-transactions" style={{ marginTop: 4 }}>
          <div className="toolbar" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 16 }}>
            <div className="search-box" style={{ flex: 1, maxWidth: 380 }}>
              <Icon name="search" size={16} />
              <input
                style={styles.searchInput}
                placeholder="Search by member, loan or receipt…"
                value={txSearch}
                onChange={(e) => setTxSearch(e.target.value)}
              />
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <select
                className="period-select"
                value={txPeriod}
                onChange={(e) => setTxPeriod(e.target.value)}
                aria-label="Filter payments by period"
              >
                {TX_PERIOD_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
              {txPeriod === "custom" && (
                <>
                  <input type="date" className="period-select" value={txRangeFrom}
                    onChange={(e) => setTxRangeFrom(e.target.value)} aria-label="Payment from date" />
                  <span style={{ color: "var(--text-subtle)", fontWeight: 700 }}>–</span>
                  <input type="date" className="period-select" value={txRangeTo}
                    onChange={(e) => setTxRangeTo(e.target.value)} aria-label="Payment to date" />
                </>
              )}
              <button className="btn-export" onClick={handleExport}>
                <Icon name="download" size={15} /> Export Excel
              </button>
            </div>
          </div>

          <div className="table-container" style={{ marginTop: 16 }}>
            <div className="table-scroll">
              <table className="global-table" data-testid="loans-payments-table">
                <thead>
                  <tr>
                    <th>Date</th><th>Receipt</th><th>Member</th><th>Loan ID</th>
                    <th style={{ textAlign: "right" }}>Amount</th>
                    <th style={{ textAlign: "right" }}>Principal</th>
                    <th style={{ textAlign: "right" }}>Interest</th>
                    <th style={{ textAlign: "right" }}>Balance After</th>
                    <th>Print</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPayments.length === 0 ? (
                    <tr>
                      <td colSpan="9" style={{ textAlign: "center", padding: "32px", color: "var(--text-subtle)" }}>
                        No payments found
                      </td>
                    </tr>
                  ) : (
                    filteredPayments.map((p) => (
                      <tr key={p.id}>
                        <td>{p.date || "—"}</td>
                        <td><span className="badge-id">{p.receiptNo || "—"}</span></td>
                        <td style={{ fontWeight: 600, color: "var(--text-primary)" }}>{p.customer || "—"}</td>
                        <td>{p.loanRef || "—"}</td>
                        <td style={{ textAlign: "right", fontWeight: 700, color: "#2d76ff" }}>{fmtCur(p.amount)}</td>
                        <td style={{ textAlign: "right" }}>{fmtCur(p.principalPart)}</td>
                        <td style={{ textAlign: "right", color: "#10b981" }}>{fmtCur(p.interestPart)}</td>
                        <td style={{ textAlign: "right", fontWeight: 600 }}>{fmtCur(p.balanceAfter)}</td>
                        <td>
                          <button
                            className="btn-export"
                            style={{ padding: "6px 10px", fontSize: 12 }}
                            data-testid={`loan-tx-print-${p.id}`}
                            onClick={() => printReceipt(buildRepaymentReceipt(p, settings))}
                          >
                            Print
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── MOBILE: card list ── */}
      {tab === "transactions" ? null : isMobile ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {filtered.length === 0 ? (
            <div style={{
              background: "var(--bg-card)", borderRadius: 16, padding: 40,
              textAlign: "center", color: "var(--text-subtle)",
              boxShadow: "0 2px 8px rgba(0,0,0,0.04)",
            }}>
              No loans found
            </div>
          ) : filtered.map((l) => {
            const loanTypeLabel = LOAN_TYPES.find((t) => t.value === l.type)?.label || l.type || "Standard";
            const progress = progressOf(l);
            const STATUS_COLORS = {
              active:   { bg: "#E8EDFC", color: "#001878" },
              pending:  { bg: "#fef9c3", color: "#854d0e" },
              closed:   { bg: "#f1f5f9", color: "var(--text-secondary)" },
              rejected: { bg: "#fee2e2", color: "#991b1b" },
            };
            const sc = STATUS_COLORS[l.status] || STATUS_COLORS.active;
            return (
              <div
                key={l.id}
                onClick={() => setDetailModalLoan(l)}
                style={{
                  background: "var(--bg-card)",
                  borderRadius: 18,
                  padding: "16px 18px",
                  boxShadow: "0 2px 12px rgba(0,0,0,0.06)",
                  border: "1px solid var(--border-light)",
                  cursor: "pointer",
                  transition: "box-shadow 0.15s",
                }}
                onMouseEnter={e => e.currentTarget.style.boxShadow = "0 6px 20px rgba(0,0,0,0.1)"}
                onMouseLeave={e => e.currentTarget.style.boxShadow = "0 2px 12px rgba(0,0,0,0.06)"}
              >
                {/* ── Row 1: ID + member + status badge ── */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                      <span style={styles.badge}>{l.loanId}</span>
                      <span style={{
                        background: sc.bg, color: sc.color,
                        padding: "2px 8px", borderRadius: 6,
                        fontSize: 11, fontWeight: 700, textTransform: "capitalize",
                      }}>
                        {l.status}
                      </span>
                    </div>
                    <p style={{
                      margin: 0, fontWeight: 700, fontSize: 16, color: "var(--text-primary)",
                      whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
                    }}>
                      {l.customer}
                    </p>
                    <p style={{ margin: "2px 0 0", fontSize: 12, color: "#94a3b8" }}>
                      {loanTypeLabel} · {l.rate}% · {l.term}{l.type?.includes("weekly") ? "wk" : "mo"}
                      {feeOf(l) > 0 && <> · Fee {fmtCur(feeOf(l))}</>}
                    </p>
                  </div>
                </div>

                {/* ── Row 2: amount vs balance ── */}
                <div style={{
                  display: "flex", gap: 0,
                  background: "var(--bg-app)", borderRadius: 12,
                  overflow: "hidden", marginBottom: 12,
                }}>
                  <div style={{ flex: 1, padding: "10px 14px", borderRight: "1px solid #f1f5f9" }}>
                    <p style={{ margin: 0, fontSize: 11, color: "var(--text-subtle)", fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.3 }}>
                      Loan Amount
                    </p>
                    <p style={{ margin: "3px 0 0", fontSize: 15, fontWeight: 700, color: "var(--text-secondary)" }}>
                      {fmtCur(l.amount)}
                    </p>
                  </div>
                  <div style={{ flex: 1, padding: "10px 14px" }}>
                    <p style={{ margin: 0, fontSize: 11, color: "var(--text-subtle)", fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.3 }}>
                      Balance
                    </p>
                    <p style={{ margin: "3px 0 0", fontSize: 15, fontWeight: 800, color: "#001878" }}>
                      {fmtCur(l.balance)}
                    </p>
                  </div>
                </div>

                {/* ── Row 3: repayment progress bar ── */}
                {l.status === "active" && (
                  <div style={{ marginBottom: 12 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                      <span style={{ fontSize: 11, color: "var(--text-subtle)" }}>Repayment progress</span>
                      <span style={{ fontSize: 11, fontWeight: 700, color: "#001878" }}>{progress}%</span>
                    </div>
                    <div style={{ background: "var(--bg-secondary)", borderRadius: 6, height: 6, overflow: "hidden" }}>
                      <div style={{
                        width: `${progress}%`, height: "100%",
                        background: progress >= 75 ? "#0A4FD6" : progress >= 40 ? "#001878" : "#001878",
                        borderRadius: 6, transition: "width 0.3s",
                      }} />
                    </div>
                  </div>
                )}

                {/* ── Row 4: action buttons — stop propagation ── */}
                <div
                  style={{
                    display: "flex", gap: 8,
                    paddingTop: 12, borderTop: "1px solid var(--border-light)",
                    flexWrap: "wrap",
                  }}
                  onClick={e => e.stopPropagation()}
                >
                  {l.status === "pending" && (
                    <>
                      <button
                        style={{ ...styles.btnSm }}
                        onClick={() => openEditLoan(l)}
                      >
                        Edit
                      </button>
                      {userRole !== "teller" && (
                        <>
                          <button
                            style={{ ...styles.btnSm, background: "#E8EDFC", color: "#001878", flex: 1, justifyContent: "center" }}
                            onClick={() => handleApprove(l.id)}
                          >
                            <Icon name="check" size={13} /> Approve
                          </button>
                          <button
                            style={{ ...styles.btnSm, ...styles.btnDanger, flex: 1, justifyContent: "center" }}
                            onClick={() => handleReject(l.id)}
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </>
                  )}
                  <div style={{ flex: 1, display: "flex", minWidth: 0 }}>
                    <button
                      className="btn-export"
                      onClick={() => setPrintPicker({ title: "Print loan documents", items: loanPrintMenu(l) })}
                    >
                      <Icon name="printer" size={15} /> Print
                    </button>
                  </div>
                  <button
                    style={{ ...styles.btnSm, flex: 1, justifyContent: "center" }}
                    onClick={() => setDetailModalLoan(l)}
                  >
                    Details
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* ── DESKTOP: table ── */
        <div style={{ ...styles.card, padding: 0 }}>
          <div style={tableContainerStyle}>
            <table style={{ ...styles.table, minWidth: "1000px" }}>
              <thead>
                <tr>
                  {[
                    "Loan ID", "Member", "Type", "Amount",
                    "Balance", "Rate", "Term", "Status", "Actions",
                  ].map((h) => (
                    <th key={h} style={{ ...styles.th, whiteSpace: "nowrap" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ ...styles.td, textAlign: "center", color: "var(--text-subtle)", padding: 32 }}>
                      No loans found
                    </td>
                  </tr>
                ) : (
                  filtered.map((l) => (
                    <tr key={l.id} style={styles.tr}>
                      <td style={{ ...styles.td, whiteSpace: "nowrap" }}>
                        <span style={styles.badge}>{l.loanId}</span>
                      </td>
                      <td style={{ ...styles.td, whiteSpace: "nowrap" }}>
                        <span style={{ fontWeight: 600 }}>{l.customer}</span>
                      </td>
                      <td style={{ ...styles.td, whiteSpace: "nowrap" }}>
                        <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                          {LOAN_TYPES.find((t) => t.value === l.type)?.label || l.type || "Standard"}
                        </span>
                      </td>
                      <td style={{ ...styles.td, whiteSpace: "nowrap" }}>{fmtCur(l.amount)}</td>
                      <td style={{ ...styles.td, whiteSpace: "nowrap" }}>
                        <span style={{ color: "#001878", fontWeight: 700 }}>{fmtCur(l.balance)}</span>
                      </td>
                      <td style={{ ...styles.td, whiteSpace: "nowrap" }}>{l.rate}%</td>
                      <td style={{ ...styles.td, whiteSpace: "nowrap" }}>
                        {l.term}{l.type?.includes("weekly") ? "wk" : "mo"}
                      </td>
                      <td style={{ ...styles.td, whiteSpace: "nowrap" }}>
                        <StatusBadge status={l.status} />
                      </td>
                      <td style={{ ...styles.td, whiteSpace: "normal", minWidth: "220px" }}>
                        {l.status === "pending" && (
                          <>
                            <button
                              style={{ ...styles.btnSm }}
                              onClick={() => openEditLoan(l)}
                            >
                              Edit
                            </button>
                            {userRole !== "teller" && (
                              <>
                                <button
                                  style={{ ...styles.btnSm, background: "#E8EDFC", color: "#001878" }}
                                  onClick={() => handleApprove(l.id)}
                                >
                                  <Icon name="check" size={13} /> Approve
                                </button>
                                <button
                                  style={{ ...styles.btnSm, ...styles.btnDanger }}
                                  onClick={() => handleReject(l.id)}
                                >
                                  Reject
                                </button>
                              </>
                            )}
                          </>
                        )}
                        <button
                          className="btn-export"
                          onClick={() => setPrintPicker({ title: "Print loan documents", items: loanPrintMenu(l) })}
                        >
                          <Icon name="printer" size={15} /> Print
                        </button>
                        <button style={styles.btnSm} onClick={() => setDetailModalLoan(l)}>
                          ▼ Details
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
      </>
      )}
      </>
      )}

      {/* ── FULL‑SCREEN LOAN DETAIL MODAL ── */}
      {detailLoan && (
        <div
          className={isMobile ? "ln-sheet-overlay" : undefined}
          style={isMobile ? undefined : overlayStyle}
          onClick={() => setDetailModalLoan(null)}
        >
          <div
            data-testid="loan-details"
            className={isMobile ? "ln-sheet" : undefined}
            style={isMobile ? undefined : modalStyle}
            onClick={(e) => e.stopPropagation()}
          >
            {isMobile && (
              <>
                <div className="ln-sheet-handle" />
                <div className="ln-sheet-head">
                  <button className="ln-sheet-btn" aria-label="Close" onClick={() => setDetailModalLoan(null)}>
                    ✕
                  </button>
                  <div className="ln-sheet-title">Loan details</div>
                  <button
                    className="ln-sheet-btn"
                    aria-label="Print loan documents"
                    onClick={() => setPrintPicker({ title: "Print loan documents", items: loanPrintMenu(detailLoan) })}
                  >
                    <Icon name="printer" size={15} />
                  </button>
                </div>
              </>
            )}

            <div className={isMobile ? "ln-sheet-body" : undefined}>
            {!isMobile && (
            <>
            <button
              style={{
                ...styles.modalClose,
                position: "absolute",
                top: 16,
                right: 16,
                zIndex: 10,
                background: "transparent",
              }}
              onClick={() => setDetailModalLoan(null)}
            >
              <Icon name="x" size={18} />
            </button>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                marginBottom: 20,
                paddingRight: 40,
              }}
            >
              <h2 style={{ ...styles.modalTitle, marginBottom: 0 }}>
                Loan Details — {detailLoan.loanId}
              </h2>
              <button
                className="btn-export"
                onClick={() => setPrintPicker({ title: "Print loan documents", items: loanPrintMenu(detailLoan) })}
              >
                <Icon name="printer" size={15} /> Print
              </button>
            </div>
            </>
            )}

            {isMobile && (
              <>
                <section className="ln-dhero">
                  <div className="ln-dh-top">
                    <div className="ln-dh-avatar">
                      {(detailLoan.customer || "?")
                        .trim()
                        .split(/\s+/)
                        .map((w) => w[0])
                        .slice(0, 2)
                        .join("")
                        .toUpperCase()}
                    </div>
                    <div className="ln-dh-id">
                      <div className="ln-dh-name">{detailLoan.customer}</div>
                      <div className="ln-dh-meta">
                        {detailLoan.loanId} ·{" "}
                        {LOAN_TYPES.find((t) => t.value === detailLoan.type)?.label ||
                          detailLoan.type ||
                          "Standard"}
                      </div>
                    </div>
                    <span className={`ln-status ${detailLoan.status}`}>{detailLoan.status}</span>
                  </div>
                  <div className="ln-dh-stats">
                    {detailLoan.status === "pending" ? (
                      <>
                        <div>
                          <div className="ln-dh-label">Requested</div>
                          <div className="ln-dh-value">{fmtCur(detailLoan.amount)}</div>
                        </div>
                        <div>
                          <div className="ln-dh-label">Term</div>
                          <div className="ln-dh-value">
                            {detailLoan.term}{" "}
                            {String(detailLoan.type || "").includes("weekly") ? "wk" : "mo"}
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        <div>
                          <div className="ln-dh-label">Loan amount</div>
                          <div className="ln-dh-value">{fmtCur(detailLoan.amount)}</div>
                        </div>
                        <div>
                          <div className="ln-dh-label">Balance</div>
                          <div className="ln-dh-value green">{fmtCur(detailLoan.balance || 0)}</div>
                        </div>
                      </>
                    )}
                  </div>
                  {detailLoan.status === "active" && (
                    <div className="ln-dh-progress">
                      <div className="ln-dh-progress-bar">
                        <div
                          className="ln-dh-progress-fill"
                          style={{ width: `${progressOf(detailLoan)}%` }}
                        />
                      </div>
                      <div className="ln-dh-progress-meta">
                        {progressOf(detailLoan)}% repaid · balance {fmtCur(detailLoan.balance || 0)}
                      </div>
                    </div>
                  )}
                  {detailLoan.status === "pending" && (
                    <div className="ln-dh-note">Awaiting approval</div>
                  )}
                </section>

                <div className="ln-action-row">
                  {detailLoan.status === "pending" && (
                    <button
                      className="ln-act-secondary"
                      onClick={() => {
                        setDetailModalLoan(null);
                        openEditLoan(detailLoan);
                      }}
                    >
                      Edit
                    </button>
                  )}
                  {detailLoan.status === "pending" && userRole !== "teller" && (
                    <>
                      <button
                        className="ln-act-danger"
                        onClick={() => handleReject(detailLoan.id)}
                      >
                        Reject
                      </button>
                      <button
                        className="ln-act-primary"
                        onClick={() => handleApprove(detailLoan.id)}
                      >
                        Approve
                      </button>
                    </>
                  )}
                  {(detailLoan.status !== "pending" || userRole === "teller") && (
                    <button
                      className="ln-act-secondary"
                      onClick={() =>
                        setPrintPicker({ title: "Print loan documents", items: loanPrintMenu(detailLoan) })
                      }
                    >
                      Print documents
                    </button>
                  )}
                </div>
              </>
            )}

            <div
              style={{
                display: "grid",
                gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr",
                gap: 24,
              }}
            >
              {/* Loan meta */}
              <div>
                <h4
                  style={{
                    fontSize: 13,
                    fontWeight: 700,
                    color: "var(--text-secondary)",
                    marginBottom: 10,
                  }}
                >
                  Loan Information
                </h4>
                {[
                  ["Member", detailLoan.customer],
                  [
                    "Type & calculation",
                    `${LOAN_TYPES.find((t) => t.value === detailLoan.type)?.label || detailLoan.type} · ${
                      RATE_BASES.find((b) => b.value === (detailLoan.rateBasis || "whole_term"))?.label ||
                      "Whole loan term"
                    }`,
                  ],
                  [
                    "Interest rate",
                    detailLoan.rate != null && detailLoan.rate !== ""
                      ? `${detailLoan.rate}%`
                      : "—",
                  ],
                  [
                    "Term",
                    Number(detailLoan.term) > 0
                      ? `${detailLoan.term} ${
                          String(detailLoan.type || "").includes("weekly") ? "weekly" : "monthly"
                        } periods`
                      : "—",
                  ],
                  ["Purpose", detailLoan.purpose || "—"],
                  ["Security", detailLoan.security || "—"],
                  ["Applied", fmtDate(detailLoan.created) || "—"],
                  ["Disbursed", fmtDate(detailLoan.disbursed) || "Pending"],
                  ["Total repayable", fmtCur(totalDue(detailLoan))],
                  [
                    "Repaid",
                    detailLoan.status === "pending"
                      ? "Not started"
                      : fmtCur(Math.max(0, totalDue(detailLoan) - (detailLoan.balance || 0))),
                  ],
                  ["Balance owed", fmtCur(detailLoan.balance || 0)],
                  [
                    "Processing fee",
                    feeOf(detailLoan) > 0
                      ? `${fmtCur(feeOf(detailLoan))} · ${
                          detailLoan.feeType === "percent"
                            ? `${detailLoan.feeValue}%`
                            : "flat"
                        }${detailLoan.feeCollected ? " · collected" : " · due at approval"}`
                      : "None",
                  ],
                  [
                    "Progress",
                    detailLoan.status === "pending"
                      ? "Not started"
                      : `${progressOf(detailLoan)}%`,
                  ],
                ].map(([k, v]) => (
                  <div
                    key={k}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      padding: "5px 0",
                      borderBottom: "1px solid var(--border-light)",
                      fontSize: 13,
                    }}
                  >
                    <span style={{ color: "var(--text-subtle)" }}>{k}</span>
                    <span style={{ fontWeight: 600 }}>{v}</span>
                  </div>
                ))}
                {!isMobile && detailLoan.status !== "pending" && (
                  <div
                    style={{
                      marginTop: 12,
                      background: "var(--bg-secondary)",
                      borderRadius: 8,
                      height: 8,
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        width: `${progressOf(detailLoan)}%`,
                        height: "100%",
                        background: "#001878",
                        borderRadius: 8,
                      }}
                    />
                  </div>
                )}
                {!isMobile && (
                  <div style={{ marginTop: 14, display: "flex", justifyContent: "center" }}>
                    <button
                      className="btn-export"
                      onClick={() => setPrintPicker({ title: "Print loan documents", items: loanPrintMenu(detailLoan) })}
                    >
                      <Icon name="printer" size={15} /> Print documents
                    </button>
                  </div>
                )}
              </div>

              {/* Guarantors */}
              <GuarantorsPanel loanId={detailLoan.id} />
            </div>

            {/* Repayment schedule */}
            <div style={{ marginTop: 24 }}>
              <h4
                style={{
                  fontSize: 13,
                  fontWeight: 700,
                  color: "var(--text-secondary)",
                  marginBottom: 8,
                }}
              >
                Repayment Schedule
              </h4>
              <ScheduleTable
                key={`${refresh}-${detailLoan.status}`}
                loanId={detailLoan.id}
                loan={detailLoan}
                showToast={showToast}
                onPaymentDone={() => setPayRefresh((n) => n + 1)}
                compact={isMobile}
              />
            </div>

            {/* Payment history (ledger) */}
            <div style={{ marginTop: 24 }}>
              <h4
                style={{
                  fontSize: 13,
                  fontWeight: 700,
                  color: "var(--text-secondary)",
                  marginBottom: 8,
                }}
              >
                Payment History
              </h4>
              <PaymentHistory key={payRefresh} loan={detailLoan} compact={isMobile} />
            </div>

            {!isMobile && (
              <div style={{ marginTop: 20, display: "flex", justifyContent: "flex-end" }}>
                <button style={styles.btnSecondary} onClick={() => setDetailModalLoan(null)}>
                  Close
                </button>
              </div>
            )}
            </div>
          </div>
        </div>
      )}

      {/* Unsaved-changes prompt for Back / Cancel / Escape on the loan form */}
      {discardConfirm && (
        <ConfirmDialog
          message="Discard this application? Your entered details will be lost."
          onConfirm={() => { setDiscardConfirm(false); closeNewLoan(); }}
          onCancel={() => setDiscardConfirm(false)}
        />
      )}

      {/* ── Fee-confirm dialog: approval of a loan with a processing fee
             always confirms collection here; income posts on confirm ── */}
      {feeConfirmLoan && (
        <div style={styles.overlay} onClick={() => setFeeConfirmId(null)}>
          <div
            style={{ ...styles.modal, maxWidth: 440 }}
            onClick={(e) => e.stopPropagation()}
            data-testid="fee-confirm"
          >
            <h2 style={styles.modalTitle}>Confirm processing fee</h2>
            <p style={{ margin: "0 0 2px", fontSize: 14, color: "var(--text-secondary)" }}>
              {feeConfirmLoan.customer} · <strong>{feeConfirmLoan.loanId}</strong>
            </p>
            <div
              style={{
                background: "var(--bg-app)",
                border: "1px solid var(--border)",
                borderRadius: 12,
                padding: "14px 16px",
                margin: "14px 0",
                textAlign: "center",
              }}
            >
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: 0.5,
                  color: "var(--text-subtle)",
                }}
              >
                Processing fee
              </div>
              <div style={{ fontSize: 26, fontWeight: 800, color: "#b45309", marginTop: 4 }}>
                {fmtCur(feeOf(feeConfirmLoan))}
              </div>
              <div style={{ fontSize: 12, color: "var(--text-subtle)", marginTop: 2 }}>
                {feeConfirmLoan.feeType === "percent"
                  ? `${feeConfirmLoan.feeValue}% of ${fmtCur(feeConfirmLoan.amount)} principal`
                  : "Flat fee"}{" "}
                · paid separately, on top of the loan
              </div>
            </div>
            <p
              style={{
                margin: "0 0 16px",
                fontSize: 13,
                color: "var(--text-secondary)",
                lineHeight: 1.5,
              }}
            >
              Confirm the fee has been collected from the member — it will be
              recorded as company income when the loan is approved.
            </p>
            <div style={styles.modalActions}>
              <button style={styles.btnSecondary} onClick={() => setFeeConfirmId(null)}>
                Cancel
              </button>
              <button
                style={styles.btnPrimary}
                onClick={() => {
                  const id = feeConfirmId;
                  setFeeConfirmId(null);
                  runApprove(id, true);
                }}
              >
                Confirm &amp; approve
              </button>
            </div>
          </div>
        </div>
      )}

      {showNewLoan && (
        <div data-testid="loan-form-page" style={{ maxWidth: 860 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 18 }}>
            <button style={styles.btnSecondary} onClick={requestCloseForm}>
              ← Back
            </button>
            <h2 style={{ ...styles.modalTitle, margin: 0 }}>
              {editingLoan ? "Edit Loan Application" : "New Loan Application"}
            </h2>
          </div>
          <div style={{ ...styles.modal, maxWidth: "100%", maxHeight: "none", overflow: "visible" }}>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "0 16px",
              }}
            >
              <div style={{ marginBottom: 14, gridColumn: "1/-1" }}>
                <label style={styles.label}>Member *</label>
                <MemberSelect
                  customers={custList}
                  value={loanForm.customerId}
                  onChange={(id) =>
                    setLoanForm((p) => ({ ...p, customerId: id }))
                  }
                  placeholder="Search active member by name, ID or phone…"
                />
              </div>

              <div style={{ marginBottom: 14, gridColumn: "1/-1" }}>
                <label style={styles.label}>Loan Product Type *</label>
                <select
                  style={styles.input}
                  value={loanForm.type}
                  onChange={(e) =>
                    setLoanForm((p) => ({ ...p, type: e.target.value }))
                  }
                >
                  {LOAN_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ marginBottom: 14, gridColumn: "1/-1" }}>
                <label style={styles.label}>Rate Basis *</label>
                <select
                  style={styles.input}
                  value={loanForm.rateBasis || "whole_term"}
                  onChange={(e) =>
                    setLoanForm((p) => ({ ...p, rateBasis: e.target.value }))
                  }
                >
                  {RATE_BASES.map((b) => (
                    <option key={b.value} value={b.value}>
                      {b.label}
                    </option>
                  ))}
                </select>
              </div>

              {[
                {
                  label: "Principal Amount (GHS, whole cedis) *",
                  key: "amount",
                  type: "number",
                  placeholder: "e.g. 5000",
                },
                {
                  label: `Interest Rate (${
                    (loanForm.rateBasis || "whole_term") === "per_week"
                      ? "% per week"
                      : (loanForm.rateBasis || "whole_term") === "per_month"
                      ? "% per month"
                      : (loanForm.rateBasis || "whole_term") === "per_year"
                      ? "% per year"
                      : "% of principal, whole term"
                  }) *`,
                  key: "rate",
                  type: "number",
                  placeholder: `Default: ${settings?.loanInterestRate || 18}%`,
                },
                {
                  label: "Term (periods) *",
                  key: "term",
                  type: "number",
                  placeholder: "e.g. 12 months",
                },
                {
                  label: "Purpose",
                  key: "purpose",
                  placeholder: "e.g. Business capital",
                },
                {
                  label: "Security / Collateral",
                  key: "security",
                  gridCol: "1/-1",
                  placeholder: "e.g. Land title, vehicle log book",
                },
              ].map((f) => (
                <div
                  key={f.key}
                  style={{ marginBottom: 14, gridColumn: f.gridCol }}
                >
                  <label style={styles.label}>{f.label}</label>
                  <input
                    type={f.type || "text"}
                    style={styles.input}
                    placeholder={f.placeholder}
                    value={loanForm[f.key] || ""}
                    onChange={(e) =>
                      setLoanForm((p) => ({ ...p, [f.key]: e.target.value }))
                    }
                  />
                </div>
              ))}

              {/* ── Processing fee (paid separately; posts to income when the
                    admin confirms collection at approval) ── */}
              <div style={{ marginBottom: 14, gridColumn: "1/-1" }}>
                <label style={styles.label}>
                  Processing fee (collected separately at approval)
                </label>
                <div style={{ display: "flex", gap: 8 }}>
                  <select
                    style={{ ...styles.input, flex: "0 0 55%" }}
                    value={loanForm.feeType || "flat"}
                    onChange={(e) =>
                      setLoanForm((p) => ({ ...p, feeType: e.target.value }))
                    }
                  >
                    <option value="flat">Flat amount (GHS)</option>
                    <option value="percent">Percentage of principal (%)</option>
                  </select>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    style={{ ...styles.input, flex: 1 }}
                    placeholder="0 = no fee"
                    value={loanForm.feeValue ?? ""}
                    onChange={(e) =>
                      setLoanForm((p) => ({ ...p, feeValue: e.target.value }))
                    }
                  />
                </div>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    marginTop: 6,
                    color:
                      feeOf({ amount: Number(loanForm.amount) || 0, feeType: loanForm.feeType, feeValue: loanForm.feeValue }) > 0
                        ? "#b45309"
                        : "var(--text-subtle)",
                  }}
                >
                  {(() => {
                    const fee = feeOf({
                      amount: Number(loanForm.amount) || 0,
                      feeType: loanForm.feeType,
                      feeValue: loanForm.feeValue,
                    });
                    return fee > 0
                      ? `Fee at approval: ${fmtCur(fee)} · ${feeLabel({ feeType: loanForm.feeType, feeValue: loanForm.feeValue })} — paid separately, on top of the loan`
                      : "No processing fee on this loan";
                  })()}
                </div>
              </div>
            </div>

            {previewError && (
              <div
                style={{
                  background: "#fee2e2",
                  border: "1px solid #fca5a5",
                  borderRadius: 10,
                  padding: "12px 16px",
                  marginBottom: 16,
                  fontSize: 13,
                  color: "#991b1b",
                  fontWeight: 600,
                }}
              >
                {previewError}
              </div>
            )}
            {previewInstallment && (
              <div
                style={{
                  background: "#fef3c7",
                  border: "1px solid #fcd34d",
                  borderRadius: 10,
                  padding: "12px 16px",
                  marginBottom: 16,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <span style={{ fontSize: 13, color: "#92400e" }}>
                    {loanForm.type?.includes("weekly") ? "Weekly" : "Monthly"}{" "}
                    repayment ({LOAN_TYPES.find((t) => t.value === loanForm.type)?.label})
                    {" · "}
                    {RATE_BASES.find((b) => b.value === (loanForm.rateBasis || "whole_term"))?.label}
                  </span>
                  <span
                    style={{ fontSize: 20, fontWeight: 800, color: "#b45309" }}
                  >
                    {fmtCur(previewInstallment)}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: "#a16207", marginTop: 4 }}>
                  Total repayable:{" "}
                  {fmtCur(previewTotal)} over{" "}
                  {loanForm.term} periods
                  {previewQuote.schedule.length > 1 &&
                    previewQuote.schedule[previewQuote.schedule.length - 1].installment !==
                      previewInstallment && (
                      <> · final installment {fmtCur(previewQuote.schedule[previewQuote.schedule.length - 1].installment)}</>
                    )}
                </div>
              </div>
            )}

            <div style={styles.modalActions}>
              <button
                style={styles.btnSecondary}
                onClick={requestCloseForm}
              >
                Cancel
              </button>
              <button
                style={{ ...styles.btnPrimary, opacity: submitting ? 0.7 : 1 }}
                onClick={handleNewLoan}
                disabled={submitting}
              >
                {submitting
                  ? editingLoan ? "Saving…" : "Submitting…"
                  : editingLoan ? "Save Changes" : "Submit Application"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}