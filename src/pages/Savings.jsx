// import { useState, useEffect } from "react";
import { avatarColor } from "../utils/mobile.js";
// import { useApp } from "../contexts/AppContext.jsx";
// import Icon from "../components/common/Icon.jsx";
// import { styles } from "../utils/styles";
// import { fmtCur, fmtDate } from "../utils/formatters";
// import { LoadingSpinner } from "../App";
// import { printSavingsReceipt, exportExcel } from "../utils/exportExcel";
// import { can } from "../utils/permissions";

// const tableContainerStyle = {
//   overflowX: "auto",
//   WebkitOverflowScrolling: "touch",
//   marginBottom: 0,
// };

// // ─── Mobile Ledger Full-Screen Modal ───────────────────────────────────────────
// function MobileLedgerModal({
//   customer,
//   transactions,
//   onClose,
//   onDeposit,
//   onWithdraw,
//   fmtCur,
//   exportExcel,
//   showToast,
// }) {
//   const [showAll, setShowAll] = useState(false);
//   const displayed = showAll ? transactions : transactions.slice(0, 6);

//   return (
//     <div
//       style={{
//         position: "fixed",
//         inset: 0,
//         background: "var(--bg-secondary)",
//         display: "flex",
//         flexDirection: "column",
//         overflowY: "auto",
//         zIndex: 99,
//       }}
//     >
//       {/* Top bar */}
//       <div
//         style={{
//           display: "flex",
//           alignItems: "center",
//           justifyContent: "space-between",
//           padding: "16px 20px",
//           background: "var(--bg-card)",
//           borderBottom: "1px solid var(--border-light)",
//           position: "sticky",
//           top: 0,
//           zIndex: 10,
//         }}
//       >
//         <button
//           onClick={onClose}
//           style={{
//             width: 36,
//             height: 36,
//             borderRadius: "50%",
//             background: "var(--bg-secondary)",
//             border: "none",
//             cursor: "pointer",
//             display: "flex",
//             alignItems: "center",
//             justifyContent: "center",
//             color: "var(--text-secondary)",
//             fontSize: 18,
//             fontWeight: 700,
//           }}
//         >
//           <Icon name="x" size={20} />
//         </button>
//         <span style={{ fontWeight: 700, fontSize: 16, color: "var(--text-primary)" }}>
//           Savings Ledger
//         </span>
//         <button
//           onClick={() => {
//             exportExcel(
//               [
//                 {
//                   name: customer.name,
//                   data: transactions.map((t) => ({
//                     Date: t.date,
//                     Type: t.type,
//                     Amount: t.amount,
//                     Description: t.description,
//                     "Balance After": t.balanceAfter,
//                   })),
//                 },
//               ],
//               `savings_${customer.memberId}`
//             );
//             showToast("Exporting ledger…");
//           }}
//           style={{
//             width: 36,
//             height: 36,
//             borderRadius: "50%",
//             background: "var(--bg-secondary)",
//             border: "none",
//             cursor: "pointer",
//             display: "flex",
//             alignItems: "center",
//             justifyContent: "center",
//             color: "var(--text-secondary)",
//             fontSize: 15,
//           }}
//         >
//           <Icon name="export" size={18} />
//         </button>
//       </div>

//       {/* Balance hero card */}
//       <div
//         style={{
//           margin: "20px 16px 0",
//           background: "var(--bg-card)",
//           borderRadius: 20,
//           padding: "28px 24px",
//           boxShadow: "0 2px 12px rgba(0,0,0,0.06)",
//           position: "relative",
//         }}
//       >
//         <p style={{ fontSize: 13, color: "var(--text-subtle)", margin: "0 0 6px", fontWeight: 500, textAlign: "center" }}>
//           Account balance
//         </p>
//         {(() => {
//           const bal = (customer.savings || 0).toFixed(2);
//           const [whole, dec] = bal.split(".");
//           const formatted = Number(whole).toLocaleString();
//           return (
//             <div style={{ display: "flex", justifyContent: "center", alignItems: "baseline", gap: 1, marginBottom: 10 }}>
//               <span
//                 style={{
//                   fontSize: 36,
//                   fontWeight: 700,
//                   color: "#001878",
//                   letterSpacing: -1,
//                 }}
//               >
//                 GHS {formatted}.
//               </span>
//               <span
//                 style={{
//                   fontSize: 28,
//                   fontWeight: 700,
//                   color: "#8aaaa6",
//                   letterSpacing: -1,
//                 }}
//               >
//                 {dec}
//               </span>
//             </div>
//           );
//         })()}
//         <div
//           style={{
//             display: "flex",
//             alignItems: "center",
//             gap: 6,
//             color: "var(--text-muted)",
//             fontSize: 13,
//             justifyContent: "center",
//           }}
//         >
//           <span><Icon name="user" /></span>
//           <span>{customer.name}</span>
//           <span
//             style={{
//               marginLeft: 8,
//               background: "var(--bg-secondary)",
//               padding: "1px 8px",
//               borderRadius: 20,
//               fontSize: 12,
//               color: "var(--text-secondary)",
//             }}
//           >
//             {customer.memberId}
//           </span>
//         </div>
//       </div>

//       {/* Quick action buttons */}
//       <div
//         style={{
//           margin: "16px 16px 0",
//           background: "var(--bg-card)",
//           borderRadius: 20,
//           padding: "20px 16px",
//           display: "flex",
//           justifyContent: "space-around",
//           boxShadow: "0 2px 12px rgba(0,0,0,0.06)",
//         }}
//       >
//         {[
//           { label: "Deposit", icon: "arrow-up", color: "#10b981", action: onDeposit },
//           { label: "Withdraw", icon: "arrow-down", color: "#ef4444", action: onWithdraw },
//         ].map(({ label, icon, color, action }) => (
//           <button
//             key={label}
//             onClick={action}
//             style={{
//               display: "flex",
//               flexDirection: "column",
//               alignItems: "center",
//               gap: 8,
//               background: "none",
//               border: "none",
//               cursor: "pointer",
//             }}
//           >
//             <div
//               style={{
//                 width: 52,
//                 height: 52,
//                 borderRadius: "50%",
//                 background: `${color}18`,
//                 display: "flex",
//                 alignItems: "center",
//                 justifyContent: "center",
//                 fontSize: 20,
//                 color,
//                 fontWeight: 700,
//                 boxShadow: "0 2px 6px rgba(0,0,0,0.06)",
//               }}
//             >
//               <Icon name={icon} size={20} color={color} />
//             </div>
//             <span style={{ fontSize: 13, color: "var(--text-secondary)", fontWeight: 500 }}>
//               {label}
//             </span>
//           </button>
//         ))}
//       </div>

//       {/* Transactions section */}
//       <div style={{ margin: "20px 16px 100px" }}>
//         <div
//           style={{
//             display: "flex",
//             justifyContent: "space-between",
//             alignItems: "center",
//             marginBottom: 14,
//           }}
//         >
//           <span style={{ fontSize: 16, fontWeight: 700, color: "var(--text-primary)" }}>
//             Transactions
//           </span>
//           {transactions.length > 6 && (
//             <button
//               onClick={() => setShowAll((s) => !s)}
//               style={{
//                 background: "var(--bg-secondary)",
//                 border: "none",
//                 cursor: "pointer",
//                 padding: "6px 14px",
//                 borderRadius: 20,
//                 fontSize: 13,
//                 color: "var(--text-secondary)",
//                 fontWeight: 600,
//               }}
//             >
//               {showAll ? "show less" : "see all"}
//             </button>
//           )}
//         </div>

//         {transactions.length === 0 ? (
//           <div
//             style={{
//               background: "var(--bg-card)",
//               borderRadius: 16,
//               padding: 32,
//               textAlign: "center",
//               color: "var(--text-subtle)",
//               boxShadow: "0 2px 8px rgba(0,0,0,0.04)",
//             }}
//           >
//             No transactions yet
//           </div>
//         ) : (
//           <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
//             {displayed.map((tx) => {
//               const isDeposit = tx.type === "deposit";
//               return (
//                 <div
//                   key={tx.id}
//                   style={{
//                     background: "var(--bg-card)",
//                     borderRadius: 16,
//                     padding: "14px 16px",
//                     display: "flex",
//                     alignItems: "center",
//                     gap: 14,
//                     boxShadow: "0 2px 8px rgba(0,0,0,0.04)",
//                   }}
//                 >
//                   <div
//                     style={{
//                       width: 44,
//                       height: 44,
//                       borderRadius: "50%",
//                       background: `${isDeposit ? "#10b981" : "#ef4444"}18`,
//                       flexShrink: 0,
//                       display: "flex",
//                       alignItems: "center",
//                       justifyContent: "center",
//                       fontSize: 18,
//                       color: isDeposit ? "#10b981" : "#ef4444",
//                       fontWeight: 700,
//                     }}
//                   >
//                     <Icon name={isDeposit ? "arrow-up" : "arrow-down"} size={20} />
//                   </div>
//                   <div style={{ flex: 1, minWidth: 0 }}>
//                     <p
//                       style={{
//                         margin: 0,
//                         fontWeight: 600,
//                         fontSize: 15,
//                         color: "var(--text-primary)",
//                         whiteSpace: "nowrap",
//                         overflow: "hidden",
//                         textOverflow: "ellipsis",
//                       }}
//                     >
//                       {tx.description || (isDeposit ? "Savings Deposit" : "Savings Withdrawal")}
//                     </p>
//                     <p style={{ margin: "3px 0 0", fontSize: 12, color: "var(--text-subtle)" }}>
//                       {isDeposit ? "Deposited" : "Withdrawn"} · {tx.date}
//                     </p>
//                   </div>
//                   <div style={{ textAlign: "right", flexShrink: 0 }}>
//                     <p
//                       style={{
//                         margin: 0,
//                         fontWeight: 700,
//                         fontSize: 16,
//                         color: isDeposit ? `${"var(--text-secondary)"}10` : "#ef4444",
//                       }}
//                     >
//                       {isDeposit ? "+" : "−"}
//                       {fmtCur(tx.amount)}
//                     </p>
//                     <p style={{ margin: "3px 0 0", fontSize: 12, color: "var(--text-subtle)" }}>
//                       Bal: {fmtCur(tx.balanceAfter)}
//                     </p>
//                   </div>
//                 </div>
//               );
//             })}
//           </div>
//         )}
//       </div>
//     </div>
//   );
// }

// // ─── Main Savings Component ────────────────────────────────────────────────────
// export default function Savings({ showToast }) {
//   const {
//     customers,
//     settings,
//     savingsTransactions,
//     recordSavingsDeposit,
//     recordSavingsWithdrawal,
//     loading,
//     currentUser,
//     userRole,
//   } = useApp();

//   const [search, setSearch] = useState("");
//   const [txSearch, setTxSearch] = useState("");
//   const [tab, setTab] = useState("accounts");
//   const [activeModal, setActiveModal] = useState(null);
//   const [submitting, setSubmitting] = useState(false);
//   const [viewCustomer, setViewCustomer] = useState(null);
//   const [isMobile, setIsMobile] = useState(window.innerWidth < 768);

//   const [form, setForm] = useState({
//     amount: "",
//     description: "",
//     date: "",
//     depositorName: "",
//     depositorContact: "",
//   });
//   const setF = (k, v) => setForm((f) => ({ ...f, [k]: v }));

//   useEffect(() => {
//     const handler = () => setIsMobile(window.innerWidth < 768);
//     window.addEventListener("resize", handler);
//     return () => window.removeEventListener("resize", handler);
//   }, []);

//   if (loading) return <LoadingSpinner />;

//   const currency = settings?.currency || "GHS";
//   const allCust = customers || [];
//   const activeCust = allCust.filter((c) => c?.status === "active");
//   // All transactions — unfiltered (used for stats and per-customer ledger)
//   const allTx = savingsTransactions || [];

//   // Role-scoped transaction list:
//   // admin/manager/auditor → see all
//   // teller → only their own
//   const canSeeAll = can(userRole, "view_all_transactions");
//   const txList = canSeeAll
//     ? allTx
//     : allTx.filter((t) => t.performedBy === currentUser?.id);

//   const totalSavings    = allCust.reduce((s, c) => s + (c?.savings || 0), 0);
//   const totalDeposits   = allTx.filter((t) => t.type === "deposit").reduce((s, t) => s + (t.amount || 0), 0);
//   const totalWithdrawals = allTx.filter((t) => t.type === "withdrawal").reduce((s, t) => s + (t.amount || 0), 0);

//   const filteredCust = activeCust.filter(
//     (c) =>
//       c.name?.toLowerCase().includes(search.toLowerCase()) ||
//       c.memberId?.toLowerCase().includes(search.toLowerCase())
//   );

//   const filteredTx = txList
//     .filter(
//       (t) =>
//         t.customerName?.toLowerCase().includes(txSearch.toLowerCase()) ||
//         t.description?.toLowerCase().includes(txSearch.toLowerCase())
//     )
//     .sort((a, b) => new Date(b.created) - new Date(a.created));

//   // Per-customer ledger uses allTx so admins and the ledger always show full history
//   const custTx = viewCustomer
//     ? allTx
//         .filter((t) => t.customerId === viewCustomer.id)
//         .sort((a, b) => new Date(b.created) - new Date(a.created))
//     : [];

//   const openModal = (type, customer) => {
//     setActiveModal({ type, customer });
//     setForm({
//       amount: "",
//       description: "",
//       date: new Date().toISOString().split("T")[0],
//       depositorName: "",
//       depositorContact: "",
//     });
//   };

//   const handleSaveTransaction = async () => {
//     if (!form.amount || Number(form.amount) <= 0)
//       return showToast("Enter a valid amount", "error");
//     setSubmitting(true);
//     const isDeposit = activeModal.type === "deposit";
//     const result = isDeposit
//       ? await recordSavingsDeposit(
//           activeModal.customer.id,
//           form.amount,
//           form.description
//         )
//       : await recordSavingsWithdrawal(
//           activeModal.customer.id,
//           form.amount,
//           form.description
//         );
//     setSubmitting(false);

//     if (result.success) {
//       showToast(
//         `${isDeposit ? "Deposit" : "Withdrawal"} of ${fmtCur(
//           Number(form.amount)
//         )} recorded!`
//       );
//       // printSavingsReceipt({
//       //   institutionName: settings?.institutionName,
//       //   institutionAddress: settings?.address,
//       //   institutionPhone: settings?.phone,
//       //   isDeposit,
//       //   member: {
//       //     name: activeModal.customer.name,
//       //     memberId: activeModal.customer.memberId,
//       //   },
//       //   amount: Number(form.amount),
//       //   newBalance: result.newBalance,
//       //   description: form.description,
//       //   date: fmtDate(form.date || new Date().toLocaleDateString()),
//       //   depositorName: form.depositorName,
//       //   depositorContact: form.depositorContact,
//       // });
//       if (viewCustomer?.id === activeModal.customer.id) {
//         setViewCustomer((c) => ({ ...c, savings: result.newBalance }));
//       }
//       setActiveModal(null);
//     } else {
//       showToast(result.error || "Transaction failed", "error");
//     }
//   }

//   const handleTransaction = async () => {
//     if (!form.amount || Number(form.amount) <= 0)
//       return showToast("Enter a valid amount", "error");
//     setSubmitting(true);
//     const isDeposit = activeModal.type === "deposit";
//     const result = isDeposit
//       ? await recordSavingsDeposit(
//           activeModal.customer.id,
//           form.amount,
//           form.description
//         )
//       : await recordSavingsWithdrawal(
//           activeModal.customer.id,
//           form.amount,
//           form.description
//         );
//     setSubmitting(false);

//     if (result.success) {
//       showToast(
//         `${isDeposit ? "Deposit" : "Withdrawal"} of ${fmtCur(
//           Number(form.amount)
//         )} recorded!`
//       );
//       printSavingsReceipt({
//         institutionName: settings?.institutionName,
//         institutionAddress: settings?.address,
//         institutionPhone: settings?.phone,
//         isDeposit,
//         member: {
//           name: activeModal.customer.name,
//           memberId: activeModal.customer.memberId,
//         },
//         amount: Number(form.amount),
//         newBalance: result.newBalance,
//         description: form.description,
//         date: fmtDate(form.date || new Date().toLocaleDateString()),
//         depositorName: form.depositorName,
//         depositorContact: form.depositorContact,
//       });
//       if (viewCustomer?.id === activeModal.customer.id) {
//         setViewCustomer((c) => ({ ...c, savings: result.newBalance }));
//       }
//       setActiveModal(null);
//     } else {
//       showToast(result.error || "Transaction failed", "error");
//     }
//   };

//   const handleExportAll = () => {
//     exportExcel(
//       [
//         {
//           name: "Savings Accounts",
//           data: activeCust.map((c) => ({
//             "Member ID": c.memberId,
//             Name: c.name,
//             Phone: c.phone,
//             "Savings Balance": c.savings || 0,
//           })),
//         },
//         {
//           name: "Transactions",
//           data: txList.map((t) => ({
//             Date: t.date,
//             "Member ID": t.memberId,
//             Member: t.customerName,
//             Type: t.type,
//             Amount: t.amount,
//             Description: t.description,
//             "Balance After": t.balanceAfter,
//           })),
//         },
//       ],
//       "savings_report"
//     );
//     showToast("Exporting savings data…");
//   };

