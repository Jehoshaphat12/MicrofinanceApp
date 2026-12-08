import { useEffect, useRef, useState } from "react";
import "../../splash.css";

/**
 * Full-screen Kovon logo splash shown on app start.
 * Stays visible until `ready` is true AND the minimum display time has
 * elapsed, then fades out and calls `onDone`.
 */
export default function SplashScreen({ ready = false, minMs = 2000, onDone }) {
  const [leaving, setLeaving] = useState(false);
  const startRef = useRef(0);
  const doneRef = useRef(false);

  // capture when the splash first appeared (effects may be impure, render may not)
  useEffect(() => {
    startRef.current = Date.now();
  }, []);

  // Once the app is ready, hold for the remaining minimum time, then leave.
  useEffect(() => {
    if (!ready || doneRef.current) return;
    const remaining = Math.max(0, minMs - (Date.now() - startRef.current));
    const timer = setTimeout(() => {
      doneRef.current = true;
      setLeaving(true);
    }, remaining);
    return () => clearTimeout(timer);
  }, [ready, minMs]);

  // Fade-out finished → hand control back to the app.
  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => onDone && onDone(), 460);
    return () => clearTimeout(timer);
  }, [leaving, onDone]);

  return (
    <div className={`splash${leaving ? " leaving" : ""}`} role="status" aria-label="Loading Kovon">
      <img src="/kovon-susu-mark.png" alt="Kovon" className="splash-mark" draggable={false} />
      <div className="splash-bar"><span /></div>
    </div>
  );
}
