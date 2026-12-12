import { useState, useEffect, useRef } from "react";
import { styles } from "../../utils/styles";
import { useTheme } from "../../contexts/ThemeContext";
import Icon from "../common/Icon";

const TITLES = {
  dashboard:   "Dashboard",
  dailyTransactions: "Daily Transactions",
  loans:       "Loan Management",
  loanCustomers:    "Loan Customers",
  savings:     "Savings Accounts",
  savingsCustomers: "Savings Customers",
  employees:   "Employee Management",
  reports:     "Reports & Analytics",
  accounting:  "Accounting",
  settings:    "System Settings",
  activitylog: "Activity Log",
};

// Sun icon
function SunIcon() {
  return (
    <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="5"/>
      <line x1="12" y1="1" x2="12" y2="3"/>
      <line x1="12" y1="21" x2="12" y2="23"/>
      <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/>
      <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/>
      <line x1="1" y1="12" x2="3" y2="12"/>
      <line x1="21" y1="12" x2="23" y2="12"/>
      <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/>
      <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>
    </svg>
  );
}

// Moon icon
function MoonIcon() {
  return (
    <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
      <path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/>
    </svg>
  );
}

export default function Header({ page, setSidebarOpen, isMobile, currentUser, setPage, onLogout }) {
  const { isDark, toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  // Close the user menu on outside click or Escape
  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    const onKey = (e) => { if (e.key === "Escape") setMenuOpen(false); };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  return (
    <header style={styles.header}>
      {/* Hamburger */}
      <button
        onClick={setSidebarOpen}
        style={styles.menuBtn}
        aria-label="Toggle navigation"
      >
        <span style={{ display: "block", width: 20, height: 2, background: "var(--text-muted)", marginBottom: 4 }} />
        <span style={{ display: "block", width: 20, height: 2, background: "var(--text-muted)", marginBottom: 4 }} />
        <span style={{ display: "block", width: 20, height: 2, background: "var(--text-muted)" }} />
      </button>

      <h1 className="header-title">
        {page === "settings" && currentUser?.role === "teller"
          ? "My Settings"
          : (TITLES[page] ?? page)}
      </h1>

      {/* Dark mode toggle */}
      <button
        onClick={toggleTheme}
        aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
        style={{
          width: 38,
          height: 38,
          borderRadius: "50%",
          background: "var(--bg-secondary)",
          border: "1px solid var(--border)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          cursor: "pointer",
          color: "var(--text-muted)",
          flexShrink: 0,
          transition: "background 0.2s, color 0.2s",
        }}
      >
        {isDark ? <SunIcon /> : <MoonIcon />}
      </button>

      {/* User — click opens the account menu */}
      <div
        style={{ ...styles.headerUser, position: "relative", cursor: "pointer" }}
        ref={menuRef}
        onClick={() => setMenuOpen((v) => !v)}
        role="button"
        tabIndex={0}
        aria-label="Open user menu"
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        data-testid="header-user-menu"
      >
        <div style={styles.avatar}>
          {currentUser?.name?.[0]?.toUpperCase() ?? "A"}
        </div>
        {!isMobile && (
          <span style={{ fontSize: 14, color: "#178361", fontWeight: 600 }}>
            {currentUser?.name}
          </span>
        )}

        {menuOpen && (
          <div
            data-testid="header-user-dropdown"
            onClick={(e) => e.stopPropagation()}
            style={{
              position: "absolute",
              top: "calc(100% + 12px)",
              right: 0,
              minWidth: 220,
              background: "var(--bg-card)",
              border: "1px solid var(--border)",
              borderRadius: 12,
              boxShadow: "0 16px 40px rgba(0, 0, 0, 0.18)",
              zIndex: 300,
              padding: 6,
              boxSizing: "border-box",
            }}
          >
            {/* User name */}
            <div style={{ padding: "10px 12px", borderBottom: "1px solid var(--border-light)", marginBottom: 4 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text-primary)" }}>
                {currentUser?.name || "User"}
              </div>
            </div>

            {/* Settings */}
            <button
              className="user-menu-item"
              onClick={() => { setMenuOpen(false); setPage?.("settings"); }}
              data-testid="user-menu-settings"
              style={{
                width: "100%",
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "10px 12px",
                background: "transparent",
                border: "none",
                borderRadius: 8,
                cursor: "pointer",
                color: "var(--text-secondary)",
                fontSize: 14,
                fontWeight: 600,
                textAlign: "left",
              }}
            >
              <Icon name="settings" size={16} /> Settings
            </button>

            {/* Logout — pinned at the bottom */}
            <button
              className="user-menu-item"
              onClick={() => { setMenuOpen(false); onLogout?.(); }}
              data-testid="user-menu-logout"
              style={{
                width: "100%",
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "10px 12px",
                background: "transparent",
                border: "none",
                borderRadius: 8,
                cursor: "pointer",
                color: "var(--text-secondary)",
                fontSize: 14,
                fontWeight: 600,
                textAlign: "left",
                marginTop: 4,
                borderTop: "1px solid var(--border-light)",
              }}
            >
              <Icon name="logout" size={16} /> Logout
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
