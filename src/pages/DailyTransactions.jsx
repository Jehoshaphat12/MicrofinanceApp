import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "../contexts/AppContext";
import { styles } from "../utils/styles";
import Icon from "../components/common/Icon";
import { printReceipt, printSavingsReceipt } from "../utils/exportExcel";
import { fmtCur, fmtDate, fmtDateOnly } from "../utils/formatters";
import { buildRepaymentReceipt } from "../utils/receipts";
import "./dailyTransactions.css";

const todayStr = () => new Date().toISOString().split("T")[0];

const hhmm = (created) => {
  if (!created) return "—";
  const d = new Date(created);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
};

const KIND_STYLE = {
  deposit:     { bg: "#10b98122", fg: "#10b981" },
  withdrawal:  { bg: "#ef444422", fg: "#ef4444" },
  repayment:   { bg: "#2d76ff22", fg: "#2d76ff" },
};

/** Relative label under the day navigator: Today / Yesterday / N days ago. */
const relLabel = (day) => {
  const d = new Date(`${day}T00:00:00`);
  const t = new Date(`${todayStr()}T00:00:00`);
  const diff = Math.round((t - d) / 86400000);
  if (diff === 0) return { text: "Today", today: true };
  if (diff === 1) return { text: "Yesterday", today: false };
  if (diff > 1) return { text: `${diff} days ago`, today: false };
  return { text: "Upcoming", today: false };
};

/**
 * Daily Transactions — one page, one day at a time, with a toggle between
 * two SEPARATE lists: Savings (deposits & withdrawals) ↔ Loans (repayments).
 * Tellers see only their own transactions; admin/manager see everyone's.
 * Every row carries a Print button (reprint any receipt any time).
 *
 * Day navigation = the swipe-friendly day navigator (prev/next hop between
 * days that actually have transactions; tap the date to jump via the native
 * picker). Desktop replaced its inline date picker with the same navigator.
 */
