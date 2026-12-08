import { useState } from "react";
import { useApp } from "../contexts/AppContext.jsx";
import { styles } from "../utils/styles";
import { fmtCur, fmtDate } from "../utils/formatters";
import { LoadingSpinner } from "../App";
import Icon from "../components/common/Icon.jsx";
import { EmptyState } from "../components/common/MobileUI.jsx";
import { useIsMobile } from "../utils/mobile.js";
import { computeAccounts } from "../utils/accounting";
import ReportRow from "../components/common/ReportRow";

const INCOME_CATEGORIES = ["Loan Interest", "Loan Repayment", "Application Fees", "Membership Fees", "Savings Deposit", "Fines & Penalties", "Other Income"];
const EXPENSE_CATEGORIES = ["Salaries", "Utilities", "Stationery", "Rent", "Maintenance", "Savings Withdrawal", "Other Expenses"];

export default function Accounting({ showToast }) {
  const { income, expenses, addIncome, addExpense, deleteIncome, deleteExpense, savingsTransactions, shareTransactions, loans, settings, loading } = useApp();
  const [tab, setTab] = useState("accounts");
  const [form, setForm] = useState({ date: "", category: "", description: "", amount: "" });
  const [submitting, setSubmitting] = useState(false);
  const [filterMonth, setFilterMonth] = useState("");
  const [search, setSearch] = useState("");
  const isMobile = useIsMobile();

  if (loading) return <LoadingSpinner />;

  const handleAdd = async () => {
    if (!form.date || !form.category || !form.amount) return showToast("Please fill all required fields", "error");
    setSubmitting(true);
    const entryData = { date: form.date, category: form.category, description: form.description || "", amount: parseFloat(form.amount) };
    const result = tab === "income" ? await addIncome(entryData) : await addExpense(entryData);
    setSubmitting(false);
    if (result.success) {
      setForm({ date: "", category: "", description: "", amount: "" });
      showToast(`${tab === "income" ? "Income" : "Expense"} entry added!`);
    } else {
      showToast(result.error || "Failed to add entry", "error");
    }
  };

  const handleDelete = async (id) => {
    const result = tab === "income" ? await deleteIncome(id) : await deleteExpense(id);
    if (result.success) showToast("Entry deleted");
    else showToast(result.error || "Delete failed", "error");
  };

  let entries = tab === "income" ? (income || []) : (expenses || []);
  if (filterMonth) entries = entries.filter(e => e?.date?.startsWith(filterMonth));
  if (search) entries = entries.filter(e => e?.category?.toLowerCase().includes(search.toLowerCase()) || e?.description?.toLowerCase().includes(search.toLowerCase()));
  const total = entries.reduce((s, e) => s + (e?.amount || 0), 0);

  const totalIncome = (income || []).reduce((s, e) => s + (e?.amount || 0), 0);
  const totalExpenses = (expenses || []).reduce((s, e) => s + (e?.amount || 0), 0);

  // Phase 1 balances — derived from real records (see utils/accounting.js);
  // Cash + Loans receivable = Members' savings + Capital + Retained earnings.
  const acct = computeAccounts({ income, expenses, savingsTransactions, shareTransactions, loans, settings });

  return (
    <div>
      <div className="stats-grid" style={{ marginBottom: 24 }}>
        {[
          { label: "Total Income", value: fmtCur(totalIncome), color: "#10b981" },
          { label: "Total Expenses", value: fmtCur(totalExpenses), color: "#ef4444" },
          { label: "Net Surplus", value: fmtCur(totalIncome - totalExpenses), color: totalIncome >= totalExpenses ? "#10b981" : "#ef4444" },
        ].map((s, i) => (
          <div key={i} style={styles.statCard}>
            <p style={styles.statLabel}>{s.label}</p>
            <p style={{ ...styles.statValue, color: s.color }}>{s.value}</p>
          </div>
        ))}
      </div>

      <div style={styles.tabs}>
        {["accounts", "income", "expenses"].map(t => (
          <button key={t} onClick={() => setTab(t)} style={{ ...styles.tab, ...(tab === t ? styles.tabActive : {}) }}>
            {t.charAt(0).toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>

      {tab === "accounts" && (
        <div className="two-col-grid" style={{ marginTop:8 }}>
          <div style={styles.card}>
            <h3 style={styles.cardTitle}>Company Accounts</h3>
            <div style={{
              display: "flex", justifyContent: "space-between", padding: "8px 12px", marginBottom: 12,
              borderRadius: 8, fontSize: 13, fontWeight: 700,
              background: acct.booksBalanced ? "#dcfce7" : "#fee2e2",
              color: acct.booksBalanced ? "#166534" : "#991b1b",
            }}>
              <span>{acct.booksBalanced ? "✓ Books balance" : "⚠ Out of balance"}</span>
              <span>{acct.booksBalanced ? "Assets = Liabilities + Equity" : `${fmtCur(Math.abs(acct.difference))} difference`}</span>
            </div>
            <p style={{ fontWeight: 700, color: "var(--text-secondary)", marginBottom: 4 }}>ASSETS</p>
            <ReportRow label="Cash & bank" value={acct.cash} />
            <ReportRow label="Loans receivable" value={acct.loansReceivable} />
            <div style={{ borderTop: "2px solid var(--border)", marginTop: 6, paddingTop: 8, display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontWeight: 700 }}>Total Assets</span>
              <span style={{ fontWeight: 700, color: "var(--text-secondary)" }}>{fmtCur(acct.totalAssets)}</span>
            </div>
            <p style={{ fontWeight: 700, color: "var(--text-secondary)", margin: "16px 0 4px" }}>LIABILITIES</p>
            <ReportRow label="Members' savings" value={acct.memberSavings} />
            <div style={{ borderTop: "2px solid var(--border)", marginTop: 6, paddingTop: 8, display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontWeight: 700 }}>Total Liabilities</span>
              <span style={{ fontWeight: 700, color: "var(--text-secondary)" }}>{fmtCur(acct.totalLiabilities)}</span>
            </div>
            <p style={{ fontWeight: 700, color: "var(--text-secondary)", margin: "16px 0 4px" }}>EQUITY</p>
            <ReportRow label="Owner's capital" value={acct.capital} />
            <ReportRow label="Retained earnings" value={acct.retainedEarnings} />
            <div style={{ borderTop: "2px solid var(--border)", marginTop: 6, paddingTop: 8, display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontWeight: 700 }}>Total Equity</span>
              <span style={{ fontWeight: 700, color: "var(--text-secondary)" }}>{fmtCur(acct.totalEquity)}</span>
            </div>
            <div style={{ borderTop: "2px solid var(--border)", marginTop: 6, paddingTop: 8, display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontWeight: 700 }}>Total Liabilities + Equity</span>
              <span style={{ fontWeight: 700, color: "var(--text-secondary)" }}>{fmtCur(acct.totalLiabilities + acct.totalEquity)}</span>
            </div>
          </div>

          <div style={styles.card}>
            <h3 style={styles.cardTitle}>Income & Expenses — all time</h3>
            <p style={{ fontWeight: 700, color: "#10b981", marginBottom: 4 }}>INCOME</p>
            {Object.entries(acct.incomeByCategory).map(([cat, amt], i) => <ReportRow key={`inc-${i}`} label={cat} value={amt} />)}
            <div style={{ borderTop: "1px solid var(--border)", marginTop: 4, paddingTop: 8, display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontWeight: 700, color: "#10b981" }}>Total Income</span>
              <span style={{ fontWeight: 700, color: "#10b981" }}>{fmtCur(acct.totalIncome)}</span>
            </div>
            <p style={{ fontWeight: 700, color: "#ef4444", margin: "16px 0 4px" }}>EXPENSES</p>
            {Object.entries(acct.expensesByCategory).map(([cat, amt], i) => <ReportRow key={`exp-${i}`} label={cat} value={amt} />)}
            <div style={{ borderTop: "1px solid var(--border)", marginTop: 4, paddingTop: 8, display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontWeight: 700, color: "#ef4444" }}>Total Expenses</span>
              <span style={{ fontWeight: 700, color: "#ef4444" }}>{fmtCur(acct.totalExpenses)}</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", paddingTop: 10 }}>
              <span style={{ fontWeight: 700 }}>Retained Earnings (Income − Expenses)</span>
              <span style={{ fontWeight: 700, color: acct.retainedEarnings >= 0 ? "#10b981" : "#ef4444" }}>{fmtCur(acct.retainedEarnings)}</span>
            </div>
          </div>
        </div>
      )}

      {tab !== "accounts" && (
      <div className="two-col-grid" style={{ marginTop:8 }}>
        <div style={styles.card}>
          <h3 style={styles.cardTitle}>Add {tab === "income" ? "Income" : "Expense"}</h3>
          <label style={styles.label}>Date *</label>
          <input type="date" style={styles.input} value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} />
          <label style={styles.label}>Category *</label>
          <select style={styles.input} value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}>
            <option value="">Select category...</option>
            {(tab === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <label style={styles.label}>Description</label>
          <input style={styles.input} placeholder="Optional description" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
          <label style={styles.label}>Amount (GHS) *</label>
          <input type="number" style={styles.input} placeholder="0.00" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} />
          <button style={{ ...styles.btnPrimary, width: "100%", marginTop: 8, opacity: submitting ? 0.7 : 1 }} onClick={handleAdd} disabled={submitting}>
            {submitting ? "Adding..." : "Add Entry"}
          </button>
        </div>

        <div style={styles.card}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, gap: 12, flexWrap: "wrap" }}>
            <h3 style={{ ...styles.cardTitle, margin: 0 }}>{tab === "income" ? "Income" : "Expenses"} Ledger</h3>
            <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
              <input type="month" style={{ ...styles.input, width: "auto", marginBottom: 0, padding: "7px 10px" }}
                value={filterMonth} onChange={e => setFilterMonth(e.target.value)} title="Filter by month" />
              <div style={{ ...styles.searchBox, minWidth: 180, padding: "7px 12px" }}>
                <Icon name="search" size={14} />
                <input style={styles.searchInput} placeholder="Search..." value={search} onChange={e => setSearch(e.target.value)} />
              </div>
              <span style={{ fontWeight: 700, color: tab === "income" ? "#10b981" : "#ef4444", fontSize: 15, whiteSpace: "nowrap" }}>
                {fmtCur(total)}
              </span>
            </div>
          </div>
          {isMobile ? (
            <div className="m-list">
              {entries.length === 0 ? (
                <EmptyState>No entries found</EmptyState>
              ) : entries.map(e => (
                <div key={e.id} className="m-item" style={{ cursor: "default" }}>
                  <div className="m-item-main">
                    <div style={{ display: "flex", gap: 8, alignItems: "center", minWidth: 0 }}>
                      <span
                        style={{
                          background: (tab === "income" ? "#059669" : "#ef4444") + "20",
                          color: tab === "income" ? "#059669" : "#ef4444",
                          fontWeight: 700,
                          fontSize: 11,
                          padding: "2px 8px",
                          borderRadius: 6,
                          whiteSpace: "nowrap",
                        }}
                      >
                        {e.category}
                      </span>
                      <span className="m-item-meta" style={{ marginTop: 0 }}>{fmtDate(e.date)}</span>
                    </div>
                    <div className="m-item-meta">{e.description || "No description"}</div>
                  </div>
                  <span style={{ fontWeight: 800, color: tab === "income" ? "#10b981" : "#ef4444", flex: "none", fontVariantNumeric: "tabular-nums" }}>
                    {fmtCur(e.amount)}
                  </span>
                  <button
                    className="m-mini danger"
                    style={{ flex: "none" }}
                    onClick={() => handleDelete(e.id)}
                    title="Delete"
                  >
                    <Icon name="x" size={12} />
                  </button>
                </div>
              ))}
            </div>
          ) : (
          <div className="table-wrap"><table style={styles.table}>
            <thead><tr>{["Date", "Category", "Description", "Amount", ""].map(h => <th key={h} style={styles.th}>{h}</th>)}</tr></thead>
            <tbody>
              {entries.length === 0 ? (
                <tr><td colSpan={5} style={{ ...styles.td, textAlign: "center", color: "var(--text-subtle)", padding: 32 }}>No entries found</td></tr>
              ) : entries.map(e => (
                <tr key={e.id} style={styles.tr}>
                  <td style={styles.td}>{fmtDate(e.date)}</td>
                  <td style={styles.td}>{e.category}</td>
                  <td style={styles.td}><span style={{ color: "var(--text-muted)" }}>{e.description || "—"}</span></td>
                  <td style={styles.td}><span style={{ color: tab === "income" ? "#10b981" : "#ef4444", fontWeight: 700 }}>{fmtCur(e.amount)}</span></td>
                  <td style={styles.td}>
                    <button style={{ ...styles.btnSm, ...styles.btnDanger, padding: "3px 8px" }} onClick={() => handleDelete(e.id)} title="Delete">
                      <Icon name="x" size={12} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
          )}
        </div>
      </div>
      )}
    </div>
  );
}
