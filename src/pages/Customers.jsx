import { useState, useEffect } from "react";
import { useApp } from "../contexts/AppContext.jsx";
import Icon from "../components/common/Icon.jsx";
import { getPhotoUrl } from "../components/common/PhotoUpload.jsx";
import { styles } from "../utils/styles";
import { fmtCur, fmtDate } from "../utils/formatters";
import { LoadingSpinner } from "../App";
import ConfirmDialog from "../components/common/ConfirmDialog.jsx";
import {
  Avatar,
  StatusPill,
  EmptyState,
  PageTabs,
  DetailSheet,
} from "../components/common/MobileUI.jsx";
import { useIsMobile } from "../utils/mobile.js";
import CustomerDetail from "../components/customers/CustomerDetail.jsx";

/**
 * Customers — one shared registry page rendered twice:
 *   registry="loan"    → the "Loan Customers" page
 *   registry="savings" → the "Savings Customers" page
 * Which page you are on decides the registry of every new customer.
 */
export default function Customers({ setModal, showToast, registry = "loan", openDetail, onOpenDetailDone, onViewCycles }) {
  const {
    customers,
    loanCustomers,
    loans,
    deactivateCustomer,
    reactivateCustomer,
    deleteCustomerRecord,
    updateCustomer,
    loading,
    userRole,
  } = useApp();
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("active");
  const isMobile = useIsMobile();
  const [confirm, setConfirm] = useState(null);

  // Detail sheet (full-screen on mobile, dialog on desktop).
  // Each page reads its OWN book — the Loan Customers page must look the
  // detail up in loan_customers, not in the savings list (looking in the
  // savings list made every loan customer's View button do nothing).
  const [detailId, setDetailId] = useState(null);
  const sourceList = registry === "loan" ? (loanCustomers || []) : (customers || []);
  const detailCust = sourceList.find((c) => c.id === detailId) || null;

  // Quick edit custom amount modal (desktop table cells)
  const [editAmountCust, setEditAmountCust] = useState(null);
  const [amountVal, setAmountVal] = useState("");
  const [savingAmount, setSavingAmount] = useState(false);

  // Cross-page jump: the member's cycles view → back here with the details
  // sheet open for that member. (Before the loading early-return — hooks.)
  useEffect(() => {
    if (loading || registry !== "savings" || !openDetail?.id) return;
    setDetailId(openDetail.id);
    onOpenDetailDone?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run when a cross-page jump arrives
  }, [openDetail, loading, registry]);

  if (loading) return <LoadingSpinner />;

  // Unpaid loans for a given customer
  const getActiveLoans = (customerId) =>
    (loans || []).filter(
      (l) => l.customerId === customerId && ["active", "overdue"].includes(l.status)
    );

  const DebtBadge = ({ customerId }) => {
    const unpaid = getActiveLoans(customerId);
    if (unpaid.length === 0) return null;
    const total = unpaid.reduce((s, l) => s + (Number(l.balance) || 0), 0);
    return (
      <span className="m-debt" style={{ marginTop: 4 }}>
        <Icon name="alert" size={11} />
        {unpaid.length} unpaid loan{unpaid.length > 1 ? "s" : ""} · {fmtCur(total)}
      </span>
    );
  };

  // Each page reads its OWN book — nothing is shared between the groups:
  // the Loans page shows the loan_customers collection, the Savings page
  // shows customers. Separate lists, separate IDs, separate features.
  const photoCol = registry === "loan" ? "loan_customers" : "customers";
  const customersList = sourceList;
  const filtered = customersList.filter(
    (c) =>
      c?.status === tab &&
      (c?.name?.toLowerCase().includes(search.toLowerCase()) ||
        c?.memberId?.toLowerCase().includes(search.toLowerCase()) ||
        String(c?.phone ?? "").includes(search))
  );

  const handleDeactivate = async (id) => {
    const r = await deactivateCustomer(id, registry);
    showToast(
      r.success ? "Customer deactivated" : r.error || "Failed to deactivate",
      r.success ? "success" : "error"
    );
  };

  const handleReactivate = async (id) => {
    const r = await reactivateCustomer(id, registry);
    showToast(
      r.success ? "Customer reactivated" : r.error || "Failed to reactivate",
      r.success ? "success" : "error"
    );
  };

  // Permanent delete — only reachable from the Inactive tab, and blocked
  // server-side when the member still has money records on file.
  const handleDelete = async (id) => {
    const r = await deleteCustomerRecord(id, registry);
    showToast(
      r.success ? "Customer deleted" : r.error || "Failed to delete",
      r.success ? "success" : "error"
    );
  };

  const handleSaveCustomAmount = async () => {
    if (!amountVal || isNaN(amountVal) || Number(amountVal) < 0) {
      return showToast("Enter a valid amount", "error");
    }
    setSavingAmount(true);
    const res = await updateCustomer(editAmountCust.id, { customAmount: Number(amountVal) });
    setSavingAmount(false);

    if (res.success) {
      showToast(`Savings target for ${editAmountCust.name} updated!`, "success");
      setEditAmountCust(null);
    } else {
      showToast(res.error || "Failed to update amount", "error");
    }
  };

  const activeCount = customersList.filter((c) => c?.status === "active").length;
  const inactiveCount = customersList.filter((c) => c?.status === "inactive").length;

  return (
    <div>
      {/* Search + primary action */}
      <div className="page-actions">
        <div className="search-box">
          <Icon name="search" size={16} />
          <input
            style={styles.searchInput}
            placeholder="Search by name, ID, or phone…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <button
          style={styles.btnPrimary}
          onClick={() => setModal({ type: "newCustomer", registry })}
        >
          <Icon name="plus" size={16} /> New Customer
        </button>
      </div>

      {/* Segmented pill tabs */}
      <PageTabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "active", label: `Active (${activeCount})` },
          { value: "inactive", label: `Inactive (${inactiveCount})` },
        ]}
      />

      {/* Mobile: minimal cards · Desktop: full table */}
      {isMobile ? (
        <div className="m-list">
          {filtered.length === 0 ? (
            <EmptyState>No customers found</EmptyState>
          ) : (
            filtered.map((c) => {
              const hasDebt = registry === "loan" && getActiveLoans(c.id).length > 0;
              const photoUrl = getPhotoUrl({ ...c, collectionId: photoCol });
              return (
                <button
                  key={c.id}
                  type="button"
                  className="m-item"
                  onClick={() => setDetailId(c.id)}
                >
                  <Avatar name={c.name} id={c.id} photoUrl={photoUrl} dot={hasDebt} />
                  <div className="m-item-main">
                    <div className="m-item-name">{c.name}</div>
                    <div className="m-item-meta">{c.memberId}</div>
                  </div>
                  <span className="m-chev">
                    <Icon name="chevron" size={18} />
                  </span>
                </button>
              );
            })
          )}
        </div>
      ) : (
        <div style={{ ...styles.card, padding: 0 }}>
          <div style={{ overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
            <table style={{ ...styles.table, minWidth: registry === "loan" ? "860px" : "1100px" }}>
              <thead>
                <tr>
                  {(registry === "loan"
                    ? ["Photo", "ID", "Name", "Phone", "Joined", "Status", "Actions"]
                    : ["Photo", "ID", "Name", "Phone", "Joined", "Savings", "Custom Amt", "Status", "Actions"]
                  ).map((h) => (
                    <th key={h} style={{ ...styles.th, whiteSpace: "nowrap" }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td
                      colSpan={registry === "loan" ? 7 : 9}
                      style={{ ...styles.td, textAlign: "center", color: "var(--text-subtle)", padding: 32 }}
                    >
                      No customers found
                    </td>
                  </tr>
                ) : (
                  filtered.map((c) => (
                    <tr key={c.id} style={styles.tr}>
                      <td style={styles.td}>
                        <Avatar
                          name={c.name}
                          id={c.id}
                          photoUrl={getPhotoUrl({ ...c, collectionId: photoCol })}
                          size={36}
                        />
                      </td>
                      <td style={{ ...styles.td, whiteSpace: "nowrap" }}>
                        <span style={styles.badge}>{c.memberId}</span>
                      </td>
                      <td style={styles.td}>
                        <span style={{ fontWeight: 600, display: "block" }}>{c.name}</span>
                        {registry === "loan" && <DebtBadge customerId={c.id} />}
                      </td>
                      <td style={{ ...styles.td, whiteSpace: "nowrap" }}>{c.phone}</td>
                      <td style={{ ...styles.td, whiteSpace: "nowrap" }}>{fmtDate(c.joined)}</td>
                      {registry !== "loan" && (
                        <td style={{ ...styles.td, whiteSpace: "nowrap" }}>
                          <span style={{ color: "#001878", fontWeight: 600 }}>{fmtCur(c.savings || 0)}</span>
                        </td>
                      )}
                      {registry !== "loan" && (
                      <td style={{ ...styles.td, whiteSpace: "nowrap" }}>
                        {/* Tellers may set/edit the custom amount too — it is
                            the slot size their first-cycle deposit needs. */}
                        {c.customAmount ? (
                          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                            <span style={{ fontWeight: 600, color: "#0f172a" }}>{fmtCur(c.customAmount)}</span>
                            <button
                              style={{ background: "rgba(59,130,246,0.1)", color: "#001878", border: "none", borderRadius: 4, padding: "2px 6px", cursor: "pointer", fontSize: 11 }}
                              onClick={() => {
                                setEditAmountCust(c);
                                setAmountVal(c.customAmount || "");
                              }}
                              title="Edit Custom Amount"
                            >
                              ✎ Edit
                            </button>
                          </div>
                        ) : (
                          <button
                            style={{ background: "#f1f5f9", color: "#64748b", border: "1px dashed #cbd5e1", borderRadius: 6, padding: "4px 8px", cursor: "pointer", fontSize: 12, fontWeight: 600 }}
                            onClick={() => {
                              setEditAmountCust(c);
                              setAmountVal("");
                            }}
                          >
                            + Set Amount
                          </button>
                        )}
                      </td>
                      )}
                      <td style={{ ...styles.td, whiteSpace: "nowrap" }}>
                        <StatusPill status={c.status} />
                      </td>
                      <td style={{ ...styles.td, whiteSpace: "normal", minWidth: "160px" }}>
                        <button className="m-mini" onClick={() => setDetailId(c.id)}>
                          View
                        </button>
                        {userRole !== "teller" && (tab === "active" ? (
                          <button
                            className="m-mini danger"
                            onClick={() =>
                              setConfirm({
                                message: `Deactivate ${c.name}?`,
                                action: () => handleDeactivate(c.id),
                              })
                            }
                          >
                            Deactivate
                          </button>
                        ) : (
                          <>
                            <button className="m-mini success" onClick={() => handleReactivate(c.id)}>
                              Reactivate
                            </button>
                            <button
                              className="m-mini danger"
                              onClick={() =>
                                setConfirm({
                                  message: `Delete ${c.name} permanently? This cannot be undone.`,
                                  action: () => handleDelete(c.id),
                                })
                              }
                            >
                              Delete
                            </button>
                          </>
                        ))}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Detail sheet — full-screen on mobile, centered dialog on desktop */}
      <DetailSheet
        open={!!detailCust}
        title="Customer Details"
        onClose={() => setDetailId(null)}
      >
        {detailCust && (
          <CustomerDetail
            customer={detailCust}
            book={registry}
            onClose={() => setDetailId(null)}
            onEdit={(c) => {
              setDetailId(null);
              setModal({ type: "editCustomer", data: c, book: registry });
            }}
            canManage={userRole !== "teller"}
            showToast={showToast}
            onViewCycles={onViewCycles}
          />
        )}
      </DetailSheet>

      {/* Confirm dialog */}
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

      {/* Quick Edit Custom Amount Modal (desktop table) */}
      {editAmountCust && (
        <div style={styles.overlay} onClick={() => setEditAmountCust(null)}>
          <div style={{ ...styles.modal, maxWidth: 380 }} onClick={(e) => e.stopPropagation()}>
            <button style={styles.modalClose} onClick={() => setEditAmountCust(null)}>
              <Icon name="x" size={18} />
            </button>
            <h2 style={styles.modalTitle}>Set Savings Amount</h2>
            <p style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 16 }}>
              Set a fixed amount this customer pays per deposit (e.g., GHS 20). Leave blank if they
              pay variable amounts.
            </p>

            <label style={styles.label}>Custom Amount (GHS)</label>
            <input
              type="number"
              style={{ ...styles.input, marginBottom: 16 }}
              value={amountVal}
              onChange={(e) => setAmountVal(e.target.value)}
              placeholder="e.g. 20"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSaveCustomAmount();
              }}
            />

            <div style={styles.modalActions}>
              <button style={styles.btnSecondary} onClick={() => setEditAmountCust(null)}>
                Cancel
              </button>
              <button
                style={{ ...styles.btnPrimary, background: "#001878", opacity: savingAmount ? 0.7 : 1 }}
                onClick={handleSaveCustomAmount}
                disabled={savingAmount}
              >
                {savingAmount ? "Saving…" : "Save Amount"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