//   // ─── Mobile full-screen ledger ─────────────────────────────────────────────
//   if (isMobile && viewCustomer) {
//     return (
//       <MobileLedgerModal
//         customer={viewCustomer}
//         transactions={custTx}
//         onClose={() => setViewCustomer(null)}
//         onDeposit={() => openModal("deposit", viewCustomer)}
//         onWithdraw={() => openModal("withdraw", viewCustomer)}
//         fmtCur={fmtCur}
//         exportExcel={exportExcel}
//         showToast={showToast}
//       />
//     );
//   }

//   // ─── MAIN RENDER ─────────────────────────────────────────────────────────────
//   return (
//     <div>
//       {/* Stats */}
//       <div className="stats-grid" style={{ marginBottom: 24 }}>
//         {[
//           { label: "Total Savings Pool", value: fmtCur(totalSavings), color: "#001878" },
//           { label: "Active Savers", value: activeCust.filter((c) => (c.savings || 0) > 0).length, color: "#001878" },
//           { label: "Total Deposits (all)", value: fmtCur(totalDeposits), color: "#001878" },
//           { label: "Total Withdrawals", value: fmtCur(totalWithdrawals), color: "#ef4444" },
//         ].map((s, i) => (
//           <div key={i} style={styles.statCard}>
//             <p style={styles.statLabel}>{s.label}</p>
//             <p style={{ ...styles.statValue, color: s.color }}>{s.value}</p>
//           </div>
//         ))}
//       </div>

//       {/* Tabs row */}
//       <div
//         style={{
//           display: "flex",
//           justifyContent: "space-between",
//           alignItems: "center",
//           marginBottom: 20,
//         }}
//       >
//         <div style={styles.tabs}>
//           {["accounts", "transactions"].map((t) => (
//             <button
//               key={t}
//               onClick={() => {
//                 setTab(t);
//                 setViewCustomer(null);
//               }}
//               style={{
//                 ...styles.tab,
//                 ...(tab === t ? styles.tabActive : {}),
//               }}
//             >
//               {t.charAt(0).toUpperCase() + t.slice(1)}
//             </button>
//           ))}
//         </div>
//         <button style={styles.btnSecondary} onClick={handleExportAll}>
//           ⬇ Export Excel
//         </button>
//       </div>

//       {/* ─── ACCOUNTS TAB ─── */}
//       {tab === "accounts" && !viewCustomer && (
//         <div>
//           <div className="page-actions">
//             <div className="search-box">
//               <Icon name="search" size={16} />
//               <input
//                 style={styles.searchInput}
//                 placeholder="Search member…"
//                 value={search}
//                 onChange={(e) => setSearch(e.target.value)}
//               />
//             </div>
//           </div>

//           {isMobile ? (
//             // Mobile Accounts – card list (tap card → ledger)
//             <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
//               {filteredCust.length === 0 ? (
//                 <div style={{ textAlign: "center", color: "var(--text-subtle)", padding: 32 }}>
//                   No active members found
//                 </div>
//               ) : (
//                 filteredCust.map((c) => (
//                   <div
//                     key={c.id}
//                     onClick={() => setViewCustomer(c)}
//                     style={{
//                       background: "var(--bg-card)",
//                       borderRadius: 18,
//                       padding: "16px 18px",
//                       boxShadow: "0 2px 12px rgba(0,0,0,0.06)",
//                       border: "1px solid var(--border-light)",
//                       display: "flex",
//                       alignItems: "center",
//                       justifyContent: "space-between",
//                       gap: 12,
//                       cursor: "pointer",
//                       transition: "box-shadow 0.15s",
//                     }}
//                     onMouseEnter={e => e.currentTarget.style.boxShadow = "0 6px 20px rgba(0,0,0,0.1)"}
//                     onMouseLeave={e => e.currentTarget.style.boxShadow = "0 2px 12px rgba(0,0,0,0.06)"}
//                   >
//                     {/* Left — name + ID/phone */}
//                     <div style={{ minWidth: 0, flex: 1 }}>
//                       <p style={{
//                         margin: 0, fontWeight: 700, fontSize: 16,
//                         color: "var(--text-primary)", whiteSpace: "nowrap",
//                         overflow: "hidden", textOverflow: "ellipsis",
//                       }}>
//                         {c.name}
//                       </p>
//                       <p style={{ margin: "3px 0 0", fontSize: 12, color: "#94a3b8" }}>
//                         {c.memberId} • {c.phone}
//                       </p>
//                     </div>

//                     {/* Right — balance + action buttons */}
//                     <div
//                       style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}
//                       onClick={e => e.stopPropagation()} // don't trigger card click
//                     >
//                       {/* Balance */}
//                       <div style={{ textAlign: "right", marginRight: 4 }}>
//                         <p style={{ margin: 0, fontSize: 11, color: "#94a3b8", fontWeight: 500 }}>Bal:</p>
//                         <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: "#001878" }}>
//                           {fmtCur(c.savings || 0)}
//                         </p>
//                       </div>

//                       {/* Deposit button — circular green */}
//                       <button
//                         onClick={() => openModal("deposit", c)}
//                         style={{
//                           width: 38, height: 38, borderRadius: "50%",
//                           background: `${"#001878"}25`, border: "none", cursor: "pointer",
//                           display: "flex", alignItems: "center", justifyContent: "center",
//                           color: "#001878", fontSize: 18, fontWeight: 700,
//                           flexShrink: 0,
//                         }}
//                         title="Deposit"
//                       >
//                         <Icon name="plus" size={20} />
//                       </button>

//                       {/* Withdraw button — circular red */}
//                       <button
//                         onClick={() => openModal("withdraw", c)}
//                         style={{
//                           width: 38, height: 38, borderRadius: "50%",
//                           background: `${"#ef4444"}18`, border: "none", cursor: "pointer",
//                           display: "flex", alignItems: "center", justifyContent: "center",
//                           color: "#ef4444", fontSize: 18, fontWeight: 700,
//                           flexShrink: 0,
//                         }}
//                         title="Withdraw"
//                       >
//                           <Icon name="minus" size={20} />
                        
//                       </button>
//                     </div>
//                   </div>
//                 ))
//               )}
//             </div>
//           ) : (
//             // Desktop Accounts – table
//             <div style={{ ...styles.card, padding: 0 }}>
//               <div style={tableContainerStyle}>
//                 <table style={{ ...styles.table, minWidth: "800px" }}>
//                   <thead>
//                     <tr>
//                       {["Member ID", "Name", "Phone", "Savings Balance", "Actions"].map((h) => (
//                         <th key={h} style={{ ...styles.th, whiteSpace: "nowrap" }}>
//                           {h}
//                         </th>
//                       ))}
//                     </tr>
//                   </thead>
//                   <tbody>
//                     {filteredCust.length === 0 ? (
//                       <tr>
//                         <td colSpan={5} style={{ ...styles.td, textAlign: "center", color: "var(--text-subtle)", padding: 32 }}>
//                           No active members found
//                         </td>
//                       </tr>
//                     ) : (
//                       filteredCust.map((c) => (
//                         <tr key={c.id} style={styles.tr}>
//                           <td style={{ ...styles.td, whiteSpace: "nowrap" }}>
//                             <span style={styles.badge}>{c.memberId}</span>
//                           </td>
//                           <td style={{ ...styles.td, whiteSpace: "nowrap" }}>
//                             <button
//                               style={{ background: "none", border: "none", cursor: "pointer", fontWeight: 600, color: "var(--text-primary)", fontSize: 14, padding: 0 }}
//                               onClick={() => setViewCustomer(c)}
//                             >
//                               {c.name}
//                             </button>
//                           </td>
//                           <td style={{ ...styles.td, whiteSpace: "nowrap" }}>{c.phone}</td>
//                           <td style={{ ...styles.td, whiteSpace: "nowrap" }}>
//                             <span style={{ color: "#001878", fontWeight: 700 }}>{fmtCur(c.savings || 0)}</span>
//                           </td>
//                           <td style={{ ...styles.td, whiteSpace: "normal", minWidth: "200px" }}>
//                             <button
//                               style={{ ...styles.btnSm, background: `${"#001878"}30`, color: "#001878" }}
//                               onClick={() => openModal("deposit", c)}
//                             >
//                               <Icon name="plus" size={13} /> Deposit
//                             </button>
//                             <button
//                               style={{ ...styles.btnSm, background: `${"#ef4444"}30`, color: "#ef4444" }}
//                               onClick={() => openModal("withdraw", c)}
//                             >
//                               Withdraw
//                             </button>
//                             <button style={styles.btnSm} onClick={() => setViewCustomer(c)}>
//                               Ledger
//                             </button>
//                           </td>
//                         </tr>
//                       ))
//                     )}
//                   </tbody>
//                 </table>
//               </div>
//             </div>
//           )}
//         </div>
//       )}

//       {/* ─── DESKTOP LEDGER (not mobile) ─── */}
//       {tab === "accounts" && viewCustomer && !isMobile && (
//         <div>
//           <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20, flexWrap: "wrap" }}>
//             <button style={styles.btnSecondary} onClick={() => setViewCustomer(null)}>← Back</button>
//             <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
//               Savings Ledger — {viewCustomer.name} ({viewCustomer.memberId})
//             </h3>
//             <span style={{ marginLeft: "auto", fontWeight: 700, color: "#001878", fontSize: 16 }}>
//               Balance: {fmtCur(viewCustomer.savings || 0)}
//             </span>
//             <button style={{ ...styles.btnSm, background: "#d1fae5", color: "#065f46" }} onClick={() => openModal("deposit", viewCustomer)}>
//               + Deposit
//             </button>
//             <button style={{ ...styles.btnSm, background: "#fee2e2", color: "#991b1b" }} onClick={() => openModal("withdraw", viewCustomer)}>
//               Withdraw
//             </button>
//             <button style={styles.btnSecondary} onClick={() => {
//               exportExcel([{ name: viewCustomer.name, data: custTx.map((t) => ({ Date: t.date, Type: t.type, Amount: t.amount, Description: t.description, "Balance After": t.balanceAfter })) }], `savings_${viewCustomer.memberId}`);
//               showToast("Exporting ledger…");
//             }}>
//               ⬇ Export
//             </button>
//           </div>
//           <div style={{ ...styles.card, padding: 0 }}>
//             {custTx.length === 0 ? (
//               <p style={{ textAlign: "center", color: "var(--text-subtle)", padding: 32 }}>No transactions yet.</p>
//             ) : (
//               <div style={tableContainerStyle}>
//                 <table style={{ ...styles.table, minWidth: "700px" }}>
//                   <thead>
//                     <tr>
//                       {["Date", "Type", "Amount", "Description", "Balance After"].map((h) => (
//                         <th key={h} style={{ ...styles.th, whiteSpace: "nowrap" }}>{h}</th>
//                       ))}
//                     </tr>
//                   </thead>
//                   <tbody>
//                     {custTx.map((tx) => (
//                       <tr key={tx.id} style={styles.tr}>
//                         <td style={{ ...styles.td, whiteSpace: "nowrap" }}>{tx.date}</td>
//                         <td style={{ ...styles.td, whiteSpace: "nowrap" }}>
//                           <span style={{ background: tx.type === "deposit" ? `${"#10b981"}30` : `${"#ef4444"}30`, color: tx.type === "deposit" ? "#10b981" : "#ef4444", padding: "3px 10px", borderRadius: 20, fontSize: 12, fontWeight: 600, textTransform: "capitalize" }}>
//                             {tx.type}
//                           </span>
//                         </td>
//                         <td style={{ ...styles.td, whiteSpace: "nowrap" }}>
//                           <span style={{ color: tx.type === "deposit" ? "#10b981" : "#ef4444", fontWeight: 700 }}>
//                             {tx.type === "deposit" ? "+" : "−"}{fmtCur(tx.amount)}
//                           </span>
//                         </td>
//                         <td style={{ ...styles.td, whiteSpace: "normal", minWidth: "180px" }}>{tx.description || "—"}</td>
//                         <td style={{ ...styles.td, whiteSpace: "nowrap" }}>{fmtCur(tx.balanceAfter)}</td>
//                       </tr>
//                     ))}
//                   </tbody>
//                 </table>
//               </div>
//             )}
//           </div>
//         </div>
//       )}

//       {/* ─── TRANSACTIONS TAB ─── */}
//       {tab === "transactions" && (
//         <div>
//           {/* Teller scoped notice */}
//           {!canSeeAll && (
//             <div style={{
//               background: "rgba(59,130,246,0.08)",
//               border: "1px solid rgba(59,130,246,0.2)",
//               borderRadius: 10,
//               padding: "10px 16px",
//               marginBottom: 16,
//               fontSize: 13,
//               color: "#60a5fa",
//               display: "flex",
//               alignItems: "center",
//               gap: 8,
//             }}>
//               <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
//               Showing only transactions you processed.
//             </div>
//           )}
//           <div className="page-actions">
//             <div className="search-box">
//               <Icon name="search" size={16} />
//               <input
//                 style={styles.searchInput}
//                 placeholder="Search by name, ID, description…"
//                 value={txSearch}
//                 onChange={(e) => setTxSearch(e.target.value)}
//               />
//             </div>
//           </div>

//           {isMobile ? (
//             // Mobile Transactions – card list
//             <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
//               {filteredTx.length === 0 ? (
//                 <div style={{ textAlign: "center", color: "var(--text-subtle)", padding: 32 }}>
//                   No transactions yet
//                 </div>
//               ) : (
//                 filteredTx.map((tx) => {
//                   const isDeposit = tx.type === "deposit";
//                   return (
//                     <div
//                       key={tx.id}
//                       style={{
//                         background: "var(--bg-card)",
//                         borderRadius: 16,
//                         padding: 14,
//                         boxShadow: "0 2px 8px rgba(0,0,0,0.04)",
//                         border: "1px solid var(--border)",
//                         display: "flex",
//                         alignItems: "center",
//                         gap: 12,
//                       }}
//                     >
//                       <div
//                         style={{
//                           width: 44,
//                           height: 44,
//                           borderRadius: "50%",
//                           background: `${isDeposit ? "#10b981" : "#ef4444"}18`,
//                           flexShrink: 0,
//                           display: "flex",
//                           alignItems: "center",
//                           justifyContent: "center",
//                           color: isDeposit ? "#10b981" : "#ef4444",
//                         }}
//                       >
//                         <Icon name={isDeposit ? "arrow-up" : "arrow-down"} size={20} />
//                       </div>
//                       <div style={{ flex: 1 }}>
//                         <div style={{ fontWeight: 600, fontSize: 15 }}>
//                           {tx.customerName} <span style={{ fontWeight: 400, fontSize: 12, color: "var(--text-subtle)" }}>({tx.memberId})</span>
//                         </div>
//                         <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 2 }}>
//                           {tx.description || (isDeposit ? "Deposit" : "Withdrawal")}
//                         </div>
//                         <div style={{ fontSize: 12, color: "var(--text-subtle)", marginTop: 4 }}>
//                           {tx.date}
//                         </div>
//                       </div>
//                       <div style={{ textAlign: "right" }}>
//                         <div style={{ fontWeight: 700, fontSize: 16, color: isDeposit ? "#10b981" : "#ef4444" }}>
//                           {isDeposit ? "+" : "−"}{fmtCur(tx.amount)}
//                         </div>
//                         <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>
//                           Bal: {fmtCur(tx.balanceAfter)}
//                         </div>
//                       </div>
//                     </div>
//                   );
//                 })
//               )}
//             </div>
//           ) : (
//             // Desktop Transactions – table
//             <div style={{ ...styles.card, padding: 0 }}>
//               <div style={tableContainerStyle}>
//                 <table style={{ ...styles.table, minWidth: "900px" }}>
//                   <thead>
//                     <tr>
//                       {["Date", "Member ID", "Member", "Type", "Amount", "Description", "Balance After", ...(canSeeAll ? ["Processed By"] : [])].map((h) => (
//                         <th key={h} style={{ ...styles.th, whiteSpace: "nowrap" }}>{h}</th>
//                       ))}
//                     </tr>
//                   </thead>
//                   <tbody>
//                     {filteredTx.length === 0 ? (
//                       <tr>
//                         <td colSpan={7} style={{ ...styles.td, textAlign: "center", color: "var(--text-subtle)", padding: 32 }}>
//                           No transactions yet
//                         </td>
//                       </tr>
//                     ) : (
//                       filteredTx.map((tx) => (
//                         <tr key={tx.id} style={styles.tr}>
//                           <td style={{ ...styles.td, whiteSpace: "nowrap" }}>{tx.date}</td>
//                           <td style={{ ...styles.td, whiteSpace: "nowrap" }}>
//                             <span style={styles.badge}>{tx.memberId || "—"}</span>
//                           </td>
//                           <td style={{ ...styles.td, whiteSpace: "nowrap" }}>
//                             <span style={{ fontWeight: 600 }}>{tx.customerName}</span>
//                           </td>
//                           <td style={{ ...styles.td, whiteSpace: "nowrap" }}>
//                             <span style={{ background: tx.type === "deposit" ? `${"#10b981"}30` : `${"#ef4444"}30`, color: tx.type === "deposit" ? "#10b981" : "#ef4444", padding: "3px 10px", borderRadius: 20, fontSize: 12, fontWeight: 600, textTransform: "capitalize" }}>
//                               {tx.type}
//                             </span>
//                           </td>
//                           <td style={{ ...styles.td, whiteSpace: "nowrap" }}>
//                             <span style={{ color: tx.type === "deposit" ? "#10b981" : "#ef4444", fontWeight: 700 }}>
//                               {tx.type === "deposit" ? "+" : "−"}{fmtCur(tx.amount)}
//                             </span>
//                           </td>
//                           <td style={{ ...styles.td, whiteSpace: "normal", minWidth: "150px" }}>{tx.description || "—"}</td>
//                           <td style={{ ...styles.td, whiteSpace: "nowrap" }}>{fmtCur(tx.balanceAfter)}</td>
//                         {canSeeAll && (
//                           <td style={{ ...styles.td, whiteSpace: "nowrap", color: "var(--text-muted)", fontSize: 13 }}>
//                             {tx.performedByName || "—"}
//                           </td>
//                         )}
//                         </tr>
//                       ))
//                     )}
//                   </tbody>
//                 </table>
//               </div>
//             </div>
//           )}
//         </div>
//       )}

