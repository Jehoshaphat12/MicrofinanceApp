// utils/permissions.js

/**
 * What each role is allowed to do.
 * Used to gate buttons, actions, and nav items across the app.
 */
const PERMISSIONS = {
  admin:   [
    "approve_loans", "reject_loans", "manage_users", "view_reports",
    "edit_settings", "make_transactions", "view_accounting",
    "manage_employees", "view_activity_log", "view_all_transactions",
  ],
  manager: [
    "approve_loans", "reject_loans", "view_reports",
    "make_transactions", "view_accounting", "view_activity_log",
    "view_all_transactions",
  ],
  teller:  [
    "make_transactions",
  ],
  auditor: [
    "view_reports", "view_accounting", "view_activity_log",
    "view_all_transactions",
  ],
};

/** Human-readable role label */
export const ROLE_LABELS = {
  admin:   "Administrator",
  manager: "Manager",
  teller:  "Teller",
  auditor: "Auditor",
};

/**
 * Check if a role has a given permission.
 * @param {string|undefined} role
 * @param {string} action
 * @returns {boolean}
 */
export function can(role, action) {
  return PERMISSIONS[role]?.includes(action) ?? false;
}

/**
 * Returns the list of sidebar nav IDs visible to a given role.
 * Tellers only see the transaction-heavy pages; auditors only reporting.
 *
 * @param {string|undefined} role
 * @returns {string[]}
 */
export function allowedNavItems(role) {
  const ALL = [
    "dashboard", "dailyTransactions", "loans", "loanCustomers", "savings", "savingsCustomers", "shares",
    "employees", "reports", "accounting", "activitylog", "settings",
  ];
  if (role === "admin")   return ALL;
  if (role === "manager") return ["dashboard","dailyTransactions","loans","loanCustomers","savings","savingsCustomers","shares","employees","reports","accounting","activitylog"];
  if (role === "teller")  return ["dashboard","dailyTransactions","loans","loanCustomers","savings","savingsCustomers","shares","settings"];
  if (role === "auditor") return ["dashboard","reports","accounting","activitylog"];
  return ALL; // fallback — show everything
}