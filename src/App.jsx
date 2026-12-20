import React, { useState, useCallback } from "react";
import { styles, getContentStyle } from "./utils/styles";
import { useResponsive } from "./hooks/useResponsive";
import Sidebar from "./components/layout/Sidebar.jsx";
import Header from "./components/layout/Header.jsx";
import BottomNav from "./components/layout/BottomNav.jsx";
import Login from "./components/auth/Login.jsx";
import SplashScreen from "./components/common/SplashScreen.jsx";
import Modal from "./components/layout/Modal.jsx";
import Toast from "./components/common/Toast.jsx";
import { AppProvider, useApp } from "./contexts/AppContext.jsx";
import { ThemeProvider } from "./contexts/ThemeContext.jsx";
import "./responsive.css";
// Mobile design system LAST so its metrics override the base stylesheet
import "./mobile.css";

// Pages
import Dashboard from "./pages/Dashboard.jsx";
import TellerDashboard from "./pages/TellerDashboard.jsx";
import TellerSettings from "./pages/TellerSettings.jsx";
import DailyTransactions from "./pages/DailyTransactions.jsx";
import Customers from "./pages/Customers.jsx";
import Loans from "./pages/Loans.jsx";
import Savings from "./pages/Savings.jsx";
import Employees from "./pages/Employees.jsx";
import Reports from "./pages/Reports.jsx";
import Accounting from "./pages/Accounting.jsx";
import Settings from "./pages/Settings.jsx";
import ActivityLog from "./pages/ActivityLog.jsx";

/** Full-screen loading spinner */
export function LoadingSpinner() {
  return (
    <div style={{
      display: "flex",
      justifyContent: "center",
      alignItems: "center",
      height: "100vh",
      width: "100%",
      flexDirection: "column",
      background: "#178361",
      gap: 16,
    }}>
      <div style={{
        width: 50,
        height: 50,
        border: "5px solid rgba(255, 255, 255, 0.35)",
        borderTop: "5px solid #ffffff",
        borderRadius: "50%",
        animation: "spin 1s linear infinite",
      }} />
      <div style={{ color: "rgba(255, 255, 255, 0.85)", fontSize: 14 }}>Loading…</div>
    </div>
  );
}

