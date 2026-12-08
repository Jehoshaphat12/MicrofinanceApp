/**
 * RevenueAnalytics — Reports → Revenue tab.
 *
 * Functional port of the reference revenue analytics page, computed entirely
 * client-side from the income ledger (see utils/revenueAnalytics.js):
 *  · KPIs: current month (MTD vs last full month), last month, current YTD
 *  · Year vs year: full-year or equivalent-YTD comparison
 *  · Always-12-month chart (bar/line), clickable + keyboard accessible
 *  · Monthly breakdown · historical years · category split
 *  · Paginated month ledger (25 entries)
 */
import { useMemo, useState } from "react";
import { fmtCur } from "../../utils/formatters";
import {
  revenueReport,
  historicalYears,
  SOURCE_OPTIONS,
  todayStr,
} from "../../utils/revenueAnalytics";
import "./revenue.css";

const CAT_COLORS = {
  "Loan Interest": "#10b981",
  "Savings Admin Cut": "#178361",
  "Fines & Penalties": "#f59e0b",
  "Application Fees": "#8b5cf6",
  "Membership Fees": "#8b5cf6",
  "Share Purchase": "#0ea5e9",
  "Other Income": "#64748b",
};
const catColor = (c) => CAT_COLORS[c] || "#64748b";

const money = (n) => fmtCur(Number(n) || 0);
const pct = (v) =>
  v === null ? "No prior revenue" : `${v > 0 ? "\u2197" : v < 0 ? "\u2198" : "\u2192"} ${Math.abs(v).toFixed(1)}%`;
const trendClass = (v) => (v === null || v >= 0 ? "rev-positive" : "rev-negative");
const changeText = (c) =>
  c.percent === null
    ? c.deltaP > 0
      ? "New revenue \u00b7 no prior baseline"
      : "No change \u00b7 no prior baseline"
    : `${pct(c.percent)} \u00b7 ${c.deltaP >= 0 ? "+" : "\u2212"}${money(Math.abs(c.delta))}`;

/* ── SVG chart (ported from the reference paintChart) ─────────── */
function buildChart({ monthly, compareMonthly, year, compareYear, month, chartType }) {
  const W = 960, H = 300, L = 65, R = 20, T = 25, B = 246;
  const max = Math.max(1, ...monthly.map((m) => m.amount), ...compareMonthly.map((m) => m.amount));
  const mag = 10 ** Math.floor(Math.log10(max));
  const top = Math.ceil(max / mag) * mag;
  const step = (W - L - R) / 12;
  const y = (v) => B - (v / top) * (B - T);
  const x = (i) => L + step * (i + 0.5);
  const axisLabel = (v) =>
    v >= 1000 ? `${(v / 1000).toLocaleString("en", { maximumFractionDigits: 1 })}k` : v.toLocaleString("en", { maximumFractionDigits: 2 });

  let svg = `<svg viewBox="0 0 ${W} ${H}" role="group" aria-label="Revenue for ${year} compared with ${compareYear}">`;
  for (let n = 0; n <= 4; n++) {
    const v = (top * n) / 4;
    const py = y(v);
    svg += `<line class="grid" x1="${L}" x2="${W - R}" y1="${py}" y2="${py}"/>`;
    svg += `<text class="axis" x="${L - 10}" y="${py + 4}" text-anchor="end">${axisLabel(v)}</text>`;
  }
  if (chartType === "line") {
    [compareMonthly, monthly].forEach((series, idx) => {
      const pts = series
        .map((m, i) => [i, m])
        .filter(([, m]) => !m.isFuture)
        .map(([i, m]) => `${x(i)},${y(m.amount)}`)
        .join(" ");
      svg += `<polyline class="${idx ? "line-current" : "line-compare"}" points="${pts}"/>`;
    });
  }
  monthly.forEach((m, i) => {
    const p = compareMonthly[i];
    const label = `${m.labelLong || m.label} ${year}: ${m.isFuture ? "Not yet" : money(m.amount)}; ${compareYear}: ${p.isFuture ? "Not yet" : money(p.amount)}`;
    const sel = Number(month) === m.month ? " selected" : "";
    svg += `<g class="${sel.trim()}" data-revenue-month="${m.month}" tabindex="0" role="button" aria-label="${label}" aria-pressed="${Number(month) === m.month}">`;
    svg += `<title>${label}</title>`;
    svg += `<rect class="hit" x="${L + i * step + 2}" y="${T - 10}" width="${step - 4}" height="${B - T + 42}" rx="7"/>`;
    if (chartType === "bar") {
      svg += `<rect class="bar-compare" x="${x(i) - 22}" y="${y(p.amount)}" width="19" height="${Math.max(p.amount ? 2 : 0, B - y(p.amount))}" rx="3"/>`;
      svg += `<rect class="bar-current" x="${x(i) + 2}" y="${y(m.amount)}" width="19" height="${Math.max(m.amount ? 2 : 0, B - y(m.amount))}" rx="3"/>`;
    } else {
      if (!p.isFuture) svg += `<circle class="dot-compare" cx="${x(i)}" cy="${y(p.amount)}" r="4"/>`;
      if (!m.isFuture) svg += `<circle class="dot-current" cx="${x(i)}" cy="${y(m.amount)}" r="5"/>`;
    }
    svg += `<text class="axis" x="${x(i)}" y="${B + 23}" text-anchor="middle">${m.label}</text>`;
    if (m.isFuture) svg += `<text class="axis future" x="${x(i)}" y="${B + 39}" text-anchor="middle">Not yet</text>`;
    svg += `</g>`;
  });
  return svg + "</svg>";
}

