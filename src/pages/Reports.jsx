import { useState } from "react";
import { useApp } from "../contexts/AppContext.jsx";
import Icon from "../components/common/Icon.jsx";
import ReportRow from "../components/common/ReportRow";
import { styles } from "../utils/styles";
import { fmtCur, fmt, fmtDate } from "../utils/formatters";
import { LoadingSpinner } from "../App";
import { EmptyState, Avatar } from "../components/common/MobileUI.jsx";
import { useIsMobile } from "../utils/mobile.js";
import RevenueAnalytics from "../components/reports/RevenueAnalytics.jsx";
import PrintPicker from "../components/common/PrintPicker.jsx";
import { printLoansReport, printSavingsReport, printIncomeReport, printRevenueReport, exportCSV } from "../utils/exportExcel";
import { computeAccounts } from "../utils/accounting";

export default function Reports() {
  const { customers, loanCustomers, loans, income, expenses, employees, settings, savingsTransactions, shareTransactions, loading } = useApp();
  const [tab, setTab] = useState("revenue");
  const [filterMonth, setFilterMonth] = useState("");
  const [periodPreset, setPeriodPreset] = useState("all"); // all | this_month | last_3 | last_5 | this_year | last_year | month | range
  const [filterFrom, setFilterFrom] = useState("");
  const [filterTo, setFilterTo] = useState("");
  const [printPicker, setPrintPicker] = useState(null);
  const isMobile = useIsMobile();

  if (loading) return <LoadingSpinner />;

  // Phase 1 statements — derived from real records; the identity
  // Cash + Loans receivable = Member savings + Capital + Retained earnings
  // is checked and shown on the Balance tab.
  const acct = computeAccounts({ income, expenses, savingsTransactions, shareTransactions, loans, settings });

  const customersList = customers || [];
  const loansList = loans || [];
  const incomeList = income || [];
  const expensesList = expenses || [];

  const totalSavings = customersList.reduce((s, c) => s + (c?.savings || 0), 0);
  const rowDay = (r) => String(r?.date || r?.created || "").slice(0, 10);
  // Resolve the selected preset into one [from, to] window everything shares:
  // on-screen tables, all four printouts, and the loans tab lists.
  const nowD = new Date();
  const yNow = nowD.getFullYear(), mNow = nowD.getMonth();
  const isoD = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  let effFrom = "", effTo = "";
  if (periodPreset === "this_month") { effFrom = `${yNow}-${String(mNow + 1).padStart(2, "0")}-01`; effTo = isoD(nowD); }
  else if (periodPreset === "last_3") { effFrom = isoD(new Date(yNow, mNow - 2, 1)); effTo = isoD(nowD); }
  else if (periodPreset === "last_5") { effFrom = isoD(new Date(yNow, mNow - 4, 1)); effTo = isoD(nowD); }
  else if (periodPreset === "this_year") { effFrom = `${yNow}-01-01`; effTo = isoD(nowD); }
  else if (periodPreset === "last_year") { effFrom = `${yNow - 1}-01-01`; effTo = `${yNow - 1}-12-31`; }
  else if (periodPreset === "month" && filterMonth) {
    const [yy, mm] = filterMonth.split("-").map(Number);
    effFrom = `${filterMonth}-01`;
    effTo = `${filterMonth}-${String(new Date(yy, mm, 0).getDate()).padStart(2, "0")}`;
  } else if (periodPreset === "range") { effFrom = filterFrom; effTo = filterTo; }
  const inRange = (d) => (!effFrom || d >= effFrom) && (!effTo || d <= effTo);
  const filteredIncome = incomeList.filter(i => inRange(rowDay(i)));
  const filteredExpenses = expensesList.filter(e => inRange(rowDay(e)));
  const periodMonthArg = periodPreset === "month" && filterMonth ? filterMonth : "";
  const periodRangeArg = effFrom || effTo ? { from: effFrom, to: effTo } : null;
  // Portfolio lists (loans tab + Avg Loan Size KPI) scope to loans DISBURSED
  // inside the window; with no period active they are the full book.
  const tabLoansList = periodRangeArg || periodMonthArg
    ? loansList.filter((l) => { const d = String(l?.disbursed || "").slice(0, 10); return d && inRange(d); })
    : loansList;
  const activeLoans = tabLoansList.filter((l) => l?.status === "active");
  const totalLoanBook = activeLoans.reduce((s, l) => s + (l?.balance || 0), 0);
  const totalIncome = filteredIncome.reduce((s, i) => s + (i?.amount || 0), 0);
  const totalExpenses = filteredExpenses.reduce((s, e) => s + (e?.amount || 0), 0);

  // Group income/expenses by category
  const groupBy = (arr, key) => arr.reduce((g, item) => {
    const k = item?.[key] || "Other";
    g[k] = (g[k] || 0) + (item?.amount || 0);
    return g;
  }, {});
  const incomeByCategory = groupBy(filteredIncome, "category");
  const expenseByCategory = groupBy(filteredExpenses, "category");

  const MONTHS_R = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const fmtDayR = (v) => { const [y, m, d] = String(v).split("-"); return `${Number(d)} ${MONTHS_R[Number(m) - 1] || ""} ${y}`; };
  const rangeLabelR = (from, to) => {
    if (from && to) return `${fmtDayR(from)} – ${fmtDayR(to)}`;
    if (from) return `From ${fmtDayR(from)}`;
    if (to) return `Until ${fmtDayR(to)}`;
    return "All time";
  };
  const reportPeriodLabel =
    periodPreset === "all" ? "All time"
    : periodPreset === "month"
      ? (filterMonth
          ? new Date(filterMonth + "-01T00:00:00").toLocaleDateString("en-GB", { month: "long", year: "numeric" })
          : "All time")
    : rangeLabelR(effFrom, effTo);
  const reportFilterActive = !!(effFrom || effTo);
  const reportPrintMenu = [
    {
      label: "Loans report (company)",
      icon: "loans",
      onClick: () =>
        printLoansReport({
          loans: loansList,
          customers: loanCustomers || [],
          periodLabel: reportPeriodLabel,
          periodMonth: periodMonthArg,
          periodRange: periodRangeArg,
          settings: settings || {},
        }),
    },
    {
      label: "Savings report (company)",
      icon: "savings",
      onClick: () =>
        printSavingsReport({
          customers: customersList,
          transactions: savingsTransactions || [],
          periodLabel: reportPeriodLabel,
          periodMonth: periodMonthArg,
          periodRange: periodRangeArg,
          settings: settings || {},
        }),
    },
    {
      label: "Income report (company)",
      icon: "file-text",
      onClick: () =>
        printIncomeReport({
          income: filteredIncome,
          expenses: filteredExpenses,
          periodLabel: reportPeriodLabel,
          settings: settings || {},
        }),
    },
    {
      label: "Revenue report (company)",
      icon: "arrow-up",
      onClick: () =>
        printRevenueReport({
          income: filteredIncome,
          periodLabel: reportPeriodLabel,
          settings: settings || {},
        }),
    },
  ];

  // ── CSV export: every scope, period-aware where the page is ──
  const csvStamp = new Date().toISOString().slice(0, 10);
  const csvMenu = [
    {
      label: "Income statement",
      icon: "file-text",
      onClick: () =>
        exportCSV(
          [
            ...Object.entries(incomeByCategory).map(([cat, amt]) => ({ Section: "Income", Category: cat, Amount: amt })),
            ...Object.entries(expenseByCategory).map(([cat, amt]) => ({ Section: "Expense", Category: cat, Amount: amt })),
            { Section: "Net", Category: "Net Surplus", Amount: totalIncome - totalExpenses },
          ],
          `kovon-income-statement-${csvStamp}`
        ),
    },
    {
      label: "Full ledger (income + expenses)",
      icon: "file-text",
      onClick: () =>
        exportCSV(
          [
            ...filteredIncome.map((e) => ({ ...e, _t: "Income" })),
            ...filteredExpenses.map((e) => ({ ...e, _t: "Expense" })),
          ]
            .sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")))
            .map((e) => ({
              Date: e.date || "",
              Type: e._t,
              Category: e.category || "Other",
              Description: e.description || "",
              Amount: e.amount ?? "",
            })),
          `kovon-ledger-${csvStamp}`
        ),
    },
    {
      label: "Loans",
      icon: "loans",
      onClick: () =>
        exportCSV(
          loansList.map((l) => ({
            "Loan ID": l.id || "",
            Member: l.customerName || "",
            Principal: l.principal ?? "",
            "Rate (%)": l.rate ?? "",
            Term: l.term ?? "",
            Type: l.type || "",
            Status: l.status || "",
            Disbursed: l.disbursed || l.created || "",
            Balance: l.balance ?? "",
            "Total Repayable": l.totalRepayable ?? "",
          })),
          `kovon-loans-${csvStamp}`
        ),
    },
    {
      label: "Savings transactions",
      icon: "savings",
      onClick: () =>
        exportCSV(
          (savingsTransactions || []).map((t) => ({
            Date: t.date || "",
            "Member ID": t.customerId || "",
            Member: t.customerName || "",
            Type: t.type || "",
            Amount: t.amount ?? "",
            Description: t.description || "",
          })),
          `kovon-savings-${csvStamp}`
        ),
    },
    {
      label: "Members",
      icon: "file-text",
      onClick: () =>
        exportCSV(
          customersList.map((c) => ({
            "Member ID": c.id || "",
            Name: c.name || "",
            Phone: c.phone || "",
            Status: c.status || "",
            "Savings Balance": c.savings ?? "",
          })),
          `kovon-members-${csvStamp}`
        ),
    },
  ];

  const tabs = ["revenue", "balance", "income", "loans", "members", "employees"];

  return (
    <div>
      <PrintPicker
        open={!!printPicker}
        title={printPicker?.title || "Select document to print"}
        items={printPicker?.items || []}
        onClose={() => setPrintPicker(null)}
      />
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 20 }}>
        <div style={styles.tabs}>
          {tabs.map(t => (
            <button key={t} onClick={() => setTab(t)} style={{ ...styles.tab, ...(tab === t ? styles.tabActive : {}) }}>
              {t.charAt(0).toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <select
            value={periodPreset}
            onChange={e => setPeriodPreset(e.target.value)}
            aria-label="Report filter mode"
            style={{ ...styles.input, width: "auto", marginBottom: 0, padding: "8px 12px" }}
          >
            <option value="all">All time</option>
            <option value="this_month">This month</option>
            <option value="last_3">Last 3 months</option>
            <option value="last_5">Last 5 months</option>
            <option value="this_year">This year</option>
            <option value="last_year">Last year</option>
            <option value="month">Custom month…</option>
            <option value="range">Custom range…</option>
          </select>
          {periodPreset === "month" && (
            <input type="month" style={{ ...styles.input, width: "auto", marginBottom: 0, padding: "8px 12px" }}
              value={filterMonth} onChange={e => setFilterMonth(e.target.value)} title="Filter by month" />
          )}
          {periodPreset === "range" && (
            <>
              <input type="date" style={{ ...styles.input, width: "auto", marginBottom: 0, padding: "8px 12px" }}
                value={filterFrom} onChange={e => setFilterFrom(e.target.value)} aria-label="Report from date" />
              <span style={{ alignSelf: "center", color: "var(--text-subtle)", fontWeight: 700 }}>–</span>
              <input type="date" style={{ ...styles.input, width: "auto", marginBottom: 0, padding: "8px 12px" }}
                value={filterTo} onChange={e => setFilterTo(e.target.value)} aria-label="Report to date" />
            </>
          )}
          {reportFilterActive && (
            <span style={{ alignSelf: "center", fontSize: 12, fontWeight: 700, color: "#178361", whiteSpace: "nowrap" }}>
              Period: {reportPeriodLabel}
            </span>
          )}
          <button
            className="btn-export"
            onClick={() => setPrintPicker({ title: "Print reports", items: reportPrintMenu })}
          >
            <Icon name="printer" size={15} /> Print reports
          </button>
          <button
            className="btn-export"
            onClick={() => setPrintPicker({ title: "Export to CSV", items: csvMenu })}
          >
            <Icon name="download" size={15} /> Export CSV
          </button>
        </div>
      </div>

      {/* REVENUE ANALYTICS */}
      {tab === "revenue" && <RevenueAnalytics income={incomeList} />}

      {/* BALANCE SHEET */}
      {tab === "balance" && (
        <div className="two-col-grid" style={{ marginTop:0 }}>
          <div style={styles.card}>
            <h3 style={styles.cardTitle}>Balance Sheet</h3>
            <div style={{
              display: "flex", justifyContent: "space-between", padding: "8px 12px", marginBottom: 10,
              borderRadius: 8, fontSize: 13, fontWeight: 700,
              background: acct.booksBalanced ? "#dcfce7" : "#fee2e2",
              color: acct.booksBalanced ? "#166534" : "#991b1b",
            }}>
              <span>{acct.booksBalanced ? "✓ Books balance" : "⚠ Out of balance"}</span>
              <span>{acct.booksBalanced ? "Assets = Liabilities + Equity" : `${fmtCur(Math.abs(acct.difference))} difference`}</span>
            </div>
            <p style={{ fontWeight: 700, color: "var(--text-secondary)", marginBottom: 8 }}>ASSETS</p>
            <ReportRow label="Cash & bank" value={acct.cash} />
            <ReportRow label="Loans receivable" value={acct.loansReceivable} />
            <div style={{ borderTop: "2px solid var(--border)", marginTop: 8, paddingTop: 8, display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontWeight: 700 }}>Total Assets</span>
              <span style={{ fontWeight: 700, color: "var(--text-secondary)" }}>{fmtCur(acct.totalAssets)}</span>
            </div>
            <p style={{ fontWeight: 700, color: "var(--text-secondary)", margin: "20px 0 8px" }}>LIABILITIES</p>
            <ReportRow label="Members' savings" value={acct.memberSavings} />
            <div style={{ borderTop: "2px solid var(--border)", marginTop: 8, paddingTop: 8, display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontWeight: 700 }}>Total Liabilities</span>
              <span style={{ fontWeight: 700, color: "var(--text-secondary)" }}>{fmtCur(acct.totalLiabilities)}</span>
            </div>
            <p style={{ fontWeight: 700, color: "var(--text-secondary)", margin: "20px 0 8px" }}>EQUITY</p>
            <ReportRow label="Owner's capital" value={acct.capital} />
            <ReportRow label="Retained earnings" value={acct.retainedEarnings} />
            <div style={{ borderTop: "2px solid var(--border)", marginTop: 8, paddingTop: 8, display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontWeight: 700 }}>Total Equity</span>
              <span style={{ fontWeight: 700, color: "var(--text-secondary)" }}>{fmtCur(acct.totalEquity)}</span>
            </div>
            <div style={{ borderTop: "2px solid var(--border)", marginTop: 8, paddingTop: 8, display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontWeight: 700 }}>Total Liabilities + Equity</span>
              <span style={{ fontWeight: 700, color: "var(--text-secondary)" }}>{fmtCur(acct.totalLiabilities + acct.totalEquity)}</span>
            </div>
          </div>

          <div style={styles.card}>
            <h3 style={styles.cardTitle}>Key Metrics</h3>
            {[
              { label: "Active Members", value: fmt(customersList.filter(c => c?.status === "active").length) },
              { label: "Active Loans", value: fmt(activeLoans.length) },
              { label: "Pending Loans", value: fmt(loansList.filter(l => l?.status === "pending").length) },
              { label: "Closed Loans", value: fmt(loansList.filter(l => l?.status === "closed").length) },
              { label: "Avg Loan Size", value: activeLoans.length ? fmtCur(totalLoanBook / activeLoans.length) : "—" },
              { label: "Current Staff", value: fmt((employees || []).filter(e => e?.status === "current").length) },
            ].map((r, i) => (
              <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", borderBottom: i < 6 ? "1px solid var(--border)" : "none" }}>
                <span style={{ fontSize: 14, color: "var(--text-muted)" }}>{r.label}</span>
                <span style={{ fontSize: 14, fontWeight: 700, color: "var(--text-secondary)" }}>{r.value}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* INCOME & EXPENDITURE */}
      {tab === "income" && (
        <div className="two-col-grid" style={{ marginTop:0 }}>
          <div style={styles.card}>
            <h3 style={styles.cardTitle}>Income Statement{reportFilterActive ? ` — ${reportPeriodLabel}` : " (All Time)"}</h3>
            <p style={{ fontWeight: 700, color: "#10b981", marginBottom: 8 }}>INCOME</p>
            {Object.entries(incomeByCategory).map(([cat, amt], i) => <ReportRow key={i} label={cat} value={amt} />)}
            <div style={{ borderTop: "1px solid var(--border)", marginTop: 4, paddingTop: 8, display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontWeight: 700, color: "#10b981" }}>Total Income</span>
              <span style={{ fontWeight: 700, color: "#10b981" }}>{fmtCur(totalIncome)}</span>
            </div>
            <p style={{ fontWeight: 700, color: "#ef4444", margin: "20px 0 8px" }}>EXPENDITURE</p>
            {Object.entries(expenseByCategory).map(([cat, amt], i) => <ReportRow key={i} label={cat} value={amt} />)}
            <div style={{ borderTop: "1px solid var(--border)", marginTop: 4, paddingTop: 8, display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontWeight: 700, color: "#ef4444" }}>Total Expenses</span>
              <span style={{ fontWeight: 700, color: "#ef4444" }}>{fmtCur(totalExpenses)}</span>
            </div>
            <div style={{ borderTop: "2px solid var(--border)", marginTop: 12, paddingTop: 12, display: "flex", justifyContent: "space-between" }}>
              <span style={{ fontWeight: 800, fontSize: 15 }}>Net Surplus / (Deficit)</span>
              <span style={{ fontWeight: 800, fontSize: 15, color: totalIncome >= totalExpenses ? "#10b981" : "#ef4444" }}>
                {fmtCur(totalIncome - totalExpenses)}
              </span>
            </div>
          </div>
          <div style={styles.card}>
            <h3 style={styles.cardTitle}>Recent Transactions</h3>
            {isMobile ? (
              <div className="m-list">
                {[...filteredIncome.map(i => ({ ...i, _type: "income" })), ...filteredExpenses.map(e => ({ ...e, _type: "expense" }))]
                  .sort((a, b) => new Date(b.date) - new Date(a.date))
                  .slice(0, 20)
                  .map(tx => (
                    <div key={tx.id + tx._type} className="m-item" style={{ cursor: "default" }}>
                      <div className="m-item-main">
                        <div className="m-item-name">{tx.category}</div>
                        <div className="m-item-meta">{fmtDate(tx.date)} · {tx._type === "income" ? "Income" : "Expense"}</div>
                      </div>
                      <span style={{ fontWeight: 800, color: tx._type === "income" ? "#10b981" : "#ef4444", flex: "none", fontVariantNumeric: "tabular-nums" }}>
                        {tx._type === "income" ? "+" : "-"}{fmtCur(tx.amount)}
                      </span>
                    </div>
                  ))}
              </div>
            ) : (
            <div className="table-wrap"><table style={styles.table}>
              <thead><tr>{["Date", "Category", "Amount"].map(h => <th key={h} style={styles.th}>{h}</th>)}</tr></thead>
              <tbody>
                {[...filteredIncome.map(i => ({ ...i, _type: "income" })), ...filteredExpenses.map(e => ({ ...e, _type: "expense" }))]
                  .sort((a, b) => new Date(b.date) - new Date(a.date))
                  .slice(0, 20)
                  .map(tx => (
                    <tr key={tx.id + tx._type} style={styles.tr}>
                      <td style={styles.td}>{fmtDate(tx.date)}</td>
                      <td style={styles.td}>{tx.category}</td>
                      <td style={styles.td}>
                        <span style={{ color: tx._type === "income" ? "#10b981" : "#ef4444", fontWeight: 700 }}>
                          {tx._type === "income" ? "+" : "-"}{fmtCur(tx.amount)}
                        </span>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table></div>
            )}
          </div>
        </div>
      )}

      {/* LOANS */}
      {tab === "loans" && (
        <div className="two-col-grid" style={{ marginTop:0 }}>
          <div style={styles.card}>
            <h3 style={styles.cardTitle}>Active Loans Portfolio</h3>
            {isMobile ? (
              <div className="m-list">
                {activeLoans.length === 0 ? (
                  <EmptyState>No active loans</EmptyState>
                ) : (
                  <>
                    {activeLoans.map(l => (
                      <div key={l.id} className="m-item" style={{ cursor: "default" }}>
                        <Avatar name={l.customer} id={l.customerId} size={36} />
                        <div className="m-item-main">
                          <div className="m-item-name">{l.customer}</div>
                          <div className="m-item-meta">{l.loanId} · {l.rate}% · Principal {fmtCur(l.amount)}</div>
                        </div>
                        <div style={{ textAlign: "right", flex: "none" }}>
                          <div style={{ fontWeight: 800, color: "#178361", fontVariantNumeric: "tabular-nums" }}>{fmtCur(l.balance)}</div>
                          <div className="m-item-meta" style={{ marginTop: 0 }}>outstanding</div>
                        </div>
                      </div>
                    ))}
                    <div className="m-item" style={{ cursor: "default", background: "var(--bg-app)" }}>
                      <div className="m-item-main">
                        <div className="m-item-name">Total Outstanding</div>
                      </div>
                      <span style={{ fontWeight: 800, color: "#178361", fontVariantNumeric: "tabular-nums" }}>{fmtCur(totalLoanBook)}</span>
                    </div>
                  </>
                )}
              </div>
            ) : (
            <div className="table-wrap"><table style={styles.table}>
              <thead><tr>{["Loan ID", "Member", "Principal", "Outstanding", "Rate"].map(h => <th key={h} style={styles.th}>{h}</th>)}</tr></thead>
              <tbody>
                {activeLoans.length === 0 ? (
                  <tr><td colSpan={5} style={{ ...styles.td, textAlign: "center", color: "var(--text-subtle)" }}>No active loans</td></tr>
                ) : activeLoans.map(l => (
                  <tr key={l.id} style={styles.tr}>
                    <td style={styles.td}>{l.loanId}</td>
                    <td style={styles.td}>{l.customer}</td>
                    <td style={styles.td}>{fmtCur(l.amount)}</td>
                    <td style={styles.td}><span style={{ color: "#178361", fontWeight: 700 }}>{fmtCur(l.balance)}</span></td>
                    <td style={styles.td}>{l.rate}%</td>
                  </tr>
                ))}
                <tr>
                  <td colSpan={3} style={{ ...styles.td, fontWeight: 700 }}>Total Outstanding</td>
                  <td style={{ ...styles.td, color: "#178361", fontWeight: 800 }}>{fmtCur(totalLoanBook)}</td>
                  <td style={styles.td}></td>
                </tr>
              </tbody>
            </table></div>
            )}
          </div>
          <div style={styles.card}>
            <h3 style={styles.cardTitle}>Loan Status Summary</h3>
            {["active", "pending", "closed", "rejected"].map(status => {
              const count = tabLoansList.filter(l => l?.status === status).length;
              const total = tabLoansList.filter(l => l?.status === status).reduce((s, l) => s + (l?.amount || 0), 0);
              const colors = { active: "#178361", pending: "#178361", closed: "#10b981", rejected: "#ef4444" };
              return (
                <div key={status} style={{ display: "flex", justifyContent: "space-between", padding: "12px 0", borderBottom: "1px solid var(--border-light)" }}>
                  <span style={{ fontSize: 14, color: "var(--text-muted)", textTransform: "capitalize" }}>{status}</span>
                  <span style={{ fontSize: 14, fontWeight: 700, color: colors[status] }}>{count} loans ({fmtCur(total)})</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* MEMBERS */}
      {tab === "members" && (
        <div className="two-col-grid" style={{ marginTop:0 }}>
          <div style={styles.card}>
            <h3 style={styles.cardTitle}>Member Savings</h3>
            {isMobile ? (
              <div className="m-list">
                {customersList.filter(c => c?.status === "active").map(c => (
                  <div key={c.id} className="m-item" style={{ cursor: "default" }}>
                    <Avatar name={c.name} id={c.id} photoUrl={undefined} size={36} />
                    <div className="m-item-main">
                      <div className="m-item-name">{c.name}</div>
                      <div className="m-item-meta">{c.memberId}</div>
                    </div>
                    <div style={{ textAlign: "right", flex: "none" }}>
                      <div style={{ fontWeight: 800, color: "#10b981", fontVariantNumeric: "tabular-nums" }}>{fmtCur(c.savings || 0)}</div>
                    </div>
                  </div>
                ))}
                <div className="m-item" style={{ cursor: "default", background: "var(--bg-app)" }}>
                  <div className="m-item-main"><div className="m-item-name">Totals</div></div>
                  <div style={{ textAlign: "right", flex: "none" }}>
                    <div style={{ fontWeight: 800, color: "#10b981", fontVariantNumeric: "tabular-nums" }}>{fmtCur(totalSavings)}</div>
                  </div>
                </div>
              </div>
            ) : (
            <div className="table-wrap"><table style={styles.table}>
              <thead><tr>{["Member", "Savings"].map(h => <th key={h} style={styles.th}>{h}</th>)}</tr></thead>
              <tbody>
                {customersList.filter(c => c?.status === "active").map(c => (
                  <tr key={c.id} style={styles.tr}>
                    <td style={styles.td}><span style={{ fontWeight: 600 }}>{c.name}</span></td>
                    <td style={styles.td}><span style={{ color: "#10b981", fontWeight: 600 }}>{fmtCur(c.savings || 0)}</span></td>
                  </tr>
                ))}
                <tr>
                  <td style={{ ...styles.td, fontWeight: 700 }}>Totals</td>
                  <td style={{ ...styles.td, color: "#10b981", fontWeight: 800 }}>{fmtCur(totalSavings)}</td>
                </tr>
              </tbody>
            </table></div>
            )}
          </div>
          <div style={styles.card}>
            <h3 style={styles.cardTitle}>Membership Summary</h3>
            {[
              { label: "Active Members", value: fmt(customersList.filter(c => c?.status === "active").length), color: "#10b981" },
              { label: "Inactive Members", value: fmt(customersList.filter(c => c?.status === "inactive").length), color: "var(--text-muted)" },
              { label: "Total Registered", value: fmt(customersList.length), color: "var(--text-secondary)" },
              { label: "Total Savings Pool", value: fmtCur(totalSavings), color: "#10b981" },
            ].map((r, i) => (
              <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "12px 0", borderBottom: i < 3 ? "1px solid var(--border)" : "none" }}>
                <span style={{ fontSize: 14, color: "var(--text-muted)" }}>{r.label}</span>
                <span style={{ fontSize: 14, fontWeight: 700, color: r.color }}>{r.value}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* EMPLOYEES */}
      {tab === "employees" && (
        <div style={styles.card}>
          <h3 style={styles.cardTitle}>Employee Register</h3>
          {isMobile ? (
            <div className="m-list">
              {(employees || []).length === 0 ? (
                <EmptyState>No employees</EmptyState>
              ) : (employees || []).map(e => (
                <div key={e.id} className="m-item" style={{ cursor: "default" }}>
                  <Avatar name={e.name} id={e.id} size={36} />
                  <div className="m-item-main">
                    <div className="m-item-name">{e.name}</div>
                    <div className="m-item-meta">{e.empId} · {e.role} · {e.dept}</div>
                  </div>
                  <span className={`m-badge-status ${e.status === "current" ? "current" : "past"}`}>
                    {e.status === "current" ? "Active" : "Past"}
                  </span>
                </div>
              ))}
            </div>
          ) : (
          <div className="table-wrap"><table style={styles.table}>
            <thead><tr>{["Emp ID", "Name", "Role", "Department", "Joined", "Status"].map(h => <th key={h} style={styles.th}>{h}</th>)}</tr></thead>
            <tbody>
              {(employees || []).length === 0 ? (
                <tr><td colSpan={6} style={{ ...styles.td, textAlign: "center", color: "var(--text-subtle)" }}>No employees</td></tr>
              ) : (employees || []).map(e => (
                <tr key={e.id} style={styles.tr}>
                  <td style={styles.td}><span style={styles.badge}>{e.empId}</span></td>
                  <td style={styles.td}><span style={{ fontWeight: 600 }}>{e.name}</span></td>
                  <td style={styles.td}>{e.role}</td>
                  <td style={styles.td}>{e.dept}</td>
                  <td style={styles.td}>{e.joined}</td>
                  <td style={styles.td}>
                    <span style={{ background: e.status === "current" ? "#d1fae5" : "#f3f4f6", color: e.status === "current" ? "#065f46" : "#6b7280", padding: "3px 10px", borderRadius: 20, fontSize: 12, fontWeight: 600 }}>
                      {e.status === "current" ? "Active" : "Past"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
          )}
        </div>
      )}
    </div>
  );
}