//       {/* ─── DEPOSIT / WITHDRAWAL MODAL ─── */}
//       {activeModal && (
//         <div style={styles.overlay} onClick={() => setActiveModal(null)}>
//           <div style={styles.modal} onClick={(e) => e.stopPropagation()}>
//             <button style={styles.modalClose} onClick={() => setActiveModal(null)}>
//               <Icon name="x" size={18} />
//             </button>
//             <h2 style={styles.modalTitle}>
//               {activeModal.type === "deposit" ? "💳 Record Deposit" : "💰 Record Withdrawal"}
//             </h2>

//             <div
//               style={{
//                 background: "linear-gradient(135deg,#0f172a,#1e3a5f)",
//                 borderRadius: 12,
//                 padding: "16px 20px",
//                 marginBottom: 20,
//                 color: "#fff",
//                 display: "flex",
//                 justifyContent: "space-between",
//                 alignItems: "center",
//               }}
//             >
//               <div>
//                 <p style={{ fontWeight: 700, fontSize: 16, margin: 0 }}>{activeModal.customer.name}</p>
//                 <p style={{ color: "rgba(255,255,255,0.6)", fontSize: 13, margin: "4px 0 0" }}>
//                   {activeModal.customer.memberId}
//                 </p>
//               </div>
//               <div style={{ textAlign: "right" }}>
//                 <p style={{ color: "rgba(255,255,255,0.6)", fontSize: 12, margin: 0 }}>Current Balance</p>
//                 <p style={{ color: "#4ade80", fontWeight: 800, fontSize: 20, margin: "4px 0 0" }}>
//                   {fmtCur(activeModal.customer.savings || 0)}
//                 </p>
//               </div>
//             </div>

//             <label style={styles.label}>Amount ({currency}) *</label>
//             <input
//               type="number"
//               style={styles.input}
//               placeholder="Enter amount"
//               value={form.amount}
//               onChange={(e) => setF("amount", e.target.value)}
//               onKeyDown={(e) => { if (e.key === "Enter") handleSaveTransaction(); }}
//               autoFocus
//             />

//             {form.amount && Number(form.amount) > 0 && (
//               <div style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: 8, padding: "10px 14px", marginBottom: 14, fontSize: 13 }}>
//                 New balance after {activeModal.type}:{" "}
//                 <strong style={{ color: "#001878" }}>
//                   {fmtCur(
//                     activeModal.type === "deposit"
//                       ? (activeModal.customer.savings || 0) + Number(form.amount)
//                       : Math.max(0, (activeModal.customer.savings || 0) - Number(form.amount))
//                   )}
//                 </strong>
//                 {activeModal.type === "withdraw" && Number(form.amount) > (activeModal.customer.savings || 0) && (
//                   <span style={{ color: "#ef4444", marginLeft: 8 }}>⚠ Exceeds balance</span>
//                 )}
//               </div>
//             )}

//             <label style={styles.label}>Date *</label>
//             <input type="date" style={styles.input} value={form.date} onChange={(e) => setF("date", e.target.value)} />

//             <label style={styles.label}>Description / Narration</label>
//             <input
//               style={styles.input}
//               placeholder="e.g. Monthly savings, school fees…"
//               value={form.description}
//               onChange={(e) => setF("description", e.target.value)}
//             />

//             {activeModal.type === "deposit" && (
//               <div style={{ background: `${"#fcdf6d"}18`, border: `1px solid ${"#fa9906"}50`, borderRadius: 10, padding: "14px 16px", marginTop: 4 }}>
//                 <div style={{ fontSize: 13, fontWeight: 700, color: `${"#dd5602"}`, marginBottom: 10 }}>
//                   <span>
//                       <Icon name={'user'} size={14} />
//                     </span> Person Making This Deposit
//                   <span style={{ fontWeight: 400, color: "#a16207", fontSize: 12, marginLeft: 6 }}>(if different from account holder)</span>
//                 </div>
//                 <label style={styles.label}>Full Name</label>
//                 <input style={styles.input} placeholder="Name of person bringing the cash" value={form.depositorName} onChange={(e) => setF("depositorName", e.target.value)} />
//                 <label style={styles.label}>Contact / Phone</label>
//                 <input style={styles.input} placeholder="Phone number" value={form.depositorContact} onChange={(e) => setF("depositorContact", e.target.value)} />
//                 <p style={{ fontSize: 11, color: "#a16207", margin: "4px 0 0" }}>These details will appear on the printed receipt.</p>
//               </div>
//             )}

//             <div style={styles.modalActions}>
//               <button style={styles.btnSecondary} onClick={() => setActiveModal(null)}>Cancel</button>
//               <button
//                 style={{ ...styles.btnPrimary, color: activeModal.type === "deposit" ? "#2af7b2" : "#ef4444", border: 2,  background: activeModal.type === "deposit" ? "#034e35" : "#ef4444", opacity: submitting ? 0.7 : 1 }}
//                 onClick={handleTransaction}
//                 disabled={submitting}
//               >
                
//                 {submitting ? "Processing…" : activeModal.type === "deposit" ? "Confirm & Print" : "Confirm Withdrawal & Print"}
//               </button>
//               <button
//                 style={{ ...styles.btnPrimary, background: activeModal.type === "deposit" ? "#10b981" : "#ef4444", opacity: submitting ? 0.7 : 1 }}
//                 onClick={handleSaveTransaction}
//                 disabled={submitting}
//               >
//                 {submitting ? "Processing…" : activeModal.type === "deposit" ? "Confirm Deposit" : "Confirm"}
//               </button>
//             </div>
//           </div>
//         </div>
//       )}
//     </div>
//   );
// }
















import { useState, useEffect } from "react";
import { useApp } from "../contexts/AppContext.jsx";
import Icon from "../components/common/Icon.jsx";
import { fmtCur, fmtDate, formatTxDateLabel } from "../utils/formatters";
import { LoadingSpinner } from "../App";
import { exportExcel, beginPrint, printSavingsReceipt, printSavingsLedger, printSavingsReport, printMemberSavingsStatement } from "../utils/exportExcel";
import PrintPicker from "../components/common/PrintPicker.jsx";
import { withRunningBalance, openingBalanceOf, openCyclesFor, nextCycleNo, normalizeCycles, cycleIdOf, getCycleState } from "../utils/savingsCycles";
import './savingsStyle.css'
import './savingsMobile.css'
import { getPhotoUrl } from "../components/common/PhotoUpload.jsx";

const CYCLE_SIZE = 31;
const CLIENT_KEEP = 30;
const EDIT_WINDOW_MS = 48 * 60 * 60 * 1000; // 48 hours to edit a fresh deposit slot

/**
 * Deposit-picker pre-selection. Returns a cycle number only when it cannot
 * guess wrong: a single open cycle, or an amount matching exactly one open
 * cycle. `null` forces an explicit choice (no silent default).
 */
function preselectCycle(customer, txList, amount) {
  const open = openCyclesFor(customer, txList);
  if (open.length === 1) return open[0].no ?? 0;
  if (open.length > 1 && Number(amount) > 0) {
    const matches = open.filter((cy) => Math.abs(Number(cy.amount) - Number(amount)) < 0.005);
    if (matches.length === 1) return matches[0].no ?? 0;
  }
  return null;
}

// Helper functions
const dstr = (d) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};

const initials = (name) => (name || "?").trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();

// ── Period presets for the company transaction ledger ──────────────────────
const PERIOD_OPTIONS = [
  { value: "all", label: "All time" },
  { value: "this_week", label: "This week" },
  { value: "last_week", label: "Last week" },
  { value: "this_month", label: "This month" },
  { value: "last_month", label: "Last month" },
  { value: "this_year", label: "This year" },
  { value: "last_year", label: "Last year" },
  { value: "custom", label: "Custom range…" },
];

function periodRange(p) {
  const now = new Date();
  const y = now.getFullYear(), m = now.getMonth(), d = now.getDate();
  const dow = (now.getDay() + 6) % 7; // Monday = 0
  switch (p) {
    case "this_week":  return { from: dstr(new Date(y, m, d - dow)), to: dstr(now) };
    case "last_week":  return { from: dstr(new Date(y, m, d - dow - 7)), to: dstr(new Date(y, m, d - dow - 1)) };
    case "this_month": return { from: dstr(new Date(y, m, 1)), to: dstr(now) };
    case "last_month": return { from: dstr(new Date(y, m - 1, 1)), to: dstr(new Date(y, m, 0)) };
    case "this_year":  return { from: `${y}-01-01`, to: dstr(now) };
    case "last_year":  return { from: `${y - 1}-01-01`, to: `${y - 1}-12-31` };
    default:           return { from: "", to: "" };
  }
}

const periodLabelFor = (p) => (PERIOD_OPTIONS.find((o) => o.value === p) || PERIOD_OPTIONS[0]).label;

const MONTH_ABBR = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmtDay = (s) => {
  const [y, m, d] = String(s).split("-");
  return `${Number(d)} ${MONTH_ABBR[Number(m) - 1] || ""} ${y}`;
};
/** Label for an arbitrary From–To range (empty ends stay open). */
const rangeLabel = (from, to) => {
  if (from && to) return `${fmtDay(from)} – ${fmtDay(to)}`;
  if (from) return `From ${fmtDay(from)}`;
  if (to) return `Until ${fmtDay(to)}`;
  return "All time";
};

function getCycles(customerTx) {
  const allTx = [...customerTx].sort((a, b) =>
    (a.date || '').localeCompare(b.date || '') ||
    (a.created || '').localeCompare(b.created || '')
  );

  // Group by cycleId — concurrent cycles each keep their own 31-deposit run.
  // Legacy txs (no cycleId) share bucket 0 and split sequentially, exactly
  // like before, so every existing member's ledger numbers stay put.
  const groups = new Map();
  for (const tx of allTx) {
    const cid = cycleIdOf(tx);
    if (!groups.has(cid)) groups.set(cid, []);
    groups.get(cid).push(tx);
  }

  const build = (deps, withs, number) => {
    const cy = { deposits: deps, withdrawals: withs, number };
    cy.complete = cy.deposits.length === CYCLE_SIZE;
    cy.clientTotal = cy.deposits.slice(0, CLIENT_KEEP).reduce((s, d) => s + d.amount, 0)
                   - cy.withdrawals.reduce((s, w) => s + w.amount, 0);
    cy.adminDeposit = cy.deposits[CLIENT_KEEP] || null;
    // Earned cut = completed-cycle deposit + any early-exit [ADMIN CUT] sweep
    cy.adminTotal =
      (cy.adminDeposit ? cy.adminDeposit.amount : 0) +
      cy.withdrawals
        .filter((w) => String(w.description || "").startsWith("[ADMIN CUT]"))
        .reduce((s, w) => s + (Number(w.amount) || 0), 0);
    return cy;
  };

  const cycles = [];
  const cids = [...groups.keys()].sort((a, b) => a - b);
    for (const cid of cids) {
    const txs = groups.get(cid);
    let deps = [];
    let withs = [];
    let legacyRun = 1;
    const flush = () => {
      if (deps.length > 0 || withs.length > 0) {
        const run = build(deps, withs, cid === 0 ? legacyRun++ : cid);
        // Pre-cycles history: feeds the carry-in balance / grand totals but is
        // never rendered as a cycle chip — members only see cycles they opened.
        run.legacy = cid === 0;
        cycles.push(run);
      }
      deps = [];
      withs = [];
    };
    for (const tx of txs) {
      if (tx.type === 'deposit') {
        deps.push(tx);
        if (deps.length === CYCLE_SIZE) flush();
      } else if (tx.type === 'opening') {
        // Carried-in balance: member money, never a cycle slot.
      } else {
        withs.push(tx);
      }
    }
    flush();
  }
  if (cycles.length === 0) cycles.push(build([], [], 1));
  return cycles;
}

function isLocked(tx) {
  if (!tx.created) return true;
  return Date.now() - new Date(tx.created).getTime() >= EDIT_WINDOW_MS;
}