export default function RevenueAnalytics({ income }) {
  const asOf = useMemo(() => todayStr(), []);
  const now = new Date();
  const curYear = now.getFullYear();

  const [source, setSource] = useState("all");
  const [year, setYear] = useState(String(curYear));
  const [compareYear, setCompareYear] = useState(String(curYear - 1));
  const [comparison, setComparison] = useState("full_year");
  const [month, setMonth] = useState(String(now.getMonth() + 1));
  const [page, setPage] = useState(1);
  const [chartType, setChartType] = useState("bar");

  const yearOptions = useMemo(
    () => historicalYears(income, asOf, source).map((y) => y.year),
    [income, asOf, source]
  );
  const options = useMemo(() => {
    const set = new Set(yearOptions);
    set.add(Number(year));
    set.add(Number(compareYear));
    return [...set].sort((a, b) => b - a);
  }, [yearOptions, year, compareYear]);

  const report = useMemo(() => {
    try {
      return revenueReport(income, { source, year, compareYear, comparison, month, page }, asOf);
    } catch (e) {
      return { error: e.message };
    }
  }, [income, source, year, compareYear, comparison, month, page, asOf]);

  if (report.error) {
    return <div className="rev-empty">Could not build the revenue report: {report.error}</div>;
  }

  const k = report.kpis;
  const kc = k.month_comparison;
  const selectMonth = (v) => {
    setMonth(String(v));
    setPage(1);
  };
  const changeYear = (v) => {
    setYear(v);
    setPage(1);
    if (String(v) === compareYear) setCompareYear(String(Math.max(1, Number(v) - 1)));
  };

  const basisLabel =
    report.comparison.mode === "ytd" ? "Equivalent YTD periods" : "Full-year totals";
  const totalPctShare = report.categories.reduce((s, c) => s + Math.max(0, c.amountP), 0) || 1;

  return (
    <div>
      {/* ── KPIs ── */}
      <div className="rev-kpis">
        <div className="rev-kpi featured">
          <div className="rev-kpi-top"><span>Current month</span><span aria-hidden>●</span></div>
          <div className="rev-kpi-value">{money(k.current_month.amount)}</div>
          <p className="rev-kpi-period">{k.current_month.label} · month to date</p>
          <div className="rev-kpi-foot">
            <span className={trendClass(kc.percent)}>{changeText(kc)}</span> vs last month
          </div>
        </div>
        <div className="rev-kpi">
          <div className="rev-kpi-top"><span>Last month</span></div>
          <div className="rev-kpi-value">{money(k.last_month.amount)}</div>
          <p className="rev-kpi-period">{k.last_month.label} · full month</p>
          <div className="rev-kpi-foot">
            {k.last_month.entries} income entr{k.last_month.entries === 1 ? "y" : "ies"} recognized
          </div>
        </div>
        <div className="rev-kpi">
          <div className="rev-kpi-top"><span>Current YTD</span></div>
          <div className="rev-kpi-value">{money(k.current_ytd.amount)}</div>
          <p className="rev-kpi-period">1 Jan {k.current_ytd.year} → {asOf}</p>
          <div className="rev-kpi-foot">
            {k.current_ytd.entries} income entries this year
          </div>
        </div>
      </div>

      {/* ── Filters ── */}
      <div className="rev-filters">
        <div className="rev-filter">
          <label htmlFor="rev-source">Income source</label>
          <select id="rev-source" value={source} onChange={(e) => { setSource(e.target.value); setPage(1); }}>
            {SOURCE_OPTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>
        <div className="rev-filter">
          <label htmlFor="rev-year">Report year</label>
          <select id="rev-year" value={year} onChange={(e) => changeYear(e.target.value)}>
            {options.map((y) => (
              <option key={y} value={y}>{y}{y === curYear ? " · current" : ""}</option>
            ))}
          </select>
        </div>
        <div className="rev-filter">
          <label htmlFor="rev-compare">Compare with</label>
          <select id="rev-compare" value={compareYear} onChange={(e) => { setCompareYear(e.target.value); setPage(1); }}>
            {options.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        <div className="rev-filter">
          <label htmlFor="rev-basis">Comparison basis</label>
          <select id="rev-basis" value={comparison} onChange={(e) => setComparison(e.target.value)}>
            <option value="full_year">Full-year totals</option>
            <option value="ytd">Equivalent YTD periods</option>
          </select>
        </div>
      </div>

      {/* ── Chart + comparison card ── */}
      <div className="rev-main-grid">
        <section className="rev-panel">
          <div className="rev-panel-head">
            <div>
              <h3>Revenue, month by month</h3>
            </div>
            <select aria-label="Chart type" value={chartType} onChange={(e) => setChartType(e.target.value)}>
              <option value="bar">Bar chart</option>
              <option value="line">Line chart</option>
            </select>
          </div>
          <div className="rev-legend">
            <span><i style={{ background: "#10b981" }} />{year}{report.selected.isYtd ? " · to date" : ""}</span>
            <span><i style={{ background: "#94a3b8" }} />{compareYear}{report.compare.isYtd ? " · to date" : ""}</span>
          </div>
          <div
            className="rev-chart"
            onClick={(e) => {
              const g = e.target.closest("[data-revenue-month]");
              if (g) selectMonth(g.getAttribute("data-revenue-month"));
            }}
            onKeyDown={(e) => {
              const g = e.target.closest("g[data-revenue-month]");
              if (g && (e.key === "Enter" || e.key === " ")) {
                e.preventDefault();
                selectMonth(g.getAttribute("data-revenue-month"));
              }
            }}
            dangerouslySetInnerHTML={{
              __html: buildChart({
                monthly: report.monthly,
                compareMonthly: report.compareMonthly,
                year,
                compareYear,
                month,
                chartType,
              }),
            }}
          />        </section>

        <aside className="rev-compare-card">
          <span className="rev-eyebrow">The year in perspective</span>
          <h3>{year} <span>vs {compareYear}</span></h3>
          <p className="rev-basis">{basisLabel}</p>
          <div className="rev-big-total">{money(report.comparison.selected.amount)}</div>
          <p className="rev-baseline">
            {report.comparison.mode === "ytd"
              ? `Through ${report.comparison.cutoff}`
              : report.selected.isYtd
              ? "Year to date"
              : "Full year"}
          </p>
          <div className="rev-prev">
            <span>
              {compareYear}
              {report.comparison.mode === "ytd" ? " equivalent YTD" : report.compare.isYtd ? " YTD" : " full year"}
            </span>
            <strong>{money(report.comparison.previous.amount)}</strong>
          </div>
          <div className={`rev-change ${trendClass(report.comparison.percent)}`}>
            {changeText(report.comparison)}
          </div>
          {report.categories.length > 0 && (
            <div className="rev-cats">
              <h4>Revenue by category · {year}</h4>
              {report.categories.slice(0, 6).map((c) => {
                const share = Math.max(0, c.amountP) / totalPctShare;
                return (
                  <div key={c.name}>
                    <div className="rev-cat-row">
                      <span className="rev-cat-name">
                        <i className="rev-cat-dot" style={{ background: catColor(c.name) }} />
                        {c.name}
                      </span>
                      <span className="rev-cat-amt">{money(c.amount)}</span>
                      <span className="rev-cat-pct">{(share * 100).toFixed(0)}%</span>
                    </div>
                    <div className="rev-cat-bar">
                      <i style={{ width: `${share * 100}%`, background: catColor(c.name) }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </aside>
      </div>

      {/* ── Monthly breakdown + historical years ── */}
      <div className="rev-history-grid">
        <section className="rev-panel">
          <div className="rev-panel-head">
            <div>
              <h3>{year} monthly breakdown</h3>
            </div>
          </div>
          <table className="rev-table">
            <thead>
              <tr><th>Month</th><th style={{ textAlign: "right" }}>Revenue</th><th style={{ textAlign: "right" }}>Entries</th></tr>
            </thead>
            <tbody>
              {report.monthly.map((m) => (
                <tr key={m.month} className={m.month === Number(month) ? "is-selected" : ""}>
                  <td>
                    <button className="rev-link" onClick={() => selectMonth(m.month)}>
                      {m.label} {year}
                    </button>
                    {m.isFuture && <span style={{ color: "var(--text-subtle)", fontSize: 12 }}> · Not yet</span>}
                  </td>
                  <td className="amount">{money(m.amount)}</td>
                  <td className="amount">{m.entries}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="rev-panel">
          <div className="rev-panel-head">
            <div>
              <h3>Revenue through the years</h3>
            </div>
          </div>
          <table className="rev-table">
            <thead>
              <tr><th>Year</th><th style={{ textAlign: "right" }}>Revenue</th><th style={{ textAlign: "right" }}>Basis</th></tr>
            </thead>
            <tbody>
              {report.historicalYears.map((y) => (
                <tr key={y.year} className={y.year === Number(year) ? "is-selected" : ""}>
                  <td><button className="rev-link" onClick={() => changeYear(String(y.year))}>{y.year}</button></td>
                  <td className="amount">{money(y.amount)}</td>
                  <td className="amount" style={{ textAlign: "right" }}>
                    <span className={`rev-pill ${y.isYtd ? "ytd" : "full"}`}>{y.isYtd ? "YTD" : "Full year"}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>        </section>
      </div>

      {/* ── Month ledger ── */}
      <section className="rev-panel" style={{ marginBottom: 16 }}>
        <div className="rev-panel-head">
          <div>
            <h3>{report.month.label} {year} · income ledger</h3>          </div>
          <div className="rev-filter" style={{ minWidth: 160 }}>
            <label htmlFor="rev-month">Month</label>
            <select id="rev-month" value={month} onChange={(e) => selectMonth(e.target.value)}>
              {report.monthly.map((m) => (
                <option key={m.month} value={m.month}>{m.labelLong}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="rev-month-summary">
          <div>
            <small>Selected month</small>
            <strong>{money(report.month.amount)}</strong>
          </div>
          <div>
            <small>Same month in {compareYear}</small>
            <strong>{money(report.month.compareAmount)}</strong>
          </div>
          <div className="rev-change-block">
            <span className={trendClass(report.month.percent)} style={{ fontWeight: 800 }}>
              {changeText(report.month)}
            </span>          </div>
        </div>

        {report.entries.length === 0 ? (
          <div className="rev-empty">
            <strong>No recognized revenue this month.</strong>          </div>
        ) : (
          <table className="rev-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Category</th>
                <th>Description</th>
                <th style={{ textAlign: "right" }}>Revenue</th>
              </tr>
            </thead>
            <tbody>
              {report.entries.map((e) => (
                <tr key={e.id || `${e.date}-${e.description}`}>
                  <td style={{ whiteSpace: "nowrap" }}>{e.date}</td>
                  <td>
                    <span className="rev-cat-badge" style={{ background: `${catColor(e.category)}20`, color: catColor(e.category) }}>
                      {e.category || "Other"}
                    </span>
                  </td>
                  <td style={{ color: "var(--text-muted)" }}>{e.description || "—"}</td>
                  <td className={`amount${Number(e.amount) < 0 ? " neg" : ""}`}>
                    {Number(e.amount) < 0 ? "−" : ""}{money(Math.abs(Number(e.amount) || 0))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {report.pagination.total > 0 && (
          <div className="rev-pagination">
            <span>
              Page {report.pagination.page} of {report.pagination.pages} · {report.pagination.total} entries
            </span>
            <div className="rev-page-btns">
              <button
                className="rev-page-btn"
                disabled={report.pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                ← Previous
              </button>
              <button
                className="rev-page-btn"
                disabled={report.pagination.page >= report.pagination.pages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next →
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
