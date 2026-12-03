import { useState, useEffect, useCallback } from "react";

/** @typedef {'mobile' | 'tablet' | 'desktop'} Breakpoint */

/**
 * Breakpoint definitions (px)
 * mobile  : 0   – 767
 * tablet  : 768 – 1099
 * desktop : 1100+
 */
const BP = { MOBILE: 768, TABLET: 1100 };

/**
 * Derives the named breakpoint from a pixel width.
 * @param {number} w
 * @returns {Breakpoint}
 */
function getBreakpoint(w) {
  if (w < BP.MOBILE) return "mobile";
  if (w < BP.TABLET) return "tablet";
  return "desktop";
}

/**
 * Returns live window dimensions and a named breakpoint.
 *
 * @returns {{
 *   width: number,
 *   height: number,
 *   breakpoint: Breakpoint,
 *   isMobile: boolean,
 *   isTablet: boolean,
 *   isDesktop: boolean,
 * }}
 */
export function useResponsive() {
  const measure = useCallback(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
  }), []);

  const [dims, setDims] = useState(measure);

  useEffect(() => {
    let raf = null;
    const handler = () => {
      // Debounce via rAF to avoid excessive re-renders during resize
      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setDims(measure()));
    };
    window.addEventListener("resize", handler, { passive: true });
    return () => {
      window.removeEventListener("resize", handler);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [measure]);

  const breakpoint = getBreakpoint(dims.width);

  return {
    width: dims.width,
    height: dims.height,
    breakpoint,
    isMobile: breakpoint === "mobile",
    isTablet: breakpoint === "tablet",
    isDesktop: breakpoint === "desktop",
  };
}
