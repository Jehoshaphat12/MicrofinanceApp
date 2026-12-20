import { useState, useRef } from "react";
import { styles } from "../../utils/styles";
import pb from "../../services/pocketbase";

/**
 * PhotoUpload component
 * - Shows current photo (if any) or a placeholder
 * - Click or drag-and-drop to select a new image
 * - Previews the chosen image locally before upload
 * - Returns the selected File object via onChange(file)
 */
export default function PhotoUpload({ currentPhotoUrl, onChange, size = 100, label = "Photo" }) {
  const [preview, setPreview] = useState(null);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef();

  const handleFile = (file) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = (e) => setPreview(e.target.result);
    reader.readAsDataURL(file);
    onChange(file);
  };

  const handleChange = (e) => handleFile(e.target.files?.[0]);

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    handleFile(e.dataTransfer.files?.[0]);
  };

  const displaySrc = preview || currentPhotoUrl;

  return (
    <div style={{ marginBottom: 18 }}>
      <label style={styles.label}>{label}</label>
      <div
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        style={{
          width: size,
          height: size,
          borderRadius: "50%",
          border: dragging ? "2px dashed #178361" : "2px dashed #d1d5db",
          cursor: "pointer",
          overflow: "hidden",
          background: dragging ? "#fef3c7" : "#f8fafc",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          position: "relative",
          transition: "border-color 0.2s, background 0.2s",
          flexShrink: 0,
        }}
        title="Click or drag to upload photo"
      >
        {displaySrc ? (
          <>
            <img
              src={displaySrc}
              alt="Profile"
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
            {/* Hover overlay */}
            <div style={{
              position: "absolute", inset: 0,
              background: "rgba(0,0,0,0.45)",
              display: "flex", alignItems: "center", justifyContent: "center",
              opacity: 0, transition: "opacity 0.2s",
              borderRadius: "50%",
            }}
              onMouseEnter={e => e.currentTarget.style.opacity = 1}
              onMouseLeave={e => e.currentTarget.style.opacity = 0}
            >
              <span style={{ color: "#fff", fontSize: 11, fontWeight: 700, textAlign: "center", padding: "0 6px" }}>
                Change
              </span>
            </div>
          </>
        ) : (
          <div style={{ textAlign: "center", color: "#9ca3af", padding: 8 }}>
            <svg width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24" style={{ margin: "0 auto 4px", display: "block" }}>
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
              <circle cx="12" cy="7" r="4"/>
            </svg>
            <span style={{ fontSize: 10, lineHeight: 1.3, display: "block" }}>
              {dragging ? "Drop here" : "Click to\nupload"}
            </span>
          </div>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          style={{ display: "none" }}
          onChange={handleChange}
        />
      </div>
      {preview && (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setPreview(null); onChange(null); }}
          style={{ ...styles.btnSm, marginTop: 6, padding: "3px 10px", fontSize: 12, color: "#ef4444", background: "#fee2e2", border: "none" }}
        >
          Remove
        </button>
      )}
      <p style={{ fontSize: 11, color: "#9ca3af", marginTop: 4 }}>
        JPG, PNG or GIF · Max 5MB
      </p>
    </div>
  );
}

/**
 * Utility: get the PocketBase file URL for a record's photo field
 */
export function getPhotoUrl(record, fieldName = "photo") {
  if (!record || !record[fieldName]) return null;
  // Normalize: VITE_PB_URL="/" must not become a protocol-relative "//api/…"
  // URL (host would be read as "api" → ERR_NAME_NOT_RESOLVED).
  const PB_URL = (import.meta.env.VITE_PB_URL || "http://localhost:8090").replace(/\/+$/, "");
  return `${PB_URL}/api/files/${record.collectionId}/${record.id}/${record[fieldName]}`;
}
