/**
 * mobile.js — hooks and helpers for the mobile-first design system.
 * (Kept separate from MobileUI.jsx so that file exports components only.)
 */
import { useState, useEffect } from "react";

/** Responsive hook — true below the breakpoint (default 768px). */
export function useIsMobile(bp = 768) {
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== "undefined" && window.innerWidth < bp
  );
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < bp);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, [bp]);
  return isMobile;
}

/** Solid avatar palette (no gradients) — shared by avatars across pages. */
export const AVATAR_COLORS = [
  "#2d76ff", // blue
  "#7c3aed", // violet
  "#0ea5e9", // sky
  "#059669", // emerald
  "#d97706", // amber
  "#db2777", // pink
  "#475569", // slate
];

/** Deterministic solid colour from any id (numeric or PocketBase string). */
export function avatarColor(id) {
  const s = String(id ?? "");
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}
