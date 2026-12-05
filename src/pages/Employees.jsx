import { useState, useEffect, useRef } from "react";
import { useApp } from "../contexts/AppContext.jsx";
import Icon from "../components/common/Icon.jsx";
import { getPhotoUrl } from "../components/common/PhotoUpload.jsx";
import { styles } from "../utils/styles";
import { LoadingSpinner } from "../App";
import { exportExcel } from "../utils/exportExcel";
import ConfirmDialog from "../components/common/ConfirmDialog.jsx";
import { fmtDateOnly } from "../utils/formatters.js";
import { avatarColor } from "../utils/mobile.js";

const tableContainerStyle = {
  overflowX: "auto",
  WebkitOverflowScrolling: "touch",
  marginBottom: 0,
};

// Swipeable employee card component for mobile
function SwipeableEmployeeCard({ employee, onView, onEdit, onDismiss, onReinstate, tab }) {
  const [swipeOffset, setSwipeOffset] = useState(0);
  const [startX, setStartX] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);
  const cardRef = useRef(null);
  const movedRef = useRef(false); // suppress click after a swipe gesture
  const threshold = 80; // px to trigger dismiss

  const handleTouchStart = (e) => {
    setStartX(e.touches[0].clientX);
    setIsSwiping(true);
  };

  const handleTouchMove = (e) => {
    if (!isSwiping) return;
    const currentX = e.touches[0].clientX;
    const diff = currentX - startX;
    // Only allow left swipe (negative diff)
    if (Math.abs(diff) > 10) movedRef.current = true;
    if (diff < 0) {
      setSwipeOffset(Math.max(diff, -threshold * 1.5));
    } else {
      setSwipeOffset(0);
    }
  };

  const handleTouchEnd = () => {
    setIsSwiping(false);
    if (swipeOffset < -threshold) {
      // Trigger dismiss/reinstate
      if (tab === "current") {
        onDismiss(employee.id, employee.name);
      } else {
        onReinstate(employee.id, employee.name);
      }
    }
    // Reset swipe
    setSwipeOffset(0);
  };

  const photoUrl = getPhotoUrl({ ...employee, collectionId: "employees" });

  return (
    <div style={{ position: "relative", overflow: "hidden", borderRadius: 14 }}>
      {/* Background action indicator (visible when swiped) */}
      <div
        style={{
          position: "absolute",
          right: 0,
          top: 0,
          bottom: 0,
          width: 120,
          background: "#ef4444",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#fff",
          fontSize: 14,
          fontWeight: 600,
          borderRadius: 1,
          paddingLeft: 35,
          opacity: Math.min(Math.abs(swipeOffset) / threshold, 1),
        }}
      >
        {tab === "current" ? <Icon name={"trash"} size={20} /> : "Re-instate"}
      </div>

      {/* Card content with swipe transform */}
      <div
        ref={cardRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        style={{
          transform: `translateX(${swipeOffset}px)`,
          transition: isSwiping ? "none" : "transform 0.2s ease",
          background: "var(--bg-card)",
          borderRadius: 14,
          padding: "12px 14px",
          boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
          border: "1px solid var(--border)",
          position: "relative",
          zIndex: 1,
          cursor: "pointer",
        }}
        onClick={() => {
          if (movedRef.current) { movedRef.current = false; return; }
          onView();
        }}
      >
        <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
          {/* Photo */}
          {photoUrl ? (
            <img
              src={photoUrl}
              alt={employee.name}
              style={{
                width: 44,
                height: 44,
                borderRadius: "50%",
                objectFit: "cover",
                border: "2px solid #f1f5f9",
                flexShrink: 0,
              }}
            />
          ) : (
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: "50%",
                background: avatarColor(employee.id),
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#fff",
                fontWeight: 800,
                fontSize: 16,
                flexShrink: 0,
              }}
            >
              {(employee.name || "?").trim().charAt(0).toUpperCase()}
            </div>
          )}

          {/* Info */}
          <div style={{ flex: 1, flexDirection: "row", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>

            <div
              style={{
                fontWeight: 700,
                fontSize: 16,
                marginBottom: 2,
                cursor: "pointer",
                color: "var(--text-primary)",
              }}
              onClick={onView}
            >
              {employee.name}
            </div>
            <div style={{ fontSize: 13, color: "var(--text-muted)", marginBottom: 4 }}>
              {employee.empId} · {employee.role}
            </div>
            {/* <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 16px", fontSize: 13, color: "#475569" }}>
              <span>{employee.dept}</span>
              <span>{employee.phone || "—"}</span>
              <span>Joined: {employee.joined}</span>
              </div> */}
              </div>
              <span className="m-chev" style={{ marginRight: 4 }}>
                <Icon name="chevron" size={18} />
              </span>
              <button
                onClick={(e) => { e.stopPropagation(); onEdit(); }}
                style={{ paddingRight: 6, backgroundColor: "transparent", color: "#0279da", display: "flex", alignItems: "center" }}
                aria-label="Edit"
              >
                <Icon name="edit" size={20} />
              </button>
          </div>
        </div>

        {/* Actions (Edit button always visible) */}
        {/* <div
          style={{
            display: "flex",
            gap: 8,
            marginTop: 14,
            paddingTop: 12,
            borderTop: "1px solid var(--border-light)",
            justifyContent: "flex-end",
          }}
        >
          <button
            style={{
              ...styles.btnSm,
              background: "#dbeafe",
              color: "#1d4ed8",
            }}
            onClick={onEdit}
          >
            <Icon name="edit" size={13} /> Edit
          </button> */}
          {/* Dismiss/Reinstate button can be secondary, but primary action is swipe */}
          {/* {tab === "current" ? (
            <button
              style={{ ...styles.btnSm, ...styles.btnDanger }}
              onClick={() => onDismiss(employee.id, employee.name)}
            >
              Dismiss
            </button>
          ) : (
            <button
              style={{ ...styles.btnSm, ...styles.btnDanger }}
              onClick={() => onReinstate(employee.id, employee.name)}
            >
              Re-Instate
            </button>
          )}
        </div> */}
      </div>
    </div>
  );
}

