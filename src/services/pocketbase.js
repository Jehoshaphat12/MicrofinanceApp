import PocketBase from 'pocketbase';

const PB_URL = (import.meta.env.VITE_PB_URL || 'http://localhost:8090').replace(/\/+$/, '');

class PocketBaseService {
  constructor() {
    this.pb = new PocketBase(PB_URL);
    // Identity the operator actually signed in with (username OR email) —
    // kept for the password re-checks below. Real PocketBase users
    // collections are often email-based with no username field at all, so
    // currentUser.username can be undefined there.
    this._identity = "";
    try { this._identity = localStorage.getItem("pb_identity") || ""; } catch { /* private mode */ }
  }

  // ── Auth ────────────────────────────────────────────────────────────────────
  async login(u, p) {
    try {
      const r = await this.pb.collection('users').authWithPassword(u, p);
      this._identity = u;
      try { localStorage.setItem("pb_identity", u); } catch { /* private mode */ }
      return { success: true, data: r };
    }
    catch (e) { return { success: false, error: e.message }; }
  }
  // Re-verify the CURRENT operator's own password (balance editor, password
  // change). Always re-auths with the identity they logged in with, falling
  // back to the record's email/username — never a possibly-empty username.
  async reauth(p) {
    const m = this.getCurrentUser() || {};
    const id = this._identity || m.email || m.username || "";
    if (!id) return { success: false, error: "No login identity available" };
    return this.login(id, p);
  }
  logout() {
    this.pb.authStore.clear();
    this._identity = "";
    try { localStorage.removeItem("pb_identity"); } catch { /* private mode */ }
  }
  isAuthenticated() { return this.pb.authStore.isValid; }

  // ── Helper ──────────────────────────────────────────────────────────────────
  buildPayload(data, file, field = 'photo') {
    if (!file) return data;
    const fd = new FormData();
    Object.entries(data).forEach(([k, v]) => { if (v !== null && v !== undefined) fd.append(k, String(v)); });
    fd.append(field, file);
    return fd;
  }
  async _list(col, opts = {}) {
    try { const r = await this.pb.collection(col).getFullList(opts); return { success: true, data: r }; }
    catch (e) { return { success: false, data: [], error: e.message }; }
  }
  async _create(col, data) {
    try { const r = await this.pb.collection(col).create(data); return { success: true, data: r }; }
    catch (e) { return { success: false, error: e.message }; }
  }
  async _update(col, id, data) {
    try { const r = await this.pb.collection(col).update(id, data); return { success: true, data: r }; }
    catch (e) { return { success: false, error: e.message }; }
  }
  async _delete(col, id) {
    try { await this.pb.collection(col).delete(id); return { success: true }; }
    catch (e) { return { success: false, error: e.message }; }
  }

  // Create a new user account in the 'users' collection (admin only)

async createUserAccount({ username, password, name, role, email }) {
  try {
    const r = await this.pb.collection('users').create({
      username,
      password,
      passwordConfirm: password,
      name,
      role,           // admin | manager | teller | auditor
      email,
      emailVisibility: false,
    });
    return { success: true, data: r };
  } catch (e) {
    return { success: false, error: e.message };
  }
}
async updateUserAccount(id, data) { return this._update('users', id, data); }

async deleteUserAccount(userId) {
  return this._delete('users', userId);
}


  // ── Customers ───────────────────────────────────────────────────────────────
  getCustomers() { return this._list('customers', { sort: '-created' }); }
  async createCustomer(data, photoFile = null) {
    try { const r = await this.pb.collection('customers').create(this.buildPayload(data, photoFile)); return { success: true, data: r }; }
    catch (e) { return { success: false, error: e.message }; }
  }
  async updateCustomer(id, data, photoFile = null) {
    try { const r = await this.pb.collection('customers').update(id, this.buildPayload(data, photoFile)); return { success: true, data: r }; }
    catch (e) { return { success: false, error: e.message }; }
  }
  deleteCustomer(id) { return this._delete('customers', id); }

  // ── Loan Customers (separate book, own ID sequence) ─────────────────────────
  getLoanCustomers() { return this._list('loan_customers', { sort: '-created' }); }
  async createLoanCustomer(data, photoFile = null) {
    try { const r = await this.pb.collection('loan_customers').create(this.buildPayload(data, photoFile)); return { success: true, data: r }; }
    catch (e) { return { success: false, error: e.message }; }
  }
  async updateLoanCustomer(id, data, photoFile = null) {
    try { const r = await this.pb.collection('loan_customers').update(id, this.buildPayload(data, photoFile)); return { success: true, data: r }; }
    catch (e) { return { success: false, error: e.message }; }
  }
  deleteLoanCustomer(id) { return this._delete('loan_customers', id); }

  // ── Loans ───────────────────────────────────────────────────────────────────
  getLoans() { return this._list('loans', { sort: '-created' }); }
  createLoan(data) { return this._create('loans', data); }
  updateLoan(id, data) { return this._update('loans', id, data); }

  // ── Repayment Schedules ──────────────────────────────────────────────────────
  getLoanSchedule(loanId) { return this._list('loan_schedules', { filter: `loanId = "${loanId}"`, sort: 'period' }); }

