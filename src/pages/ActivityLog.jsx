// pages/ActivityLog.jsx
import { useEffect, useState } from "react";
import pb from "../services/pocketbase";
import Icon from "../components/common/Icon";
import { styles } from "../utils/styles";

const ACTION_META = {
  LOAN_APPROVED:          { color: "#2d76ff", label: "Loan Approved"         },
  LOAN_REJECTED:          { color: "#ef4444", label: "Loan Rejected"         },
  LOAN_PAYMENT:           { color: "#10b981", label: "Loan Payment"          },
  CUSTOMER_CREATED:       { color: "#3b82f6", label: "Customer Created"      },
  CUSTOMER_DEACTIVATED:   { color: "#f59e0b", label: "Customer Deactivated"  },
  CUSTOMER_REACTIVATED:   { color: "#06b6d4", label: "Customer Reactivated"  },
  SAVINGS_DEPOSIT:        { color: "#10b981", label: "Savings Deposit"       },
  SAVINGS_WITHDRAWAL:     { color: "#ef4444", label: "Savings Withdrawal"    },
  SHARES_BUY:             { color: "#8b5cf6", label: "Shares Bought"         },
  SHARES_SELL:            { color: "#f59e0b", label: "Shares Sold"           },
  EMPLOYEE_ADDED:         { color: "#3b82f6", label: "Employee Added"        },
  EMPLOYEE_DISMISSED:     { color: "#ef4444", label: "Employee Dismissed"    },
  INCOME_ADDED:           { color: "#10b981", label: "Income Added"          },
  EXPENSE_ADDED:          { color: "#ef4444", label: "Expense Added"         },
  SETTINGS_UPDATED:       { color: "var(--text-muted)", label: "Settings Updated" },
};

