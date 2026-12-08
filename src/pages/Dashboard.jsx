import { useState, useEffect } from "react";
import Icon from "../components/common/Icon";
import StatusBadge from "../components/common/StatusBadge";
import { styles } from "../utils/styles";
import { useResponsive } from "../hooks/useResponsive";
import { fmtCur } from "../utils/formatters";
import { LoadingSpinner } from "../App";
import { useApp } from "../contexts/AppContext";

// ── Date helpers ───────────────────────────────────────────────────────────────
const dayKey = (d) => d.toISOString().slice(0, 10);
const monthKey = (d) => d.toISOString().slice(0, 7);
const recDay = (r) => String(r?.date || r?.created || "").slice(0, 10);

const sumWhere = (list, test) =>
  list.reduce((s, r) => (test(r) ? s + Number(r?.amount || 0) : s), 0);

const pctChange = (cur, prev) => (prev > 0 ? ((cur - prev) / prev) * 100 : null);

// ── Comparison strip at the bottom of a stat card ─────────────────────────────
function Compare({ label, cur, prev }) {
  const pct = pctChange(cur, prev);
  const up = cur >= prev;
  let badge;
  
  if (pct === null) {
    badge = cur > 0 ? (
      <span style={{ color: "#10b981", fontWeight: 700 }}>▲ new</span>
    ) : (
      <span style={{ color: "var(--text-subtle)" }}>—</span>
    );
  } else {
    badge = (
      <span style={{ color: up ? "#10b981" : "#ef4444", fontWeight: 700 }}>
        {up ? "▲" : "▼"} {Math.abs(pct).toFixed(1)}%
      </span>
    );
  }
  
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 8,
        marginTop: 14,
        paddingTop: 12,
        borderTop: "1px dashed var(--border)",
        fontSize: 12,
      }}
    >
      <span style={{ color: "var(--text-subtle)" }}>
        {label}: <strong style={{ color: "var(--text-muted)" }}>{fmtCur(prev)}</strong>
      </span>
      {badge}
    </div>
  );
}