export default function Savings({ showToast, openMember, onOpenMemberDone, onOpenCustomerDetail }) {
  const {
    customers, settings, savingsTransactions,
    recordSavingsDeposit, recordSavingsWithdrawal, updateCustomer,
    updateSavingsTransaction,
    ensureCyclesForCustomer,
    loading, userRole
  } = useApp();

  const [search, setSearch] = useState("");
  const [txSearch, setTxSearch] = useState("");
  const [txPeriod, setTxPeriod] = useState("all");
  const [txRangeFrom, setTxRangeFrom] = useState("");
  const [txRangeTo, setTxRangeTo] = useState("");
  const [stmtMonth, setStmtMonth] = useState("");
  const [stmtYear, setStmtYear] = useState("");
  const [stmtMode, setStmtMode] = useState("month"); // "month" | "range"
  const [stmtFrom, setStmtFrom] = useState("");
  const [stmtTo, setStmtTo] = useState("");
  const [printPicker, setPrintPicker] = useState(null);
  const [memberTab, setMemberTab] = useState("grid");
  const [tab, setTab] = useState("accounts");
  const [activeModal, setActiveModal] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [cutConfirm, setCutConfirm] = useState(null); // early full-withdrawal cut prompt
  const [amountPrompt, setAmountPrompt] = useState(null); // first-cycle custom-amount gate
  const [amountPromptVal, setAmountPromptVal] = useState("");
  const [viewCustomer, setViewCustomer] = useState(null);
  const [activeCycleIdx, setActiveCycleIdx] = useState(null);
  // Custom-amount reminder on the accounts list: hidden once dismissed
  // (remembered per browser). Enforcement happens at the first deposit —
  // this bar is only a heads-up.
  const [amountBanner, setAmountBanner] = useState(() => {
    try { return localStorage.getItem("mfi_custom_amount_banner") || ""; } catch { return ""; }
  });
  
  const [editAmountModal, setEditAmountModal] = useState(null);
  const [newCustomAmount, setNewCustomAmount] = useState("");

  const [activeTxDate, setActiveTxDate] = useState(null);

  const [editTxModal, setEditTxModal] = useState(null);
  const [editTxForm, setEditTxForm] = useState({ amount: "", description: "" });

  const [form, setForm] = useState({ amount: "", description: "", date: "" });
  const setF = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const [cycManual, setCycManual] = useState(false);     // teller picked a cycle by hand
  const [newCycleFor, setNewCycleFor] = useState(null); // "+ New cycle" modal target
  const [newCycleAmount, setNewCycleAmount] = useState("");

  // Keep the open member view, the deposit modal and the new-cycle modal
  // pointed at the LIVE customer record. Deposits and "+ New cycle" refresh
  // `customers`; a stale snapshot used to make the deposit modal claim
  // "No cycle yet" while the hero already showed an open cycle — and could
  // hand out a cycle number that already existed (two "cycle 2"s).
  useEffect(() => {
    const freshOf = (id) => (customers || []).find((x) => x.id === id) || null;
    if (viewCustomer) {
      const fresh = freshOf(viewCustomer.id);
      if (fresh && fresh !== viewCustomer) setViewCustomer(fresh);
    }
    if (activeModal?.customer) {
      const fresh = freshOf(activeModal.customer.id);
      if (fresh && fresh !== activeModal.customer) {
        setActiveModal((m) => (m && m.customer?.id === fresh.id ? { ...m, customer: fresh } : m));
      }
    }
    if (newCycleFor) {
      const fresh = freshOf(newCycleFor.id);
      if (fresh && fresh !== newCycleFor) setNewCycleFor(fresh);
    }
  }, [customers, viewCustomer, activeModal, newCycleFor]);

  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  useEffect(() => {
    const handler = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", handler);
    return () => window.removeEventListener("resize", handler);
  }, []);

  useEffect(() => {
    setMemberTab("grid");
  }, [viewCustomer?.id]);

  // ── Cross-page navigation: Savings Customers sheet → this member's cycles ──
  // (Declared before the loading early-return — hooks must never follow it.)
  useEffect(() => {
    if (loading || !openMember?.id) return;
    const c = (customers || []).find((x) => x.id === openMember.id);
    if (!c) return;
    setTab("accounts");
    setViewCustomer(c);
    setActiveCycleIdx(null);
    onOpenMemberDone?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run when a cross-page jump arrives
  }, [openMember, loading]);

  // Withdrawals recorded before cycle tagging (cycleId = 0): attach them to
  // the cycle active on their date the first time the member is viewed, so
  // old rows show inside their cycle instead of vanishing from the ledger.
  useEffect(() => {
    if (!viewCustomer) return;
    ensureCyclesForCustomer(viewCustomer.id, {
      customer: viewCustomer,
      custTx: (savingsTransactions || []).filter((t) => t.customerId === viewCustomer.id),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run per viewed member
  }, [viewCustomer?.id]);

  if (loading) return <LoadingSpinner />;

  const currency = settings?.currency || "GHS";
  // Savings list: the customers book IS the savings group — every record
  // here belongs to this group by definition.
  const allCust = customers || [];
  const allTx = savingsTransactions || [];

  const getCustTx = (custId) => allTx.filter((t) => t.customerId === custId);

  // Global Stats
  let totalClient = 0, totalAdmin = 0, totalAdminMonth = 0, activeSavers = 0;
  let todayDeposits = 0, yesterdayDeposits = 0;

  const todayStr = dstr(new Date());
  const yestStr = dstr(new Date(Date.now() - 86400000));
  const monthKey = todayStr.slice(0, 7);
  const monthLabel = new Date().toLocaleDateString("en-GB", { month: "long", year: "numeric" });

  allCust.forEach((c) => {
    const cycles = getCycles(getCustTx(c.id));
    cycles.forEach((cy) => {
      totalClient += cy.clientTotal;
      totalAdmin += cy.adminTotal;
      // Month-to-date slice of the SAME earnings: the 31st-deposit cut and any
      // early-exit [ADMIN CUT] sweep whose transaction falls in this month.
      const earnEvents = [
        ...(cy.adminDeposit ? [cy.adminDeposit] : []),
        ...cy.withdrawals.filter((w) => String(w.description || "").startsWith("[ADMIN CUT]")),
      ];
      earnEvents.forEach((ev) => {
        if (String(ev.date || "").slice(0, 7) === monthKey) totalAdminMonth += Number(ev.amount) || 0;
      });
    });
    // Carried-in opening balance counts toward the member's total
    totalClient += openingBalanceOf(getCustTx(c.id));
    // Active = actual total balance (all cycles + opening) is above zero
    if (cycles.reduce((s, cy) => s + cy.clientTotal, 0) + openingBalanceOf(getCustTx(c.id)) > 0) activeSavers++;
    
    getCustTx(c.id).forEach((t) => {
      if (t.type === "deposit") {
        if (t.date === todayStr) todayDeposits += t.amount;
        if (t.date === yestStr) yesterdayDeposits += t.amount;
      }
    });
  });

  let diffHtml = '';
  if (yesterdayDeposits > 0) {
    if (todayDeposits >= yesterdayDeposits) {
      diffHtml = `<span class="stat-up">↑ ${fmtCur(todayDeposits - yesterdayDeposits)}</span> vs ${fmtCur(yesterdayDeposits)} yesterday`;
    } else {
      diffHtml = `<span class="stat-down">↓ ${fmtCur(yesterdayDeposits - todayDeposits)}</span> vs ${fmtCur(yesterdayDeposits)} yesterday`;
    }
  } else {
    diffHtml = `vs ${fmtCur(yesterdayDeposits)} yesterday`;
  }

  const filteredCust = allCust.filter(
    (c) => c.name?.toLowerCase().includes(search.toLowerCase()) || c.memberId?.toLowerCase().includes(search.toLowerCase())
  );

  let globalTxs = [];
  allCust.forEach((c) => {
    // One source of truth: same cycle maths as the hero/grid, cumulative across
    // all cycles (the old hand-rolled loop used different slot rules, so
    // cut slots — and balances — drifted).
    withRunningBalance(getCustTx(c.id)).forEach((tx) => {
      globalTxs.push({ ...tx, customerName: c.name, memberId: c.memberId });
    });
  });
  globalTxs.sort((a, b) => new Date(b.created) - new Date(a.created));

  const txPeriodRange = txPeriod === "custom" ? { from: txRangeFrom, to: txRangeTo } : periodRange(txPeriod);
  const filteredGlobalTx = globalTxs.filter((t) => {
    const d = t.date || "";
    if (txPeriodRange.from && d < txPeriodRange.from) return false;
    if (txPeriodRange.to && d > txPeriodRange.to) return false;
    return (
      (t.customerName || "").toLowerCase().includes(txSearch.toLowerCase()) ||
      (t.memberId || "").toLowerCase().includes(txSearch.toLowerCase()) ||
      (t.description || "").toLowerCase().includes(txSearch.toLowerCase())
    );
  });
  const txPeriodLabel = txPeriod === "custom" ? rangeLabel(txRangeFrom, txRangeTo) : periodLabelFor(txPeriod);
  const companySavingsMenu = [
    {
      label: "Transaction history (period)",
      icon: "book",
      onClick: () => printSavingsLedger({ transactions: filteredGlobalTx, periodLabel: txPeriodLabel, settings: settings || {} }),
    },
    {
      label: "Savings report (company)",
      icon: "chart",
      onClick: () =>
        printSavingsReport({
          customers: allCust,
          transactions: filteredGlobalTx,
          periodLabel: txPeriodLabel,
          settings: settings || {},
          // tx-derived totals (all cycles), not the raw savings field
          pool: totalClient,
          activeSavers: activeSavers,
        }),
    },
  ];

  const uniqueTxDates = Array.from(new Set(filteredGlobalTx.map((tx) => tx.date))).sort((a, b) => b.localeCompare(a));
  const currentTxDate = activeTxDate || (uniqueTxDates.includes(todayStr) ? todayStr : uniqueTxDates[0]);
  const dayTxs = filteredGlobalTx.filter((tx) => tx.date === currentTxDate);

  const dayNet = dayTxs.reduce((sum, tx) => {
    // Opening balance counts IN (+): it is member money, not a cash-out.
    return sum + (tx.type === "withdrawal" ? -tx.amount : tx.amount);
  }, 0);

  const openModal = (type, customer) => {
    setActiveModal({ type, customer });
    setCycManual(false);
    // Hybrid pre-select: the open cycle whose slot amount matches the default
    // amount (first open cycle otherwise); 0 = the legacy sequential run.
    const preselect =
      type === "deposit"
        ? preselectCycle(customer, getCustTx(customer.id), Number(customer.customAmount) || 0)
        : null;
    setForm({
      amount: customer.customAmount || "",
      description: "",
      date: new Date().toISOString().split("T")[0],
      cycleNo: preselect,
    });
  };

  // Open cycles for the deposit modal's picker (recomputed per render).
  const depositOpenCycles =
    activeModal && activeModal.type === "deposit"
      ? openCyclesFor(activeModal.customer, getCustTx(activeModal.customer.id))
      : [];

  // ── Custom-amount reminder (banner on the accounts list) ──
  // Members with deposit history, no cycle records and no custom amount —
  // exactly the ones the first-deposit prompt will ask about.
  const customAmountPending = (customers || []).filter((cu) => {
    const mine = getCustTx(cu.id);
    if (!mine.some((t) => t.type === "deposit")) return false;
    if (normalizeCycles(cu).length > 0) return false;
    return !(Number(cu.customAmount) > 0);
  }).length;
  const handleDismissAmountBanner = () => {
    try { localStorage.setItem("mfi_custom_amount_banner", "dismissed"); } catch { /* ignore */ }
    setAmountBanner("dismissed");
  };

  // "+ New cycle" — up to 3 open cycles, each with its own slot amount.
  const handleNewCycle = async () => {
    const cust = (customers || []).find((x) => x.id === newCycleFor?.id) || newCycleFor;
    if (!cust) return;
    const amt = parseFloat(newCycleAmount);
    if (!amt || amt <= 0) return showToast("Enter a valid amount per deposit", "error");
    setSubmitting(true);
    // Old-data members: convert history first, so the new cycle gets the
    // NEXT number after the cycles their deposits already show (never a
    // duplicate Cycle 1), and the 3-open cap counts their real cycles.
    const ens = await ensureCyclesForCustomer(cust.id);
    if (!ens.success) {
      setSubmitting(false);
      return showToast(ens.error || "Could not open the cycle", "error");
    }
    const custC = ens.customer;
    const txList = ens.custTx;
    if (openCyclesFor(custC, txList).length >= 3) {
      setSubmitting(false);
      return showToast("A member can have up to 3 open cycles at once", "error");
    }
    const no = nextCycleNo(custC, txList);
    const cycles = [
      ...normalizeCycles(custC),
      { no, amount: amt, status: "open", openedAt: new Date().toISOString() },
    ];
    const res = await updateCustomer(cust.id, { cycles });
    setSubmitting(false);
    if (!res.success) return showToast(res.error || "Could not open the cycle", "error");
    showToast(`Cycle ${no} opened at ${fmtCur(amt)} per deposit`);
    setNewCycleFor(null);
    setViewCustomer((vc) => (vc && vc.id === cust.id ? { ...vc, cycles } : vc));
  };

  const handleOpenLedger = (c) => {
    setViewCustomer(c);
    setActiveCycleIdx(null);
  };

  const handleSaveTransaction = async (e, shouldPrint = false, override = {}) => {
    e?.preventDefault();
    if (!form.amount || Number(form.amount) <= 0) return showToast("Enter a valid amount", "error");
    if (activeModal?.type === "deposit" && depositOpenCycles.length > 0 && form.cycleNo == null) {
      return showToast("Choose which cycle this deposit goes to", "error");
    }

    const c = activeModal.customer;
    const liveC = (customers || []).find((x) => x.id === c.id) || c;
    const amount = Number(form.amount);
    const isDeposit = activeModal.type === "deposit";

    // First cycle ever: block until a custom amount exists. The prompt
    // collects it, saves it, then re-runs this save (override carries the
    // value past the not-yet-refreshed local state).
    if (
      isDeposit &&
      normalizeCycles(liveC).length === 0 &&
      !(Number(liveC.customAmount) > 0) &&
      !(Number(override.customAmount) > 0)
    ) {
      setAmountPrompt({ customerId: c.id, amount, shouldPrint: !!shouldPrint });
      return;
    }

    // Open the receipt window during the click (popup policies allow it),
    // then fill it after the save completes.
    const printWin = shouldPrint ? beginPrint(500, 960) : null;

    setSubmitting(true);
    let success = true;
    let finalNewBalance = Number(c.savings || 0);
    let openedInfo = null; // set when the first chunk opens the member's next cycle

    if (isDeposit) {
      // Auto-split sizes chunks to the ROUTED cycle's slot amount (no open
      // cycle: the member's configured customAmount, else the whole amount —
      // the first chunk then opens the next cycle at that slot size).
      const routedCycle = depositOpenCycles.find((cy) => (cy.no ?? 0) === (form.cycleNo ?? 0));
      // liveC/override: the custom amount may have just been set in the gate
      // prompt — local state lags one render behind the saved record.
      const base = Number((routedCycle && routedCycle.amount) || liveC.customAmount || override.customAmount || amount);
      const numFull = Math.floor(amount / base);
      const rem = amount % base;
      const amountsToRecord = [];

      for (let i = 0; i < numFull; i++) amountsToRecord.push(base);
      if (rem > 0.001) amountsToRecord.push(rem);

      for (const amt of amountsToRecord) {
        const res = await recordSavingsDeposit(c.id, amt, form.description, form.date, {
          cycleNo: form.cycleNo ?? 0,
        });
        if (res.success) {
          finalNewBalance = res.newBalance;
          if (res.openedCycle) openedInfo = res.openedCycle;
        } else if (res.needsCustomAmountConfirm) {
          // Race: the guard tripped inside the save (state lag) — re-prompt.
          success = false;
          if (printWin) { try { printWin.close(); } catch { /* already closed */ } }
          setAmountPrompt({ customerId: c.id, amount, shouldPrint: !!shouldPrint });
          break;
        } else {
          success = false;
          showToast(res.error, "error");
          break;
        }
      }
    } else {
      // Withdrawals attach to the cycle the member is viewing (default = the
      // latest) so the row shows inside that cycle and reduces its balance.
      const viewedNo = ledgerCycles[ledgerIdx]?.number ?? null;
      const res = await recordSavingsWithdrawal(c.id, amount, form.description, form.date, { cycleNo: viewedNo });
      if (res.needsCutConfirm) {
        // Hold the receipt window (if any) and ask the admin about the cut before saving
        setSubmitting(false);
        setCutConfirm({ ...res, customer: c, amount, description: form.description, date: form.date, printWin, shouldPrint });
        return;
      }
      if (res.success) {
        finalNewBalance = res.newBalance;
      } else {
        success = false; 
        showToast(res.error, "error");
      }
    }

    setSubmitting(false);

    if (!success && printWin) { try { printWin.close(); } catch { /* window already closed */ } }
    if (success) {
      if (shouldPrint) {
        printSavingsReceipt({
          institutionName: settings?.savingsPrintName || settings?.institutionName || "Microfinance",
          institutionAddress: settings?.address || "",
          institutionPhone: settings?.phone || "",
          logo: settings?.savingsPrintLogo || "",
          win: printWin,
          isDeposit,
          member: {
            name: c.name,
            memberId: c.memberId,
          },
          amount: amount,
          newBalance: finalNewBalance,
          description: form.description,
          date: fmtDate(form.date || new Date().toLocaleDateString()),
        });
      }
      showToast(
        `Transaction of ${fmtCur(amount)} recorded!` +
          (openedInfo ? ` Cycle ${openedInfo.no} opened at ${fmtCur(openedInfo.amount)} per deposit.` : "")
      );
      setActiveModal(null);
    }
  };

  const confirmCut = async (includeCut) => {
    const p = cutConfirm;
    if (!p) return;
    setCutConfirm(null);
    setSubmitting(true);
    const res = await recordSavingsWithdrawal(p.customer.id, p.amount, p.description, p.date, { includeCut, cycleNo: p.cycleNo ?? null });
    setSubmitting(false);
    if (!res.success) {
      if (p.printWin) { try { p.printWin.close(); } catch { /* window already closed */ } }
      showToast(res.error, "error");
      return;
    }
    if (p.shouldPrint && p.printWin) {
      printSavingsReceipt({
        institutionName: settings?.savingsPrintName || settings?.institutionName || "Microfinance",
        institutionAddress: settings?.address || "",
        institutionPhone: settings?.phone || "",
        logo: settings?.savingsPrintLogo || "",
        win: p.printWin,
        isDeposit: false,
        member: { name: p.customer.name, memberId: p.customer.memberId },
        amount: includeCut ? res.payout : p.amount,
        newBalance: res.newBalance,
        description: includeCut
          ? `${p.description || "Savings withdrawal"} (admin cut ${fmtCur(res.cutApplied)} included)`
          : p.description,
        date: fmtDate(p.date || new Date().toLocaleDateString()),
      });
    }
    showToast(includeCut
      ? `Withdrawal of ${fmtCur(res.payout)} recorded — ${fmtCur(res.cutApplied)} added to admin income`
      : `Transaction of ${fmtCur(p.amount)} recorded!`);
    setActiveModal(null);
  };

  const cancelCutConfirm = () => {
    const p = cutConfirm;
    if (p?.printWin) { try { p.printWin.close(); } catch { /* window already closed */ } }
    setCutConfirm(null);
  };

  // First-cycle gate: save the custom amount, then re-run the original save.
  const confirmAmountPrompt = async () => {
    const v = Number(amountPromptVal);
    if (!amountPromptVal || !(v > 0)) return showToast("Enter a valid amount", "error");
    const p = amountPrompt;
    setSubmitting(true);
    const r = await updateCustomer(p.customerId, { customAmount: v });
    setSubmitting(false);
    if (!r?.success) return showToast(r?.error || "Could not save the custom amount", "error");
    setAmountPrompt(null);
    setAmountPromptVal("");
    return handleSaveTransaction(null, p.shouldPrint, { customAmount: v });
  };

  const handleSaveEditTx = async () => {
    if (!editTxForm.amount || Number(editTxForm.amount) <= 0) return showToast("Enter a valid amount", "error");
    
    setSubmitting(true);
    const res = await updateSavingsTransaction(
      editTxModal.id,
      Number(editTxForm.amount),
      editTxForm.description || "Deposit",
      editTxModal.customerId,
      editTxModal.amount
    );
    setSubmitting(false);

    if (res.success) {
      showToast("Deposit updated successfully!");
      setEditTxModal(null);
    } else {
      showToast(res.error || "Failed to update", "error");
    }
  };

  const saveCustomAmount = async () => {
    const v = Number(newCustomAmount);
    if (v <= 0) return showToast("Enter valid amount", "error");
    const res = await updateCustomer(editAmountModal.id, { customAmount: v });
    if (res.success) {
      showToast("Custom amount updated!");
      setEditAmountModal(null);
      if (viewCustomer?.id === editAmountModal.id) {
        setViewCustomer({ ...viewCustomer, customAmount: v });
      }
    }
  };

  const handleExportAll = () => {
    exportExcel([{
      name: "Savings Transactions",
      data: globalTxs.map((t) => ({
        Date: t.date, Member: t.customerName, ID: t.memberId, Type: t.type, Amount: t.amount, Balance: t.balanceAfter
      }))
    }], "savings_report");
    showToast("Exporting data...");
  };

  const printGlobalTxReceipt = (tx) =>
    printSavingsReceipt({
      institutionName: settings?.savingsPrintName || settings?.institutionName || "Microfinance",
      institutionAddress: settings?.address || "",
      institutionPhone: settings?.phone || "",
      logo: settings?.savingsPrintLogo || "",
      isDeposit: tx.type !== "withdrawal",
      member: { name: tx.customerName || "", memberId: tx.memberId || "" },
      amount: Number(tx.amount || 0),
      newBalance: Number(tx.balanceAfter || 0),
      description: tx.description || "",
      date: fmtDate(tx.date || tx.created),
    });

  // Safe cycle helpers for the ledger header — clamps out-of-range state so the
  // prev/next buttons can never index past the ends (was crashing on
  // "Cycle N of N" when clicking next on the active cycle).
  const allRuns = viewCustomer ? getCycles(getCustTx(viewCustomer.id)) : [];
  // Pre-cycles history: kept for the MATH (carry-in balance, grand totals).
  // History-only members (deposits but no cycle records — old-software data)
  // still SEE those deposits as their cycles, exactly like the accounts list
  // shows them. Once cycle records exist, untagged history goes back to
  // carrying balance only — members only see cycles they opened.
  const legacyRuns = allRuns.filter((r) => r.legacy);
  const showHistoryCycles = normalizeCycles(viewCustomer).length === 0;
  const legacyClient = showHistoryCycles ? 0 : legacyRuns.reduce((s, cy) => s + cy.clientTotal, 0);
  const ledgerReal = allRuns.filter((r) => !r.legacy || showHistoryCycles);
  // Explicit cycles with no deposits yet join the view so a brand-new cycle
  // is visible and openable in the strip (money totals stay on real cycles).
  const ledgerEmpty = viewCustomer
    ? normalizeCycles(viewCustomer)
        .filter((c) => !ledgerReal.some((r) => r.number === c.no))
        .map((c) => ({
          number: c.no,
          deposits: [],
          withdrawals: [],
          complete: false,
          empty: true,
          clientTotal: 0,
          adminTotal: 0,
          amount: c.amount,
          openedAt: c.openedAt,
        }))
    : [];
  // Always ordered by cycle number — an empty Cycle 2 must never render
  // after Cycle 3.
  const ledgerCycles = [...ledgerReal, ...ledgerEmpty].sort((a, b) => a.number - b.number);

  // ── Member statement (filter by month/year, printable) ──────────────────
  const memberTxAll = viewCustomer ? getCustTx(viewCustomer.id) : [];
  // Balance across ALL of the member's history first, then keep the period's
  // rows — filtering first would restart the running balance at 0 every period.
  const stmtTx = withRunningBalance(memberTxAll).filter((t) => {
    const d = String(t.date || "");
    if (stmtMode === "range") {
      if (stmtFrom && d < stmtFrom) return false;
      if (stmtTo && d > stmtTo) return false;
      return true;
    }
    return (!stmtMonth || d.slice(5, 7) === stmtMonth) && (!stmtYear || d.slice(0, 4) === stmtYear);
  });
  const stmtYears = [...new Set(memberTxAll.map((t) => String(t.date || "").slice(0, 4)).filter(Boolean))]
    .sort()
    .reverse();
  const stmtDep = stmtTx.reduce((s, t) => s + (t.type === "deposit" || t.type === "opening" ? Number(t.amount) || 0 : 0), 0);
  const stmtWdr = stmtTx.reduce((s, t) => s + (t.type === "withdrawal" ? Number(t.amount) || 0 : 0), 0);
  const stmtPeriodLabel =
    stmtMode === "range"
      ? rangeLabel(stmtFrom, stmtTo)
      : ((stmtMonth ? ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(stmtMonth) - 1] + " " : "") +
          (stmtYear || "")) || "All time";
  const memberStmtMenu = [
    {
      label: "Savings statement",
      icon: "file-text",
      onClick: () =>
        printMemberSavingsStatement({
          // Actual total balance (one account balance from every transaction)
          customer: viewCustomer
            ? { ...viewCustomer, savings: getCycleState(getCustTx(viewCustomer.id)).txBalance }
            : {},
          transactions: stmtTx,
          periodLabel: stmtPeriodLabel,
          settings: {
            institutionName: settings?.savingsPrintName || settings?.institutionName,
            institutionAddress: settings?.address,
            institutionPhone: settings?.phone,
            savingsPrintLogo: settings?.savingsPrintLogo || "",
          },
        }),
    },
  ];
  const ledgerIdx = ledgerCycles.length
    ? Math.min(
        Math.max(activeCycleIdx ?? ledgerCycles.length - 1, 0),
        ledgerCycles.length - 1
      )
    : -1;

  const renderLedgerBody = () => {
    const cycles = ledgerCycles;
    // No cycles yet → plain history: every transaction with its running
    // balance. Pre-cycles members just see their money — never fake cycles.
    if (!cycles.length) {
      const txs = withRunningBalance(getCustTx(viewCustomer.id));
      const slots = new Map();
      let depNo = 0;
      return txs.map((tx) => {
        let isAdmin = false;
        if (tx.type === "deposit") {
          const cid = cycleIdOf(tx);
          const s = slots.get(cid) || 0;
          isAdmin = s % CYCLE_SIZE === CYCLE_SIZE - 1;
          slots.set(cid, s + 1);
          depNo++;
        }
        const isDep = tx.type !== "withdrawal"; // deposit or opening credits
        const isEditable = tx.type === "deposit" && !isAdmin && userRole !== "teller" && !isLocked(tx);
        return (
          <tr key={tx.id} className={tx.type === "withdrawal" ? "withdraw-row" : isAdmin ? "admin-row" : "deposit-row"}>
            <td className="no-cell">{tx.type === "deposit" ? depNo : <span className="empty-cell">—</span>}</td>
            <td className="date-cell">
              {tx.date}
              {isEditable && (
                <button
                  className="edit-btn"
                  onClick={() => {
                    setEditTxModal(tx);
                    setEditTxForm({ amount: tx.amount, description: tx.description || "" });
                  }}
                >
                  ✎ Edit
                </button>
              )}
            </td>
            <td className="num amount-cell">
              {isDep ? "+" : "−"}{fmtCur(tx.amount)}
              {isAdmin && <span className="badge badge-admin">→ Admin</span>}
            </td>
            <td className="num total-cell">{fmtCur(tx.balanceAfter)}</td>
          </tr>
        );
      });
    }
    let idx = ledgerIdx;
    if (idx < 0 || idx >= cycles.length) idx = cycles.length - 1;
    
    const cycle = cycles[idx];

    let combined = [
      ...cycle.deposits.map(d => ({ ...d, isDep: true })),
      ...cycle.withdrawals.map(w => ({ ...w, isDep: false }))
    ].sort((a, b) => (a.date || "").localeCompare(b.date || "") || (a.created || "").localeCompare(b.created || ""));

    // Carry-forward: this cycle opens with everything prior cycles left the member
    // for, so the Total column always shows the real balance — never a 0 restart.
    // Pre-cycles history (legacyClient) carries in too — including uncycled
    // withdrawals, which live in bucket 0 and never sit inside a cycle.
    let running = legacyClient;
    for (let i = 0; i < idx; i++) running += cycles[i].clientTotal;
    let depCount = 0;
    const rows = [];

    combined.forEach((tx) => {
      let isAdmin = false;
      if (tx.isDep) {
        depCount++;
        isAdmin = depCount === CYCLE_SIZE;
        if (!isAdmin) running += tx.amount;
      } else {
        running -= tx.amount;
      }

      const isEditable = tx.isDep && !isAdmin && userRole !== "teller" && !isLocked(tx);

      rows.push(
        <tr key={tx.id} className={tx.isDep ? (isAdmin ? "admin-row" : "deposit-row") : "withdraw-row"}>
          <td className="no-cell">{tx.isDep ? depCount : <span className="empty-cell">—</span>}</td>
          <td className="date-cell">
            {tx.date}
            {isEditable && (
              <button 
                className="edit-btn" 
                onClick={() => {
                  setEditTxModal(tx);
                  setEditTxForm({ amount: tx.amount, description: tx.description || "" });
                }}
              >
                ✎ Edit
              </button>
            )}
          </td>
          <td className="num amount-cell">
            {tx.isDep ? "+" : "−"}{fmtCur(tx.amount)}
            {isAdmin && <span className="badge badge-admin">→ Admin</span>}
          </td>
          <td className="num total-cell">{fmtCur(running)}</td>
        </tr>
      );
    });

    for (let n = depCount + 1; n <= CYCLE_SIZE; n++) {
      rows.push(
        <tr key={`empty-${n}`} className="pending-row">
          <td className="no-cell">{n}</td>
          <td className="date-cell"><span className="empty-cell">—</span></td>
          <td className="num amount-cell"><span className="empty-cell">—</span></td>
          <td className="num total-cell"><span className="empty-cell">—</span></td>
        </tr>
      );
    }

    return rows;
  };

  return (
    <div className="savings-page">
      {/* Header */}
      <div className="page-header">
        <div>
          <div className="page-title">Savings</div>
          <div className="page-sub">31 deposits per cycle · 30 to client · 1 to admin</div>
        </div>
      </div>

      {/* Main Tabs */}
      {!viewCustomer && (
        isMobile ? (
          <div className="sm-tabs-row">
            <div className="sm-segmented">
              <button className={`sm-seg ${tab === 'accounts' ? 'active' : ''}`} onClick={() => setTab('accounts')}>Accounts</button>
              <button className={`sm-seg ${tab === 'transactions' ? 'active' : ''}`} onClick={() => setTab('transactions')}>Transactions</button>
            </div>
            <button className="sm-export-btn" aria-label="Export Excel" onClick={handleExportAll}>
              <Icon name="download" size={15} />
            </button>
          </div>
        ) : (
        <div className="controls-row">
          <div className="tabs-container">
            <button className={`tab-btn ${tab === 'accounts' ? 'active' : ''}`} onClick={() => setTab('accounts')}>Accounts</button>
            <button className={`tab-btn ${tab === 'transactions' ? 'active' : ''}`} onClick={() => setTab('transactions')}>Transactions</button>
          </div>
          <button className="btn-export" onClick={handleExportAll}><Icon name="download" size={15} /> Export Excel</button>
        </div>
        )
      )}

      {/* Accounts View */}
      {tab === 'accounts' && !viewCustomer && (
        <div>
          {customAmountPending > 0 && !amountBanner && (
            <div
              data-testid="customamount-banner"
              style={{
                display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between",
                gap: 12, background: "#fef3c7", border: "1px solid #fcd34d", color: "#92400e",
                borderRadius: 10, padding: "12px 16px", marginBottom: 16,
              }}
            >
              <span style={{ fontSize: 14 }}>
                We found <strong>{customAmountPending} member{customAmountPending === 1 ? "" : "s"}</strong> with savings
                history but no custom amount set. They'll be asked to set one before their first cycle deposit.
              </span>
              <button
                data-testid="customamount-dismiss"
                onClick={handleDismissAmountBanner}
                style={{ background: "transparent", color: "#92400e", border: "1px solid #d97706", borderRadius: 8, padding: "8px 14px", fontWeight: 600, cursor: "pointer" }}
              >
                Not now
              </button>
            </div>
          )}
          <div className="stats-grid">
            <div className="stat-card"><div><div className="stat-label">Client Savings Pool</div><div className="stat-value" style={{ color: "#0A4FD6" }}>{fmtCur(totalClient)}</div></div></div>
            <div className="stat-card"><div><div className="stat-label">Admin Income</div><div className="stat-value" style={{ color: "#f59e0b" }}>{fmtCur(totalAdminMonth)}</div><div style={{ fontSize: 12, color: "var(--text-subtle, #94a3b8)", marginTop: 4 }}>{monthLabel} · to date · all-time {fmtCur(totalAdmin)}</div></div></div>
            <div className="stat-card"><div><div className="stat-label">Active Savers</div><div className="stat-value" style={{ color: "#001878" }}>{activeSavers}</div></div></div>
            <div className="stat-card">
              <div><div className="stat-label">Deposits Today</div><div className="stat-value" style={{ color: "#8b5cf6" }}>{fmtCur(todayDeposits)}</div></div>
              <div className="stat-sub" dangerouslySetInnerHTML={{ __html: diffHtml }} />
            </div>
          </div>

          <div className="toolbar">
            <div className="search-box">
              <Icon name="search" size={16} />
              <input placeholder="Search member name or ID…" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
          </div>

          {isMobile ? (
            /* MOBILE VIEW: list head + compact member strips */
            <div>
              <div className="sm-list-head">
                <span>Members</span>
                <span className="muted">{filteredCust.length}</span>
              </div>
              <div className="customer-grid">
                {filteredCust.length === 0 ? (
                  <div className="sm-empty">No members found</div>
                ) : (
                  filteredCust.map((c) => {
                    const cycles = getCycles(getCustTx(c.id));
                    const cur = cycles[cycles.length - 1];
                    let bal = 0; cycles.forEach(cy => bal += cy.clientTotal);
                    bal += openingBalanceOf(getCustTx(c.id));
                    const photoUrl = getPhotoUrl({ ...c, collectionId: "customers" });
                    let badgeText, badgeCls;
                    if (!cur.deposits.length && cycles.length === 1) {
                      badgeText = "New · 0/31";
                      badgeCls = "new";
                    } else if (cur.deposits.length >= 31) {
                      badgeText = `Cycle ${cur.number} · 31/31`;
                      badgeCls = "complete";
                    } else {
                      badgeText = `Cycle ${cur.number} · ${cur.deposits.length}/31`;
                      badgeCls = "";
                    }
                    return (
                      <article key={c.id} className="customer-card sm-mcard" onClick={() => handleOpenLedger(c)}>
                        {photoUrl ? (
                          <img src={photoUrl} alt={c.name} className="cc-avatar-img" />
                        ) : (
                          <div className="cc-avatar" style={{ background: avatarColor(c.id) }}>
                            {initials(c.name)}
                          </div>
                        )}
                        <div className="cc-info">
                          <div className="cc-name">{c.name}</div>
                          <div className="cc-meta">{c.memberId}{c.phone ? ` · ${c.phone}` : ""}</div>
                        </div>
                        <div className="cc-right">
                          <span className={`sm-cc-badge ${badgeCls}`}>{badgeText}</span>
                          <div className="cc-balance">{fmtCur(bal)}</div>
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </div>
          ) : (
            /* DESKTOP VIEW: Table */
            <div className="savings-table-container">
              <table className="savings-table">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Cycle Progress</th>
                    <th style={{ textAlign: "right" }}>Client Balance</th>
                    <th style={{ textAlign: "right" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCust.length === 0 ? (
                    <tr>
                      <td colSpan="4" style={{ textAlign: "center", padding: 32, color: "var(--text-subtle)" }}>No members found</td>
                    </tr>
                  ) : (
                  filteredCust.map((c) => {
                    const cycles = getCycles(getCustTx(c.id));
                    const cur = cycles[cycles.length - 1];
                    let bal = 0; cycles.forEach(cy => bal += cy.clientTotal);
                    bal += openingBalanceOf(getCustTx(c.id));
                    const photoUrl = getPhotoUrl({ ...c, collectionId: "customers" });

                    return (
                      <tr key={c.id}>
                        <td>
                          <div className="st-member" style={{ cursor: "pointer" }} onClick={() => handleOpenLedger(c)}>
                            {photoUrl ? (
                              <img src={photoUrl} alt={c.name} className="st-avatar" />
                            ) : (
                              <div className="st-avatar-init" style={{ background: avatarColor(c.id) }}>
                                {initials(c.name)}
                              </div>
                            )}
                            <div>
                              <div className="st-name">{c.name}</div>
                              <div className="st-meta">{c.memberId}</div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className="cycle-badge" style={{ background: "var(--bg-secondary)", color: "var(--text-secondary)" }}>
                            Cycle {cur.number} · {cur.deposits.length}/31
                          </span>
                        </td>
                          <td style={{ textAlign: "right" }}>
                            <span className="st-balance">{fmtCur(bal)}</span>
                          </td>
                          <td>
                            <div className="st-actions">
                              {userRole !== "teller" && (<>
                                <button
                                  className="btn-confirm btn-deposit"
                                  style={{ padding: "6px 12px", fontSize: "12px" }}
                                  onClick={() => openModal("deposit", c)}
                                >
                                  + Deposit
                                </button>
                                <button
                                  className="btn-confirm btn-withdraw"
                                  style={{ padding: "6px 12px", fontSize: "12px" }}
                                  onClick={() => openModal("withdrawal", c)}
                                >
                                  − Withdraw
                                </button>
                              </>)}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Transactions View */}
      {tab === 'transactions' && (
        <div>
          <div className={isMobile ? undefined : "toolbar"} style={isMobile ? undefined : { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
            {isMobile && (
              <>
                <div className="sm-chips">
                  {PERIOD_OPTIONS.map((o) => (
                    <button
                      key={o.value}
                      className={`sm-chip ${txPeriod === o.value ? "active" : ""}`}
                      onClick={() => { setTxPeriod(o.value); setActiveTxDate(null); }}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
                {txPeriod === "custom" && (
                  <div className="sm-range">
                    <input type="date" value={txRangeFrom} onChange={(e) => { setTxRangeFrom(e.target.value); setActiveTxDate(null); }} aria-label="From date" />
                    <input type="date" value={txRangeTo} onChange={(e) => { setTxRangeTo(e.target.value); setActiveTxDate(null); }} aria-label="To date" />
                  </div>
                )}
              </>
            )}
            {!isMobile && (
            <>
            <div className="search-box" style={{ flex: 1, maxWidth: 380 }}>
              <Icon name="search" size={16} />
              <input 
                placeholder="Search by name, ID, description…" 
                value={txSearch} 
                onChange={(e) => { setTxSearch(e.target.value); setActiveTxDate(null); }} 
              />
            </div>

            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <select
                className="period-select"
                value={txPeriod}
                onChange={(e) => { setTxPeriod(e.target.value); setActiveTxDate(null); }}
                aria-label="Filter by period"
              >
                {PERIOD_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
              {txPeriod === "custom" && (
                <>
                  <input type="date" className="period-select" value={txRangeFrom}
                    onChange={(e) => { setTxRangeFrom(e.target.value); setActiveTxDate(null); }}
                    aria-label="From date" />
                  <span style={{ color: "var(--text-subtle)", fontWeight: 700 }}>–</span>
                  <input type="date" className="period-select" value={txRangeTo}
                    onChange={(e) => { setTxRangeTo(e.target.value); setActiveTxDate(null); }}
                    aria-label="To date" />
                </>
              )}
              <button
                className="btn-export"
                onClick={() => setPrintPicker({ title: "Print savings documents", items: companySavingsMenu })}
              >
                <Icon name="printer" size={15} /> Print
              </button>
            </div>
            </>
            )}

            {uniqueTxDates.length > 0 && (
              <div className="month-nav">
                <button 
                  className="mn-btn" 
                  onClick={() => {
                    const idx = uniqueTxDates.indexOf(currentTxDate);
                    if (idx < uniqueTxDates.length - 1) setActiveTxDate(uniqueTxDates[idx + 1]);
                  }}
                  disabled={uniqueTxDates.indexOf(currentTxDate) === uniqueTxDates.length - 1}
                >
                  ‹
                </button>
                <div className="mn-label">
                  {isMobile
                    ? new Date(`${currentTxDate}T00:00:00`).toLocaleDateString("en-GB", {
                        weekday: "long", day: "numeric", month: "long", year: "numeric",
                      })
                    : formatTxDateLabel(currentTxDate)}
                </div>
                <button 
                  className="mn-btn" 
                  onClick={() => {
                    const idx = uniqueTxDates.indexOf(currentTxDate);
                    if (idx > 0) setActiveTxDate(uniqueTxDates[idx - 1]);
                  }}
                  disabled={uniqueTxDates.indexOf(currentTxDate) === 0}
                >
                  ›
                </button>
              </div>
            )}
          </div>

          {currentTxDate && (
            <div className="daily-summary-grid">
              <div className="daily-summary-card">
                <div className="dsc-label">Total Deposits</div>
                <div className="dsc-value text-green">
                  +{fmtCur(dayTxs.filter(t => t.type === "deposit").reduce((s, t) => s + t.amount, 0))}
                </div>
              </div>
              <div className="daily-summary-card">
                <div className="dsc-label">Total Withdrawals</div>
                <div className="dsc-value text-red">
                  −{fmtCur(dayTxs.filter(t => t.type === "withdrawal").reduce((s, t) => s + t.amount, 0))}
                </div>
              </div>
              <div className="daily-summary-card">
                <div className="dsc-label">Net Balance Change</div>
                <div className="dsc-value" style={{ color: dayNet >= 0 ? "#059669" : "var(--red)" }}>
                  {dayNet >= 0 ? "+" : "−"}{fmtCur(Math.abs(dayNet))}
                </div>
              </div>
            </div>
          )}

          {isMobile ? (
            <div>
              <div className="sm-list-head">
                <span>Transactions</span>
                <span className="muted">{dayTxs.length}</span>
              </div>
              <div className="sm-tx-list">
                {dayTxs.length === 0 ? (
                  <div className="sm-empty">No transactions on this day.</div>
                ) : (
                  dayTxs.map((tx) => {
                    const isDep = tx.type !== "withdrawal";
                    return (
                      <article key={tx.id} className="sm-txcard">
                        <div className="sm-tc-row">
                          <div className="sm-tc-info">
                            <span className={`sm-badge ${tx.type === "opening" ? "opening" : isDep ? "dep" : "wd"}`}>
                              {tx.type === "opening" ? "Opening" : isDep ? "Deposit" : "Withdrawal"}
                            </span>
                            <div className="sm-tc-member">{tx.customerName}</div>
                            <div className="sm-tc-desc">{tx.memberId} · {tx.description || "—"}</div>
                          </div>
                          <div className="sm-tc-figures">
                            <div className={`sm-tc-amt ${isDep ? "pos" : "neg"}`}>{isDep ? "+" : "−"}{fmtCur(tx.amount)}</div>
                          </div>
                          <button
                            className="sm-tc-print"
                            aria-label="Print receipt"
                            data-testid={`savings-tx-print-${tx.id}`}
                            onClick={() => printGlobalTxReceipt(tx)}
                          >
                            🖨
                          </button>
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </div>
          ) : (
          <div className="table-container" style={{ marginTop: 16 }}>
            <div className="table-scroll">
              <table className="global-table">
                <thead>
                  <tr>
                    <th>Date</th><th>Member ID</th><th>Member</th><th>Type</th><th style={{ textAlign: "right" }}>Amount</th><th>Description</th><th style={{ textAlign: "right" }}>Balance After</th><th>Print</th>
                  </tr>
                </thead>
                <tbody>
                  {dayTxs.length === 0 ? (
                    <tr>
                      <td colSpan="8" style={{ textAlign: "center", padding: "32px", color: "var(--text-subtle)" }}>
                        No transactions found for this day.
                      </td>
                    </tr>
                  ) : (
                    dayTxs.map((tx) => {
                      const isDep = tx.type !== "withdrawal"; // deposit or opening balance
                      return (
                        <tr key={tx.id}>
                          <td>{tx.date}</td>
                          <td><span className="badge-id">{tx.memberId}</span></td>
                          <td style={{ fontWeight: 600, color: "var(--text-primary)" }}>{tx.customerName}</td>
                          <td><span className={`badge-type ${isDep ? 'badge-deposit' : 'badge-withdrawal'}`}>{tx.type}</span></td>
                          <td style={{ textAlign: "right", fontWeight: 700, color: isDep ? "#10b981" : "#ef4444" }}>{isDep ? "+" : "−"}{fmtCur(tx.amount)}</td>
                          <td>{tx.description || "—"}</td>
                          <td style={{ textAlign: "right", fontWeight: 600 }}>{fmtCur(tx.balanceAfter)}</td>
                          <td>
                            <button
                              className="btn-export"
                              style={{ padding: "6px 10px", fontSize: 12 }}
                              data-testid={`savings-tx-print-${tx.id}`}
                              onClick={() =>
                                printSavingsReceipt({
                                  institutionName: settings?.savingsPrintName || settings?.institutionName || "Microfinance",
                                  institutionAddress: settings?.address || "",
                                  institutionPhone: settings?.phone || "",
                                  logo: settings?.savingsPrintLogo || "",
                                  isDeposit: tx.type !== "withdrawal",
                                  member: { name: tx.customerName || "", memberId: tx.memberId || "" },
                                  amount: Number(tx.amount || 0),
                                  newBalance: Number(tx.balanceAfter || 0),
                                  description: tx.description || "",
                                  date: fmtDate(tx.date || tx.created),
                                })
                              }
                            >
                              Print
                            </button>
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
        </div>
      )}

      {/* Ledger View — mobile (≤767px) renders the redesigned member view */}
      {tab === 'accounts' && viewCustomer && (isMobile ? (
        <SavingsMemberMobile
          viewCustomer={viewCustomer}
          custTx={getCustTx(viewCustomer.id)}
          userRole={userRole}
          settings={settings}
          memberTab={memberTab}
          setMemberTab={setMemberTab}
          activeCycleIdx={activeCycleIdx}
          setActiveCycleIdx={setActiveCycleIdx}
          openModal={openModal}
          onNewCycle={(c) => { setNewCycleFor(c); setNewCycleAmount(c.customAmount || ""); }}
          setEditAmountModal={setEditAmountModal}
          setNewCustomAmount={setNewCustomAmount}
          setPrintPicker={setPrintPicker}
          memberStmtMenu={memberStmtMenu}
          setEditTxModal={setEditTxModal}
          setEditTxForm={setEditTxForm}
          setViewCustomer={setViewCustomer}
          onOpenCustomerDetail={onOpenCustomerDetail}
        />
      ) : (
        <div>
          <button className="back-btn" onClick={() => setViewCustomer(null)}>← Back to accounts</button>
          <button
            className="back-btn"
            data-testid="open-customer-detail"
            style={{ marginLeft: 8 }}
            onClick={() => onOpenCustomerDetail?.(viewCustomer.id)}
          >
            Customer details
          </button>

          <div className="ledger-hero">
            <div className="lh-left">
              <div className="lh-avatar">{initials(viewCustomer.name)}</div>
              <div>
                <div className="lh-name">{viewCustomer.name}</div>
                <div className="lh-meta"><span>{viewCustomer.memberId}</span><span>·</span><span>{viewCustomer.phone}</span></div>
                <div className="lh-chips">
                  <button className="hero-chip" onClick={() => { setEditAmountModal(viewCustomer); setNewCustomAmount(viewCustomer.customAmount || 0); }}>
                    {fmtCur(viewCustomer.customAmount || 0)} / deposit ✎
                  </button>
                  <span className="hero-chip">
                    {ledgerCycles.length
                      ? `Cycle ${ledgerCycles[ledgerCycles.length - 1].number} · ${ledgerCycles[ledgerCycles.length - 1].deposits.length}/31`
                      : "No cycle yet — start with a deposit"}
                  </span>
                </div>
              </div>
            </div>
            <div className="lh-right">
              <div className="lh-bal-label">Client Balance</div>
              <div className="lh-balance">{fmtCur(getCycles(getCustTx(viewCustomer.id)).reduce((s, cy) => s + cy.clientTotal, 0) + openingBalanceOf(getCustTx(viewCustomer.id)))}</div>
              <div className="lh-ci">To admin: <strong>{fmtCur(getCycles(getCustTx(viewCustomer.id)).reduce((s, cy) => s + cy.adminTotal, 0))}</strong></div>
            </div>
          </div>

          <div className="tabs-container" style={{ margin: "14px 0 4px" }}>
            <button className={`tab-btn ${memberTab === "grid" ? "active" : ""}`} onClick={() => setMemberTab("grid")}>Savings</button>
            <button className={`tab-btn ${memberTab === "transactions" ? "active" : ""}`} onClick={() => setMemberTab("transactions")}>Transactions</button>
          </div>

          {memberTab === "grid" && (
          <div className="ledger-card">
            <div className="ledger-card-head">
              <div>
                <div className="lc-title">Deposit Grid</div>
                <div className="lc-sub">Every 31 deposits · 30 to client · 1 to admin income</div>
              </div>
              <div className="head-actions">
                <button className="btn-confirm btn-deposit" onClick={() => openModal('deposit', viewCustomer)}>+ Deposit</button>
                <button className="btn-confirm btn-withdraw" onClick={() => openModal('withdrawal', viewCustomer)}>− Withdraw</button>
                {ledgerCycles.length > 0 && (
                <div className="month-nav">
                  <button
                    className="mn-btn"
                    disabled={ledgerIdx <= 0}
                    onClick={() => setActiveCycleIdx(Math.max(0, ledgerIdx - 1))}
                  >
                    ‹
                  </button>
                  <div className="mn-label">
                    Cycle {ledgerIdx >= 0 ? ledgerIdx + 1 : 0} of {ledgerCycles.length}
                  </div>
                  <button
                    className="mn-btn"
                    disabled={ledgerIdx >= ledgerCycles.length - 1}
                    onClick={() =>
                      setActiveCycleIdx(Math.min(ledgerCycles.length - 1, ledgerIdx + 1))
                    }
                  >
                    ›
                  </button>
                </div>
                )}
              </div>
            </div>

            <div className="cycle-strip">
              {ledgerCycles.map((cy, i) => (cy.empty ? (
                <button
                  key={`e${cy.number}`}
                  className={`cycle-chip ${ledgerIdx === i ? "active" : ""}`}
                  data-testid={`cycle-chip-${cy.number}`}
                  onClick={() => setActiveCycleIdx(i)}
                >
                  <span className="cc-num">C{cy.number}</span>
                  <span className="cc-status">new</span>
                </button>
              ) : (
                <button key={i} data-testid={`cycle-chip-${cy.number}`} className={`cycle-chip ${cy.complete ? "complete" : ""} ${ledgerIdx === i ? "active" : ""}`} onClick={() => setActiveCycleIdx(i)}>
                  <span className="cc-num">C{cy.number}</span>
                  <span className="cc-status">{cy.complete ? "✓ 31" : cy.deposits.length ? `${cy.deposits.length}/31` : "new"}</span>
                </button>
              )))}
              <button
                className="cycle-chip"
                data-testid="new-cycle-btn"
                title="Open another savings cycle"
                onClick={() => { setNewCycleFor(viewCustomer); setNewCycleAmount(viewCustomer.customAmount || ""); }}
              >
                <span className="cc-num">＋</span>
                <span className="cc-status">New cycle</span>
              </button>
            </div>

            <div className="ledger-scroll">
              <table className="ledger">
                <thead>
                  <tr>
                    <th style={{ textAlign: "center" }}>No.</th>
                    <th>Date</th>
                    <th style={{ textAlign: "right" }}>Amount</th>
                    <th style={{ textAlign: "right" }}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {renderLedgerBody()}
                </tbody>
                <tfoot>
                  {ledgerCycles.length > 0 && (
                  <tr className="cycle-summary-row">
                    <td colSpan="2">Cycle Summary</td>
                    <td style={{ textAlign: "right" }}>Admin: {fmtCur(ledgerCycles[ledgerIdx]?.adminTotal ?? 0)}</td>
                    <td style={{ textAlign: "right" }}>Client: {fmtCur(ledgerCycles[ledgerIdx]?.clientTotal ?? 0)}</td>
                  </tr>
                  )}
                  <tr className="grand-total-row">
                    <td colSpan="2">All cycles · client balance</td>
                    <td style={{ textAlign: "right" }} className="admin-cell">Admin: {fmtCur(getCycles(getCustTx(viewCustomer.id)).reduce((s, cy) => s + cy.adminTotal, 0))}</td>
                    <td style={{ textAlign: "right" }} className="client-cell">{fmtCur(getCycles(getCustTx(viewCustomer.id)).reduce((s, cy) => s + cy.clientTotal, 0))}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
          )}

          {/* ── Transaction history (month/year filter + print) ── */}
          {memberTab === "transactions" && (
          <div className="ledger-card" style={{ marginTop: 16 }}>
            <div className="stmt-head">
              <h4>Transaction History</h4>
              <div className="stmt-controls">
                <select value={stmtMode} onChange={(e) => setStmtMode(e.target.value)} aria-label="Filter mode">
                  <option value="month">Month &amp; year</option>
                  <option value="range">Custom range…</option>
                </select>
                {stmtMode === "range" ? (
                  <>
                    <input type="date" className="period-select" value={stmtFrom}
                      onChange={(e) => setStmtFrom(e.target.value)} aria-label="Statement from date" />
                    <span style={{ color: "var(--text-subtle)", fontWeight: 700 }}>–</span>
                    <input type="date" className="period-select" value={stmtTo}
                      onChange={(e) => setStmtTo(e.target.value)} aria-label="Statement to date" />
                  </>
                ) : (
                <>
                <select value={stmtMonth} onChange={(e) => setStmtMonth(e.target.value)} aria-label="Filter by month">
                  <option value="">All months</option>
                  {["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"].map((m, i) => (
                    <option key={m} value={m}>
                      {["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][i]}
                    </option>
                  ))}
                </select>
                <select value={stmtYear} onChange={(e) => setStmtYear(e.target.value)} aria-label="Filter by year">
                  <option value="">All years</option>
                  {stmtYears.map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
                </>
                )}
                <button
                  className="btn-export"
                  onClick={() => setPrintPicker({ title: "Print statement", items: memberStmtMenu })}
                >
                  <Icon name="printer" size={15} /> Print
                </button>
              </div>
            </div>
            <div className="stmt-totals">
              <span style={{ color: "#059669" }}>Deposits: {fmtCur(stmtDep)}</span>
              <span style={{ color: "#dc2626" }}>Withdrawals: {fmtCur(stmtWdr)}</span>
              <span>Net: {fmtCur(stmtDep - stmtWdr)}</span>
              <span style={{ color: "var(--text-subtle)", fontWeight: 600 }}>
                {stmtTx.length} entr{stmtTx.length === 1 ? "y" : "ies"} · {stmtPeriodLabel}
              </span>
            </div>
            <div className="table-scroll">
              <table className="global-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Type</th>
                    <th style={{ textAlign: "right" }}>Amount</th>
                    <th style={{ textAlign: "right" }}>Balance After</th>
                    <th>Description</th>
                  </tr>
                </thead>
                <tbody>
                  {stmtTx.length === 0 ? (
                    <tr>
                      <td colSpan="5" style={{ textAlign: "center", padding: "28px", color: "var(--text-subtle)" }}>
                        No transactions in this period.
                      </td>
                    </tr>
                  ) : (
                    [...stmtTx]
                      .sort(
                        (a, b) =>
                          String(b.date || "").localeCompare(String(a.date || "")) ||
                          String(b.created || "").localeCompare(String(a.created || ""))
                      )
                      .map((t) => {
                        const isDep = t.type !== "withdrawal"; // deposit or opening balance
                        return (
                          <tr key={t.id}>
                            <td>{t.date}</td>
                            <td>
                              <span className={`badge-type ${isDep ? "badge-deposit" : "badge-withdrawal"}`}>{t.type}</span>
                            </td>
                            <td style={{ textAlign: "right", fontWeight: 700, color: isDep ? "#10b981" : "#ef4444" }}>
                              {isDep ? "+" : "−"}{fmtCur(t.amount)}
                            </td>
                            <td style={{ textAlign: "right" }}>{t.balanceAfter != null ? fmtCur(t.balanceAfter) : "—"}</td>
                            <td>{t.description || "—"}</td>
                          </tr>
                        );
                      })
                  )}
                </tbody>
              </table>
            </div>
          </div>
          )}
        </div>
      ))}

      <PrintPicker
        open={!!printPicker}
        title={printPicker?.title || "Select document to print"}
        items={printPicker?.items || []}
        onClose={() => setPrintPicker(null)}
      />

      {/* Deposit/Withdrawal Modal */}
      {activeModal && (
        <div className="overlay" onClick={() => setActiveModal(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Icon name={activeModal.type === 'deposit' ? "plus" : "minus"} size={18} />
                {activeModal.type === 'deposit' ? "Record Deposit" : "Record Withdrawal"}
              </h2>
              <button className="modal-x" onClick={() => setActiveModal(null)}>✕</button>
            </div>
            
            <div className="type-toggle">
              <button className={`type-btn ${activeModal.type === 'deposit' ? 'active' : ''}`} data-type="deposit">
                Deposit
              </button>
              <button className={`type-btn ${activeModal.type === 'withdrawal' ? 'active' : ''}`} data-type="withdrawal">
                Withdrawal
              </button>
            </div>

            <div className="form-group">
              <label>Amount ({currency}) *</label>
              <input type="number" value={form.amount} onChange={(e) => {
                setF("amount", e.target.value);
                if (!cycManual) {
                  setF(
                    "cycleNo",
                    preselectCycle(activeModal.customer, getCustTx(activeModal.customer.id), Number(e.target.value) || 0)
                  );
                }
              }} onKeyDown={(e) => { if (e.key === "Enter") handleSaveTransaction(e, false); }}  autoFocus />
              {form.amount && Number(form.amount) > 0 && activeModal.type === "deposit" && (() => {
                // Slots preview follows the SELECTED cycle's deposit amount —
                // the same base the save-time auto-split uses (falling back to
                // the member's customAmount) — so the calculator updates
                // whenever another cycle is picked and always matches what
                // will actually be recorded.
                const selCycle = depositOpenCycles.find((cy) => (cy.no ?? 0) === (form.cycleNo ?? 0));
                const prevBase = Number(selCycle?.amount) || Number(activeModal.customer.customAmount) || 0;
                const prevAmt = Number(form.amount);
                const prevFull = prevBase > 0 ? Math.floor(prevAmt / prevBase) : 0;
                const prevRem = prevBase > 0 ? prevAmt % prevBase : 0;
                return (
                  <div className="split-box">
                    {prevBase > 0 && prevAmt >= prevBase ? (
                      <>
                        <strong>Auto-Split:</strong> Recorded as{" "}
                        <strong>
                          {prevFull} deposit{prevFull === 1 ? "" : "s"}
                        </strong>{" "}
                        of {fmtCur(prevBase)}
                        {prevRem > 0.001 ? ` + 1 of ${fmtCur(prevRem)}` : ""}.
                      </>
                    ) : (
                      <>Recording a single deposit of {fmtCur(prevAmt)}.</>
                    )}
                  </div>
                );
              })()}
            </div>

            {activeModal.type === "deposit" && depositOpenCycles.length === 0 && (
              <div className="form-group">
                <label>Cycle</label>
                <div
                  data-testid="first-deposit-hint"
                  style={{ padding: 8, background: "#eef2ff", border: "1px solid #c7d2fe", borderRadius: 8, fontSize: 12.5, color: "#3730a3" }}
                >
                  {normalizeCycles(activeModal.customer).length === 0
                    ? (getCustTx(activeModal.customer.id).some((t) => t.type === "deposit")
                        ? "This deposit starts Cycle 1."
                        : "No cycle yet — this deposit opens Cycle 1.")
                    : "No open cycle — this deposit opens the next cycle."}
                </div>
              </div>
            )}

            {activeModal.type === "deposit" && depositOpenCycles.length > 0 && (
              <div className="form-group">
                <label>Cycle</label>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }} data-testid="deposit-cycle-picker">
                  {depositOpenCycles.map((cy) => {
                    const key = cy.no ?? 0;
                    const isActive = form.cycleNo != null && form.cycleNo === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        className={`cycle-chip ${isActive ? "active" : ""}`}
                        data-testid={`deposit-cycle-${key}`}
                        onClick={() => { setF("cycleNo", key); setCycManual(true); }}
                      >
                        <span className="cc-num">{cy.legacy ? `C${cy.labelNo}` : `C${cy.no}`}</span>
                        <span className="cc-status">{cy.count}/31 · {fmtCur(cy.amount)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="form-group">
              <label>Date *</label>
              <input type="date" value={form.date} onChange={(e) => setF("date", e.target.value)} />
            </div>
            
            <div className="form-group">
              <label>Description (optional)</label>
              <input type="text" value={form.description} onChange={(e) => setF("description", e.target.value)} placeholder="e.g. Weekly savings" />
            </div>

            <div className="modal-actions" style={{ display: "flex", gap: 10, marginTop: 22 }}>
              <button 
                className="btn-cancel" 
                style={{ flex: 1, padding: "10px 8px" }}
                onClick={() => setActiveModal(null)}
              >
                Cancel
              </button>
              
              <button 
                style={{ 
                  flex: 1, padding: "10px 8px", background: "var(--bg-secondary)", 
                  color: "var(--text-primary)", border: "1px solid var(--border)", 
                  borderRadius: 10, fontWeight: 600, fontSize: 13, cursor: "pointer",
                  opacity: submitting ? 0.7 : 1 
                }}
                onClick={(e) => handleSaveTransaction(e, false)} 
                disabled={submitting}
              >
                {submitting ? "..." : "Confirm"}
              </button>

              <button 
                className={`btn-confirm ${activeModal.type === "deposit" ? "btn-deposit" : "btn-withdraw"}`}
                style={{ flex: 1.2, padding: "10px 8px" }}
                onClick={(e) => handleSaveTransaction(e, true)} 
                disabled={submitting}
              >
                {submitting ? "..." : "Confirm & Print"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admin's cut confirmation — full-balance withdrawal while a cycle is open */}
      {cutConfirm && (
        <div className="overlay" style={{ zIndex: 1300 }}>
          <div className="modal" data-testid="cut-confirm" role="alertdialog" aria-modal="true" aria-labelledby="cutConfirmTitle" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h2 id="cutConfirmTitle" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Icon name="minus" size={18} />
                {cutConfirm.mode === "partial" ? "Withdraw — handle the remaining cut?" : "Withdraw full balance?"}
              </h2>
            </div>
            <div className="cut-facts">
              <div className="cut-fact">
                <div className="l">{cutConfirm.mode === "partial" ? "Balance" : "Full balance"}</div>
                <div className="v">{fmtCur(cutConfirm.balance)}</div>
              </div>
              <div className="cut-fact">
                {cutConfirm.mode === "partial" ? (
                  <>
                    <div className="l">Sweep to admin</div>
                    <div className="v cut">{fmtCur(cutConfirm.residual ?? 0)}</div>
                  </>
                ) : (
                  <>
                    <div className="l">Admin's cut{cutConfirm.cuts?.length > 1 ? "s" : ""}</div>
                    <div className="v cut">{fmtCur(cutConfirm.cut)}</div>
                  </>
                )}
              </div>
              {cutConfirm.cuts?.length > 1 && (
                <div data-testid="cut-confirm-list" style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 6 }}>
                  {cutConfirm.cuts.map((ct, i) => (
                    <div key={i} style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, color: "var(--text-subtle)" }}>
                      <span>{ct.label} · {ct.count}/31</span>
                      <span style={{ fontWeight: 700 }}>{fmtCur(ct.amount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="cut-actions">
              <button className="cut-btn cut-btn-primary" data-testid="cut-include" onClick={() => confirmCut(true)} disabled={submitting}>
                {submitting ? "..." : cutConfirm.mode === "partial"
                  ? `Deduct ${fmtCur(cutConfirm.residual ?? 0)} to admin's income`
                  : `Deduct admin's cut — pay ${fmtCur(cutConfirm.payout)}`}
              </button>
              <button className="cut-btn cut-btn-secondary" data-testid="cut-exclude" onClick={() => confirmCut(false)} disabled={submitting}>
                {submitting ? "..." : cutConfirm.mode === "partial"
                  ? `Don't deduct — leave ${fmtCur(cutConfirm.residual ?? 0)} in savings`
                  : `Don't deduct admin's cut — pay ${fmtCur(cutConfirm.balance)}`}
              </button>
              <button className="cut-btn cut-btn-ghost" onClick={cancelCutConfirm} disabled={submitting}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* First-cycle custom amount gate — the deposit waits until it's set */}
      {amountPrompt && (
        <div className="overlay" style={{ zIndex: 1300 }}>
          <div
            className="modal"
            data-testid="customamount-prompt"
            role="alertdialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Icon name="edit" size={18} />
                Set custom amount first
              </h2>
            </div>
            <p style={{ fontSize: 13.5, color: "var(--text-subtle, #64748b)", marginBottom: 12, lineHeight: 1.5 }}>
              This deposit opens Cycle 1 for this member. Set the amount per deposit — the deposit splits by it and
              later deposits follow it.
            </p>
            <input
              type="number"
              min="0"
              step="0.01"
              autoFocus
              data-testid="customamount-input"
              placeholder="Amount per deposit (e.g. 50)"
              value={amountPromptVal}
              onChange={(e) => setAmountPromptVal(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && confirmAmountPrompt()}
              style={{ width: "100%" }}
            />
            <div className="cut-actions" style={{ marginTop: 14 }}>
              <button
                className="cut-btn cut-btn-primary"
                data-testid="customamount-confirm"
                onClick={confirmAmountPrompt}
                disabled={submitting}
              >
                {submitting ? "..." : "Save & continue deposit"}
              </button>
              <button
                className="cut-btn cut-btn-ghost"
                onClick={() => { setAmountPrompt(null); setAmountPromptVal(""); }}
                disabled={submitting}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New savings cycle — amount per deposit, up to 3 open at once */}
      {newCycleFor && (
        <div className="overlay" style={{ zIndex: 1300 }} onClick={() => setNewCycleFor(null)}>
          <div className="modal" data-testid="new-cycle-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h2>＋ New savings cycle</h2>
              <button className="modal-x" onClick={() => setNewCycleFor(null)}>✕</button>
            </div>
            <div className="form-group">
              <label>Amount per deposit (GHS) *</label>
              <input
                type="number"
                value={newCycleAmount}
                onChange={(e) => setNewCycleAmount(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") handleNewCycle(); }}
                autoFocus
                data-testid="new-cycle-amount"
              />
            </div>
            <p style={{ fontSize: 12.5, color: "var(--text-subtle)", margin: "0 0 4px" }}>
              Up to 3 cycles can run side by side — each with its own amount and its own
              31st-deposit cut. Deposits into this cycle follow the amount below.
            </p>
            <div className="modal-actions" style={{ display: "flex", gap: 10, marginTop: 16 }}>
              <button className="btn-cancel" style={{ flex: 1 }} onClick={() => setNewCycleFor(null)}>Cancel</button>
              <button
                className="btn-confirm btn-deposit"
                style={{ flex: 1.2 }}
                data-testid="new-cycle-confirm"
                onClick={handleNewCycle}
                disabled={submitting}
              >
                {submitting ? "…" : "Open cycle"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Transaction Modal */}
      {editTxModal && (
        <div className="overlay" onClick={() => setEditTxModal(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h2>✎ Edit Deposit</h2>
              <button className="modal-x" onClick={() => setEditTxModal(null)}>✕</button>
            </div>
            
            <div className="form-group">
              <label>Amount ({currency}) *</label>
              <input type="number" value={editTxForm.amount} onChange={(e) => setEditTxForm({...editTxForm, amount: e.target.value})} autoFocus />
            </div>

            <div className="form-group">
              <label>Description</label>
              <input type="text" value={editTxForm.description} onChange={(e) => setEditTxForm({...editTxForm, description: e.target.value})} placeholder="Deposit" />
            </div>

            <div className="modal-actions">
              <button className="btn-cancel" onClick={() => setEditTxModal(null)}>Cancel</button>
              <button 
                className="btn-confirm btn-deposit"
                onClick={handleSaveEditTx} 
                disabled={submitting}
              >
                {submitting ? "Saving…" : "Save Changes"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Custom Amount Modal */}
      {editAmountModal && (
        <div className="overlay" onClick={() => setEditAmountModal(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h2>Custom Deposit Amount</h2>
              <button className="modal-x" onClick={() => setEditAmountModal(null)}>✕</button>
            </div>
            
            <div className="form-group">
              <label>Amount per deposit ({currency})</label>
              <input type="number" value={newCustomAmount} onChange={(e) => setNewCustomAmount(e.target.value)} autoFocus />
              <div className="hint-text">Pre-filled by default when recording a deposit for this client.</div>
            </div>

            <div className="modal-actions">
              <button className="btn-cancel" onClick={() => setEditAmountModal(null)}>Cancel</button>
              <button className="btn-confirm btn-deposit" onClick={saveCustomAmount}>Save</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
/* ══════════════════════════════════════════════════════════════════════
   SavingsMemberMobile — the customer cycle view, redesigned for phones
   (≤767px). Mirrors the approved mobile preview: hero, segmented tabs,
   cycle chip strip + 31-segment summary, stacked entries, day-navigated
   transaction cards and a sticky Deposit/Withdraw bar. Desktop keeps the
   original markup above — this component is only rendered when isMobile.
   ══════════════════════════════════════════════════════════════════════ */
function SavingsMemberMobile({
  viewCustomer,
  custTx,
  userRole,
  settings,
  memberTab,
  setMemberTab,
  activeCycleIdx,
  setActiveCycleIdx,
  openModal,
  onNewCycle,
  setEditAmountModal,
  setNewCustomAmount,
  setPrintPicker,
  memberStmtMenu,
  setEditTxModal,
  setEditTxForm,
  setViewCustomer,
  onOpenCustomerDetail,
}) {
  const [mPeriod, setMPeriod] = useState("all"); // all | week | month | last | custom
  const [mFrom, setMFrom] = useState("");
  const [mTo, setMTo] = useState("");
  const [mDay, setMDay] = useState(null);

  const allRuns = getCycles(custTx);
  // Pre-cycles history feeds the balances; it shows as chips only while the
  // member has no cycle records yet (history-only display — same rule as the
  // desktop member view above). Zeroing the legacy sums when shown keeps the
  // totals single-counted: the runs then live inside `cycles`.
  const legacyRuns = allRuns.filter((r) => r.legacy);
  const showHistoryCycles = normalizeCycles(viewCustomer).length === 0;
  const legacyClient = showHistoryCycles ? 0 : legacyRuns.reduce((s, cy) => s + cy.clientTotal, 0);
  const legacyAdmin = showHistoryCycles ? 0 : legacyRuns.reduce((s, cy) => s + cy.adminTotal, 0);
  const realCycles = allRuns.filter((r) => !r.legacy || showHistoryCycles);
  const emptyCycles = normalizeCycles(viewCustomer)
    .filter((c) => !realCycles.some((r) => r.number === c.no))
    .map((c) => ({
      number: c.no,
      deposits: [],
      withdrawals: [],
      complete: false,
      empty: true,
      clientTotal: 0,
      adminTotal: 0,
      amount: c.amount,
      openedAt: c.openedAt,
    }));
  // Ordered by cycle number — Cycle 3 can never render before Cycle 2.
  const cycles = [...realCycles, ...emptyCycles].sort((a, b) => a.number - b.number);
  let idx = activeCycleIdx;
  if (idx === null || idx === undefined || idx < 0 || idx >= cycles.length) idx = cycles.length - 1;
  const cy = cycles[idx] || { deposits: [], withdrawals: [], number: 1, clientTotal: 0, adminTotal: 0, complete: false };
  const pct = Math.round((cy.deposits.length / CYCLE_SIZE) * 100);
  const clientAll = cycles.reduce((s, c) => s + c.clientTotal, 0) + legacyClient + openingBalanceOf(custTx);
  const adminAll = cycles.reduce((s, c) => s + c.adminTotal, 0) + legacyAdmin;

  /* ── entries of the selected cycle with running client balance ── */
  const combined = [
    ...cy.deposits.map((d) => ({ ...d, isDep: true })),
    ...cy.withdrawals.map((w) => ({ ...w, isDep: false })),
  ].sort(
    (a, b) =>
      String(a.date || "").localeCompare(String(b.date || "")) ||
      String(a.created || "").localeCompare(String(b.created || ""))
  );
  const buildEntries = () => {
    let run = 0;
    for (let i = 0; i < idx; i++) run += cycles[i].clientTotal;
    let depCount = 0;
    const out = [];
    combined.forEach((tx) => {
      let isAdmin = false;
      if (tx.isDep) {
        depCount += 1;
        isAdmin = depCount === CYCLE_SIZE;
        if (!isAdmin) run += tx.amount;
      } else {
        run -= tx.amount;
      }
      const isEditable = tx.isDep && !isAdmin && userRole !== "teller" && !isLocked(tx);
      out.push({ tx, no: tx.isDep ? depCount : null, isAdmin, bal: run, isEditable });
    });
    return out;
  };
  const entries = buildEntries();

  /* ── transactions: period filter + day navigation ── */
  const pad = (n) => String(n).padStart(2, "0");
  const nowD = new Date();
  const weekStart = new Date(nowD);
  const dow = (weekStart.getDay() + 6) % 7; // Monday-first
  weekStart.setDate(weekStart.getDate() - dow);
  const weekStartS = `${weekStart.getFullYear()}-${pad(weekStart.getMonth() + 1)}-${pad(weekStart.getDate())}`;
  const monthS = `${nowD.getFullYear()}-${pad(nowD.getMonth() + 1)}`;
  const prevD = new Date(nowD.getFullYear(), nowD.getMonth() - 1, 1);
  const lastS = `${prevD.getFullYear()}-${pad(prevD.getMonth() + 1)}`;

  const mFiltered = custTx.filter((t) => {
    const d = String(t.date || "");
    if (!d) return false;
    if (mPeriod === "week") return d >= weekStartS;
    if (mPeriod === "month") return d.startsWith(monthS);
    if (mPeriod === "last") return d.startsWith(lastS);
    if (mPeriod === "custom") return (!mFrom || d >= mFrom) && (!mTo || d <= mTo);
    return true;
  });
  const mDates = [...new Set(mFiltered.map((t) => t.date))].sort().reverse();
  const activeDate = mDates.includes(mDay) ? mDay : mDates[0] || null;
  const dayTx = mFiltered
    .filter((t) => t.date === activeDate)
    .sort(
      (a, b) =>
        String(b.created || "").localeCompare(String(a.created || "")) ||
        String(b.id || "").localeCompare(String(a.id || ""))
    );
  const dayDep = dayTx.filter((t) => t.type === "deposit").reduce((s, t) => s + Number(t.amount || 0), 0);
  const dayWdr = dayTx.filter((t) => t.type === "withdrawal").reduce((s, t) => s + Number(t.amount || 0), 0);
  const dayNet = dayDep - dayWdr;

  const dnLabel = activeDate
    ? new Date(`${activeDate}T00:00:00`).toLocaleDateString("en-GB", {
        weekday: "long", day: "numeric", month: "long", year: "numeric",
      })
    : "—";
  const activeIdx = activeDate ? mDates.indexOf(activeDate) : -1;

  const printDayCard = (t) =>
    printSavingsReceipt({
      institutionName: settings?.savingsPrintName || settings?.institutionName || "Microfinance",
      institutionAddress: settings?.address || "",
      institutionPhone: settings?.phone || "",
      logo: settings?.savingsPrintLogo || "",
      isDeposit: t.type !== "withdrawal",
      member: { name: viewCustomer.name, memberId: viewCustomer.memberId || "" },
      amount: Number(t.amount || 0),
      newBalance: Number(t.balanceAfter || 0),
      description: t.description || "",
      date: fmtDate(t.date || t.created),
    });

  const segBtn = (id, label) => (
    <button
      key={id}
      className={`sm-seg ${memberTab === id ? "active" : ""}`}
      onClick={() => setMemberTab(id)}
    >
      {label}
    </button>
  );

  const periodChip = (id, label) => (
    <button
      key={id}
      className={`sm-chip ${mPeriod === id ? "active" : ""}`}
      onClick={() => setMPeriod(id)}
    >
      {label}
    </button>
  );

  return (
    <div className="sm-page">
      <button className="back-btn" onClick={() => setViewCustomer(null)}>← Back to accounts</button>
      <button
        className="back-btn"
        data-testid="open-customer-detail"
        style={{ marginLeft: 8 }}
        onClick={() => onOpenCustomerDetail?.(viewCustomer.id)}
      >
        Customer details
      </button>

      {/* ── hero ── */}
      <section className="sm-hero">
        <div className="sm-hero-top">
          <div className="sm-avatar">{initials(viewCustomer.name)}</div>
          <div className="sm-hero-id">
            <div className="sm-hero-name">{viewCustomer.name}</div>
            <div className="sm-hero-meta">
              {viewCustomer.memberId} · {viewCustomer.phone || "—"}
            </div>
          </div>
          <button
            className="sm-chip-edit"
            onClick={() => {
              setEditAmountModal(viewCustomer);
              setNewCustomAmount(viewCustomer.customAmount || 0);
            }}
          >
            {fmtCur(viewCustomer.customAmount || 0)} / dep ✎
          </button>
        </div>
        <div className="sm-hero-stats">
          <div>
            <div className="sm-hs-label">Client balance</div>
            <div className="sm-hs-value green">{fmtCur(clientAll)}</div>
          </div>
          <div>
            <div className="sm-hs-label">To admin</div>
            <div className="sm-hs-value amber">{fmtCur(adminAll)}</div>
          </div>
        </div>
      </section>

      {/* ── segmented tabs ── */}
      <div className="sm-segmented">
        {segBtn("grid", "Savings")}
        {segBtn("transactions", "Transactions")}
      </div>

      {/* ── Savings: cycles ── */}
      {memberTab === "grid" && (
        <>
          <div className="sm-strip">
            {(() => {
              const shown = new Set(cycles.map((c) => c.number));
              const empties = normalizeCycles(viewCustomer)
                .filter((c) => !shown.has(c.no))
                .map((c) => ({ number: c.no, deposits: [], complete: false, empty: true }));
              return [...cycles, ...empties];
            })().map((c, i) => (c.empty ? (
              <button
                key={`e${c.number}`}
                className={`sm-cchip ${i === idx ? "active" : ""}`}
                data-testid={`cycle-chip-${c.number}`}
                onClick={() => setActiveCycleIdx(i)}
              >
                <span className="cc-num">C{c.number}</span>
                <span className="cc-sub">new</span>
              </button>
            ) : (
              <button
                key={i}
                data-testid={`cycle-chip-${c.number}`}
                className={`sm-cchip ${c.complete ? "complete" : ""} ${i === idx ? "active" : ""}`}
                onClick={() => setActiveCycleIdx(i)}
              >
                <span className="cc-num">C{c.number}</span>
                <span className="cc-sub">
                  {c.complete ? "✓ 31" : c.deposits.length ? `${c.deposits.length}/31` : "new"}
                </span>
              </button>
            )))}
            <button
              className="sm-cchip"
              data-testid="new-cycle-btn"
              onClick={() => onNewCycle(viewCustomer)}
            >
              <span className="cc-num">＋</span>
              <span className="cc-sub">New cycle</span>
            </button>
          </div>

          {/* cycle summary card + 31-segment bar */}
          <div className="sm-card">
            <div className="sm-cc-head">
              <div>
                <div className="sm-cc-title">
                  {cycles.length ? (
                    <>
                      Cycle {cy.number}
                      {cy.complete ? " · complete" : ""}
                    </>
                  ) : (
                    "No cycle yet"
                  )}
                </div>
                <div className="sm-cc-sub">
                  {cycles.length ? `${cy.deposits.length} of ${CYCLE_SIZE} deposits` : "Start with the first deposit"}
                </div>
              </div>
              <div className="sm-cc-pct">{pct}%</div>
            </div>
            <div className="sm-segments">
              {Array.from({ length: CYCLE_SIZE }, (_, i) => {
                const n = i + 1;
                const filled = n <= cy.deposits.length;
                const isAdminSeg = n === CYCLE_SIZE;
                return (
                  <i
                    key={n}
                    className={filled ? (isAdminSeg ? "admin" : "on") : ""}
                  />
                );
              })}
            </div>
            <div className="sm-cc-foot">
              <div className="sm-cc-stat">
                <span>Client</span>
                <b className="sm-green">{fmtCur(cy.clientTotal)}</b>
              </div>
              <div className="sm-cc-stat">
                <span>Admin</span>
                <b className="sm-amber">{fmtCur(cy.adminTotal)}</b>
              </div>
            </div>
          </div>

          <div className="sm-list-head">
            <span>Cycle entries</span>
            <span className="muted">{entries.length}</span>
          </div>

          <div className="sm-tx-list">
            {entries.length === 0 ? (
              <div className="sm-empty">No entries in this cycle yet.</div>
            ) : (
              entries.map(({ tx, no, isAdmin, bal, isEditable }) => {
                const isDep = tx.isDep;
                const cls = !isDep ? "wd" : isAdmin ? "admin" : "";
                const idxLabel = isDep ? (isAdmin ? "31" : no) : "−";
                const amtCls = isDep ? (isAdmin ? "adm" : "pos") : "neg";
                const sign = isDep ? "+" : "−";
                const note = isAdmin ? "→ Admin" : `Bal ${fmtCur(bal)}`;
                return (
                  <div key={tx.id} className="sm-tx-row">
                    <div className={`sm-tx-index ${cls}`}>{idxLabel}</div>
                    <div className="sm-tx-body">
                      <div className="sm-tx-date">{fmtDay(tx.date)}</div>
                      <div className="sm-tx-desc">
                        {tx.description || "—"}
                        {isAdmin && <span className="to-admin">admin</span>}
                      </div>
                    </div>
                    <div className="sm-tx-amounts">
                      <div className={`sm-tx-amt ${amtCls}`}>
                        {sign}
                        {fmtCur(tx.amount)}
                      </div>
                      <div className="sm-tx-bal">{note}</div>
                    </div>
                    {isEditable && (
                      <button
                        className="sm-tx-edit"
                        onClick={() => {
                          setEditTxModal(tx);
                          setEditTxForm({ amount: tx.amount, description: tx.description || "" });
                        }}
                      >
                        ✎
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {cy.complete ? (
            <div className="sm-pending done">
              Cycle complete ✓ · the 31st deposit went to admin income.
            </div>
          ) : (
            <div className="sm-pending">
              <b>{CYCLE_SIZE - cy.deposits.length}</b> more deposit
              {CYCLE_SIZE - cy.deposits.length === 1 ? "" : "s"} to close this cycle.
              The 31st goes to admin income.
            </div>
          )}
        </>
      )}

      {/* ── Transactions: day-navigated cards ── */}
      {memberTab === "transactions" && (
        <>
          <div className="sm-chips">
            {periodChip("all", "All time")}
            {periodChip("week", "This week")}
            {periodChip("month", "This month")}
            {periodChip("last", "Last month")}
            {periodChip("custom", "Custom…")}
          </div>

          {mPeriod === "custom" && (
            <div className="sm-range">
              <input
                type="date"
                aria-label="From date"
                value={mFrom}
                onChange={(e) => setMFrom(e.target.value)}
              />
              <input
                type="date"
                aria-label="To date"
                value={mTo}
                onChange={(e) => setMTo(e.target.value)}
              />
            </div>
          )}

          <div className="sm-datenav">
            <button
              className="sm-dn-btn"
              aria-label="Older"
              disabled={activeIdx >= mDates.length - 1}
              onClick={() => activeIdx < mDates.length - 1 && setMDay(mDates[activeIdx + 1])}
            >
              ‹
            </button>
            <div className="sm-dn-label">{dnLabel}</div>
            <button
              className="sm-dn-btn"
              aria-label="Newer"
              disabled={activeIdx <= 0}
              onClick={() => activeIdx > 0 && setMDay(mDates[activeIdx - 1])}
            >
              ›
            </button>
          </div>

          <div className="sm-day-stats">
            <div className="sm-ds-card">
              <div className="sm-ds-l">Deposits</div>
              <div className="sm-ds-v pos">+{fmtCur(dayDep).replace(`${settings?.currency || "GHS"} `, "")}</div>
            </div>
            <div className="sm-ds-card">
              <div className="sm-ds-l">Withdrawals</div>
              <div className="sm-ds-v neg">−{fmtCur(dayWdr).replace(`${settings?.currency || "GHS"} `, "")}</div>
            </div>
            <div className="sm-ds-card">
              <div className="sm-ds-l">Net</div>
              <div className={`sm-ds-v ${dayNet >= 0 ? "pos" : "neg"}`}>
                {dayNet >= 0 ? "+" : "−"}
                {fmtCur(Math.abs(dayNet)).replace(`${settings?.currency || "GHS"} `, "")}
              </div>
            </div>
          </div>

          <div className="sm-list-head">
            <span>Transactions</span>
            <span className="sm-head-right">
              <button
                className="sm-icon-btn"
                aria-label="Print statement"
                onClick={() => setPrintPicker({ title: "Print statement", items: memberStmtMenu })}
              >
                🖨
              </button>
              <span className="muted">{dayTx.length}</span>
            </span>
          </div>

          <div className="sm-tx-list">
            {dayTx.length === 0 ? (
              <div className="sm-empty">No transactions on this day.</div>
            ) : (
              dayTx.map((t) => {
                const kind = t.type === "withdrawal" ? "wd" : t.type === "opening" ? "opening" : "dep";
                const isDep = t.type !== "withdrawal";
                const sign = isDep ? "+" : "−";
                return (
                  <article key={t.id} className="sm-txcard">
                    <div className="sm-tc-row">
                      <div className="sm-tc-info">
                        <span className={`sm-badge ${kind}`}>
                          {t.type === "opening" ? "Opening" : isDep ? "Deposit" : "Withdrawal"}
                        </span>
                        <div className="sm-tc-member">{viewCustomer.name}</div>
                        <div className="sm-tc-desc">{t.description || "—"}</div>
                      </div>
                      <div className="sm-tc-figures">
                        <div className={`sm-tc-amt ${isDep ? "pos" : "neg"}`}>
                          {sign}
                          {fmtCur(t.amount)}
                        </div>
                        <div className="sm-tc-bal">
                          Bal {t.balanceAfter != null ? fmtCur(t.balanceAfter) : "—"}
                        </div>
                      </div>
                      <button
                        className="sm-tc-print"
                        aria-label="Print receipt"
                        onClick={() => printDayCard(t)}
                      >
                        🖨
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </>
      )}

      {/* ── sticky actions ── */}
      <div className="sm-action-bar">
        <button className="sm-act-btn deposit" onClick={() => openModal("deposit", viewCustomer)}>
          <span className="sign">＋</span> Deposit
        </button>
        <button className="sm-act-btn withdraw" onClick={() => openModal("withdrawal", viewCustomer)}>
          <span className="sign">−</span> Withdraw
        </button>
      </div>
    </div>
  );
}
