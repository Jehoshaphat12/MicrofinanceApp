import { useState, useEffect } from "react";
import { useApp } from "../../contexts/AppContext.jsx";
import Icon from "../common/Icon.jsx";
import StatusBadge from "../common/StatusBadge.jsx";
import PhotoUpload, { getPhotoUrl } from "../common/PhotoUpload.jsx";
import CustomerDetail from "../customers/CustomerDetail.jsx";
import { styles } from "../../utils/styles";
import { fmtCur, fmtDate, fmtDateOnly } from "../../utils/formatters";

export default function Modal({ modal, setModal, showToast, breakpoint, onViewCycles }) {
  const { customers, loanCustomers, addCustomer, addLoanCustomer, addEmployee, employees } = useApp();
  const [form, setForm] = useState({});
  const [photoFile, setPhotoFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Responsive detection (overrides breakpoint prop if needed)
  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  // Use prop if provided, otherwise rely on internal detection
  const mobile = breakpoint === "mobile" || isMobile;

  const close = () => {
    setModal(null);
    setPhotoFile(null);
    setForm({});
  };
  const set = (k, v) => setForm((p) => ({ ...p, [k]: v }));
  // ID generation reads the book the form was opened from: new savings
  // members continue the M- sequence, new loan members start at L-001
  // (existing loan members keep their M- IDs — nothing is renumbered).
  const isLoanBook = modal.registry === "loan" || modal.book === "loan";
  const custList = isLoanBook ? (loanCustomers || []) : (customers || []);
  const employeeList = employees || [];

  // ── Register New Customer ──────────────────────────────────────────────────
  const handleNewCustomer = async () => {
    if (!form.name || !form.phone)
      return showToast("Name and phone required", "error");
    setSubmitting(true);
    const prefix = isLoanBook ? "L-" : "M-";
    const idNumbers = custList
      .map((c) => parseInt((c.memberId || "").replace(prefix, "")))
      .filter((n) => !isNaN(n));
    const maxId = idNumbers.length > 0 ? Math.max(...idNumbers) : 0;
    const nextId = `${prefix}${String(maxId + 1).padStart(3, "0")}`;
    const common = {
      memberId: nextId,
      name: form.name.trim(),
      phone: form.phone.trim(),
      nationalId: form.nid || "",
      address: form.address || "",
      nextOfKin: form.nextOfKin || "",
      nextOfKinPhone: form.nextOfKinPhone || "",
      joined: new Date().toISOString(),
      status: "active",
    };
    // Exactly one group per record: the loan book never receives savings
    // fields and the savings book never receives a registry tag.
    const r = isLoanBook
      ? await addLoanCustomer(common, photoFile)
      : await addCustomer(
          {
            ...common,
            savings: 0,
            shares: 0,
            openingBalance: Number(form.openingBalance) || 0,
          },
          photoFile,
        );
    setSubmitting(false);
    if (r.success) {
      showToast("Customer registered!");
      close();
    } else showToast(r.error || "Registration failed", "error");
  };

  // ── New Employee ───────────────────────────────────────────────────────────
  const handleNewEmployee = async () => {
    if (!form.name || !form.role || !form.dept)
      return showToast("Name, role & dept required", "error");
    setSubmitting(true);
    const idNumbers = employeeList
      .map((c) => parseInt(c.empId?.replace("E-", "")))
      .filter((n) => !isNaN(n));
    const maxId = idNumbers.length > 0 ? Math.max(...idNumbers) : 0;
    const nextId = `E-${String(maxId + 1).padStart(3, "0")}`;

    // Validate system access fields
if (!form.username) {
  setSubmitting(false);
  return showToast("Username is required", "error");
}
if (!form.password || form.password.length < 8) {
  setSubmitting(false);
  return showToast("Password must be at least 8 characters", "error");
}
    const r = await addEmployee(
      {
        empId: form.empId || nextId,
        name: form.name.trim(),
        role: form.role.trim(),
        dept: form.dept.trim(),
        phone: form.phone || "",
        email: form.email || "",
        salary: form.salary ? Number(form.salary) : 0,
        joined: new Date().toISOString(),
        status: "current",
        
    username: form.username.trim(),
    password: form.password,
    systemRole: form.systemRole || "teller",
      },
      photoFile,
    );
    setSubmitting(false);
    if (r.success) {
      showToast("Employee added!");
      close();
    } else showToast(r.error || "Failed to add employee", "error");
  };

  // ─────────────────────────────────────────────────────────────────────────────
  const content = {
    // ── New Customer ───────────────────────────────────────────────────────────
    newCustomer: (
      <div style={{background: "var(--bg-card)"}}>
        <h2 style={styles.modalTitle}>
          {modal.registry === "loan"
            ? "Register New Loan Customer"
            : modal.registry === "savings"
            ? "Register New Savings Customer"
            : "Register New Customer"}
        </h2>
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            marginBottom: 20,
          }}
        >
          <PhotoUpload
            currentPhotoUrl={null}
            onChange={setPhotoFile}
            size={100}
            label="Profile Photo"
          />
        </div>
        <div className="form-grid-2" style={{ gap: "0 16px" }}>
          {[
            { label: "Full Name *", key: "name", placeholder: "e.g. Kwame Asante", col: 2 },
            { label: "Phone *", key: "phone", placeholder: "e.g. 0550-123456" },
            { label: "National ID", key: "nid", placeholder: "Ghana Card No." },
            { label: "Address", key: "address", placeholder: "Town / District" },
            { label: "Next of Kin", key: "nextOfKin", placeholder: "Full name" },
            { label: "Next of Kin Phone", key: "nextOfKinPhone", placeholder: "Contact number" },
          ].map((f) => (
            <div
              key={f.key}
              style={{ marginBottom: 14, gridColumn: f.col === 2 ? "1/-1" : undefined }}
            >
              <label style={styles.label}>{f.label}</label>
              <input
                style={styles.input}
                placeholder={f.placeholder}
                value={form[f.key] || ""}
                onChange={(e) => set(f.key, e.target.value)}
              />
            </div>
          ))}
        </div>
        {/* Opening balance: money the member already held before the app —
            booked as an "opening" transaction (member balance, never cash). */}
        {modal.registry === "savings" && (
          <div style={{ marginBottom: 14 }}>
            <label style={styles.label}>Opening savings balance (optional)</label>
            <input
              style={styles.input}
              type="number"
              step="0.01"
              min="0"
              placeholder="e.g. 500 — money held before the app"
              value={form.openingBalance || ""}
              onChange={(e) => set("openingBalance", e.target.value)}
            />
          </div>
        )}
        <div style={styles.modalActions}>
          <button style={styles.btnSecondary} onClick={close}>Cancel</button>
          <button
            style={{ ...styles.btnPrimary, opacity: submitting ? 0.7 : 1 }}
            onClick={handleNewCustomer}
            disabled={submitting}
          >
            {submitting ? "Registering…" : "Register Customer"}
          </button>
        </div>
      </div>
    ),

    // ── View Customer (shared redesign content) ────────────────────────────────
    viewCustomer: modal.data && (
      <div>
        <h2 style={styles.modalTitle}>Customer Profile</h2>
        <CustomerDetail
          customer={modal.data}
          onClose={close}
          onEdit={(c) => setModal({ type: "editCustomer", data: c })}
          showToast={showToast}
          onViewCycles={onViewCycles}
        />
      </div>
    ),

    // ── Edit Customer ───────────────────────────────────────────────────────────
    editCustomer: modal.data && (() => {
      const [editForm, setEditForm] = useState(modal.data);
      const [editPhotoFile, setEditPhotoFile] = useState(null);
      const [editing, setEditing] = useState(false);
      const { updateCustomer, updateLoanCustomer, loans } = useApp();
      const editIsLoan = (modal.book || "savings") === "loan";

      const handleEdit = async () => {
        if (!editForm.name || !editForm.phone) {
          return showToast("Name and phone required", "error");
        }
        setEditing(true);
        const r = editIsLoan
          ? await updateLoanCustomer(modal.data.id, editForm, editPhotoFile)
          : await updateCustomer(modal.data.id, editForm, editPhotoFile);
        setEditing(false);
        if (r.success) {
          showToast("Customer updated successfully!");
          close();
        } else {
          showToast(r.error || "Failed to update customer", "error");
        }
      };

      const currentPhotoUrl = getPhotoUrl({ ...modal.data, collectionId: editIsLoan ? "loan_customers" : "customers" });

      return (
        <div style={{background: "var(--bg-card)"}}>
          <h2 style={styles.modalTitle}>Edit Customer</h2>
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 20 }}>
            <PhotoUpload
              currentPhotoUrl={currentPhotoUrl}
              onChange={setEditPhotoFile}
              size={100}
              label="Profile Photo"
            />
          </div>
          <div className="form-grid-2" style={{ gap: "0 16px" }}>
            {[
              { label: "Member ID", key: "memberId", placeholder: "Auto-generated", disabled: true },
              { label: "Full Name *", key: "name", placeholder: "e.g. Kwame Asante", col: 2 },
              { label: "Phone *", key: "phone", placeholder: "e.g. 0550-123456" },
              { label: "National ID", key: "nationalId", placeholder: "Ghana Card No.", note: "Leave blank if unchanged" },
              { label: "Address", key: "address", placeholder: "Town / District" },
              { label: "Next of Kin", key: "nextOfKin", placeholder: "Full name" },
              { label: "Next of Kin Phone", key: "nextOfKinPhone", placeholder: "Contact number" },
            ].map((f) => (
              <div key={f.key} style={{ marginBottom: 14, gridColumn: f.col === 2 ? "1/-1" : undefined }}>
                <label style={styles.label}>{f.label}</label>
                <input
                  type={f.type || "text"}
                  style={styles.input}
                  placeholder={f.placeholder}
                  value={editForm[f.key] || ""}
                  onChange={(e) => setEditForm((p) => ({ ...p, [f.key]: e.target.value }))}
                  disabled={f.disabled}
                />
                {f.note && <p style={{ fontSize: 11, color: "var(--text-subtle)", marginTop: 2 }}>{f.note}</p>}
              </div>
            ))}
            <div style={{ gridColumn: "1/-1", marginTop: 8 }}>
              <div style={{ background: "var(--bg-app)", borderRadius: 8, padding: "12px 16px", display: "flex", gap: "20px" }}>
                <div>
                  <label style={{ ...styles.label, fontSize: 12 }}>
                    {editIsLoan ? "Loans on file" : "Current Savings"}
                  </label>
                  <p style={{ fontSize: 16, fontWeight: 700, color: "#10b981", margin: 0 }}>
                    {editIsLoan
                      ? `${(loans || []).filter((l) => l.customerId === modal.data.id).length} loan(s)`
                      : fmtCur(modal.data.savings || 0)}
                  </p>
                </div>
                <div style={{ marginLeft: "auto" }}>
                  <label style={{ ...styles.label, fontSize: 12 }}>Joined Date</label>
                  <p style={{ fontSize: 14, fontWeight: 500, margin: 0 }}>
                    {fmtDate(modal.data.joined) || "—"}
                  </p>
                </div>
              </div>
            </div>
          </div>
          <div style={styles.modalActions}>
            <button style={styles.btnSecondary} onClick={close}>Cancel</button>
            <button
              style={{ ...styles.btnPrimary, opacity: editing ? 0.7 : 1 }}
              onClick={handleEdit}
              disabled={editing}
            >
              {editing ? "Saving…" : "Save Changes"}
            </button>
          </div>
        </div>
      );
    })(),

    // ── New Employee ────────────────────────────────────────────────────────────
    newEmployee: (
      <div style={{background: "var(--bg-card)"}}>
        <h2 style={styles.modalTitle}>Add New Employee</h2>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 20 }}>
          <PhotoUpload
            currentPhotoUrl={null}
            onChange={setPhotoFile}
            size={100}
            label="Staff Photo"
          />
        </div>

        {/* ── Personal Info ── */}
        <p style={{ fontSize: 11, fontWeight: 700, color: "var(--text-subtle)", textTransform: "uppercase", letterSpacing: 0.5, margin: "0 0 10px" }}>
          Personal Information
        </p>
        <div className="form-grid-2" style={{ gap: "0 16px" }}>
          {[
            { label: "Employee ID", key: "empId", placeholder: "Auto-generated if blank" },
            { label: "Full Name *", key: "name", placeholder: "e.g. Ama Owusu", col: 2 },
            { label: "Job Role *", key: "role", placeholder: "e.g. Loan Officer" },
            { label: "Department *", key: "dept", placeholder: "e.g. Credit" },
            { label: "Phone", key: "phone", placeholder: "e.g. 0550-123456" },
            { label: "Email", key: "email", type: "email", placeholder: "e.g. ama@sacco.org" },
            { label: "Monthly Salary (GHS)", key: "salary", type: "number", placeholder: "e.g. 3000" },
            { label: "Join Date", key: "joined", type: "date" },
          ].map((f) => (
            <div key={f.key} style={{ marginBottom: 14, gridColumn: f.col === 2 ? "1/-1" : undefined }}>
              <label style={styles.label}>{f.label}</label>
              <input
                type={f.type || "text"}
                style={styles.input}
                placeholder={f.placeholder}
                value={form[f.key] || ""}
                onChange={(e) => set(f.key, e.target.value)}
              />
            </div>
          ))}
        </div>

        {/* ── System Access ── */}
        <div style={{ borderTop: "1px solid var(--border-light)", margin: "8px 0 16px" }} />
        <p style={{ fontSize: 11, fontWeight: 700, color: "var(--text-subtle)", textTransform: "uppercase", letterSpacing: 0.5, margin: "0 0 10px" }}>
          System Access
        </p>
        <div className="form-grid-2" style={{ gap: "0 16px" }}>
          <div style={{ marginBottom: 14 }}>
            <label style={styles.label}>Username *</label>
            <input
              style={styles.input}
              placeholder="e.g. ama.owusu"
              value={form.username || ""}
              onChange={(e) => set("username", e.target.value.toLowerCase().replace(/\s/g, ""))}
            />
            <p style={{ fontSize: 11, color: "var(--text-subtle)", margin: "3px 0 0" }}>Used to log in to the system</p>
          </div>

          <div style={{ marginBottom: 14 }}>
            <label style={styles.label}>Temporary Password *</label>
            <div style={{ position: "relative" }}>
    <input
      style={{ ...styles.input, paddingRight: 42 }}
      type={showPassword ? "text" : "password"}
      placeholder="Min. 8 characters"
      value={form.password || ""}
      onChange={(e) => set("password", e.target.value)}
    />
    <button
      type="button"
      onClick={() => setShowPassword((s) => !s)}
      style={{
        position: "absolute",
        right: 12,
        top: "50%",
        transform: "translateY(-50%)",
        background: "none",
        border: "none",
        cursor: "pointer",
        color: "var(--text-subtle)",
        padding: 0,
        display: "flex",
        alignItems: "center",
      }}
    >
      <Icon name={showPassword ? "eye-off" : "eye"} size={16} />
    </button>
  </div>
            <p style={{ fontSize: 11, color: "var(--text-subtle)", margin: "3px 0 0" }}>Employee should change after first login</p>
          </div>

          <div style={{ marginBottom: 14, gridColumn: "1/-1" }}>
            <label style={styles.label}>System Role *</label>
            <select
              style={styles.input}
              value={form.systemRole || "teller"}
              onChange={(e) => set("systemRole", e.target.value)}
            >
              <option value="teller">Teller — transactions only</option>
              <option value="manager">Manager — approve loans &amp; reports</option>
              <option value="auditor">Auditor — view reports only</option>
            </select>
            <p style={{ fontSize: 11, color: "var(--text-subtle)", margin: "3px 0 0" }}>
              Controls which pages and actions this employee can access
            </p>
          </div>
        </div>

        <div style={styles.modalActions}>
          <button style={styles.btnSecondary} onClick={close}>Cancel</button>
          <button
            style={{ ...styles.btnPrimary, opacity: submitting ? 0.7 : 1 }}
            onClick={handleNewEmployee}
            disabled={submitting}
          >
            {submitting ? "Creating Account…" : "Add Employee"}
          </button>
        </div>
      </div>
    ),

    // ── View Employee ──────────────────────────────────────────────────────────
    viewEmployee: modal.data && (() => {
      const photoUrl = getPhotoUrl({ ...modal.data, collectionId: "employees" });

      const ROLE_COLORS = {
        admin:   { bg: "#dcfce7", color: "#15803d" },
        manager: { bg: "#d1fae5", color: "#065f46" },
        teller:  { bg: "#fef9c3", color: "#a16207" },
        auditor: { bg: "#f3e8ff", color: "#7e22ce" },
      };
      const ROLE_LABELS = {
        admin: "Administrator", manager: "Manager", teller: "Teller", auditor: "Auditor",
      };
      const roleStyle = ROLE_COLORS[modal.data.systemRole] || { bg: "#f1f5f9", color: "#475569" };

      return (
        <div style={{background: "var(--bg-card)"}}>
          <h2 style={styles.modalTitle}>Employee Profile</h2>

          {/* ── Profile banner ── */}
          <div style={{
            background: "linear-gradient(135deg,#0f172a,#1e3a5f)",
            borderRadius: 14,
            padding: 24,
            marginBottom: 20,
            color: "#fff",
          }}>
            <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
              {photoUrl ? (
                <img
                  src={photoUrl}
                  alt={modal.data.name}
                  style={{ width: 72, height: 72, borderRadius: "50%", objectFit: "cover", border: "3px solid rgba(255,255,255,0.3)" }}
                />
              ) : (
                <div style={{
                  width: 72, height: 72, borderRadius: "50%",
                  background: "linear-gradient(135deg,#1a9471,#136a4f)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: 28, fontWeight: 800,
                }}>
                  {modal.data.name?.[0] || "?"}
                </div>
              )}
              <div>
                <p style={{ fontWeight: 600, fontSize: 24, margin: 0 }}>{modal.data.name}</p>
                <p style={{ opacity: 0.6, fontSize: 13, margin: "4px 0 6px" }}>
                  {modal.data.empId} · {modal.data.role}
                </p>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <StatusBadge status={modal.data.status || "Active"} />
                  {modal.data.systemRole && (
                    <span style={{
                      background: roleStyle.bg,
                      color: roleStyle.color,
                      padding: "2px 10px",
                      borderRadius: 6,
                      fontSize: 12,
                      fontWeight: 700,
                    }}>
                      {ROLE_LABELS[modal.data.systemRole] ?? modal.data.systemRole}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* ── Stats row ── */}
          <div className="form-grid-2" style={{ gap: 10, marginBottom: 16 }}>
            {[
              { label: "Department",      value: modal.data.dept   || "—", color: "#006cff" },
              { label: "Monthly Salary",  value: fmtCur(modal.data.salary || 0), color: "#178361" },
            ].map((s, i) => (
              <div key={i} style={{ background: "var(--bg-app)", borderRadius: 10, padding: "12px 16px" }}>
                <p style={{ fontSize: 11, color: "var(--text-subtle)", margin: "0 0 4px", textTransform: "uppercase", fontWeight: 600 }}>{s.label}</p>
                <p style={{ fontSize: 18, fontWeight: 700, color: s.color, margin: 0 }}>{s.value}</p>
              </div>
            ))}
          </div>

          {/* ── Details list ── */}
          {[
            ["Email",       modal.data.email    || "—"],
            ["Phone",       modal.data.phone    || "—"],
            ["Join Date",   fmtDateOnly(modal.data.joined)   || "—"],
            ["Employee ID", modal.data.empId    || "—"],
            ["Username",    modal.data.username || "—"],
          ].map(([label, value], i, arr) => (
            <div key={i} style={{
              display: "flex", justifyContent: "space-between", alignItems: "center",
              padding: "8px 0", borderBottom: i < arr.length - 1 ? "1px solid var(--border)" : "none",
            }}>
              <span style={{ color: "var(--text-subtle)", fontSize: 13 }}>{label}</span>
              <span style={{ fontSize: 13, fontWeight: 500 }}>{value}</span>
            </div>
          ))}

          {/* ── System access notice ── */}
          {modal.data.userId ? (
            <div style={{
              marginTop: 16, background: `${"#15803d"}18`, border: `1px solid ${"#15803d"}50`,
              borderRadius: 10, padding: "10px 14px", fontSize: 13, color: "#15803d",
              display: "flex", alignItems: "center", gap: 8,
            }}>
              <Icon name="check" size={15} />
              Has system access · logged in as <strong>{modal.data.username}</strong>
            </div>
          ) : (
            <div style={{
              marginTop: 16, background: "#fef9c3", border: "1px solid #fde68a",
              borderRadius: 10, padding: "10px 14px", fontSize: 13, color: "#92400e",
              display: "flex", alignItems: "center", gap: 8,
            }}>
              <Icon name="alert" size={15} />
              No system account — this employee cannot log in
            </div>
          )}

          <div style={{ display: "flex", gap: 10, marginTop: 20 }}>
            <button
              style={{ ...styles.btnPrimary, flex: 1 }}
              onClick={() => setModal({ type: "editEmployee", data: modal.data })}
            >
              Edit Employee
            </button>
            <button style={{ ...styles.btnSecondary, flex: 1 }} onClick={close}>Close</button>
          </div>
        </div>
      );
    })(),

    // ── Edit Employee ───────────────────────────────────────────────────────────
    editEmployee: modal.data && (() => {
      const [editForm, setEditForm]       = useState(modal.data);
      const [editPhotoFile, setEditPhotoFile] = useState(null);
      const [editing, setEditing]         = useState(false);
      const { updateEmployee }            = useApp();

      const handleEdit = async () => {
        if (!editForm.name || !editForm.role || !editForm.dept) {
          return showToast("Name, role & department required", "error");
        }
        setEditing(true);
        const r = await updateEmployee(modal.data.id, editForm, editPhotoFile);
        setEditing(false);
        if (r.success) { showToast("Employee updated successfully!"); close(); }
        else showToast(r.error || "Failed to update employee", "error");
      };

      const currentPhotoUrl = getPhotoUrl({ ...modal.data, collectionId: "employees" });

      return (
        <div style={{background: "var(--bg-card)"}}>
          <h2 style={styles.modalTitle}>Edit Employee</h2>
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 20 }}>
            <PhotoUpload currentPhotoUrl={currentPhotoUrl} onChange={setEditPhotoFile} size={100} label="Staff Photo" />
          </div>

          {/* ── Personal Info ── */}
          <p style={{ fontSize: 11, fontWeight: 700, color: "var(--text-subtle)", textTransform: "uppercase", letterSpacing: 0.5, margin: "0 0 10px" }}>
            Personal Information
          </p>
          <div className="form-grid-2" style={{ gap: "0 16px" }}>
            {[
              { label: "Employee ID", key: "empId", placeholder: "Auto-generated if blank", disabled: true },
              { label: "Full Name *", key: "name", placeholder: "e.g. Ama Owusu", col: 2 },
              { label: "Job Role *", key: "role", placeholder: "e.g. Loan Officer" },
              { label: "Department *", key: "dept", placeholder: "e.g. Credit" },
              { label: "Phone", key: "phone", placeholder: "e.g. 0550-123456" },
              { label: "Email", key: "email", type: "email", placeholder: "e.g. ama@sacco.org" },
              { label: "Monthly Salary (GHS)", key: "salary", type: "number", placeholder: "e.g. 3000" },
              { label: "Join Date", key: "joined", type: "date" },
            ].map((f) => (
              <div key={f.key} style={{ marginBottom: 14, gridColumn: f.col === 2 ? "1/-1" : undefined, border: "" }}>
                <label style={styles.label}>{f.label}</label>
                <input
                  type={f.type || "text"}
                  style={{ ...styles.input, background: f.disabled ? "var(--bg-secondary)" : "var(--bg-input)", color: f.disabled ? "#9ca3af" : "#374151" }}
                  placeholder={f.placeholder}
                  value={editForm[f.key] || ""}
                  onChange={(e) => setEditForm((p) => ({ ...p, [f.key]: e.target.value }))}
                  disabled={f.disabled}
                />
              </div>
            ))}
          </div>

          {/* ── System Access ── */}
          <div style={{ borderTop: "1px solid var(--border-light)", margin: "8px 0 16px" }} />
          <p style={{ fontSize: 11, fontWeight: 700, color: "var(--text-subtle)", textTransform: "uppercase", letterSpacing: 0.5, margin: "0 0 10px" }}>
            System Access
          </p>
          <div className="form-grid-2" style={{ gap: "0 16px" }}>
            <div style={{ marginBottom: 14 }}>
              <label style={styles.label}>Username</label>
              <input
                style={{ ...styles.input, background: "var(--bg-app)", color: "var(--text-subtle)" }}
                value={editForm.username || "—"}
                disabled
              />
              <p style={{ fontSize: 11, color: "var(--text-subtle)", margin: "3px 0 0" }}>Username cannot be changed here</p>
            </div>

            <div style={{ marginBottom: 14 }}>
              <label style={styles.label}>System Role</label>
              <select
                style={styles.input}
                value={editForm.systemRole || "teller"}
                onChange={(e) => setEditForm((p) => ({ ...p, systemRole: e.target.value }))}
              >
                <option value="teller">Teller — transactions only</option>
                <option value="manager">Manager — approve loans &amp; reports</option>
                <option value="auditor">Auditor — view reports only</option>
              </select>
              <p style={{ fontSize: 11, color: "var(--text-subtle)", margin: "3px 0 0" }}>Changing role takes effect on next login</p>
            </div>
          </div>

          <div style={styles.modalActions}>
            <button style={styles.btnSecondary} onClick={close}>Cancel</button>
            <button
              style={{ ...styles.btnPrimary, opacity: editing ? 0.7 : 1 }}
              onClick={handleEdit}
              disabled={editing}
            >
              {editing ? "Saving…" : "Save Changes"}
            </button>
          </div>
        </div>
      );
    })(),
  };

  // Dynamic styles for mobile vs desktop
  const overlayStyle = mobile
    ? {
        ...styles.overlay,
        alignItems: "stretch",
        padding: 0,
        backgroundColor: "rgba(0, 0, 0, 0.6)",
      }
    : styles.overlay;

  const modalStyle = mobile
    ? {
        position: "relative",
        width: "100%",
        height: "100%",
        maxHeight: "100vh",
        margin: 0,
        borderRadius: 0,
        backgroundColor: "var(--bg-card)",
        overflowY: "auto",
        padding: "20px 16px 32px",
        boxShadow: "none",
      }
    : {
        ...styles.modal,
        maxWidth: 560,
      };

  return (
    <div style={overlayStyle} onClick={close}>
      <div style={modalStyle} onClick={(e) => e.stopPropagation()}>
        <button
          style={{
            ...styles.modalClose,
            position: mobile ? "sticky" : "absolute",
            top: mobile ? 12 : 16,
            right: mobile ? 12 : 16,
            zIndex: 10,
            background: mobile ? "#f1f5f9" : "transparent",
          }}
          onClick={close}
        >
          <Icon name="x" size={18} />
        </button>
        {content[modal.type] ?? (
          <p style={{ color: "var(--text-muted)" }}>Unknown modal type: {modal.type}</p>
        )}
      </div>
    </div>
  );
}