export default function Dashboard({ setPage }) {
  const { customers, loans, income, expenses, savingsTransactions, loading } = useApp();
  const { breakpoint, isMobile } = useResponsive();

  // Re-evaluate "today" / "this month" every minute
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60 * 1000);
    return () => clearInterval(t);
  }, []);

  if (loading) return <LoadingSpinner />;

  const customersList = customers || [];
  const loansList     = loans      || [];
  // Same non-revenue exclusions as Reports & Accounting: these categories are
  // duplicate records of flows already counted elsewhere (repayment cash,
  // savings deposits) — including them would double-count income.
  const incomeList    = (income || []).filter(
    (i) => i?.category !== "Loan Repayment" && i?.category !== "Savings Deposit"
  );
  const expensesList  = expenses   || [];
  const savingsTxList = savingsTransactions || [];

  const totalSavings  = customersList.reduce((s, c) => s + (c.savings  || 0), 0);
  const activeLoans   = loansList.filter(l => l?.status === "active");
  const totalLoanBook = activeLoans.reduce((s, l) => s + (l?.balance   || 0), 0);
  const pendingLoans  = loansList.filter(l => l?.status === "pending").length;
  const totalIncome   = incomeList.reduce((s, i)   => s + (i?.amount   || 0), 0);
  const totalExpenses = expensesList.reduce((s, e) => s + (e?.amount   || 0), 0);

  // ── Deposits: today vs yesterday ─────────────────────────────────────────────
  const todayKey     = dayKey(now);
  const yesterdayKey = dayKey(new Date(now.getTime() - 24 * 60 * 60 * 1000));
  const deposits     = savingsTxList.filter(t => t?.type === "deposit");
  
  const depositsToday     = sumWhere(deposits, t => recDay(t) === todayKey);
  const depositsYesterday = sumWhere(deposits, t => recDay(t) === yesterdayKey);
  const depositCountToday = deposits.filter(t => recDay(t) === todayKey).length;

  // ── Income: this month vs last month ─────────────────────────────────────────
  const thisMonth = monthKey(now);
  const lastMonth = monthKey(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)));
  
  const incomeThisMonth = sumWhere(incomeList, i => recDay(i).slice(0, 7) === thisMonth);
  const incomeLastMonth = sumWhere(incomeList, i => recDay(i).slice(0, 7) === lastMonth);
  const expensesThisMonth = sumWhere(expensesList, e => recDay(e).slice(0, 7) === thisMonth);
  const expensesLastMonth = sumWhere(expensesList, e => recDay(e).slice(0, 7) === lastMonth);
  const monthName = now.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

  const stats = [
    { label: "Total Members", page: "customers", value: customersList.filter(c => c?.status === "active").length, sub: `${customersList.length} registered`, color: "#178361", icon: "customers" },
    { label: "Loan Portfolio", page: "loans", value: fmtCur(totalLoanBook), sub: `${activeLoans.length} active loans`, color: "#178361", icon: "loans" },
    { label: "Total Savings", page: "savings", value: fmtCur(totalSavings), sub: "All members", color: "#10b981", icon: "savings" },
    {
      label: "Deposits Today", page: "savings", value: fmtCur(depositsToday),
      sub: `${depositCountToday} deposit${depositCountToday === 1 ? "" : "s"} today`,
      color: "#14b8a6", icon: "savings",
      compare: <Compare label="Yesterday" cur={depositsToday} prev={depositsYesterday} />,
    },
    // { label: "Share Capital", page: "shares", value: fmtCur(totalShares), sub: "All members", color: "#8b5cf6", icon: "shares" },
    {
      label: "Company Income", page: "reports", value: fmtCur(incomeThisMonth),
      sub: `${monthName} · month to date`,
      color: "#06b6d4", icon: "accounting",
      compare: <Compare label="Last month" cur={incomeThisMonth} prev={incomeLastMonth} />,
    },
    {
      label: "Monthly Expenses", page: "reports", value: fmtCur(expensesThisMonth),
      sub: `${monthName} · month to date`,
      color: "#ef4444", icon: "accounting",
      compare: <Compare label="Last month" cur={expensesThisMonth} prev={expensesLastMonth} />,
    },
  ];

  const statCardStyle  = { ...styles.statCard,  padding: isMobile ? 14 : 22, display: "flex", flexDirection: "column", justifyContent: "space-between" };
  const statValueStyle = { ...styles.statValue, fontSize: isMobile ? 18 : 24 };

  return (
    <div>
      {pendingLoans > 0 && (
        <div style={styles.alert}>
          <Icon name="alert" size={16} />
          <span style={{ marginLeft: 8 }}>
            {pendingLoans} loan application{pendingLoans > 1 ? "s" : ""} pending approval.
          </span>
          <button
            onClick={() => setPage("loans")}
            style={{ marginLeft: 8, color: "#92400e", fontWeight: 600, background: "none", border: "none", cursor: "pointer", textDecoration: "underline" }}
          >
            Review now
          </button>
        </div>
      )}

      {/* Live indicator */}
      <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 6, fontSize: 12, color: "var(--text-subtle)", marginBottom: 8 }}>
        <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#10b981", display: "inline-block" }} />
        Live updates
      </div>

      {/* Stats grid */}
      <div className="stats-grid">
        {stats.map((s, i) => (
          <div key={i} style={{ ...statCardStyle, cursor: "pointer" }} onClick={() => setPage(s.page)} className="stat-card-compact">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
              <div style={{ minWidth: 0 }}>
                <p style={styles.statLabel}>{s.label}</p>
                <p style={{ ...statValueStyle, color: s.color }} className="stat-value-compact">{s.value}</p>
                <p style={styles.statSub}>{s.sub}</p>
              </div>
              <div style={{ ...styles.statIcon, background: s.color + "18", color: s.color }}>
                <Icon name={s.icon} size={22} />
              </div>
            </div>
            {s.compare}
          </div>
        ))}
      </div>

      {/* Two-column section */}
      <div className="two-col-grid">
        <div style={styles.card}>
          <h3 style={styles.cardTitle}>Recent Loans</h3>
          <div className="table-wrap">
            <table style={styles.table}>
              <thead>
                <tr>
                  {["Member", "Amount", "Status"].map(h => (
                    <th key={h} style={styles.th}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loansList.slice(0, 4).map((l, i) => (
                  <tr key={l?.id ?? `dash-loan-${i}`} style={styles.tr}>
                    <td style={styles.td}>{l?.customer || "N/A"}</td>
                    <td style={styles.td}>{fmtCur(l?.amount || 0)}</td>
                    <td style={styles.td}><StatusBadge status={l?.status || "unknown"} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div style={styles.card}>
          <h3 style={styles.cardTitle}>Financial Summary</h3>
          <div style={{ padding: "8px 0" }}>
            {[
              { label: "Total Assets (Loans)",      value: totalLoanBook,                         color: "#178361" },
              { label: "Total Savings (Liability)",  value: totalSavings,                          color: "#10b981" },
              // { label: "Share Capital",              value: totalShares,                           color: "#8b5cf6" },
              { label: "Net Income",                 value: totalIncome - totalExpenses,           color: totalIncome > totalExpenses ? "#10b981" : "#ef4444" },
            ].map((row, i, arr) => (
              <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 0", borderBottom: i < arr.length - 1 ? "1px solid var(--border)" : "none", gap: 8 }}>
                <span style={{ fontSize: 14, color: "var(--text-muted)" }}>{row.label}</span>
                <span style={{ fontSize: 14, fontWeight: 700, color: row.color, flexShrink: 0 }}>{fmtCur(row.value)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}