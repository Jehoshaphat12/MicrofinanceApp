/**
 * CustomerDetail — the customer profile body used by:
 *  · the full-screen DetailSheet on the Customers page (mobile + desktop)
 *  · the viewCustomer modal in Modal.jsx
 *
 * Layout follows the mobile redesign: profile head → stat grid →
 * detail rows → unpaid-loan cards → sheet actions.
 */
import { useState } from "react";
import { useApp } from "../../contexts/AppContext.jsx";
import Icon from "../common/Icon.jsx";
import { Avatar, StatusPill } from "../common/MobileUI.jsx";
import { getPhotoUrl } from "../common/PhotoUpload.jsx";
import { fmtCur, fmtDate } from "../../utils/formatters";

export default function CustomerDetail({ customer, onClose, onEdit, showToast }) {
  const { loans, deactivateCustomer, reactivateCustomer, updateCustomer } = useApp();

  const [editingAmount, setEditingAmount] = useState(false);
  const [amountVal, setAmountVal] = useState("");
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const [saving, setSaving] = useState(false);

  const c = customer;
  const photoUrl = getPhotoUrl({ ...c, collectionId: "customers" });
  const unpaid = (loans || []).filter(
    (l) => l.customerId === c.id && ["active", "overdue"].includes(l.status)
  );
  const totalDebt = unpaid.reduce((s, l) => s + (Number(l.balance) || 0), 0);

  const handleSaveAmount = async () => {
    const val = Number(amountVal);
    if (amountVal === "" || isNaN(val) || val < 0) {
      return showToast?.("Enter a valid amount", "error");
    }
    setSaving(true);
    const res = await updateCustomer(c.id, { customAmount: val });
    setSaving(false);
    if (res.success) {
      showToast?.(`Savings target for ${c.name} updated!`, "success");
      setEditingAmount(false);
    } else {
      showToast?.(res.error || "Failed to update amount", "error");
    }
  };

  const handleToggleStatus = async () => {
    if (c.status === "active" && !confirmDeactivate) {
      setConfirmDeactivate(true);
      return;
    }
    const fn = c.status === "active" ? deactivateCustomer : reactivateCustomer;
    const r = await fn(c.id);
    showToast?.(
      r.success
        ? `Customer ${c.status === "active" ? "deactivated" : "reactivated"}`
        : r.error || "Action failed",
      r.success ? "success" : "error"
    );
    if (r.success) setConfirmDeactivate(false);
  };

  const amountBlock = editingAmount ? (
    <div className="m-amount-edit">
      <input
        type="number"
        inputMode="decimal"
        placeholder="e.g. 20"
        value={amountVal}
        autoFocus
        onChange={(e) => setAmountVal(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && handleSaveAmount()}
      />
      <button className="m-mini" onClick={handleSaveAmount} disabled={saving}>
        {saving ? "…" : "Save"}
      </button>
      <button className="m-mini danger" onClick={() => setEditingAmount(false)}>
        Cancel
      </button>
    </div>
  ) : (
    <div className="m-detail-value">
      {c.customAmount ? fmtCur(c.customAmount) : <span className="muted">Not set</span>}
      <button
        className="m-link-btn"
        onClick={() => {
          setAmountVal(c.customAmount ?? "");
          setEditingAmount(true);
        }}
      >
        <Icon name="edit" size={11} /> Edit
      </button>
    </div>
  );

  return (
    <div>
      {/* Profile head */}
      <div className="m-profile-head">
        <Avatar name={c.name} id={c.id} photoUrl={photoUrl} size={76} dot={unpaid.length > 0} />
        <h2>{c.name}</h2>
        <div className="m-meta">
          <span>{c.memberId}</span>
          <StatusPill status={c.status} />
        </div>
      </div>

      {/* Stat grid */}
      <div className="m-stat-grid">
        <div className="m-stat">
          <span className="m-stat-label">Savings</span>
          <span className="m-stat-value green">{fmtCur(c.savings || 0)}</span>
        </div>
        <div className="m-stat">
          <span className="m-stat-label">Shares</span>
          <span className="m-stat-value purple">{fmtCur(c.shares || 0)}</span>
        </div>
      </div>

      {/* Details */}
      <div className="m-section-title">
        <span>Details</span>
        {onEdit && (
          <button className="m-link-btn" onClick={() => onEdit(c)}>
            <Icon name="edit" size={11} /> Edit Customer
          </button>
        )}
      </div>
      <div className="m-detail-row">
        <span className="m-detail-label">Phone</span>
        <span className="m-detail-value">{c.phone || "—"}</span>
      </div>
      <div className="m-detail-row">
        <span className="m-detail-label">Joined</span>
        <span className="m-detail-value">{fmtDate(c.joined)}</span>
      </div>
      <div className="m-detail-row">
        <span className="m-detail-label">National ID</span>
        <span className="m-detail-value">{c.nationalId || "—"}</span>
      </div>
      <div className="m-detail-row">
        <span className="m-detail-label">Address</span>
        <span className="m-detail-value">{c.address || "—"}</span>
      </div>
      <div className="m-detail-row">
        <span className="m-detail-label">Next of Kin</span>
        <span className="m-detail-value">{c.nextOfKin || "—"}</span>
      </div>
      <div
        className="m-detail-row"
        style={{ alignItems: editingAmount ? "flex-start" : "center" }}
      >
        <span
          className="m-detail-label"
          style={{ paddingTop: editingAmount ? 11 : 0 }}
        >
          Custom amount
        </span>
        {amountBlock}
      </div>

      {/* Unpaid loans */}
      {unpaid.length > 0 && (
        <>
          <div className="m-section-title">
            <span>Unpaid loans</span>
            <span className="m-count">{unpaid.length}</span>
          </div>
          {unpaid.map((l) => (
            <div key={l.id} className="m-loan-item">
              <div>
                <div className="l-name">Loan {l.loanId}</div>
                <div className="l-sub">
                  {l.status === "overdue" ? "Overdue · " : ""}
                  {Number(l.amount || 0) - Number(l.balance || 0) > 0
                    ? `${fmtCur(Number(l.amount) - Number(l.balance))} repaid`
                    : "No repayment yet"}
                </div>
              </div>
              <div className="l-amt">{fmtCur(l.balance || 0)}</div>
            </div>
          ))}
          <div className="m-detail-row" style={{ borderBottom: "none", paddingTop: 4 }}>
            <span className="m-detail-label">Total owed</span>
            <span className="m-detail-value" style={{ color: "#dc2626" }}>
              {fmtCur(totalDebt)}
            </span>
          </div>
        </>
      )}

      {/* Sheet actions */}
      <div className="m-sheet-actions">
        <button className="m-btn m-btn-secondary" onClick={onClose}>
          Close
        </button>
        {c.status === "active" ? (
          <button
            className={`m-btn ${confirmDeactivate ? "m-btn-danger" : "m-btn-danger"}`}
            style={confirmDeactivate ? { outline: "2px solid #fecaca" } : undefined}
            onClick={handleToggleStatus}
          >
            {confirmDeactivate ? "Tap again to confirm" : "Deactivate"}
          </button>
        ) : (
          <button className="m-btn m-btn-success" onClick={handleToggleStatus}>
            Reactivate
          </button>
        )}
      </div>
    </div>
  );
}
