import { useTheme } from "../../contexts/ThemeContext";
import Icon from "../common/Icon";

const ITEMS = [
  { id: "dashboard",  icon: "dashboard",  label: "Home"    },
  { id: "loans",      icon: "loans",      label: "Loans"   },
  { id: "loanCustomers",    icon: "customers", label: "Loan Customers" },
  { id: "savings",    icon: "savings",    label: "Savings" },
  { id: "savingsCustomers", icon: "customers", label: "Savings Customers" },
];

/**
 * Mobile bottom navigation bar.
 *
 * @param {{ page: string, setPage: (p: string) => void }} props
 */
export default function BottomNav({ page, setPage }) {
  const { isDark } = useTheme();
  return (
    <nav
      style={{
        position: "fixed",
        bottom: 0,
        left: 0,
        right: 0,
        height: 60,
        background: isDark ? "#0a1628" : "#ffffff",
        display: "flex",
        alignItems: "stretch",
        zIndex: 200,
        borderTop: isDark ? "1px solid #1e293b" : "1px solid #e5e7eb",
        // Safe area inset for iOS notch devices
        paddingBottom: "env(safe-area-inset-bottom)",
      }}
      aria-label="Mobile navigation"
    >
      {ITEMS.map(item => {
        const active = page === item.id;
        return (
          <button
            key={item.id}
            onClick={() => setPage(item.id)}
            aria-current={active ? "page" : undefined}
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 2,
              background: "none",
              border: "none",
              cursor: "pointer",
              color: active ? "#178361" : "#64748b",
              borderTop: active ? "2px solid transparent" : "2px solid transparent",
              padding: "6px 0",
              transition: "color 0.15s",
            }}
          >
            <Icon name={item.icon} size={20} />
            <span style={{ fontSize: 10, fontWeight: active ? 700 : 400, lineHeight: 1 }}>
              {item.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
