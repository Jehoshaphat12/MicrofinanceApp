import { useState, useEffect, useRef } from "react";
import { parseImportFile, planImport } from "../utils/importMembers";
import { useApp } from "../contexts/AppContext.jsx";
import { styles } from "../utils/styles";
import { LoadingSpinner } from "../App";
import Icon from "../components/common/Icon.jsx";

const DEFAULT_SETTINGS = {
  institutionName: "", address: "", phone: "", email: "",
  loansPrintName: "", savingsPrintName: "",
  loansPrintLogo: "", savingsPrintLogo: "",
  currency: "GHS", loanInterestRate: 18, savingsInterestRate: 4,
  sharePrice: 50, maxLoanMultiplier: 3,
    processingFeeType: "flat", processingFeeValue: 0,
    openingCapital: 0,
    tellerDailyLimit: 0, tellerApprovalThreshold: 0,
};

/** Read an image file → resized (max 400px) PNG data-URL for settings storage. */
function readImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("read failed"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("decode failed"));
      img.onload = () => {
        const max = 400;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        resolve(c.toDataURL("image/png"));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

const logoKey = (field) => (field === "loansPrintName" ? "loansPrintLogo" : "savingsPrintLogo");

export default function Settings({ showToast }) {
  const { settings, updateSettings, loading, customers, importOldCustomers } = useApp();
  const [form, setForm] = useState(null);
  const [pwForm, setPwForm] = useState({ current: "", newPw: "", confirm: "" });
  const [tab, setTab] = useState("institution");
  const [saving, setSaving] = useState(false);
  const [logoModal, setLogoModal] = useState(null); // { field, preview, fileName }
  const logoFileRef = useRef(null);
  // ── Member import from an old copy of the app (file upload) ──
  const [importPlan, setImportPlan] = useState(null); // { fileName, total, invalid, skipped, toImport }
  const [importing, setImporting] = useState(false);
  const importFileRef = useRef(null);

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
        <div style={{ ...styles.card, borderLeft: "4px solid #178361" }}>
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

  const handleLogoFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const dataUrl = await readImageFile(file);
      setLogoModal(m => (m ? { ...m, preview: dataUrl, fileName: file.name } : m));
    } catch {
      showToast("Could not read that image file", "error");
    }
  };

  // Row under a print-name field ONLY: shown only when a custom name is set.
  const renderLogoRow = (key) => {
    if (key !== "loansPrintName" && key !== "savingsPrintName") return null;
    const typed = String(form[key] || "").trim();
    const base = String(form.institutionName || "").trim();
    const isCustom = typed !== "" && typed.toLowerCase() !== base.toLowerCase();
    if (!isCustom) return null;
    const logoVal = form[logoKey(key)] || "";
    const which = key === "loansPrintName" ? "Loan" : "Savings";
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 8 }}>
        {logoVal ? (
          <img src={logoVal} alt="" style={{ width: 44, height: 44, objectFit: "contain", border: "1px solid var(--border)", borderRadius: 8, background: "#fff", padding: 4 }} />
        ) : (
          <span style={{ width: 44, height: 44, display: "inline-flex", alignItems: "center", justifyContent: "center", border: "1px dashed var(--border)", borderRadius: 8, color: "var(--text-subtle)", background: "var(--bg-card)" }}>
            <Icon name="image" size={18} />
          </span>
        )}
        <button className="btn-export" onClick={() => setLogoModal({ field: key, preview: logoVal || null, fileName: "" })}>
          <Icon name="edit" size={14} /> {logoVal ? `Change ${which.toLowerCase()} logo` : `Set ${which.toLowerCase()} logo`}
        </button>
        {logoVal && (
          <button className="btn-export" onClick={() => set(logoKey(key), "")}>
            <Icon name="minus" size={14} /> Remove
          </button>
        )}
        <span style={{ fontSize: 11.5, color: "var(--text-subtle)" }}>
          {logoVal ? "Used on this name's printed documents" : "Appears on this name's printed documents"}
        </span>
      </div>
    );
  };

  const handleSave = async () => {
    setSaving(true);
    const result = await updateSettings(form.id, {
      institutionName:    form.institutionName    || "",
      loansPrintName:     form.loansPrintName     || "",
      savingsPrintName:   form.savingsPrintName   || "",
      loansPrintLogo:     form.loansPrintLogo     || "",
      savingsPrintLogo:   form.savingsPrintLogo   || "",
      address:            form.address            || "",
      phone:              form.phone              || "",
      email:              form.email              || "",
      currency:           form.currency           || "GHS",
      loanInterestRate:   Number(form.loanInterestRate   || 0),
      savingsInterestRate:Number(form.savingsInterestRate|| 0),
      sharePrice:         Number(form.sharePrice         || 0),
      maxLoanMultiplier:  Number(form.maxLoanMultiplier  || 1),
      processingFeeType:  form.processingFeeType === "percent" ? "percent" : "flat",
      processingFeeValue: Number(form.processingFeeValue || 0),
      openingCapital:     Number(form.openingCapital     || 0),
      tellerDailyLimit:   Number(form.tellerDailyLimit   || 0),
      tellerApprovalThreshold: Number(form.tellerApprovalThreshold || 0),
    });
    setSaving(false);
    if (result.success) showToast("Settings saved!");
    else showToast(result.error || "Save failed", "error");
  };

  // ── Member import handlers ──
  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // same file can be re-chosen
    if (!file) return;
    let text = "";
    try { text = await file.text(); }
    catch { showToast("Could not read that file", "error"); return; }
    const parsed = parseImportFile(file.name, text);
    if (!parsed.ok) { setImportPlan(null); showToast(parsed.error, "error"); return; }
    setImportPlan({ fileName: file.name, ...planImport(parsed.rows, customers || []) });
  };
  const handleImportConfirm = async () => {
    if (!importPlan || importPlan.toImport.length === 0 || importing) return;
    setImporting(true);
    const r = await importOldCustomers(importPlan.toImport);
    setImporting(false);
    setImportPlan(null);
    if (!r) return showToast("Import failed", "error");
    if (r.failed > 0) showToast(`Imported ${r.imported} members — ${r.failed} failed`, "error");
    else if (r.skipped > 0) showToast(`Imported ${r.imported} members — skipped ${r.skipped} existing`);
    else showToast(`Imported ${r.imported} members`);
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
    { label: "Max Loan Multiplier (× savings)",   key: "maxLoanMultiplier"   },
    { label: "Teller Daily Limit (0 = unlimited)", key: "tellerDailyLimit"   },
    { label: "Supervisor Approval Threshold (0 = off)", key: "tellerApprovalThreshold" },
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

      {logoModal && (
        <div style={styles.overlay} onClick={() => setLogoModal(null)}>
          <div style={{ ...styles.modal, maxWidth: 460, padding: 24 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 6 }}>
              <h3 style={{ ...styles.cardTitle, margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
                <Icon name="image" size={17} />
                {logoModal.field === "loansPrintName" ? "Loan" : "Savings"} print logo
              </h3>
              <button aria-label="Close" onClick={() => setLogoModal(null)} style={{ border: "none", background: "transparent", cursor: "pointer", color: "var(--text-subtle)", display: "flex", padding: 4 }}>
                <Icon name="x" size={18} />
              </button>
            </div>
            <p style={{ fontSize: 12.5, color: "var(--text-muted)", margin: "0 0 14px" }}>
              This logo is printed on documents branded
              &ldquo;{(form[logoModal.field] || "").trim() || "this name"}&rdquo;.
            </p>
            <div style={{ border: "2px dashed var(--border)", borderRadius: 12, padding: logoModal.preview ? 12 : 30, textAlign: "center", background: "var(--bg-card)" }}>
              {logoModal.preview ? (
                <img src={logoModal.preview} alt="Logo preview" style={{ maxHeight: 160, maxWidth: "100%", objectFit: "contain" }} />
              ) : (
                <div style={{ color: "var(--text-subtle)", fontSize: 13 }}>No image chosen yet</div>
              )}
            </div>
            <input ref={logoFileRef} type="file" accept="image/*" style={{ display: "none" }} onChange={handleLogoFile} />
            <div style={{ display: "flex", gap: 8, marginTop: 16, flexWrap: "wrap", justifyContent: "flex-end" }}>
              <button className="btn-export" onClick={() => logoFileRef.current?.click()}>
                <Icon name="image" size={14} /> {logoModal.preview ? "Choose different image" : "Choose image"}
              </button>
              {logoModal.preview && (
                <button className="btn-export" onClick={() => setLogoModal(m => ({ ...m, preview: null, fileName: "" }))}>
                  <Icon name="minus" size={14} /> Clear
                </button>
              )}
              <button
                style={{ ...styles.btnPrimary, opacity: logoModal.preview ? 1 : 0.5 }}
                disabled={!logoModal.preview}
                onClick={() => {
                  set(logoKey(logoModal.field), logoModal.preview || "");
                  showToast(logoModal.preview ? "Logo selected — click Save to apply" : "Logo removed — click Save to apply");
                  setLogoModal(null);
                }}
              >
                <Icon name="check" size={14} /> Use this logo
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === "institution" && (
        <div style={styles.card}>
          <h3 style={styles.cardTitle}>Institution Details</h3>
          {textFields.map(f => (
            <div key={f.key} style={{ marginBottom: 16 }}>
              <label style={styles.label}>{f.label}</label>
              <input type={f.type || "text"} style={styles.input}
                placeholder={f.key === "loansPrintName" || f.key === "savingsPrintName"
                  ? (form.institutionName || "e.g. Kovon Enterprise")
                  : undefined}
                value={form[f.key] ?? ""}
                onChange={e => set(f.key, e.target.value)} />
              {renderLogoRow(f.key)}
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

      {tab === "institution" && (
        <div style={{ ...styles.card, marginTop: 20 }} data-testid="import-members-card">
          <h3 style={styles.cardTitle}>Import members (old system)</h3>
          <p style={{ fontSize: 13, color: "var(--text-muted)", margin: "0 0 10px", lineHeight: 1.5 }}>
            Bring members over from an old copy of this app. Export the old database&rsquo;s{" "}
            <strong>customers</strong> list as JSON (open{" "}
            <code>…/api/collections/customers/records?perPage=500</code> while logged in and save the page) or CSV,
            then choose the file here. Balances arrive as opening balances on the savings side; a member is skipped
            only when <strong>phone and name both match</strong> someone already here. Photos are not copied.
          </p>
          <input
            ref={importFileRef}
            type="file"
            accept=".json,.csv,application/json,text/csv"
            style={{ display: "none" }}
            data-testid="import-file"
            onChange={handleImportFile}
          />
          <button className="btn-export" onClick={() => importFileRef.current?.click()}>
            Choose file (JSON or CSV)
          </button>
          {importPlan && (
            <div data-testid="import-preview" style={{ marginTop: 12, padding: "10px 12px", border: "1px solid var(--border)", borderRadius: 10, background: "var(--bg-secondary)" }}>
              <div style={{ fontSize: 13, marginBottom: 10 }}>
                <strong>{importPlan.fileName}</strong> — {importPlan.total} members found — import{" "}
                {importPlan.toImport.length}, skip {importPlan.skipped}
                {importPlan.invalid > 0 ? `, ${importPlan.invalid} invalid (no name)` : ""}
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  data-testid="import-confirm"
                  style={{ ...styles.btnPrimary, opacity: importing || importPlan.toImport.length === 0 ? 0.6 : 1 }}
                  disabled={importing || importPlan.toImport.length === 0}
                  onClick={handleImportConfirm}
                >
                  {importing ? "Importing…" : `Import ${importPlan.toImport.length} members`}
                </button>
                <button
                  className="btn-export"
                  data-testid="import-cancel"
                  disabled={importing}
                  onClick={() => setImportPlan(null)}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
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
          <div style={{ marginBottom: 16 }}>
            <label style={styles.label}>Processing Fee Type</label>
            <select style={styles.input}
              value={form.processingFeeType || "flat"}
              onChange={e => set("processingFeeType", e.target.value)}>
              <option value="flat">Flat amount</option>
              <option value="percent">Percentage of principal</option>
            </select>
          </div>
          <div style={{ marginBottom: 16 }}>
            <label style={styles.label}>
              {form.processingFeeType === "percent" ? "Processing Fee (% of principal)" : "Processing Fee (GHS)"}
            </label>
            <input type="number" style={styles.input} min="0" step="0.01"
              value={form.processingFeeValue ?? 0}
              onChange={e => set("processingFeeValue", e.target.value === "" ? "" : Number(e.target.value))} />
            <div style={{ fontSize: 12, color: "var(--text-subtle)", marginTop: 4 }}>
              0 = no fee. Applies to new loans — the admin can override it per loan on the application form.
            </div>
          </div>
          <div style={{ marginBottom: 16 }}>
            <label style={styles.label}>Owner's Capital (GHS)</label>
            <input type="number" style={styles.input} min="0" step="0.01"
              value={form.openingCapital ?? 0}
              onChange={e => set("openingCapital", e.target.value === "" ? "" : Number(e.target.value))} />
            <div style={{ fontSize: 12, color: "var(--text-subtle)", marginTop: 4 }}>
              Cash the owner put into the business when the books were opened. Set it once — the balance sheet starts from it.
            </div>
          </div>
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
