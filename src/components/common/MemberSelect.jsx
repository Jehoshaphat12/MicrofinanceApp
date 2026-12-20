import { useState, useMemo, useRef, useEffect } from "react";
import Icon from "./Icon.jsx";
import { Avatar } from "./MobileUI.jsx";
import { getPhotoUrl } from "./PhotoUpload.jsx";

/** Member photo URL for the customers collection (null when no photo on file). */
const memberPhoto = (c) => getPhotoUrl({ ...c, collectionId: "customers" });

/**
 * MemberSelect — searchable member picker (type-ahead dropdown).
 *
 * Replaces plain <select> lists: the user types a name / member ID / phone
 * to filter, then picks from the dropdown. Shows the selected member when
 * closed.
 *
 * props:
 *   customers  – array of member records
 *   value      – selected member id (or "")
 *   onChange    – (memberId) => void
 *   placeholder– input placeholder while empty
 *   disabled   – optional
 */
export default function MemberSelect({
  customers = [],
  value,
  onChange,
  placeholder = "Type to search name, ID or phone…",
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const wrapRef = useRef(null);
  const inputRef = useRef(null);

  const list = useMemo(() => customers || [], [customers]);
  const selected = list.find((c) => c.id === value) || null;

  // Close when clicking outside
  useEffect(() => {
    if (!open) return;
    const onDoc = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return list;
    const qDigits = q.replace(/\s/g, "");
    return list.filter((c) => {
      const name = (c.name || "").toLowerCase();
      const mid = (c.memberId || "").toLowerCase();
      const phone = String(c.phone ?? "").replace(/\s/g, "");
      return name.includes(q) || mid.includes(q) || (qDigits && phone.includes(qDigits));
    });
  }, [list, query]);

  const pick = (id) => {
    onChange?.(id);
    setOpen(false);
    setQuery("");
  };

  return (
    <div className="m-select" ref={wrapRef}>
      <div className={`m-select-control${open ? " open" : ""}${disabled ? " disabled" : ""}`}>
        {selected && !open ? (
          <Avatar
            name={selected.name}
            id={selected.id}
            photoUrl={memberPhoto(selected)}
            size={22}
            style={{ flex: "none" }}
          />
        ) : (
          <Icon name="search" size={15} />
        )}
        <input
          ref={inputRef}
          className="m-select-input"
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          disabled={disabled}
          placeholder={placeholder}
          value={open ? query : selected ? `${selected.name} (${selected.memberId})` : ""}
          onFocus={() => {
            setOpen(true);
            setQuery("");
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              // Only swallow Escape while the dropdown is open (closing it);
              // otherwise let it bubble (e.g. the loans form's Back-on-Escape).
              if (open) {
                e.stopPropagation();
                setOpen(false);
              }
              return;
            }
            if (e.key === "Enter" && open && filtered.length > 0) {
              e.preventDefault();
              pick(filtered[0].id);
            }
          }}
        />
        {selected && !open && (
          <button
            type="button"
            className="m-select-clear"
            aria-label="Clear selection"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onChange?.("")}
          >
            <Icon name="x" size={13} />
          </button>
        )}
        <span className="m-select-caret">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </span>
      </div>

      {open && (
        <div className="m-select-menu" role="listbox">
          {filtered.length === 0 ? (
            <div className="m-select-empty">No members match “{query}”</div>
          ) : (
            filtered.map((c) => (
              <button
                key={c.id}
                type="button"
                role="option"
                aria-selected={c.id === value}
                className={`m-select-item${c.id === value ? " active" : ""}`}
                onMouseDown={(e) => e.preventDefault()} // keep input focus
                onClick={() => pick(c.id)}
              >
                <Avatar name={c.name} id={c.id} photoUrl={memberPhoto(c)} size={30} />
                <span className="m-select-main">
                  <span className="m-select-name">{c.name}</span>
                  <span className="m-select-meta">
                    {c.memberId}
                    {c.phone ? ` · ${c.phone}` : ""}
                  </span>
                </span>
                {c.id === value && <Icon name="check" size={14} />}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
