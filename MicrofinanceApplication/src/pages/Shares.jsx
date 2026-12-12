import { useState } from "react";
import { useApp } from "../contexts/AppContext.jsx";
import Icon from "../components/common/Icon.jsx";
import { getPhotoUrl } from "../components/common/PhotoUpload.jsx";
import { styles } from "../utils/styles";
import { fmt, fmtCur } from "../utils/formatters";
import { LoadingSpinner } from "../App";
import { Avatar, EmptyState } from "../components/common/MobileUI.jsx";
import { useIsMobile } from "../utils/mobile.js";
import MemberSelect from "../components/common/MemberSelect.jsx";

export default function Shares({ showToast }) {
  const { customers, settings, shareTransactions, buyShares, sellShares, loading } = useApp();
  const [tab, setTab] = useState("accounts");
  const [activeModal, setActiveModal] = useState(null); // { type: 'buy'|'sell', customer }
  const [form, setForm] = useState({ numShares: "" });
  const [submitting, setSubmitting] = useState(false);
  const [search, setSearch] = useState("");
  const isMobile = useIsMobile();

  if (loading) return <LoadingSpinner />;

  const customersList = customers || [];
  const sharePrice = settings?.sharePrice || 50000;
  const totalShares = customersList.reduce((s, c) => s + (c?.shares || 0), 0);
  const shareholders = customersList.filter(c => (c?.shares || 0) > 0);
  const txList = shareTransactions || [];

  const filtered = shareholders.filter(c => c?.name?.toLowerCase().includes(search.toLowerCase()) || c?.memberId?.includes(search));

  const handleTransaction = async () => {
    if (!form.numShares || Number(form.numShares) <= 0) return showToast("Enter a valid number of shares", "error");
    setSubmitting(true);
    let result;
    if (activeModal.type === "buy") {
      result = await buyShares(activeModal.customer.id, Number(form.numShares), sharePrice);
    } else {
      result = await sellShares(activeModal.customer.id, Number(form.numShares), sharePrice);
    }
    setSubmitting(false);
    if (result.success) {
      showToast(`Share ${activeModal.type === "buy" ? "purchase" : "sale"} recorded!`);
      setActiveModal(null);
      setForm({ numShares: "" });
    } else {
      showToast(result.error || "Transaction failed", "error");
    }
  };

  return (
    <div>
      <div className="stats-grid" style={{ marginBottom:24 }}>
        {[
          { label: "Share Price", value: fmtCur(sharePrice), color: "#8b5cf6" },
          { label: "Total Share Capital", value: fmtCur(totalShares), color: "#2d76ff" },
          { label: "Total Shareholders", value: shareholders.length, color: "#10b981" },
        ].map((s, i) => (
          <div key={i} style={styles.statCard}>
            <p style={styles.statLabel}>{s.label}</p>
            <p style={{ ...styles.statValue, color: s.color }}>{s.value}</p>
          </div>
        ))}
      </div>

      <div style={styles.tabs}>
        {["accounts", "transactions"].map(t => (
          <button key={t} onClick={() => setTab(t)} style={{ ...styles.tab, ...(tab === t ? styles.tabActive : {}) }}>
            {t.charAt(0).toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>

      {tab === "accounts" && (
        <div>
          <div className="page-actions">
            <div className="search-box">
              <Icon name="search" size={16} />
              <input style={styles.searchInput} placeholder="Search shareholder..." value={search} onChange={e => setSearch(e.target.value)} />
            </div>
            <button style={styles.btnPrimary} onClick={() => {
              setActiveModal({ type: "buy", customer: null });
              setForm({ numShares: "", customerId: "" });
            }}>
              <Icon name="plus" size={16} /> New Share Purchase
            </button>
          </div>
          <div style={styles.card}>
            {isMobile ? (
              <div className="m-list" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {filtered.length === 0 ? (
                  <EmptyState>No shareholders found</EmptyState>
                ) : filtered.map(c => (
                  <div key={c.id} className="m-item" onClick={() => { setActiveModal({ type: "buy", customer: c }); setForm({ numShares: "" }); }}>
                    <Avatar name={c.name} id={c.id} photoUrl={getPhotoUrl({ ...c, collectionId: "customers" })} />
                    <div className="m-item-main">
                      <div className="m-item-name">{c.name}</div>
                      <div className="m-item-meta">
                        {c.memberId} · {fmt(Math.floor((c.shares || 0) / sharePrice))} shares
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: 6, flex: "none" }} onClick={e => e.stopPropagation()}>
                      <button className="m-mini" onClick={() => { setActiveModal({ type: "buy", customer: c }); setForm({ numShares: "" }); }}>
                        <Icon name="plus" size={12} /> Buy
                      </button>
                      <button className="m-mini danger" onClick={() => { setActiveModal({ type: "sell", customer: c }); setForm({ numShares: "" }); }}>
                        Sell
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
            <div className="table-wrap"><table style={styles.table}>
              <thead>
                <tr>{["Member", "Shares Held", "Total Value", "Actions"].map(h => <th key={h} style={styles.th}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr><td colSpan={4} style={{ ...styles.td, textAlign: "center", color: "var(--text-subtle)", padding: 32 }}>No shareholders found</td></tr>
                ) : filtered.map(c => (
                  <tr key={c.id} style={styles.tr}>
                    <td style={styles.td}><span style={{ fontWeight: 600 }}>{c.name}</span><br /><small style={{ color: "var(--text-subtle)" }}>{c.memberId}</small></td>
                    <td style={styles.td}>{fmt(Math.floor((c.shares || 0) / sharePrice))} shares</td>
                    <td style={styles.td}><span style={{ color: "#8b5cf6", fontWeight: 700 }}>{fmtCur(c.shares || 0)}</span></td>
                    <td style={styles.td}>
                      <button style={styles.btnSm} onClick={() => { setActiveModal({ type: "buy", customer: c }); setForm({ numShares: "" }); }}>
                        <Icon name="plus" size={13} /> Buy
                      </button>
                      <button style={{ ...styles.btnSm, background: "#fee2e2", color: "#991b1b" }}
                        onClick={() => { setActiveModal({ type: "sell", customer: c }); setForm({ numShares: "" }); }}>
                        Sell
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

      {tab === "transactions" && (
        <div style={styles.card}>
          {isMobile ? (
            <div className="m-list">
              {txList.length === 0 ? (
                <EmptyState>No transactions yet</EmptyState>
              ) : txList.map(tx => (
                <div key={tx.id} className="m-item" style={{ cursor: "default" }}>
                  <span
                    className="m-avatar sm"
                    style={{ background: tx.type === "buy" ? "#059669" : "#dc2626", fontSize: 14 }}
                  >
                    {tx.type === "buy" ? "+" : "−"}
                  </span>
                  <div className="m-item-main">
                    <div className="m-item-name">{tx.customerName}</div>
                    <div className="m-item-meta">
                      {tx.date} · {tx.numShares} shares @ {fmtCur(tx.pricePerShare)}
                    </div>
                  </div>
                  <span style={{ fontWeight: 800, color: tx.type === "buy" ? "#10b981" : "#ef4444", flex: "none", fontVariantNumeric: "tabular-nums" }}>
                    {tx.type === "buy" ? "+" : "−"}{fmtCur(tx.totalAmount)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
          <div className="table-wrap"><table style={styles.table}>
            <thead>
              <tr>{["Date", "Member", "Type", "Shares", "Price/Share", "Total"].map(h => <th key={h} style={styles.th}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {txList.length === 0 ? (
                <tr><td colSpan={6} style={{ ...styles.td, textAlign: "center", color: "var(--text-subtle)", padding: 32 }}>No transactions yet</td></tr>
              ) : txList.map(tx => (
                <tr key={tx.id} style={styles.tr}>
                  <td style={styles.td}>{tx.date}</td>
                  <td style={styles.td}><span style={{ fontWeight: 600 }}>{tx.customerName}</span></td>
                  <td style={styles.td}>
                    <span style={{ background: tx.type === "buy" ? "#d1fae5" : "#fee2e2", color: tx.type === "buy" ? "#065f46" : "#991b1b", padding: "3px 10px", borderRadius: 20, fontSize: 12, fontWeight: 600, textTransform: "capitalize" }}>
                      {tx.type}
                    </span>
                  </td>
                  <td style={styles.td}>{tx.numShares}</td>
                  <td style={styles.td}>{fmtCur(tx.pricePerShare)}</td>
                  <td style={styles.td}><span style={{ color: tx.type === "buy" ? "#10b981" : "#ef4444", fontWeight: 700 }}>{fmtCur(tx.totalAmount)}</span></td>
                </tr>
              ))}
            </tbody>
          </table></div>
          )}
        </div>
      )}

      {activeModal && (
        <div style={styles.overlay} onClick={() => setActiveModal(null)}>
          <div style={styles.modal} onClick={e => e.stopPropagation()}>
            <button style={styles.modalClose} onClick={() => setActiveModal(null)}><Icon name="x" size={18} /></button>
            <h2 style={styles.modalTitle}>{activeModal.type === "buy" ? "Buy Shares" : "Sell Shares"}</h2>

            {!activeModal.customer && (
              <div style={{ marginBottom: 14 }}>
                <label style={styles.label}>Member *</label>
                <MemberSelect
                  customers={(customers || []).filter(c => c?.status === "active")}
                  value={form.customerId || ""}
                  onChange={(id) => {
                    const c = (customers || []).find(c => c.id === id);
                    setActiveModal(m => ({ ...m, customer: c || null }));
                    setForm(f => ({ ...f, customerId: id }));
                  }}
                  placeholder="Search member by name, ID or phone…"
                />
              </div>
            )}

            {activeModal.customer && (
              <div style={{ background: "var(--bg-app)", borderRadius: 10, padding: 16, marginBottom: 18 }}>
                <p style={{ fontWeight: 600, color: "var(--text-secondary)", margin: 0 }}>{activeModal.customer.name}</p>
                <p style={{ color: "var(--text-muted)", fontSize: 13, marginTop: 4 }}>
                  Current shares: <strong style={{ color: "#8b5cf6" }}>{fmt(Math.floor((activeModal.customer.shares || 0) / sharePrice))} ({fmtCur(activeModal.customer.shares || 0)})</strong>
                </p>
              </div>
            )}

            <label style={styles.label}>Number of Shares *</label>
            <input type="number" style={styles.input} placeholder="e.g. 10" value={form.numShares}
              onChange={e => setForm(f => ({ ...f, numShares: e.target.value }))} />
            {form.numShares && (
              <p style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 4 }}>
                Total cost: <strong style={{ color: "var(--text-secondary)" }}>{fmtCur(Number(form.numShares) * sharePrice)}</strong> ({fmtCur(sharePrice)} per share)
              </p>
            )}
            <div style={styles.modalActions}>
              <button style={styles.btnSecondary} onClick={() => setActiveModal(null)}>Cancel</button>
              <button style={{ ...styles.btnPrimary, background: activeModal.type === "buy" ? "#8b5cf6" : "#ef4444", opacity: submitting ? 0.7 : 1 }}
                onClick={handleTransaction} disabled={submitting}>
                {submitting ? "Processing..." : activeModal.type === "buy" ? "Confirm Purchase" : "Confirm Sale"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