  // Create schedule rows SEQUENTIALLY, with one retry per row and full rollback.
  // The old Promise.all version could partially fail (rate limits/timeouts) and
  // leave an approved loan with holes in its schedule — rows silently missing.
  async createScheduleItems(items) {
    const created = [];
    for (const item of items) {
      let r = await this._create('loan_schedules', item);
      if (!r.success) r = await this._create('loan_schedules', item); // one retry
      if (!r.success) {
        // Roll back so a retry starts clean — never leave a half-schedule
        created.forEach((c) => { this._delete('loan_schedules', c.id); });
        return { success: false, error: r.error || 'Could not create schedule items' };
      }
      created.push(r.data);
    }
    return { success: true, data: created };
  }
  updateScheduleItem(id, data) { return this._update('loan_schedules', id, data); }
  deleteScheduleForLoan(loanId) {
    return this._list('loan_schedules', { filter: `loanId = "${loanId}"` })
      .then(r => r.success ? Promise.all(r.data.map(i => this._delete('loan_schedules', i.id))) : null);
  }

  // ── Guarantors ───────────────────────────────────────────────────────────────
  getGuarantors(loanId) { return this._list('guarantors', { filter: `loanId = "${loanId}"` }); }
  createGuarantor(data) { return this._create('guarantors', data); }
  deleteGuarantor(id) { return this._delete('guarantors', id); }

  // ── Employees ───────────────────────────────────────────────────────────────
  getEmployees() { return this._list('employees', { sort: '-created' }); }
  async createEmployee(data, photoFile = null) {
    try { const r = await this.pb.collection('employees').create(this.buildPayload(data, photoFile)); return { success: true, data: r }; }
    catch (e) { return { success: false, error: e.message }; }
  }
  async updateEmployee(id, data, photoFile = null) {
    try { const r = await this.pb.collection('employees').update(id, this.buildPayload(data, photoFile)); return { success: true, data: r }; }
    catch (e) { return { success: false, error: e.message }; }
  }

  // ── Income / Expenses ────────────────────────────────────────────────────────
  getIncome() { return this._list('income', { sort: '-date' }); }
  createIncome(data) { return this._create('income', data); }
  deleteIncome(id) { return this._delete('income', id); }
  getExpenses() { return this._list('expenses', { sort: '-date' }); }
  createExpense(data) { return this._create('expenses', data); }
  deleteExpense(id) { return this._delete('expenses', id); }

  // ── Savings Transactions ─────────────────────────────────────────────────────
  getSavingsTransactions() { return this._list('savings_transactions', { sort: '-date' }); }
  createSavingsTransaction(data) { return this._create('savings_transactions', data); }
  updateSavingsTransaction(id, data) { return this._update('savings_transactions', id, data); }

  // ── Share Transactions ───────────────────────────────────────────────────────
  getShareTransactions() { return this._list('share_transactions', { sort: '-date' }); }
  createShareTransaction(data) { return this._create('share_transactions', data); }

  // ── Settings ─────────────────────────────────────────────────────────────────
  async getSettings() {
    try { const r = await this.pb.collection('settings').getFullList(); return { success: true, data: r[0] || null }; }
    catch (e) { return { success: false, error: e.message }; }
  }
  updateSettings(id, data) { return this._update('settings', id, data); }


  // Delete a schedule item by ID 
  deleteScheduleItem(id) { return this._delete('loan_schedules', id); }

  // ── Loan Payments (ledger) ────────────────────────────────────────────────────
getLoanPayments(loanId) { return this._list('loan_payments', { filter: `loanId = "${loanId}"`, sort: '-created' }); }
getAllLoanPayments() { return this._list('loan_payments', { sort: '-created' }); }

  // ── Teller desk: cash drawer + supervisor approvals ──
  getCashSessions() { return this._list('cash_sessions', { sort: '-created' }); }
  getPendingApprovals() { return this._list('pending_approvals', { sort: '-created' }); }
  createCashSession(data) { return this._create('cash_sessions', data); }
  updateCashSession(id, data) { return this._update('cash_sessions', id, data); }
  createPendingApproval(data) { return this._create('pending_approvals', data); }
  updatePendingApproval(id, data) { return this._update('pending_approvals', id, data); }
createLoanPayment(data) { return this._create('loan_payments', data); }

  // ── Audit Logs ────────────────────────────────────────────────────────────────
  async createAuditLog(data) {
    try {
      await this.pb.collection('audit_logs').create(data);
    } catch (e) {
      // Audit logging must never crash the app
      console.error('Audit log failed:', e.message);
    }
  }
  getAuditLogs(limit = 200) {
    return this._list('audit_logs', { sort: '-created', perPage: limit });
  }

  // ── User helpers ──────────────────────────────────────────────────────────────
  /** Returns the role field on the logged-in user record, defaulting to 'admin' */
  getCurrentUserRole() {
    return this.pb.authStore.model?.role ?? 'admin';
  }
  getCurrentUser() {
    const m = this.pb.authStore.model;
    if (!m) return null;
    return { id: m.id, username: m.username, email: m.email, name: m.name || m.username, role: m.role ?? 'admin' };
  }
  

  // ── Real-time ─────────────────────────────────────────────────────────────────
  subscribeToCollection(col, cb) { return this.pb.collection(col).subscribe('*', cb); }
  unsubscribeFromCollection(col) { return this.pb.collection(col).unsubscribe('*'); }
}

export default new PocketBaseService();
