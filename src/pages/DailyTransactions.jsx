import { useMemo, useState } from "react";
import { useApp } from "../contexts/AppContext";
import { styles } from "../utils/styles";
import Icon from "../components/common/Icon";
import { printReceipt, printSavingsReceipt } from "../utils/exportExcel";
import { fmtCur, fmtDate } from "../utils/formatters";
import { buildRepaymentReceipt } from "../utils/receipts";

const todayStr = () => new Date().toISOString().split("T")[0];

const hhmm = (created) => {
  if (!created) return "—";
  const d = new Date(created);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
};

const KIND_STYLE = {
  deposit:     { bg: "#10b98122", fg: "#10b981" },
  withdrawal:  { bg: "#ef444422", fg: "#ef4444" },
  repayment:   { bg: "#2d76ff22", fg: "#2d76ff" },
};

/**
 * Daily Transactions — one page, one day at a time, with a toggle between
 * two SEPARATE lists: Savings (deposits & withdrawals) ↔ Loans (repayments).
 * Tellers see only their own transactions; admin/manager see everyone's.
 * Every row carries a Print button (reprint any receipt any time).
 */
export default function DailyTransactions() {
  const { settings, savingsTransactions, loanPayments, currentUser, userRole } = useApp();
  const isTeller = userRole === "teller";
  const tellerId = currentUser?.id;

  const [day, setDay] = useState(todayStr());
  const [tab, setTab] = useState("savings");

  const savingsRows = useMemo(
    () =>
      (savingsTransactions || [])
        .filter(
          (t) =>
            t.date === day &&
            (t.type === "deposit" || t.type === "withdrawal") &&
            (!isTeller || (t.performedBy || "") === tellerId)
        )
        .sort((a, b) => String(b.created || "").localeCompare(String(a.created || ""))),
    [savingsTransactions, day, isTeller, tellerId]
  );

  const loanRows = useMemo(
    () =>
      (loanPayments || [])
        .filter(
          (x) =>
            String(x.date || "") === day &&
            (!isTeller || (x.tellerId || "") === tellerId)
        )
        .sort((a, b) => String(b.created || "").localeCompare(String(a.created || ""))),
    [loanPayments, day, isTeller, tellerId]
  );

  const rows = tab === "savings" ? savingsRows : loanRows;
  const total = rows.reduce((n, r) => n + Number(r.amount || 0), 0);

  const inputStyle = {
    padding: "9px 12px",
    border: "1px solid var(--border)",
    borderRadius: 8,
    fontSize: 14,
    background: "var(--bg-card)",
    color: "var(--text-primary)",
  };

  const tabBtn = (id, label) => (
    <button
      className={`tab-btn ${tab === id ? "active" : ""}`}
      data-testid={`daily-tab-${id}`}
      onClick={() => setTab(id)}
    >
      {label}
    </button>
  );

  return (
    <div data-testid="daily-transactions">
      {/* ── Controls: day picker + savings/loans toggle ── */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          flexWrap: "wrap",
          marginBottom: 16,
        }}
      >
        <div className="tabs-container">
          {tabBtn("savings", "Savings")}
          {tabBtn("loans", "Loans")}
        </div>
        <input
          type="date"
          data-testid="daily-date"
          value={day}
          onChange={(e) => setDay(e.target.value || todayStr())}
          style={inputStyle}
        />
        <button
          className="btn-export"
          onClick={() => setDay(todayStr())}
          style={{ padding: "8px 12px" }}
        >
          Today
        </button>
        <span style={{ fontSize: 13, color: "var(--text-secondary)", marginLeft: "auto" }}>
          {rows.length} transaction{rows.length === 1 ? "" : "s"} · {fmtCur(total)} total
          {isTeller ? " · yours" : ""}
        </span>
      </div>

      {/* ── The list (never mixes the two sides) ── */}
      <div style={styles.card}>
        <h3 style={styles.cardTitle}>
          {tab === "savings" ? "Savings — Deposits & Withdrawals" : "Loans — Repayments"} ·{" "}
          {day}
        </h3>
        <div style={{ overflowX: "auto" }}>
          <table style={styles.table} data-testid="daily-tx-table">
            <thead>
              <tr>
                <th style={styles.th}>Time</th>
                <th style={styles.th}>Type</th>
                <th style={styles.th}>Member</th>
                <th style={styles.th}>Amount</th>
                <th style={styles.th}>Balance After</th>
                <th style={styles.th}>Receipt</th>
                <th style={styles.th}>Print</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    style={{
                      ...styles.td,
                      textAlign: "center",
                      color: "var(--text-subtle)",
                      padding: 28,
                    }}
                  >
                    {tab === "savings"
                      ? "No savings transactions for this day"
                      : "No loan repayments for this day"}
                  </td>
                </tr>
              ) : (
                rows.map((r) => {
                  const kind = tab === "savings" ? r.type : "repayment";
                  const st = KIND_STYLE[kind] || KIND_STYLE.repayment;
                  const member =
                    tab === "savings"
                      ? `${r.customerName || ""}${r.memberId ? ` (${r.memberId})` : ""}`
                      : r.customer || "—";
                  return (
                    <tr key={`${kind}-${r.id}`}>
                      <td style={styles.td}>{hhmm(r.created)}</td>
                      <td style={styles.td}>
                        <span
                          style={{
                            ...styles.badge,
                            background: st.bg,
                            color: st.fg,
                            textTransform: "capitalize",
                          }}
                        >
                          {kind}
                        </span>
                      </td>
                      <td style={{ ...styles.td, fontWeight: 600, color: "var(--text-primary)" }}>
                        {member}
                      </td>
                      <td style={{ ...styles.td, fontWeight: 700 }}>{fmtCur(r.amount)}</td>
                      <td style={styles.td}>{fmtCur(r.balanceAfter)}</td>
                      <td style={styles.td}>
                        {tab === "savings" ? "—" : r.receiptNo || "—"}
                      </td>
                      <td style={styles.td}>
                        <button
                          className="btn-export"
                          style={{ padding: "6px 10px", fontSize: 12 }}
                          onClick={() =>
                            tab === "savings"
                              ? printSavingsReceipt({
                                  institutionName: settings?.savingsPrintName || settings?.institutionName || "Microfinance",
                                  institutionAddress: settings?.address || "",
                                  institutionPhone: settings?.phone || "",
                                  logo: settings?.savingsPrintLogo || "",
                                  isDeposit: r.type !== "withdrawal",
                                  member: { name: r.customerName || "", memberId: r.memberId || "" },
                                  amount: Number(r.amount || 0),
                                  newBalance: Number(r.balanceAfter || 0),
                                  description: r.description || "",
                                  date: fmtDate(r.date || r.created),
                                })
                              : printReceipt(buildRepaymentReceipt(r, settings))
                          }
                        >
                          <Icon name="printer" size={13} /> Print
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