export default function DailyTransactions() {
  const { settings, savingsTransactions, loanPayments, currentUser, userRole } = useApp();
  const isTeller = userRole === "teller";
  const tellerId = currentUser?.id;

  const [day, setDay] = useState(todayStr());
  const [tab, setTab] = useState("savings");
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  useEffect(() => {
    const handler = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", handler);
    return () => window.removeEventListener("resize", handler);
  }, []);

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

  // Every day (scoped to the viewer) that has at least one transaction,
  // newest first — the navigator hops only between days with activity.
  const allDates = useMemo(() => {
    const set = new Set();
    (savingsTransactions || [])
      .filter(
        (t) =>
          (t.type === "deposit" || t.type === "withdrawal") &&
          (!isTeller || (t.performedBy || "") === tellerId)
      )
      .forEach((t) => t.date && set.add(t.date));
    (loanPayments || [])
      .filter((x) => !isTeller || (x.tellerId || "") === tellerId)
      .forEach((x) => x.date && set.add(String(x.date)));
    return [...set].sort().reverse();
  }, [savingsTransactions, loanPayments, isTeller, tellerId]);

  const olderDay = allDates.find((d) => d < day);
  const newerDay = [...allDates].reverse().find((d) => d > day);
  const rel = relLabel(day);

  // Swipe on the navigator: left → newer day, right → older day.
  const touchX = useRef(null);
  const onNavTouchStart = (e) => { touchX.current = e.touches[0].clientX; };
  const onNavTouchEnd = (e) => {
    if (touchX.current == null) return;
    const dx = e.changedTouches[0].clientX - touchX.current;
    touchX.current = null;
    if (Math.abs(dx) < 48) return;
    if (dx < 0 && newerDay) setDay(newerDay);
    if (dx > 0 && olderDay) setDay(olderDay);
  };

  const printRow = (r) =>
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
      : printReceipt(buildRepaymentReceipt(r, settings));

  // Shared day navigator — desktop controls row AND the mobile stack.
  const dayNav = (
    <div className="dt-daynav" onTouchStart={onNavTouchStart} onTouchEnd={onNavTouchEnd}>
      <button
        className="dt-dn-btn"
        aria-label="Previous day"
        disabled={!olderDay}
        onClick={() => olderDay && setDay(olderDay)}
      >
        ‹
      </button>
      <label className="dt-dn-label">
        <div className="dt-dn-primary">{fmtDateOnly(day)}</div>
        <div className={`dt-dn-secondary${rel.today ? " today" : ""}`}>{rel.text}</div>
        <input
          type="date"
          data-testid="daily-date"
          value={day}
          max={todayStr()}
          onChange={(e) => setDay(e.target.value || todayStr())}
        />
      </label>
      <button
        className="dt-dn-btn"
        aria-label="Next day"
        disabled={!newerDay}
        onClick={() => newerDay && setDay(newerDay)}
      >
        ›
      </button>
    </div>
  );

  const tabBtn = (id, label) => (
    <button
      className={`tab-btn ${tab === id ? "active" : ""}`}
      data-testid={`daily-tab-${id}`}
      onClick={() => setTab(id)}
    >
      {label}
    </button>
  );

  const segBtn = (id, label, count) => (
    <button
      className={`dt-seg ${tab === id ? "active" : ""}`}
      data-testid={`daily-tab-${id}`}
      onClick={() => setTab(id)}
    >
      {label} <span className="dt-seg-count">{count}</span>
    </button>
  );

  // savings-day totals for the mobile summary strip
  const savDep = savingsRows.filter((r) => r.type === "deposit").reduce((s, r) => s + Number(r.amount || 0), 0);
  const savWdr = savingsRows.filter((r) => r.type === "withdrawal").reduce((s, r) => s + Number(r.amount || 0), 0);
  const savNet = savDep - savWdr;

  return (
    <div data-testid="daily-transactions">
      {isMobile ? (
        /* ═══════ MOBILE: segmented + day nav + summary + cards ═══════ */
        <div className="dt-m">
          <div className="dt-segmented">
            {segBtn("savings", "Savings", savingsRows.length)}
            {segBtn("loans", "Loans", loanRows.length)}
          </div>

          {dayNav}

          <div className="dt-summary">
            {tab === "savings" ? (
              <>
                <div className="dt-sum-item">
                  <span className="dt-sum-label">Dep</span>
                  <span className="dt-sum-value pos">+{fmtCur(savDep)}</span>
                </div>
                <span className="dt-sum-sep">·</span>
                <div className="dt-sum-item">
                  <span className="dt-sum-label">Wdr</span>
                  <span className="dt-sum-value neg">−{fmtCur(savWdr)}</span>
                </div>
                <span className="dt-sum-sep">·</span>
                <div className="dt-sum-item">
                  <span className="dt-sum-label">Net</span>
                  <span className={`dt-sum-value ${savNet >= 0 ? "pos" : "neg"}`}>
                    {savNet >= 0 ? "+" : "−"}{fmtCur(Math.abs(savNet))}
                  </span>
                </div>
              </>
            ) : (
              <div className="dt-sum-item">
                <span className="dt-sum-label">Collected</span>
                <span className="dt-sum-value loan">{fmtCur(total)}</span>
              </div>
            )}
          </div>

          <div className="dt-list-head">
            <span>{tab === "savings" ? "Savings" : "Loan repayments"}</span>
            <span className="dt-count">{rows.length}</span>
          </div>

          <div className="dt-list">
            {rows.length === 0 ? (
              <div className="dt-empty">
                <span className="dt-empty-icon">{tab === "savings" ? "📥" : "💳"}</span>
                {tab === "savings"
                  ? "No savings transactions on this day."
                  : "No loan repayments on this day."}
              </div>
            ) : (
              rows.map((r) => {
                const isSav = tab === "savings";
                const isDep = isSav && r.type === "deposit";
                const badgeCls = isSav ? (isDep ? "dep" : "wd") : "loan";
                const badgeText = isSav ? (isDep ? "Deposit" : "Withdrawal") : "Repayment";
                const amtCls = isSav ? (isDep ? "pos" : "neg") : "loan";
                const sign = isSav ? (isDep ? "+" : "−") : "+";
                const name = isSav ? r.customerName || "—" : r.customer || "—";
                const meta = isSav
                  ? [hhmm(r.created), r.memberId, r.description].filter(Boolean).join(" · ")
                  : [hhmm(r.created), r.loanRef || r.loanId, r.receiptNo].filter(Boolean).join(" · ");
                return (
                  <article key={`${badgeCls}-${r.id}`} className="dt-card">
                    <div className="dt-tc-top">
                      <span className={`dt-badge ${badgeCls}`}>{badgeText}</span>
                      <span className="dt-tc-name">{name}</span>
                      <span className={`dt-tc-amt ${amtCls}`}>
                        {sign}
                        {fmtCur(r.amount)}
                      </span>
                    </div>
                    <div className="dt-tc-bottom">
                      <span className="dt-tc-meta">{meta}</span>
                      <span className="dt-tc-bal">Bal {fmtCur(r.balanceAfter)}</span>
                      <button
                        className="dt-tc-print"
                        aria-label="Print receipt"
                        data-testid={`daily-print-${r.id}`}
                        onClick={() => printRow(r)}
                      >
                        🖨
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </div>
      ) : (
        /* ═══════ DESKTOP: tabs + day navigator + table ═══════ */
        <>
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
            {dayNav}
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

          {/* The list (never mixes the two sides) */}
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
                              onClick={() => printRow(r)}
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
        </>
      )}
    </div>
  );
}
