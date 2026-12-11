import { useState } from "react";
import { useApp } from "../contexts/AppContext";
import { styles } from "../utils/styles";
import Icon from "../components/common/Icon";
import pb from "../services/pocketbase";
import { fmtCur } from "../utils/formatters";

/**
 * Dedicated settings page for TELLERS (header user menu → Settings).
 * Shows their own account details, their transaction limits (read-only),
 * and a change-password form that verifies the current password first.
 * Admins/managers keep the full System Settings page — App.jsx picks this
 * component whenever role === "teller", so the admin page can never render
 * for a teller.
 */
export default function TellerSettings({ showToast }) {
  const { currentUser, settings } = useApp();

  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [pwErr, setPwErr] = useState("");
  const [busy, setBusy] = useState(false);

  const dailyLimit = Number(settings?.tellerDailyLimit || 0);
  const threshold = Number(settings?.tellerApprovalThreshold || 0);
  const role = (currentUser?.role || "teller").toUpperCase();

  const changePassword = async () => {
    setPwErr("");
    if (!curPw || !newPw || !confirmPw) {
      setPwErr("Fill in all three fields.");
      return;
    }
    if (newPw.length < 6) {
      setPwErr("New password must be at least 6 characters.");
      return;
    }
    if (newPw !== confirmPw) {
      setPwErr("New passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      // Verify the current password first — same gate as the balance lock
      const v = await pb.login(currentUser?.username || "", curPw);
      if (!v.success) {
        setPwErr("Current password is incorrect.");
        return;
      }
      const r = await pb.updateUserAccount(currentUser?.id, { password: newPw });
      if (r.success) {
        setCurPw("");
        setNewPw("");
        setConfirmPw("");
        showToast?.("Password changed successfully");
      } else {
        setPwErr(r.error || "Could not change the password.");
      }
    } finally {
      setBusy(false);
    }
  };

  const inputStyle = {
    width: "100%",
    padding: "10px 12px",
    border: "1px solid var(--border)",
    borderRadius: 8,
    fontSize: 14,
    background: "var(--bg-card)",
    color: "var(--text-primary)",
    boxSizing: "border-box",
  };

  const Row = ({ label, children }) => (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 12,
        fontSize: 14,
        padding: "6px 0",
      }}
    >
      <span style={{ color: "var(--text-secondary)" }}>{label}</span>
      <span style={{ fontWeight: 600, color: "var(--text-primary)", textAlign: "right" }}>
        {children}
      </span>
    </div>
  );

  return (
    <div data-testid="teller-settings">
      {/* ── Account ── */}
      <div style={{ ...styles.card, maxWidth: 560, marginBottom: 16 }}>
        <h3 style={styles.cardTitle}>
          <Icon name="user" size={15} /> Account
        </h3>
        <Row label="Name">{currentUser?.name || "—"}</Row>
        <Row label="Role">
          <span
            style={{
              background: "#e7f6f1",
              color: "#178361",
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: 0.4,
              padding: "3px 10px",
              borderRadius: 999,
            }}
          >
            {role}
          </span>
        </Row>
        <Row label="Username">{currentUser?.username || "—"}</Row>
      </div>

      {/* ── Limits (read-only) ── */}
      <div style={{ ...styles.card, maxWidth: 560, marginBottom: 16 }}>
        <h3 style={styles.cardTitle}>
          <Icon name="coins" size={15} /> Your Transaction Limits
        </h3>
        <Row label="Daily limit">
          {dailyLimit > 0 ? fmtCur(dailyLimit) : "Unlimited"}
        </Row>
        <Row label="Supervisor approval">
          {threshold > 0 ? `Required above ${fmtCur(threshold)}` : "Not required"}
        </Row>
        <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 8 }}>
          These limits are set by your administrator.
        </div>
      </div>

      {/* ── Change password ── */}
      <div style={{ ...styles.card, maxWidth: 560 }}>
        <h3 style={styles.cardTitle}>
          <Icon name="edit" size={15} /> Change Password
        </h3>
        {pwErr && (
          <div
            data-testid="teller-pw-error"
            style={{ color: "#dc2626", fontSize: 13, marginBottom: 10 }}
          >
            {pwErr}
          </div>
        )}
        <div style={{ display: "grid", gap: 10, marginBottom: 12 }}>
          <input
            type="password"
            data-testid="teller-pw-current"
            placeholder="Your current password"
            value={curPw}
            onChange={(e) => { setCurPw(e.target.value); setPwErr(""); }}
            style={inputStyle}
          />
          <input
            type="password"
            data-testid="teller-pw-new"
            placeholder="New password"
            value={newPw}
            onChange={(e) => { setNewPw(e.target.value); setPwErr(""); }}
            style={inputStyle}
          />
          <input
            type="password"
            data-testid="teller-pw-confirm"
            placeholder="Repeat new password"
            value={confirmPw}
            onChange={(e) => { setConfirmPw(e.target.value); setPwErr(""); }}
            onKeyDown={(e) => e.key === "Enter" && changePassword()}
            style={inputStyle}
          />
        </div>
        <button
          data-testid="teller-pw-save"
          onClick={changePassword}
          disabled={busy}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            background: "#178361",
            color: "#fff",
            border: "none",
            padding: "11px 18px",
            borderRadius: 12,
            fontSize: 14,
            fontWeight: 700,
            cursor: busy ? "wait" : "pointer",
            boxShadow: "0 6px 16px rgba(23, 131, 97, 0.28)",
          }}
        >
          {busy ? "…" : "Update Password"}
        </button>
      </div>
    </div>
  );
}
