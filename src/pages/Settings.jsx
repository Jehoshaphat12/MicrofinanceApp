import { useState, useEffect } from "react";
import { useApp } from "../contexts/AppContext.jsx";
import { styles } from "../utils/styles";
import { LoadingSpinner } from "../App";
import Icon from "../components/common/Icon.jsx";

const DEFAULT_SETTINGS = {
  institutionName: "", address: "", phone: "", email: "",
  loansPrintName: "", savingsPrintName: "",
  currency: "GHS", loanInterestRate: 18, savingsInterestRate: 4,
  sharePrice: 50, maxLoanMultiplier: 3,
};

export default function Settings({ showToast }) {
  const { settings, updateSettings, loading } = useApp();
  const [form, setForm] = useState(null);
  const [pwForm, setPwForm] = useState({ current: "", newPw: "", confirm: "" });
  const [tab, setTab] = useState("institution");
  const [saving, setSaving] = useState(false);

  // Sync form whenever settings loads from backend
  useEffect(() => {
    if (settings) {
      setForm({ ...DEFAULT_SETTINGS, ...settings });
    }
  }, [settings]);

  if (loading) return <LoadingSpinner />;

  // Settings record not found in PocketBase yet
  if (!form) {
    return (
      <div style={{ maxWidth: 520, width: "100%" }}>
        <div style={{ ...styles.card, borderLeft: "4px solid #2d76ff" }}>
          <h3 style={{ ...styles.cardTitle, color: "#92400e" }}>⚠ No Settings Record Found</h3>
          <p style={{ color: "var(--text-muted)", fontSize: 14, margin: "0 0 16px" }}>
            Please create a <strong>settings</strong> collection record in your PocketBase admin panel, then refresh this page.
          </p>
          <p style={{ color: "var(--text-subtle)", fontSize: 13 }}>
            Go to <strong>http://localhost:8090/_/</strong> → Collections → settings → New Record
          </p>
          <button style={{ ...styles.btnPrimary, marginTop: 16 }} onClick={() => window.location.reload()}>
            <Icon name="check" size={14} /> Retry
          </button>
        </div>
      </div>
    );
  }

  const set = (key, val) => setForm(p => ({ ...p, [key]: val }));

  const handleSave = async () => {
    setSaving(true);
    const result = await updateSettings(form.id, {
      institutionName:    form.institutionName    || "",
      loansPrintName:     form.loansPrintName     || "",
      savingsPrintName:   form.savingsPrintName   || "",
      address:            form.address            || "",
      phone:              form.phone              || "",
      email:              form.email              || "",
      currency:           form.currency           || "GHS",
      loanInterestRate:   Number(form.loanInterestRate   || 0),
      savingsInterestRate:Number(form.savingsInterestRate|| 0),
      sharePrice:         Number(form.sharePrice         || 0),
      maxLoanMultiplier:  Number(form.maxLoanMultiplier  || 1),
    });
    setSaving(false);
    if (result.success) showToast("Settings saved!");
    else showToast(result.error || "Save failed", "error");
  };

  const textFields = [
    { label: "Institution Name", key: "institutionName" },
    {
      label: "Loans Printout Name",
      key: "loansPrintName",
      hint: "Shown on loan repayment receipts and loan forms. Falls back to Institution Name when blank.",
    },
    {
      label: "Savings Printout Name",
      key: "savingsPrintName",
      hint: "Shown on savings deposit/withdrawal receipts. Falls back to Institution Name when blank.",
    },
    { label: "Address",          key: "address"         },
    { label: "Phone",            key: "phone"           },
    { label: "Email",            key: "email",   type: "email" },
    { label: "Currency Symbol",  key: "currency"        },
  ];
  const numFields = [
    { label: "Loan Interest Rate (% p.a.)",       key: "loanInterestRate"    },
    { label: "Savings Interest Rate (% p.a.)",    key: "savingsInterestRate" },
    { label: "Share Price (GHS)",                 key: "sharePrice"          },
    { label: "Max Loan Multiplier (× savings)",   key: "maxLoanMultiplier"   },
  ];

  return (
    <div style={{ maxWidth: 700, width: "100%" }}>
      <div style={styles.tabs}>
        {["institution", "financial", "security"].map(t => (
          <button key={t} onClick={() => setTab(t)}
            style={{ ...styles.tab, ...(tab === t ? styles.tabActive : {}) }}>
            {t.charAt(0).toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>

      {tab === "institution" && (
        <div style={styles.card}>
          <h3 style={styles.cardTitle}>Institution Details</h3>
          {textFields.map(f => (
            <div key={f.key} style={{ marginBottom: 16 }}>
              <label style={styles.label}>{f.label}</label>
              <input type={f.type || "text"} style={styles.input}
                placeholder={f.key === "loansPrintName" || f.key === "savingsPrintName"
                  ? (form.institutionName || "e.g. Rant Services Investments")
                  : undefined}
                value={form[f.key] ?? ""}
                onChange={e => set(f.key, e.target.value)} />
              {f.hint && (
                <p style={{ fontSize: 11, color: "var(--text-subtle)", margin: "3px 0 0" }}>{f.hint}</p>
              )}
            </div>
          ))}
          <button style={{ ...styles.btnPrimary, opacity: saving ? 0.7 : 1 }} onClick={handleSave} disabled={saving}>
            <Icon name="check" size={14} /> {saving ? "Saving…" : "Save"}
          </button>
        </div>
      )}

      {tab === "financial" && (
        <div style={styles.card}>
          <h3 style={styles.cardTitle}>Financial Parameters</h3>
          {numFields.map(f => (
            <div key={f.key} style={{ marginBottom: 16 }}>
              <label style={styles.label}>{f.label}</label>
              <input type="number" style={styles.input}
                value={form[f.key] ?? ""}
                onChange={e => set(f.key, e.target.value === "" ? "" : Number(e.target.value))} />
            </div>
          ))}
          <button style={{ ...styles.btnPrimary, opacity: saving ? 0.7 : 1 }} onClick={handleSave} disabled={saving}>
            <Icon name="check" size={14} /> {saving ? "Saving…" : "Save"}
          </button>
        </div>
      )}

      {tab === "security" && (
        <div style={styles.card}>
          <h3 style={styles.cardTitle}>Change Password</h3>
          <div style={{ background: "#fef3c7", border: "1px solid #fcd34d", borderRadius: 9, padding: "10px 14px", marginBottom: 20, fontSize: 13, color: "#92400e" }}>
            Password changes are managed directly by the developer 
            {/* at <strong>http://localhost:8090/_/</strong> */}
          </div>
          {[{ label: "Current Password", key: "current" }, { label: "New Password", key: "newPw" }, { label: "Confirm New Password", key: "confirm" }].map(f => (
            <div key={f.key} style={{ marginBottom: 16 }}>
              <label style={styles.label}>{f.label}</label>
              <input type="password" style={styles.input} value={pwForm[f.key]}
                onChange={e => setPwForm(p => ({ ...p, [f.key]: e.target.value }))} />
            </div>
          ))}
          <button style={styles.btnPrimary} onClick={() => {
            if (pwForm.newPw !== pwForm.confirm) return showToast("Passwords don't match", "error");
            showToast("Use PocketBase admin to change passwords.");
            setPwForm({ current: "", newPw: "", confirm: "" });
          }}>Update Password</button>

          <h3 style={{ ...styles.cardTitle, marginTop: 32 }}>System Information</h3>
          <div style={{ background: "var(--bg-app)", borderRadius: 10, padding: 16 }}>
            {[
              ["Application",  "Microfinance Management System"],
              ["Version",      "v2.0.0 (React + PocketBase)"],
              ["Institution",  settings?.institutionName || "—"],
              ["Currency",     settings?.currency || "GHS"],
            ].map(([label, value], i) => (
              <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: i < 3 ? "1px solid #e5e7eb" : "none" }}>
                <span style={{ color: "var(--text-muted)", fontSize: 14 }}>{label}</span>
                <span style={{ fontWeight: 600, fontSize: 14 }}>{value}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
