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
import pb from "../../services/pocketbase";
import { getCycleState } from "../../utils/savingsCycles";
import Icon from "../common/Icon.jsx";
import { Avatar, StatusPill, PageTabs } from "../common/MobileUI.jsx";
import { getPhotoUrl } from "../common/PhotoUpload.jsx";
import { fmtCur, fmtDate } from "../../utils/formatters";
import { printLoansReport } from "../../utils/exportExcel";

export default function CustomerDetail({ customer, onClose, onEdit, showToast, canManage = true, book = "savings", onViewCycles }) {
  const {
    loans, deactivateCustomer, reactivateCustomer, deleteCustomerRecord, updateCustomer,
    userRole, refreshData, settings,
  } = useApp();
  const isLoanBook = book === "loan";

  const [editingAmount, setEditingAmount] = useState(false);
  const [amountVal, setAmountVal] = useState("");
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);

  // Loan history view (loan book) — the detail sheet shows either the
  // profile details or the member's full loan history, printable.
  const [detailTab, setDetailTab] = useState("details");

  // Balance editor — locked by default; unlocking re-asks the logged-in
  // admin's OWN password (non-admins are refused outright).
  const [balUnlock, setBalUnlock] = useState(false);
  const [balEditing, setBalEditing] = useState(false);
  const [balVal, setBalVal] = useState("");
  const [pwVal, setPwVal] = useState("");
  const [pwErr, setPwErr] = useState("");
  const [balBusy, setBalBusy] = useState(false);

  const c = customer;
  const balLocked = c.balanceLocked !== false;
  const photoUrl = getPhotoUrl({ ...c, collectionId: isLoanBook ? "loan_customers" : "customers" });
  const unpaid = isLoanBook ? (loans || []).filter(
    (l) => l.customerId === c.id && ["active", "overdue"].includes(l.status)
  ) : [];
  const totalDebt = unpaid.reduce((s, l) => s + (Number(l.balance) || 0), 0);
  // Every loan this member has EVER taken (loan book only) — shown on the
  // Loan history tab and printable as a one-member portfolio report.
  const allLoans = isLoanBook
    ? (loans || [])
        .filter((l) => l.customerId === c.id)
        .sort((a, b) => String(a.loanId || "").localeCompare(String(b.loanId || "")))
    : [];
  const totalBorrowed = allLoans.reduce((s, l) => s + (Number(l.amount) || 0), 0);
  const handlePrintHistory = () =>
    printLoansReport({
      loans: allLoans,
      customers: [c],
      title: "Loan History",
      periodLabel: `${c.name} (${c.memberId || "—"}) · all loans`,
      settings: settings || {},
    });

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

  const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

  const handleUnlockRequest = () => {
    if (userRole !== "admin") {
      showToast?.("Only an admin can edit account balances", "error");
      return;
    }
    setPwVal("");
    setPwErr("");
    setBalUnlock(true);
  };

  const handleVerifyPw = async () => {
    if (!pwVal) return setPwErr("Enter your password");
    setBalBusy(true);
    const r = await pb.reauth(pwVal);
    setBalBusy(false);
    if (!r.success) return setPwErr("Wrong password — access denied");
    // Verified against the logged-in admin's own credentials → unlock.
    const up = await updateCustomer(c.id, { balanceLocked: false });
    if (!up.success) return showToast?.(up.error || "Could not unlock balance editing", "error");
    setBalUnlock(false);
    setPwVal("");
    setPwErr("");
    setBalVal(String(c.savings ?? 0));
    setBalEditing(true);
  };

  // Saving adjusts this member's "opening" transaction so the
  // transaction-derived balance equals the typed total — full audit trail,
  // never a silent overwrite of the ledger.
  const handleSaveBalance = async (lockAfter) => {
    const target = Number(balVal);
    if (balVal === "" || isNaN(target) || target < 0) {
      return showToast?.("Enter a valid balance", "error");
    }
    setBalBusy(true);
    try {
      const all = await pb.getSavingsTransactions();
      if (!all.success) return showToast?.(all.error || "Could not load transactions", "error");
      const txs = (all.data || []).filter((t) => t.customerId === c.id);
      const nonOpen = txs.filter((t) => t.type !== "opening");
      // Same maths every screen uses — the opening entry is what we adjust.
      const nonOpenBal = getCycleState(nonOpen).txBalance;
      const openingAmt = round2(target - nonOpenBal);
      if (openingAmt < 0) {
        return showToast?.(
          `Balance can't go below the member's transaction balance (${fmtCur(nonOpenBal)})`,
          "error"
        );
      }
      const opens = txs
        .filter((t) => t.type === "opening")
        .sort(
          (a, b) =>
            String(b.date || "").localeCompare(String(a.date || "")) ||
            String(b.created || "").localeCompare(String(a.created || ""))
        );
      if (opens.length) {
        const up = await pb.updateSavingsTransaction(opens[0].id, {
          amount: openingAmt,
          balanceAfter: openingAmt,
          description: "Opening balance (adjusted from member details)",
        });
        if (!up.success) return showToast?.(up.error || "Could not update opening balance", "error");
      } else if (openingAmt > 0) {
        const today = new Date().toISOString().slice(0, 10);
        const cr = await pb.createSavingsTransaction({
          customerId: c.id,
          memberId: c.memberId,
          customerName: c.name,
          type: "opening",
          amount: openingAmt,
          balanceAfter: openingAmt,
          date: today,
          created: new Date().toISOString(),
          updated: new Date().toISOString(),
          description: "Opening balance (set from member details)",
        });
        if (!cr.success) return showToast?.(cr.error || "Could not record opening balance", "error");
      }
      const up = await updateCustomer(c.id, {
        savings: round2(target),
        ...(lockAfter ? { balanceLocked: true } : {}),
      });
      if (!up.success) return showToast?.(up.error || "Could not save balance", "error");
      // Close the editor FIRST so the locked state is on screen, then reload
      // txs so every page shows the adjusted balance at once.
      setBalEditing(false);
      setBalVal("");
      await refreshData({ silent: true });
      showToast?.(
        lockAfter
          ? `Balance saved and locked at ${fmtCur(target)}`
          : `Balance updated to ${fmtCur(target)}`,
        "success"
      );
    } finally {
      setBalBusy(false);
    }
  };

  const handleToggleStatus = async () => {
    if (c.status === "active" && !confirmDeactivate) {
      setConfirmDeactivate(true);
      return;
    }
    const fn = c.status === "active" ? deactivateCustomer : reactivateCustomer;
    const r = await fn(c.id, book);
    showToast?.(
      r.success
        ? `Customer ${c.status === "active" ? "deactivated" : "reactivated"}`
        : r.error || "Action failed",
      r.success ? "success" : "error"
    );
    if (r.success) setConfirmDeactivate(false);
  };

  // Delete — only offered on deactivated members; money records block it.
  const handleDelete = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    const r = await deleteCustomerRecord(c.id, book);
    showToast?.(
      r.success ? "Customer deleted" : r.error || "Delete failed",
      r.success ? "success" : "error"
    );
    if (r.success) {
      setConfirmDelete(false);
      onClose?.();
    }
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

      {/* Loan book: profile details ⇄ full loan history (printable) */}
      {isLoanBook && (
        <PageTabs
          value={detailTab}
          onChange={setDetailTab}
          tabs={[
            { value: "details", label: "Details" },
            { value: "history", label: `Loan history (${allLoans.length})` },
          ]}
        />
      )}
      {(!isLoanBook || detailTab === "details") && (
      <>

      {/* Stat grid — savings book only. The savings balance doubles as the
          shortcut into the member's cycles view (when the host page provides
          onViewCycles). */}
      {!isLoanBook && (
      <div className="m-stat-grid">
        <div
          className="m-stat"
          data-testid={onViewCycles ? "savings-stat-link" : undefined}
          onClick={onViewCycles ? () => onViewCycles(c) : undefined}
          role={onViewCycles ? "button" : undefined}
          tabIndex={onViewCycles ? 0 : undefined}
          onKeyDown={onViewCycles ? (e) => { if (e.key === "Enter") onViewCycles(c); } : undefined}
          title={onViewCycles ? "View cycles" : undefined}
          style={onViewCycles ? { cursor: "pointer" } : undefined}
        >
          <span className="m-stat-label">Savings{onViewCycles ? " →" : ""}</span>
          <span className="m-stat-value green">{fmtCur(c.savings || 0)}</span>
        </div>
      </div>
      )}

      {/* Account balance — password-gated editor (savings book only) */}
      {!isLoanBook && (
      <>
      <div className="m-section-title">
        <span>Account balance</span>
        <span className="m-count">{balLocked ? "locked" : "unlocked"}</span>
      </div>
      <div className="m-detail-row" style={{ alignItems: "center" }}>
        <span className="m-detail-label">Savings balance</span>
        <div
          className="m-detail-value"
          style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}
        >
          {balEditing ? (
            <>
              <input
                type="number"
                step="0.01"
                min="0"
                autoFocus
                value={balVal}
                onChange={(e) => setBalVal(e.target.value)}
                style={{ width: 130 }}
              />
              <button
                className="m-mini"
                onClick={() => handleSaveBalance(false)}
                disabled={balBusy}
              >
                {balBusy ? "…" : "Save"}
              </button>
              <button
                className="m-mini"
                onClick={() => handleSaveBalance(true)}
                disabled={balBusy}
              >
                Save &amp; Lock
              </button>
              <button
                className="m-mini danger"
                onClick={() => {
                  setBalEditing(false);
                  setBalVal("");
                }}
              >
                Cancel
              </button>
            </>
          ) : (
            <>
              {fmtCur(c.savings || 0)}
              <button
                className="m-link-btn"
                onClick={
                  balLocked
                    ? handleUnlockRequest
                    : () => {
                        setBalVal(String(c.savings ?? 0));
                        setBalEditing(true);
                      }
                }
              >
                <Icon name="edit" size={11} /> {balLocked ? "Edit balance" : "Edit"}
              </button>
            </>
          )}
        </div>
      </div>
      {balUnlock && (
        <div className="m-amount-edit">
          <input
            type="password"
            placeholder="Your admin password"
            value={pwVal}
            autoFocus
            onChange={(e) => {
              setPwVal(e.target.value);
              setPwErr("");
            }}
            onKeyDown={(e) => e.key === "Enter" && handleVerifyPw()}
          />
          <button className="m-mini" onClick={handleVerifyPw} disabled={balBusy}>
            {balBusy ? "…" : "Unlock"}
          </button>
          <button
            className="m-mini danger"
            onClick={() => {
              setBalUnlock(false);
              setPwErr("");
            }}
          >
            Cancel
          </button>
          {pwErr && (
            <span style={{ color: "#dc2626", fontSize: 12 }}>{pwErr}</span>
          )}
        </div>
      )}
      {balEditing && (
        <div className="m-detail-row">
          <span className="m-detail-label">How it works</span>
          <span
            className="m-detail-value"
            style={{ fontSize: 12, color: "var(--text-subtle)" }}
          >
            Saving adjusts this member's opening-balance entry (kept in the
            audit trail) so the transaction total equals the amount you type.
          </span>
        </div>
      )}
      </>
      )}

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
      {!isLoanBook && (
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
      )}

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
      </>)}

      {/* Loan history — every loan this member has ever taken (loan book) */}
      {isLoanBook && detailTab === "history" && (
        <div data-testid="loan-history">
          <div className="m-section-title">
            <span>Loan history</span>
            <span className="m-count">
              {allLoans.length} loan{allLoans.length === 1 ? "" : "s"}
            </span>
          </div>
          {allLoans.length === 0 ? (
            <div className="m-detail-row">
              <span className="m-detail-value muted">No loans on file yet.</span>
            </div>
          ) : (
            <>
              {allLoans.map((l) => (
                <div key={l.id} className="m-loan-item">
                  <div>
                    <div className="l-name">Loan {l.loanId}</div>
                    <div className="l-sub">
                      {l.disbursed ? fmtDate(l.disbursed) : "Pending"} ·{" "}
                      {fmtCur(Number(l.amount) || 0)} principal ·{" "}
                      {fmtCur(Math.max(0, Number(l.amount || 0) - Number(l.balance || 0)))} repaid
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div className="l-amt">{fmtCur(Number(l.balance) || 0)}</div>
                    <StatusPill status={l.status} />
                  </div>
                </div>
              ))}
              <div className="m-detail-row" style={{ borderBottom: "none", paddingTop: 4 }}>
                <span className="m-detail-label">Total borrowed</span>
                <span className="m-detail-value">{fmtCur(totalBorrowed)}</span>
              </div>
              <div className="m-sheet-actions">
                <button
                  className="m-btn m-btn-secondary"
                  data-testid="print-loan-history"
                  onClick={handlePrintHistory}
                >
                  Print loan history
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Sheet actions */}
      <div className="m-sheet-actions">
        <button className="m-btn m-btn-secondary" onClick={onClose}>
          Close
        </button>
        {canManage && (c.status === "active" ? (
          <button
            className={`m-btn ${confirmDeactivate ? "m-btn-danger" : "m-btn-danger"}`}
            style={confirmDeactivate ? { outline: "2px solid #fecaca" } : undefined}
            onClick={handleToggleStatus}
          >
            {confirmDeactivate ? "Tap again to confirm" : "Deactivate"}
          </button>
        ) : (
          <>
            <button className="m-btn m-btn-success" onClick={handleToggleStatus}>
              Reactivate
            </button>
            <button
              className={`m-btn m-btn-danger`}
              style={confirmDelete ? { outline: "2px solid #fecaca" } : undefined}
              onClick={handleDelete}
            >
              {confirmDelete ? "Tap again to delete" : "Delete"}
            </button>
          </>
        ))}
      </div>
    </div>
  );
}
