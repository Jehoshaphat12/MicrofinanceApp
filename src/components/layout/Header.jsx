import { styles } from "../../utils/styles";
import { useTheme } from "../../contexts/ThemeContext";

const TITLES = {
  dashboard:   "Dashboard",
  customers:   "Customer Management",
  loans:       "Loan Management",
  savings:     "Savings Accounts",
  shares:      "Share Accounts",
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

export default function Header({ page, setSidebarOpen, isMobile, currentUser }) {
  const { isDark, toggleTheme } = useTheme();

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

      <h1 className="header-title">{TITLES[page] ?? page}</h1>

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

      {/* User */}
      <div style={styles.headerUser}>
        <div style={styles.avatar}>
          {currentUser?.name?.[0]?.toUpperCase() ?? "A"}
        </div>
        {!isMobile && (
          <span style={{ fontSize: 14, color: "#2d76ff", fontWeight: 600 }}>
            {currentUser?.name}
          </span>
        )}
      </div>
    </header>
  );
}
