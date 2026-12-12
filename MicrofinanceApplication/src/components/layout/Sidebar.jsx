import Icon from "../common/Icon";
import { styles } from "../../utils/styles";
import { allowedNavItems, ROLE_LABELS } from "../../utils/permissions";

const ALL_NAV_ITEMS = [
  { id: "dashboard",   label: "Dashboard",    icon: "dashboard"   },
  { id: "customers",   label: "Customers",    icon: "customers"   },
  { id: "loans",       label: "Loans",        icon: "loans"       },
  { id: "savings",     label: "Savings",      icon: "savings"     },
  // Shares hidden per product decision — page code kept, nav entry removed
  { id: "employees",   label: "Employees",    icon: "employees"   },
  { id: "reports",     label: "Reports",      icon: "reports"     },
  { id: "accounting",  label: "Accounting",   icon: "accounting"  },
  { id: "activitylog", label: "Activity Log", icon: "activitylog" },
  { id: "settings",    label: "Settings",     icon: "settings"    },
];

export default function Sidebar({ open, asOverlay, page, setPage, onLogout, userRole, currentUser, isMobile }) {
  const width      = asOverlay ? 260 : open ? 260 : 72;
  const translateX = asOverlay && !open ? -260 : 0;
  const showLabel  = asOverlay ? true : open;

  // Only show nav items the current role is allowed to see
  const allowed  = allowedNavItems(userRole);
  const navItems = ALL_NAV_ITEMS.filter(item => allowed.includes(item.id));

  return (
    <div
      style={{ ...styles.sidebar, width, transform: `translateX(${translateX}px)` }}
      role="navigation"
      aria-label="Main navigation"
    >
      {/* Logo */}
      <div style={styles.sidebarHeader}>
        <span style={{ display: "flex", alignItems: "center", flexShrink: 0 }}>
          <img src="/rant_logo_2.png" alt="Rant Services Investments" style={{ width: 30, height: 30, objectFit: "contain" }} />
        </span>
        {showLabel && (
          <span style={{ display: "flex", alignItems: "center", marginLeft: 10, overflow: "hidden" }}>
            <span style={{ color: "#fff", fontWeight: 700, fontSize: 22, letterSpacing: -1, whiteSpace: "nowrap" }}>Rant</span>
            <span style={{ color: "#2d76ff", fontWeight: 700, fontSize: 22, whiteSpace: "nowrap" }}>Services</span>
          </span>
        )}
      </div>

      {/* Nav items — filtered by role */}
      <nav style={{ flex: 1, padding: "8px 0", overflowY: "auto", overflowX: "hidden" }}>
        {navItems.map(item => {
          const active = page === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setPage(item.id)}
              title={!showLabel ? item.label : undefined}
              style={{
                ...styles.navItem,
                background:   active ? "rgba(8, 86, 255, 0.12)" : "transparent",
                color:        active ? "#2d76ff" : "#94a3b8",
                borderRight:  active ? "3px solid #2d76ff" : "3px solid transparent",
                justifyContent: showLabel ? "flex-start" : "center",
              }}
            >
              <Icon name={item.icon} size={19} />
              {showLabel && (
                <span style={{ marginLeft: 12, fontSize: 14, fontWeight: active ? 600 : 400 }}>
                  {item.label}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Logged-in user info + role badge */}
      {showLabel && currentUser && (
        <div style={{ padding: "10px 22px", borderTop: "1px solid #1e293b", marginBottom: 4 }}>
          <p style={{ margin: 0, color: "#fff", fontSize: 13, fontWeight: 600 }}>{currentUser.name}</p>
          <span style={{
            display: "inline-block",
            marginTop: 3,
            background: "#2d76ff22",
            color: "#2d76ff",
            padding: "1px 8px",
            borderRadius: 5,
            fontSize: 11,
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: 0.5,
          }}>
            {ROLE_LABELS[userRole] ?? userRole}
          </span>
        </div>
      )}

      {/* Logout */}
      <button
        onClick={onLogout}
        style={{
          ...styles.navItem,
          color: "#ef4444",
          borderRight: "3px solid transparent",
          justifyContent: showLabel ? "flex-start" : "center",
          marginBottom: showLabel ? 6 : (isMobile ? 70 : 16),
          flexShrink: 0,
        }}
      >
        <Icon name="logout" size={19} />
        {showLabel && <span style={{ marginLeft: 12, fontSize: 14 }}>Logout</span>}
      </button>

      {showLabel && (
        <p style={{ margin: "0 0 14px", textAlign: "center", color: "#64748b", fontSize: 11, letterSpacing: 0.4, flexShrink: 0 }}>
          Built by <strong style={{ color: "#94a3b8", fontWeight: 700 }}>Rant Services</strong>
        </p>
      )}
    </div>
  );
}
