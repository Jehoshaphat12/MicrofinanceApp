import { styles } from "../../utils/styles";

export default function ConfirmDialog({ message, onConfirm, onCancel }) {
  return (
    <div style={styles.overlay} onClick={onCancel} data-testid="confirm-dialog">
      <div
        style={{ ...styles.modal, maxWidth: 380 }}
        onClick={e => e.stopPropagation()}
      >
        <p style={{ fontSize: 16, fontWeight: 600, color: "var(--text-primary)", marginBottom: 8 }}>
          Confirm Action
        </p>
        <p style={{ fontSize: 14, color: "var(--text-muted)", marginBottom: 24 }}>{message}</p>
        <div style={styles.modalActions}>
          <button style={styles.btnSecondary} onClick={onCancel}>Cancel</button>
          <button
            style={{ ...styles.btnPrimary, background: "#ef4444" }}
            onClick={onConfirm}
          >
            Confirm
          </button>
        </div>
      </div>
    </div>
  );
}