/** Main authenticated app content */
function AppContent() {
  const { login, loading, isAuthenticated, logout, currentUser, userRole } = useApp();
  const { isMobile, isTablet, breakpoint } = useResponsive();
  const [page, setPage] = useState("dashboard");

  // Desktop: sidebar starts open; tablet/mobile: starts closed
  const [sidebarOpen, setSidebarOpen] = useState(!isMobile && !isTablet);
  const [modal, setModal] = useState(null);
  const [toast, setToast] = useState(null);
  const [loginForm, setLoginForm] = useState({ user: "", pass: "", error: "" });
  const [splashDone, setSplashDone] = useState(false);
  // Cross-page navigation signals (savings customer sheet ⇄ member cycles).
  // The nonce (n) re-fires the effect even for the same member twice.
  const [openSavingsMember, setOpenSavingsMember] = useState(null); // { id, n }
  const [openSavingsDetail, setOpenSavingsDetail] = useState(null); // { id, n }
  const handleViewCycles = (c) => {
    setPage("savings");
    setOpenSavingsMember({ id: c.id, n: Date.now() });
  };
  const handleOpenCustomerDetail = (id) => {
    setPage("savingsCustomers");
    setOpenSavingsDetail({ id, n: Date.now() });
  };
  const hideSplash = useCallback(() => setSplashDone(true), []);

  const showToast = (msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  };

  const handleLogin = async () => {
    const result = await login(loginForm.user, loginForm.pass);
    if (!result.success) {
      setLoginForm(f => ({ ...f, error: result.error || "Invalid username or password" }));
    }
  };

  const handleLogout = () => logout();

  // Toggle sidebar; on mobile closing also removes overlay
  const toggleSidebar = () => setSidebarOpen(o => !o);
  const closeSidebar = () => setSidebarOpen(false);

  // Animated Kovon splash on app start: holds until auth bootstrap is done
  // (SplashScreen enforces a minimum display time) before revealing the app.
  if (!splashDone) return <SplashScreen ready={!loading} onDone={hideSplash} />;
  if (loading) return <LoadingSpinner />;
  if (!isAuthenticated) {
    return <Login form={loginForm} setForm={setLoginForm} onLogin={handleLogin} />;
  }

  /**
   * Layout rules:
   * - Desktop  : fixed sidebar (collapsible icon-only), no BottomNav
   * - Tablet   : sidebar slides in as overlay (no icon mode), hamburger to open
   * - Mobile   : no sidebar, BottomNav at bottom
   */
  const showSidebar = true;               // sidebar visible on tablet + desktop
  const showBottomNav = isMobile;              // bottom nav only on mobile
  const sidebarAsOverlay = isTablet || isMobile;           // tablet sidebar is full overlay

  // Sidebar width contributed to layout margin
  let mainMarginLeft = 0;
  if (showSidebar && !sidebarAsOverlay) {
    // Desktop: sidebar takes real space
    mainMarginLeft = sidebarOpen ? 260 : 72;
  }

  return (
    <div style={styles.app}>
      {/* Sidebar — desktop always, tablet as overlay */}
      {showSidebar && (
        <>
          {/* Tablet overlay backdrop */}
          {sidebarAsOverlay && (
            <div
              className={`sidebar-overlay${sidebarOpen ? " visible" : ""}`}
              onClick={closeSidebar}
              aria-hidden="true"
            />
          )}
          <Sidebar
            open={sidebarAsOverlay ? sidebarOpen : sidebarOpen}
            asOverlay={sidebarAsOverlay}
            page={page}
            setPage={(p) => { setPage(p); if (sidebarAsOverlay) closeSidebar(); }}
            onLogout={handleLogout}
            userRole={userRole}
            currentUser={currentUser}
            isMobile={isMobile}
          />
        </>
      )}

      {/* Main content area */}
      <div style={{ ...styles.main, marginLeft: mainMarginLeft }}>
        <Header
          page={page}
          setSidebarOpen={toggleSidebar}
          sidebarOpen={sidebarOpen}
          isMobile={isMobile}
          currentUser={currentUser}
          setPage={setPage}
          onLogout={handleLogout}
        />

        {/* Page content */}
        <div style={getContentStyle(breakpoint)}>
          {page === "dashboard"  && (userRole === "teller"
            ? <TellerDashboard showToast={showToast} />
            : <Dashboard setPage={setPage} showToast={showToast} />)}
          {page === "loanCustomers"    && <Customers registry="loan"    setModal={setModal} showToast={showToast} />}
          {page === "savingsCustomers" && (
            <Customers
              registry="savings"
              setModal={setModal}
              showToast={showToast}
              openDetail={openSavingsDetail}
              onOpenDetailDone={() => setOpenSavingsDetail(null)}
              onViewCycles={handleViewCycles}
            />
          )}
          {page === "loans"      && <Loans      showToast={showToast} />}
          {page === "savings"    && (
            <Savings
              setModal={setModal}
              showToast={showToast}
              openMember={openSavingsMember}
              onOpenMemberDone={() => setOpenSavingsMember(null)}
              onOpenCustomerDetail={handleOpenCustomerDetail}
            />
          )}
          {page === "employees"  && <Employees  showToast={showToast} setModal={setModal} />}
          {page === "reports"    && <Reports />}
          {page === "accounting" && <Accounting showToast={showToast} />}
          {page === "dailyTransactions" && <DailyTransactions />}
          {page === "settings"   && (userRole === "teller"
            ? <TellerSettings showToast={showToast} />
            : <Settings showToast={showToast} />)}
          {page === "activitylog" && <ActivityLog />}
        </div>
      </div>

      {/* Bottom nav — mobile only */}
      {showBottomNav && <BottomNav page={page} setPage={setPage} />}

      {/* Modal */}
      {modal && (
        <Modal
          modal={modal}
          setModal={setModal}
          showToast={showToast}
          breakpoint={breakpoint}
          onViewCycles={(c) => { setModal(null); handleViewCycles(c); }}
        />
      )}

      {/* Toast */}
      {toast && <Toast msg={toast.msg} type={toast.type} />}
    </div>
  );
}

/** Root app with context provider */
export default function App() {
  return (
    <ThemeProvider>
      <AppProvider>
        <AppContent />
      </AppProvider>
    </ThemeProvider>
  );
}
