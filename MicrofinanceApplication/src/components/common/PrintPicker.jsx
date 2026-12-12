import { useEffect } from "react";
import Icon from "./Icon";

/**
 * PrintPicker — modal document chooser (icon + label list).
 * Self-contained: overlay + card use inline styles (the app's other
 * modals style themselves via styles.overlay / savingsStyle.css — this
 * component must work on ANY page, so it depends on nothing else).
 */
export default function PrintPicker({ open, title = "Select document to print", items = [], onClose }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1200,
        background: "rgba(15, 23, 42, 0.55)",
        backdropFilter: "blur(3px)",
        WebkitBackdropFilter: "blur(3px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "var(--bg-card, #ffffff)",
          color: "var(--text-primary, #0f172a)",
          borderRadius: 18,
          width: "100%",
          maxWidth: 420,
          maxHeight: "85vh",
          overflowY: "auto",
          padding: "20px 20px 18px",
          boxShadow: "0 24px 60px rgba(15, 23, 42, 0.30)",
          fontFamily: "inherit",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            marginBottom: 14,
          }}
        >
          <h2
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: 16,
              fontWeight: 800,
              margin: 0,
              color: "var(--text-primary, #0f172a)",
            }}
          >
            <Icon name="printer" size={18} /> {title}
          </h2>
          <button
            onClick={onClose}
            aria-label="Close"
            style={{
              border: "none",
              background: "transparent",
              cursor: "pointer",
              padding: 6,
              borderRadius: 8,
              color: "var(--text-subtle, #64748b)",
              display: "flex",
              alignItems: "center",
            }}
          >
            <Icon name="x" size={18} />
          </button>
        </div>
        <div className="pp-list">
          {items.map((it, i) => (
            <button
              key={it.label + i}
              type="button"
              className="pp-item"
              disabled={it.disabled}
              onClick={() => {
                onClose?.();
                if (it.onClick) it.onClick();
              }}
            >
              <span className="pp-ico" aria-hidden>
                <Icon name={it.icon || "file-text"} size={18} />
              </span>
              <span className="pp-text">
                <strong>{it.label}</strong>
                {it.desc ? <small>{it.desc}</small> : null}
              </span>
              <span className="pp-go" aria-hidden>
                <Icon name="chevron" size={16} />
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
