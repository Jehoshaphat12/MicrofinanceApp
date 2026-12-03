import { useState } from "react";
import { useApp } from "../contexts/AppContext.jsx";
import { styles } from "../utils/styles";
import { fmtCur, fmtDate } from "../utils/formatters";
import { LoadingSpinner } from "../App";
import Icon from "../components/common/Icon.jsx";
import { EmptyState } from "../components/common/MobileUI.jsx";
import { useIsMobile } from "../utils/mobile.js";

const INCOME_CATEGORIES = ["Loan Interest", "Loan Repayment", "Application Fees", "Membership Fees", "Savings Deposit", "Share Purchase", "Fines & Penalties", "Other Income"];
const EXPENSE_CATEGORIES = ["Salaries", "Utilities", "Stationery", "Rent", "Maintenance", "Savings Withdrawal", "Share Sale", "Other Expenses"];

export default function Accounting({ showToast }) {
  const { income, expenses, addIncome, addExpense, deleteIncome, deleteExpense, loading } = useApp();
  const [tab, setTab] = useState("income");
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
        {["income", "expenses"].map(t => (
          <button key={t} onClick={() => setTab(t)} style={{ ...styles.tab, ...(tab === t ? styles.tabActive : {}) }}>
            {t.charAt(0).toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>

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
    </div>
  );
}
