/**
 * MobileUI — shared building blocks for the mobile-first design system.
 *
 * Design principles (from the Customers redesign):
 *  · card lists on mobile, tables on desktop (≥768px)
 *  · full-screen slide-up sheets for details (centered dialog on desktop)
 *  · solid-colour avatars, never gradients
 *  · 44px touch targets, 12–14px radii, chevrons for affordance
 */
import { useState, useEffect, useCallback, useRef } from "react";
import Icon from "./Icon.jsx";
import { avatarColor } from "../../utils/mobile.js";

/**
 * Avatar — photo when available, otherwise a solid-colour initial.
 * `dot` adds the red "has debt" indicator ( Customers / unpaid loans ).
 */
export function Avatar({ name, id, photoUrl, size = 44, dot = false, style }) {
  const cls = ["m-avatar", size <= 36 ? "sm" : size >= 64 ? "xl" : "", dot ? "has-debt" : ""]
    .filter(Boolean)
    .join(" ");
  const base = { width: size, height: size, fontSize: Math.round(size * 0.36), ...style };
  // Remember a URL that failed so a broken/missing image falls back to the
  // coloured initials instead of the browser's broken-image glyph.
  const [failedSrc, setFailedSrc] = useState(null);
  if (photoUrl && failedSrc !== photoUrl) {
    return (
      <span className={cls} style={{ ...base, padding: 0 }}>
        <img
          src={photoUrl}
          alt={name || "avatar"}
          onError={() => setFailedSrc(photoUrl)}
        />
      </span>
    );
  }
  return (
    <span className={cls} style={{ ...base, background: avatarColor(id) }}>
      {(name || "?").trim().charAt(0).toUpperCase()}
    </span>
  );
}

/* ─── Status pill ─────────────────────────────────────────────── */
export function StatusPill({ status }) {
  return <span className={`m-badge-status ${String(status || "inactive").toLowerCase()}`}>{status}</span>;
}

/* ─── Empty state ─────────────────────────────────────────────── */
export function EmptyState({ children }) {
  return <div className="m-empty">{children}</div>;
}

/* ─── Segmented pill tabs ─────────────────────────────────────── */
export function PageTabs({ tabs, value, onChange }) {
  // tabs: [{ value, label }]
  return (
    <div className="tabs">
      {tabs.map((t) => (
        <button
          key={t.value}
          className={`tab${value === t.value ? " active" : ""}`}
          style={
            value === t.value
              ? { background: "var(--tab-active-bg)", color: "var(--text-primary)", boxShadow: "0 1px 3px rgba(15,23,42,.1)" }
              : undefined
          }
          onClick={() => onChange(t.value)}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

/**
 * DetailSheet — full-screen slide-up sheet on mobile, centered dialog on desktop.
 * `open` mounts it; closing animates out then calls onClose.
 */
export function DetailSheet({ open, title, onClose, children }) {
  const [shown, setShown] = useState(false);
  const closingRef = useRef(false);

  const handleClose = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    setShown(false);
    setTimeout(() => {
      closingRef.current = false;
      onClose?.();
    }, 300);
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const r = requestAnimationFrame(() => setShown(true));
    document.body.classList.add("fs-open");
    return () => {
      cancelAnimationFrame(r);
      document.body.classList.remove("fs-open");
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && handleClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, handleClose]);

  if (!open) return null;

  return (
    <div
      className={`fs-modal${shown ? " open" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => e.target === e.currentTarget && handleClose()}
    >
      <div className="fs-panel">
        <header className="fs-header">
          <button className="fs-back" onClick={handleClose} aria-label="Back">
            <Icon name="back" size={18} />
          </button>
          <div className="fs-title">{title}</div>
        </header>
        <div className="fs-body">
          <div className="fs-inner">{children}</div>
        </div>
      </div>
    </div>
  );
}
