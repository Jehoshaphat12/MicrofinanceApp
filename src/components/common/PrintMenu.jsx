import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";

/**
 * PrintMenu — printer icon button that opens a dropdown of documents to print.
 * Icon-based (no emoji). Used on Loans and Reports.
 * For layouts where a dropdown would be clipped (e.g. inside scrollable
 * tables), use PrintPicker (modal) instead.
 */
export default function PrintMenu({ items, title = "Print", size = 15, align = "right", id }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!items || items.length === 0) return null;

  return (
    <div className="print-menu" ref={ref} id={id}>
      <button
        type="button"
        className="pm-btn"
        style={{ fontSize: size }}
        title={`Print — ${title}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="printer" size={size + 1} />
        <span className="pm-btn-label">{title}</span>
        <span className="pm-caret" aria-hidden>▾</span>
      </button>
      {open && (
        <div className="pm-drop" role="menu" style={align === "left" ? { left: 0 } : { right: 0 }}>
          {items.map((it, i) => (
            <button
              key={it.label + i}
              type="button"
              role="menuitem"
              className="pm-item"
              disabled={it.disabled}
              onClick={() => {
                setOpen(false);
                if (it.onClick) it.onClick();
              }}
            >
              <span className="pm-ico" aria-hidden>
                <Icon name={it.icon || "file-text"} size={15} />
              </span>
              <span>{it.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