export default function Employees({ showToast, setModal }) {
  const { employees, dismissEmployee, loading, reinstateEmployee } = useApp();
  const [tab, setTab] = useState("current");
  const [confirm, setConfirm] = useState(null);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);

  useEffect(() => {
    const handler = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", handler);
    return () => window.removeEventListener("resize", handler);
  }, []);

  const openModal = (type) => {
    if (typeof setModal === "function") {
      setModal({ type });
    } else {
      console.error("setModal is not a function — check App.jsx prop");
      showToast("Cannot open form — please refresh the page", "error");
    }
  };

  if (loading) return <LoadingSpinner />;

  const list = employees || [];
  const filtered = list.filter((e) => e?.status === tab);

  const handleDismiss = async (id, name) => {
    setConfirm({
      message: `Dismiss ${name}?`,
      action: async () => {
        const r = await dismissEmployee(id);
        if (r.success) showToast("Employee moved to past staff");
        else showToast(r.error || "Failed to dismiss", "error");
        setConfirm(null);
      },
    });
  };

  const handleEmploy = async (id, name) => {
    setConfirm({
      message: `Re-instate ${name}?`,
      action: async () => {
        const r = await reinstateEmployee(id);
        if (r.success) showToast("Employee moved back to current staff");
        else showToast(r.error || "Failed to re-employ", "error");
        setConfirm(null);
      },
    });
  };

  const handleExport = () => {
    const data = list.map((e) => ({
      "Emp ID": e.empId,
      Name: e.name,
      Role: e.role,
      Salary: e.salary || 0,
      Department: e.dept,
      Phone: e.phone || "",
      Email: e.email || "",
      "Join Date": e.joined,
      Status: e.status,
    }));
    exportExcel([{ name: "Employees", data }], "employees_export");
    showToast("Exporting…");
  };

  return (
    <div>
      <div className="page-actions">
        <div />
        <div style={{ display: "flex", gap: 10 }}>
          <button style={styles.btnSecondary} onClick={handleExport}>
            <Icon name="download" size={14} /> Export Excel
          </button>
          <button
            style={styles.btnPrimary}
            onClick={() => openModal("newEmployee")}
          >
            <Icon name="plus" size={16} /> Add Employee
          </button>
        </div>
      </div>

      <div style={styles.tabs}>
        {["current", "past"].map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            style={{ ...styles.tab, ...(tab === t ? styles.tabActive : {}) }}
          >
            {t.charAt(0).toUpperCase() + t.slice(1)} (
            {list.filter((e) => e?.status === t).length})
          </button>
        ))}
      </div>

      {isMobile ? (
        // Mobile Card List with Swipe
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {filtered.length === 0 ? (
            <div
              style={{
                textAlign: "center",
                color: "var(--text-subtle)",
                padding: 32,
                background: "var(--bg-card)",
                borderRadius: 16,
              }}
            >
              No employees found
            </div>
          ) : (
            filtered.map((e) => (
              <SwipeableEmployeeCard
                key={e.id}
                employee={e}
                onView={() => setModal({ type: "viewEmployee", data: e })}
                onEdit={() => setModal({ type: "editEmployee", data: e })}
                onDismiss={handleDismiss}
                onReinstate={handleEmploy}
                tab={tab}
              />
            ))
          )}
        </div>
      ) : (
        // Desktop Table
        <div style={{ ...styles.card, padding: 0 }}>
          <div style={tableContainerStyle}>
            <table style={{ ...styles.table, minWidth: "900px" }}>
              <thead>
                <tr>
                  {[
                    "Photo",
                    "Emp ID",
                    "Name",
                    "Role",
                    "Department",
                    "Phone",
                    "Joined",
                    "Actions",
                  ].map((h) => (
                    <th key={h} style={{ ...styles.th, whiteSpace: "nowrap" }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      style={{
                        ...styles.td,
                        textAlign: "center",
                        color: "var(--text-subtle)",
                        padding: 32,
                      }}
                    >
                      No employees found
                    </td>
                  </tr>
                ) : (
                  filtered.map((e) => {
                    const photoUrl = getPhotoUrl({ ...e, collectionId: "employees" });
                    return (
                      <tr key={e.id} style={styles.tr}>
                        <td style={styles.td}>
                          {photoUrl ? (
                            <img
                              src={photoUrl}
                              alt={e.name}
                              style={{
                                width: 36,
                                height: 36,
                                borderRadius: "50%",
                                objectFit: "cover",
                                border: "2px solid #f1f5f9",
                              }}
                            />
                          ) : (
                            <div
                              style={{
                                width: 36,
                                height: 36,
                                borderRadius: "50%",
                                background: "linear-gradient(135deg,#3b82f6,#0023e9)",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                color: "#fff",
                                fontWeight: 800,
                                fontSize: 15,
                              }}
                            >
                              {e.name?.[0] || "?"}
                            </div>
                          )}
                        </td>
                        <td style={{ ...styles.td, whiteSpace: "nowrap" }}>
                          <span style={styles.badge}>{e.empId}</span>
                        </td>
                        <td
                          style={{ ...styles.td, whiteSpace: "nowrap" }}
                          onClick={() => setModal({ type: "viewEmployee", data: e })}
                        >
                          <span style={{ fontWeight: 600, cursor: "pointer" }}>
                            {e.name}
                          </span>
                        </td>
                        <td style={{ ...styles.td, whiteSpace: "nowrap" }}>
                          {e.role}
                        </td>
                        <td style={{ ...styles.td, whiteSpace: "nowrap" }}>
                          {e.dept}
                        </td>
                        <td style={{ ...styles.td, whiteSpace: "nowrap" }}>
                          {e.phone || "—"}
                        </td>
                        <td style={{ ...styles.td, whiteSpace: "nowrap" }}>
                          {fmtDateOnly(e.joined)}
                        </td>
                        <td style={{ ...styles.td, whiteSpace: "normal", minWidth: "140px" }}>
                          <div style={{ display: "flex", gap: "5px", flexWrap: "wrap" }}>
                            <button
                              style={{
                                ...styles.btnSm,
                                background: `${"#1d4ed8"}30`,
                                color: "#295ff5",
                              }}
                              onClick={() => setModal({ type: "editEmployee", data: e })}
                            >
                              <Icon name="edit" size={13} /> Edit
                            </button>
                            {tab === "current" ? (
                              <button
                                style={{ ...styles.btnSm, ...styles.btnDanger }}
                                onClick={() => handleDismiss(e.id, e.name)}
                              >
                                Dismiss
                              </button>
                            ) : (
                              <button
                                style={{ ...styles.btnSm, ...styles.btnDanger }}
                                onClick={() => handleEmploy(e.id, e.name)}
                              >
                                Re-Instate
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {confirm && (
        <ConfirmDialog
          message={confirm.message}
          onConfirm={confirm.action}
          onCancel={() => setConfirm(null)}
        />
      )}
    </div>
  );
}