export default function ActivityLog() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");
  const [selectedLog, setSelectedLog] = useState(null); // for modal
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);

  // Responsive detection
  useEffect(() => {
    const handler = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", handler);
    return () => window.removeEventListener("resize", handler);
  }, []);

  useEffect(() => {
    pb.getAuditLogs(300)
      .then((r) => { if (r.success) setLogs(r.data); })
      .finally(() => setLoading(false));
  }, []);

  const filtered = filter
    ? logs.filter((l) => l.action === filter)
    : logs;

  const uniqueActions = [...new Set(logs.map((l) => l.action))].sort();

  // Helper to parse details safely
  const getParsedDetails = (log) => {
    try {
      const parsed = typeof log.details === "string"
        ? JSON.parse(log.details)
        : log.details;
      return parsed && typeof parsed === "object" ? parsed : { raw: String(parsed ?? "—") };
    } catch {
      return { raw: String(log.details ?? "—") };
    }
  };

  // Format details for table cell preview
  const formatDetailPreview = (log) => {
    const details = getParsedDetails(log);
    if (details.raw) return details.raw;
    return Object.entries(details)
      .map(([k, v]) => `${k}: ${v}`)
      .join(" · ");
  };

  // Full‑screen modal styles
  const overlayStyle = isMobile
    ? {
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(0,0,0,0.6)",
        display: "flex",
        alignItems: "stretch",
        justifyContent: "center",
        zIndex: 1000,
        padding: 0,
      }
    : {
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(0,0,0,0.4)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1000,
      };

  const modalStyle = isMobile
    ? {
        position: "relative",
        width: "100%",
        height: "100%",
        maxHeight: "100vh",
        margin: 0,
        borderRadius: 0,
        backgroundColor: "var(--bg-card)",
        overflowY: "auto",
        padding: "20px 16px 32px",
        boxShadow: "none",
      }
    : {
        backgroundColor: "var(--bg-card)",
        borderRadius: 20,
        maxWidth: 560,
        width: "90%",
        maxHeight: "80vh",
        overflowY: "auto",
        padding: "24px",
        boxShadow: "0 20px 25px -5px rgba(0,0,0,0.1), 0 10px 10px -5px rgba(0,0,0,0.04)",
      };

  return (
    <div>
      {/* Filter bar */}
      <div className="page-actions" style={{ marginBottom: 16 }}>
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "var(--text-primary)" }}>
          {filtered.length} {filter ? `"${ACTION_META[filter]?.label ?? filter}"` : "total"} event{filtered.length !== 1 ? "s" : ""}
        </h2>
        <select
          style={{ ...styles.input, maxWidth: 240, marginBottom: 0 }}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="">All actions</option>
          {uniqueActions.map((a) => (
            <option key={a} value={a}>{ACTION_META[a]?.label ?? a}</option>
          ))}
        </select>
      </div>

      <div style={styles.card}>
        {loading ? (
          <p style={{ color: "var(--text-subtle)", textAlign: "center", padding: 32 }}>Loading activity log…</p>
        ) : filtered.length === 0 ? (
          <p style={{ color: "var(--text-subtle)", textAlign: "center", padding: 32 }}>
            No activity recorded yet. Actions like approving loans, deposits, and withdrawals will appear here.
          </p>
        ) : isMobile ? (
          /* Mobile: card list (design-system pattern) */
          <div className="m-list">
            {filtered.map((log) => {
              const meta = ACTION_META[log.action];
              const color = meta?.color ?? "#6b7280";
              const label = meta?.label ?? log.action;
              const when = new Date(log.created).toLocaleString();
              return (
                <button
                  key={log.id}
                  type="button"
                  className="m-item"
                  onClick={() => setSelectedLog(log)}
                >
                  <span
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: "50%",
                      background: color,
                      flex: "none",
                      alignSelf: "flex-start",
                      marginTop: 6,
                    }}
                  />
                  <div className="m-item-main">
                    <div style={{ display: "flex", gap: 8, alignItems: "center", minWidth: 0 }}>
                      <span
                        style={{
                          background: color + "20",
                          color,
                          fontWeight: 700,
                          fontSize: 11,
                          padding: "2px 8px",
                          borderRadius: 6,
                          whiteSpace: "nowrap",
                        }}
                      >
                        {label}
                      </span>
                      <span className="m-item-meta" style={{ marginTop: 0 }}>
                        {log.entity ?? "—"}
                      </span>
                    </div>
                    <div className="m-item-meta">
                      {log.performedBy ?? "—"}
                      {log.performedByRole ? ` · ${log.performedByRole}` : ""} · {when}
                    </div>
                  </div>
                  <span className="m-chev">
                    <Icon name="chevron" size={18} />
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="table-wrap">
            <table style={styles.table}>
              <thead>
                <tr>
                  {["Time", "Action", "Entity", "Performed By", "Role", "Details"].map((h) => (
                    <th key={h} style={styles.th}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((log) => {
                  const meta = ACTION_META[log.action];
                  const color = meta?.color ?? "#6b7280";
                  const label = meta?.label ?? log.action;
                  const detailPreview = formatDetailPreview(log);

                  return (
                    <tr
                      key={log.id}
                      style={{ ...styles.tr, cursor: "pointer" }}
                      onClick={() => setSelectedLog(log)}
                    >
                      <td style={{ ...styles.td, whiteSpace: "nowrap", color: "var(--text-muted)", fontSize: 13 }}>
                        {new Date(log.created).toLocaleString()}
                      </td>
                      <td style={styles.td}>
                        <span style={{
                          ...styles.badge,
                          background: color + "20",
                          color,
                          fontWeight: 700,
                          fontSize: 11,
                          letterSpacing: 0.3,
                        }}>
                          {label}
                        </span>
                      </td>
                      <td style={{ ...styles.td, color: "var(--text-muted)" }}>{log.entity ?? "—"}</td>
                      <td style={{ ...styles.td, fontWeight: 600 }}>{log.performedBy ?? "—"}</td>
                      <td style={styles.td}>
                        {log.performedByRole && (
                          <span style={{
                            background: "var(--bg-secondary)",
                            color: "#475569",
                            padding: "2px 8px",
                            borderRadius: 5,
                            fontSize: 12,
                            fontWeight: 600,
                          }}>
                            {log.performedByRole}
                          </span>
                        )}
                      </td>
                      <td style={{
                        ...styles.td,
                        maxWidth: 240,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                        color: "var(--text-muted)",
                        fontSize: 13,
                      }} title={detailPreview}>
                        {detailPreview}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Detail Modal */}
      {selectedLog && (
        <div style={overlayStyle} onClick={() => setSelectedLog(null)}>
          <div style={modalStyle} onClick={(e) => e.stopPropagation()}>
            <button
              style={{
                position: isMobile ? "sticky" : "absolute",
                top: isMobile ? 12 : 16,
                right: isMobile ? 12 : 16,
                zIndex: 10,
                background: isMobile ? "#f1f5f9" : "transparent",
                border: "none",
                borderRadius: "50%",
                width: 36,
                height: 36,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                color: "#374151",
              }}
              onClick={() => setSelectedLog(null)}
            >
              <Icon name="x" size={18} />
            </button>

            <h2 style={{ ...styles.modalTitle, marginBottom: 20 }}>Activity Details</h2>

            {/* Header card with action and time */}
            <div style={{
              background: "linear-gradient(135deg,#0f172a,#1e3a5f)",
              borderRadius: 14,
              padding: 20,
              marginBottom: 24,
              color: "#fff",
            }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div>
                  <span style={{
                    background: (ACTION_META[selectedLog.action]?.color ?? "#6b7280") + "30",
                    color: "#fff",
                    padding: "4px 12px",
                    borderRadius: 20,
                    fontSize: 13,
                    fontWeight: 600,
                  }}>
                    {ACTION_META[selectedLog.action]?.label ?? selectedLog.action}
                  </span>
                  <p style={{ fontWeight: 700, fontSize: 18, margin: "12px 0 4px" }}>
                    {selectedLog.entity ?? "System Event"}
                  </p>
                  <p style={{ opacity: 0.7, fontSize: 13, margin: 0 }}>
                    {new Date(selectedLog.created).toLocaleString()}
                  </p>
                </div>
                <div style={{ textAlign: "right" }}>
                  <p style={{ opacity: 0.7, fontSize: 12, margin: 0 }}>Performed by</p>
                  <p style={{ fontWeight: 600, fontSize: 16, margin: "4px 0 0" }}>
                    {selectedLog.performedBy ?? "—"}
                  </p>
                  {selectedLog.performedByRole && (
                    <span style={{
                      display: "inline-block",
                      marginTop: 6,
                      background: "rgba(255,255,255,0.2)",
                      padding: "2px 10px",
                      borderRadius: 20,
                      fontSize: 12,
                    }}>
                      {selectedLog.performedByRole}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Details section */}
            <h3 style={{ fontSize: 14, fontWeight: 700, color: "#374151", marginBottom: 12 }}>
              Change Details
            </h3>
            <div style={{
              background: "#f8fafc",
              borderRadius: 16,
              padding: 16,
              marginBottom: 24,
            }}>
              {(() => {
                const details = getParsedDetails(selectedLog);
                if (details.raw) {
                  return <p style={{ margin: 0, color: "#1e293b", fontSize: 14 }}>{details.raw}</p>;
                }
                return (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {Object.entries(details).map(([key, value]) => (
                      <div key={key} style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #e2e8f0", paddingBottom: 6 }}>
                        <span style={{ fontWeight: 500, color: "#64748b", fontSize: 13 }}>{key}</span>
                        <span style={{ fontWeight: 600, color: "#0f172a", fontSize: 13 }}>{String(value)}</span>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button style={styles.btnSecondary} onClick={() => setSelectedLog(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}