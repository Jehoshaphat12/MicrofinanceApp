/**
 * Export utilities — Excel/CSV + all print functions
 */

import { getPhotoUrl } from "../components/common/PhotoUpload";
import { revenueReport, todayStr } from "./revenueAnalytics";

// ─── Excel / CSV ──────────────────────────────────────────────────────────────

export function exportCSV(data, filename) {
  if (!data || data.length === 0) return;
  const headers = Object.keys(data[0]);
  const rows = data.map(row =>
    headers.map(h => {
      const val = row[h] ?? "";
      const s = String(val).replace(/"/g, '""');
      return /[,\n"]/.test(s) ? `"${s}"` : s;
    }).join(",")
  );
  const csv = [headers.join(","), ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".csv") ? filename : filename + ".csv";
  a.click();
  URL.revokeObjectURL(url);
}

export async function exportExcel(sheets, filename) {
  try {
    if (!window.XLSX) {
      await new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";
        s.onload = resolve; s.onerror = reject;
        document.head.appendChild(s);
      });
    }
    const XLSX = window.XLSX;
    const wb = XLSX.utils.book_new();
    sheets.forEach(({ name, data }) => {
      const ws = XLSX.utils.json_to_sheet(data);
      const cols = Object.keys(data[0] || {}).map(k => ({ wch: Math.max(k.length, 12) }));
      ws["!cols"] = cols;
      XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
    });
    XLSX.writeFile(wb, filename.endsWith(".xlsx") ? filename : filename + ".xlsx");
  } catch (e) {
    console.warn("XLSX failed, falling back to CSV:", e);
    if (sheets[0]) exportCSV(sheets[0].data, filename);
  }
}

// ─── Shared CSS & helpers ─────────────────────────────────────────────────────

const FF = "'Segoe UI','DM Sans',Arial,sans-serif";

const POPUP_BLOCKED_MSG =
  "Pop-ups are blocked. Please allow pop-ups for this site, then try printing again.";

/**
 * Open the print window SYNCHRONOUSLY during the user's click — popup
 * policies allow windows opened inside a real click gesture. The async
 * document is written in later via openPrint(..., target).
 * Returns the window, or null when blocked (an alert explains why).
 */
export function beginPrint(w = 600, h = 860) {
  const win = window.open("", "_blank", `width=${w},height=${h}`);
  if (!win) return null; // blocked → openPrint falls back to the in-app viewer
  try {
    win.document.write(
      '<!doctype html><html><head><meta charset="utf-8"><title>Printing…</title></head>' +
      '<body style="font-family:Arial,sans-serif;padding:40px;color:#6b728b;">Preparing document…</body></html>'
    );
    win.document.close();
  } catch { /* user may have closed it already */ }
  return win;
}

function openPrint(html, w = 520, h = 800, target = null) {
  let win = target;
  if (!win || win.closed) {
    win = window.open("", "_blank", `width=${w},height=${h}`);
  }
  if (win) {
    try {
      win.document.write(html);
      win.document.close();
      return win;
    } catch {
      window.alert("The print window was closed before the document was ready. Please try printing again.");
      return null;
    }
  }
  // Popups blocked (sandboxed preview / blacklisted site):
  // show the document inside the app instead — it still prints normally.
  showInAppDocument(html);
  return null;
}

/** Full-screen in-app document viewer used when the browser blocks pop-ups. */
function showInAppDocument(html) {
  const prev = document.getElementById("pp-fallback-overlay");
  if (prev) prev.remove();

  const wrap = document.createElement("div");
  wrap.id = "pp-fallback-overlay";
  wrap.style.cssText =
    "position:fixed;inset:0;z-index:9999;background:#e2e8f0;display:flex;flex-direction:column;font-family:Arial,sans-serif;";

  const bar = document.createElement("div");
  bar.style.cssText =
    "display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 14px;background:#0f172a;color:#fff;";
  const label = document.createElement("span");
  label.style.cssText = "font-size:13px;font-weight:700;";
  label.textContent = "Document ready — use Print, or your browser's Ctrl+P";

  const btn = (text, primary) => {
    const b = document.createElement("button");
    b.id = primary ? "pp-fb-print" : "pp-fb-close";
    b.textContent = text;
    b.style.cssText =
      "border:none;border-radius:8px;padding:8px 16px;font-size:13px;font-weight:700;cursor:pointer;font-family:inherit;" +
      (primary ? "background:#178361;color:#fff;" : "background:#334155;color:#fff;");
    return b;
  };

  const printBtn = btn("Print", true);
  const closeBtn = btn("Close", false);

  const iframe = document.createElement("iframe");
  iframe.style.cssText = "flex:1;border:0;background:#fff;";
  iframe.title = "Printable document";
  iframe.srcdoc = html;

  printBtn.onclick = () => {
    try {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } catch {
      window.alert("Press Ctrl+P (⌘P on Mac) while this document is open, then choose your printer or Save as PDF.");
    }
  };
  closeBtn.onclick = () => wrap.remove();

  bar.appendChild(label);
  const actions = document.createElement("span");
  actions.style.cssText = "display:flex;gap:8px;";
  actions.appendChild(printBtn);
  actions.appendChild(closeBtn);
  bar.appendChild(actions);

  wrap.appendChild(bar);
  wrap.appendChild(iframe);
  document.body.appendChild(wrap);
}

// Two-line signature block: line above, label + "Date: ___" below
function sigBlock(label, sub = "") {
  return `
    <div>
      <div style="border-bottom:1.5px solid #374151;height:52px;"></div>
      <div style="font-size:11px;font-weight:700;color:#374151;margin-top:4px;">${label}</div>
      ${sub ? `<div style="font-size:10px;color:#9ca3af;">${sub}</div>` : ""}
      <div style="font-size:10px;color:#9ca3af;margin-top:2px;">Date: _______________</div>
    </div>`;
}

// ─── 1. DUAL-SIDED SAVINGS RECEIPT ───────────────────────────────────────────
/**
 * Prints one page with TWO identical receipt halves separated by a cut line.
 * Top half → Customer copy   |   Bottom half → Office copy
 *
 * opts = {
 *   institutionName, institutionAddress, institutionPhone,
 *   isDeposit,           // boolean
 *   member,              // { name, memberId }
 *   amount, newBalance, description, date,
 *   depositorName,       // person who physically brought the cash (may differ from member)
 *   depositorContact,    // phone of that person
 * }
 */
export function printSavingsReceipt(opts) {
  const {
    institutionName  = "Microfinance",
    logo             = "",
    win              = null,
    institutionAddress = "",
    institutionPhone = "",
    isDeposit        = true,
    member           = {},
    amount           = 0,
    newBalance       = 0,
    description      = "",
    date             = new Date().toLocaleDateString(),
    depositorName    = "",
    depositorContact = "",
  } = opts;

  const rNo  = "RCP-" + Date.now().toString().slice(-7);
  const type = isDeposit ? "DEPOSIT" : "WITHDRAWAL";
  const amtColor = isDeposit ? "#059669" : "#dc2626";
  const amtStr   = `${isDeposit ? "+" : "−"} GHS ${Number(amount).toLocaleString("en-GH",{minimumFractionDigits:2})}`;
  const balStr   = `GHS ${Number(newBalance).toLocaleString("en-GH",{minimumFractionDigits:2})}`;
  const printed  = new Date().toLocaleString();

  const dataRows = [
    ["Member Name",  member.name    || ""],
    ["Member ID",    member.memberId || ""],
    ["Transaction",  type],
    ["Amount",       amtStr],
    ["New Balance",  balStr],
    ...(description ? [["Narration", description]] : []),
    ["Date",         date],
    ["Receipt No.",  rNo],
  ].map(([l, v]) => `
    <div style="display:flex;justify-content:space-between;align-items:center;
      padding:5px 0;border-bottom:1px solid #f3f4f6;">
      <span style="font-size:12px;color:#6b7280;white-space:nowrap;">${l}</span>
      <span style="font-size:12px;font-weight:700;text-align:right;max-width:58%;
        color:${l==="Amount" ? amtColor : "#111"};">${v}</span>
    </div>`).join("");

  // "Deposited by" section — shown only for deposits where depositor differs from member
  const depositorSection = (isDeposit && depositorName) ? `
    <div style="margin:10px 0;background:#fefce8;border:1px solid #fde68a;
      border-radius:7px;padding:10px 12px;">
      <div style="font-size:10px;font-weight:700;color:#92400e;text-transform:uppercase;
        letter-spacing:0.5px;margin-bottom:5px;">Deposited By (Cash Bringer)</div>
      <div style="display:flex;justify-content:space-between;padding:3px 0;">
        <span style="font-size:12px;color:#6b7280;">Name</span>
        <span style="font-size:12px;font-weight:700;">${depositorName}</span>
      </div>
      ${depositorContact ? `
      <div style="display:flex;justify-content:space-between;padding:3px 0;">
        <span style="font-size:12px;color:#6b7280;">Contact</span>
        <span style="font-size:12px;font-weight:700;">${depositorContact}</span>
      </div>` : ""}
    </div>` : "";

  const sigSection = `
    <div style="margin-top:12px;padding-top:8px;border-top:1px dashed #e5e7eb;">
      <div style="font-size:10px;font-weight:700;color:#6b7280;text-transform:uppercase;
        letter-spacing:0.5px;margin-bottom:8px;">Signatures</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;">
        ${sigBlock(depositorName || member.name || "Depositor", isDeposit ? "Customer / Depositor" : "Customer")}
        ${sigBlock("Cashier / Officer", "Authorised by")}
      </div>
    </div>`;

  // One receipt half (called twice for customer + office copy)
  const half = (copyTag, bgColor) => `
    <div style="background:${bgColor};border-radius:10px;padding:18px 20px;
      font-family:${FF};box-sizing:border-box;">

      <div style="text-align:center;margin-bottom:8px;">
        ${logo ? `<img src="${logo}" alt="" style="height:40px;max-width:130px;object-fit:contain;margin:0 auto 6px;display:block;"/>` : ""}
        <div style="font-size:20px;font-weight:900;color:#0f172a;letter-spacing:-1px;">
          ${institutionName}
        </div>
        ${institutionAddress ? `<div style="font-size:11px;color:#9ca3af;">${institutionAddress}</div>` : ""}
        ${institutionPhone ? `<div style="font-size:11px;color:#9ca3af;">Tel: ${institutionPhone}</div>` : ""}
      </div>

      <hr style="border:none;border-top:2px solid #0f172a;margin:6px 0 10px;"/>

      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <span style="background:#0f172a;color:#fff;padding:4px 12px;border-radius:20px;
          font-size:11px;font-weight:700;">SAVINGS ${type}</span>
        <span style="background:${isDeposit?"#dcfce7":"#fee2e2"};
          color:${isDeposit?"#166534":"#991b1b"};padding:3px 10px;border-radius:20px;
          font-size:10px;font-weight:700;">${copyTag}</span>
      </div>

      ${dataRows}
      ${depositorSection}
      ${sigSection}

      <div style="text-align:center;font-size:10px;color:#9ca3af;margin-top:10px;
        padding-top:8px;border-top:1px solid #f3f4f6;">
        Printed: ${printed}
      </div>
    </div>`;

  const html = `<!DOCTYPE html><html><head><title>Receipt ${rNo}</title>
  <style>
    *{box-sizing:border-box;margin:0;padding:0;}
    body{background:#fff;padding:14px;max-width:440px;margin:0 auto;}
    .cut{display:flex;align-items:center;gap:8px;margin:10px 0;
      color:#9ca3af;font-size:11px;font-weight:700;font-family:${FF};}
    .cut::before,.cut::after{content:'';flex:1;border-top:2px dashed #d1d5db;}
    @media print{
      body{padding:6px;}
      .cut{margin:6px 0;}
      @page{margin:6mm;}
      *{-webkit-print-color-adjust:exact;print-color-adjust:exact;}
    }
  </style></head><body>
  ${half("✂ CUSTOMER COPY", "#ffffff")}
  <div class="cut">✂ &nbsp; FOLD & CUT HERE &nbsp; ✂</div>
  ${half("📁 OFFICE COPY", "#f8fafc")}
  <script>window.onload=()=>{window.print();}</script>
  </body></html>`;

  openPrint(html, 500, 960, win);
}

// ─── 2. FULL LOAN APPLICATION FORM (printable) ───────────────────────────────
/**
 * Formal A4 loan application with borrower info, guarantor(s), declarations,
 * and signature blocks for borrower, each guarantor, and company officer.
 *
 * opts = {
 *   institutionName, institutionAddress, institutionPhone,
 *   loan:       { loanId, amount, rate, term, type, purpose, security },
 *   customer:   { name, memberId, phone, nationalId, address, joined },
 *   guarantors: [{ name, email, phone, address, occupation, relationship, nationalId, photoDataUrl }],
 * }
 */
export function printLoanApplicationForm(opts) {
  const {
    institutionName    = "Microfinance",
    logo               = "",
    win                = null,
    institutionAddress = "",
    institutionPhone   = "",
    loan               = {},
    customer           = {},
    guarantors         = [],
  } = opts;

  const today   = new Date().toLocaleDateString("en-GB",{day:"2-digit",month:"long",year:"numeric"});
  const printed = new Date().toLocaleString();

  const LOAN_TYPE_MAP = {
    flat_rate_monthly: "Flat Rate – Monthly",
    flat_rate_weekly:  "Flat Rate – Weekly",
    reducing_monthly:  "Reducing Balance – Monthly",
    reducing_weekly:   "Reducing Balance – Weekly",
  };

  // ── sub-renderers ──────────────────────────────────────────────────────────

  // Single labelled field with underline value
  const fld = (label, value = "") => `
    <div style="margin-bottom:12px;">
      <div style="font-size:10px;font-weight:700;color:#6b7280;text-transform:uppercase;
        letter-spacing:0.5px;margin-bottom:2px;">${label}</div>
      <div style="border-bottom:1.5px solid #374151;min-height:22px;padding:2px 4px;
        font-size:13px;font-weight:${value ? 600 : 400};color:${value ? "#111" : "#d1d5db"};">
        ${value || "&nbsp;"}
      </div>
    </div>`;

  // Two-column grid wrapper
  const grid2 = (...items) =>
    `<div style="display:grid;grid-template-columns:1fr 1fr;gap:0 22px;">${items.join("")}</div>`;

  // Dark header bar for a section
  const secHead = (n, title) => `
    <div style="background:#0f172a;color:#fff;padding:7px 14px;border-radius:7px;
      font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:1px;
      margin:22px 0 14px;">${n}. ${title}</div>`;

  // Row of signature blocks
  const sigRow = (...sigs) => `
    <div style="display:grid;grid-template-columns:${sigs.map(()=>"1fr").join(" ")};
      gap:20px;margin-top:10px;">
      ${sigs.map(s => sigBlock(s.label, s.sub || "")).join("")}
    </div>`;

  // ── guarantor sections ────────────────────────────────────────────────────
  const guarantorHTML = guarantors.length === 0
    ? `<p style="color:#9ca3af;font-style:italic;font-size:13px;">No guarantors recorded.</p>`
    : guarantors.map((g, i) => `
      <div style="${i > 0
          ? "margin-top:26px;padding-top:22px;border-top:2px dashed #e5e7eb;"
          : ""}">

        ${guarantors.length > 1
          ? `<div style="font-size:12px;font-weight:800;color:#178361;margin-bottom:10px;">
               GUARANTOR ${i + 1}</div>`
          : ""}

        <div style="display:grid;grid-template-columns:1fr 84px;gap:20px;align-items:start;">

          <div>
            ${grid2(
              fld("Full Name", g.name),
              fld("National ID / Ghana Card No.", g.nationalId),
              fld("Phone Number", g.phone),
              fld("Email Address", g.email),
              fld("Occupation / Employer", g.occupation),
              fld("Relationship to Borrower", g.relationship)
            )}
            ${fld("Residential Address", g.address)}
          </div>

          <div>
            <div style="font-size:10px;font-weight:700;color:#6b7280;text-transform:uppercase;
              letter-spacing:0.5px;margin-bottom:5px;">Passport Photo</div>
            <div style="width:84px;height:96px;border:1.5px solid #9ca3af;border-radius:7px;
              overflow:hidden;background:#f8fafc;display:flex;align-items:center;
              justify-content:center;color:#d1d5db;font-size:10px;text-align:center;
              line-height:1.5;">
              ${g.photo
                ? `<img src="${getPhotoUrl({ ...g, collectionId: "guarantors" })}"
                     style="width:100%;height:100%;object-fit:cover;display:block;"/>`
                : "Attach\nPhoto\nHere"}
            </div>
          </div>
        </div>

        <div style="margin-top:12px;background:#fafafa;border:1px solid #e5e7eb;
          border-radius:7px;padding:12px 14px;">
          <div style="font-size:11px;font-weight:700;color:#374151;margin-bottom:6px;">
            GUARANTOR DECLARATION
          </div>
          <p style="font-size:11px;color:#374151;line-height:1.75;margin:0;">
            I, <strong>${g.name || "___________________________"}</strong>, hereby agree to act
            as guarantor for the above-named borrower in respect of the loan described herein.
            I understand that should the borrower default, I shall be liable to settle the
            outstanding balance with <strong>${institutionName}</strong>.
          </p>
          ${sigRow({ label: (g.name || "Guarantor") + " — Signature", sub: "Guarantor" })}
        </div>
      </div>`
    ).join("");

  // ── full form HTML ─────────────────────────────────────────────────────────
  const html = `<!DOCTYPE html><html><head>
  <title>Loan Application – ${loan.loanId || "NEW"}</title>
  <style>
    *{box-sizing:border-box;margin:0;padding:0;}
    body{font-family:${FF};font-size:13px;color:#111;background:#fff;
      padding:28px;max-width:760px;margin:0 auto;}
    @page{margin:14mm;}
    @media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact;}}
  </style></head><body>

  <!-- LETTERHEAD -->
  <div style="display:flex;justify-content:space-between;align-items:flex-start;
    padding-bottom:14px;border-bottom:3px solid #0f172a;margin-bottom:6px;">
    <div>
      <div style="font-size:28px;font-weight:900;color:#0f172a;letter-spacing:-1.5px;">
        <span><img src="${logo || "/kovon-susu-mark.png"}" style=" width: 35px; height: auto; margin-right:10px"/></span>${institutionName}
      </div>
      <div style="font-size:14px;color:#374151;font-weight:700;margin-top:2px;">
        Microfinance Management System
      </div>
      ${institutionAddress
        ? `<div style="font-size:12px;color:#9ca3af;">${institutionAddress}</div>`
        : ""}
      ${institutionPhone
        ? `<div style="font-size:12px;color:#9ca3af;">Tel: ${institutionPhone}</div>`
        : ""}
    </div>
    <div style="text-align:right;">
      <div style="background:#0f172a;color:#fff;padding:7px 18px;border-radius:8px;
        font-size:13px;font-weight:700;display:inline-block;margin-bottom:7px;">
        LOAN APPLICATION FORM
      </div>
      ${loan.loanId
        ? `<div style="font-size:12px;color:#6b7280;margin-top:4px;">
             Ref: <strong style="color:#111;">${loan.loanId}</strong></div>`
        : ""}
      <div style="font-size:12px;color:#6b7280;margin-top:3px;">
        Date: <strong style="color:#111;">${today}</strong>
      </div>
    </div>
  </div>

  <!-- 1. BORROWER -->
  ${secHead(1, "Borrower / Member Information")}
  ${grid2(
    fld("Full Name", customer.name),
    fld("Member ID", customer.memberId),
    fld("Phone Number", customer.phone),
    fld("National ID / Ghana Card No.", customer.nationalId)
  )}
  ${fld("Residential Address", customer.address)}
  ${fld("Date Joined / Member Since", customer.joined)}

  <!-- 2. LOAN DETAILS -->
  ${secHead(2, "Loan Details")}
  ${grid2(
    fld("Principal Amount", loan.amount ? `GHS ${Number(loan.amount).toLocaleString()}` : ""),
    fld("Loan Product Type", LOAN_TYPE_MAP[loan.type] || loan.type || "Standard"),
    fld("Interest Rate", loan.rate ? `${loan.rate}% per annum` : ""),
    fld("Repayment Term", loan.term
        ? `${loan.term} ${(loan.type||"").includes("weekly") ? "weeks" : "months"}`
        : "")
  )}
  ${fld("Purpose of Loan", loan.purpose)}
  ${fld("Security / Collateral Offered", loan.security)}

  <!-- 3. GUARANTORS -->
  ${secHead(3, "Guarantor(s) Details")}
  ${guarantorHTML}

  <!-- 4. BORROWER DECLARATION -->
  ${secHead(4, "Borrower Declaration & Signature")}
  <div style="background:#fafafa;border:1px solid #e5e7eb;border-radius:7px;
    padding:14px 16px;margin-bottom:14px;">
    <p style="font-size:12px;color:#374151;line-height:1.8;margin:0;">
      I, <strong>${customer.name || "___________________________"}</strong>, hereby apply
      for the above-mentioned loan from <strong>${institutionName}</strong> and confirm
      that all information provided is true and correct to the best of my knowledge.
      I agree to repay the loan strictly according to the repayment schedule and understand
      that any default may attract penalty charges and legal action.
    </p>
  </div>
  ${sigRow(
    { label: (customer.name || "Borrower") + " — Signature", sub: "Borrower" },
    { label: "Witness Signature", sub: "Witnessed by" }
  )}

  <!-- 5. OFFICE USE ONLY -->
  ${secHead(5, "For Office Use Only")}
  ${grid2(
    fld("Loan Officer Name", ""),
    fld("Officer ID / Code", ""),
    fld("Date of Approval", ""),
    fld("Disbursement Date", "")
  )}
  <div style="display:grid;grid-template-columns:1fr 1fr 90px;gap:22px;margin-top:12px;">
    ${sigBlock("Loan Officer", "Processed by")}
    ${sigBlock("Branch Manager / Authorising Officer", "Authorised by")}
    <div>
      <div style="font-size:10px;font-weight:700;color:#6b7280;text-transform:uppercase;
        letter-spacing:0.5px;margin-bottom:5px;">Official Stamp</div>
      <div style="border:1.5px dashed #9ca3af;border-radius:7px;height:74px;
        background:#fafafa;"></div>
    </div>
  </div>

  <div style="margin-top:22px;text-align:center;font-size:11px;color:#9ca3af;
    border-top:1px dashed #e5e7eb;padding-top:10px;">
    This document is a formal loan application between the borrower, guarantor(s), and
    ${institutionName}. &nbsp;|&nbsp; Printed: ${printed}
  </div>

  <script>window.onload=()=>{window.print();}</script>
  </body></html>`;

  openPrint(html, 820, 1100, win);
}

// ─── 3. Standard single receipt (loan repayment, withdrawals) ─────────────────
export function printReceipt(receipt) {
  const { title, fields = [], footer, institutionName = "Microfinance", logo = "", win = null } = receipt;

  const rows = fields.map(f => `
    <tr>
      <td style="padding:6px 12px;color:#6b7280;font-size:13px;">${f.label}</td>
      <td style="padding:6px 12px;font-weight:600;font-size:13px;text-align:right;">${f.value}</td>
    </tr>`).join("");

  const html = `<!DOCTYPE html><html><head><title>Receipt</title>
  <style>
    *{box-sizing:border-box;margin:0;padding:0;}
    body{font-family:${FF};background:#fff;padding:24px;max-width:420px;margin:0 auto;}
    .card{border:1px solid #e5e7eb;border-radius:12px;padding:28px;}
    .logo{text-align:center;font-size:22px;font-weight:900;color:#0f172a;margin-bottom:2px;}
    .logo span{color:#178361;}
    .inst{text-align:center;color:#6b7280;font-size:13px;margin-bottom:14px;}
    .doctitle{background:#0f172a;color:#fff;text-align:center;padding:9px;
      border-radius:8px;font-weight:700;font-size:14px;margin-bottom:14px;}
    table{width:100%;border-collapse:collapse;}
    tr{border-bottom:1px solid #f3f4f6;}
    .sigs{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:18px;}
    .sl{border-bottom:1.5px solid #374151;height:42px;}
    .slb{font-size:11px;color:#9ca3af;margin-top:4px;}
    .foot{text-align:center;margin-top:16px;color:#9ca3af;font-size:12px;
      border-top:1px solid #f3f4f6;padding-top:12px;}
    @media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact;}}
  </style></head><body>
  <div class="card">
    <div class="logo"><span><img src="${logo || "/kovon-susu-mark.png"}" style=" width: 35px; height: auto; margin-right:10px"/></span>${institutionName}</div>
    <div class="inst">Microfinance Management System</div>
    <div class="doctitle">${title}</div>
    <table>${rows}</table>
    <div class="sigs">
      <div><div class="sl"></div><div class="slb">Customer Signature</div></div>
      <div><div class="sl"></div><div class="slb">Officer Signature</div></div>
    </div>
    <div class="foot">
      ${footer || "Thank you for your business."}<br/>
      Printed: ${new Date().toLocaleString()}
    </div>
  </div>
  <script>window.onload=()=>{window.print();}</script>
  </body></html>`;

  openPrint(html, 480, 720, win);
}

// ═══════════════════════════════════════════════════════════════════════════
// ─── PRINT-MENU DOCUMENTS (loans · savings · company report sheets) ────────
// ═══════════════════════════════════════════════════════════════════════════

// Built by concatenation so the literal "</script>" never appears in source.
const CLOSE_SCRIPT = "</scr" + "ipt>";

const pmMoney = (n) =>
  "GHS " + (Number(n) || 0).toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const pmEsc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** Shared A4 shell for all print-menu documents. */
function docShell({ title, subtitle = "", institutionName, institutionAddress, institutionPhone, body, footerNote = "", logo = "" }) {
  const printed = new Date().toLocaleString();
  const subLine = [institutionAddress, institutionPhone ? "Tel: " + institutionPhone : ""]
    .filter(Boolean)
    .map(pmEsc)
    .join(" · ");
  return `<!doctype html><html><head><meta charset="utf-8"><title>${pmEsc(title)}</title>
<style>
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111; margin: 0; padding: 26px; font-size: 12.5px; }
  .hd { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2.5px solid #0f172a; padding-bottom: 10px; margin-bottom: 14px; }
  .brand { display: flex; gap: 10px; align-items: center; }
  .brand img { width: 46px; height: 46px; object-fit: contain; }
  .bname { font-size: 17px; font-weight: 900; letter-spacing: -0.4px; }
  .bsub { font-size: 10.5px; color: #6b7280; margin-top: 2px; }
  .doc-t { text-align: right; }
  .doc-t h1 { font-size: 15px; margin: 0 0 3px; text-transform: uppercase; letter-spacing: 1px; }
  .doc-t .meta { font-size: 10.5px; color: #6b7280; }
  table { width: 100%; border-collapse: collapse; margin: 10px 0 14px; }
  th { background: #f1f5f9; font-size: 10px; text-transform: uppercase; letter-spacing: 0.5px; color: #475569; padding: 7px 8px; border: 1px solid #e2e8f0; text-align: left; }
  td { padding: 6px 8px; border: 1px solid #e2e8f0; font-size: 12px; }
  td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
  tr.tot td { font-weight: 900; background: #f8fafc; }
  .kpis { display: flex; gap: 10px; flex-wrap: wrap; margin: 12px 0; }
  .kpi { flex: 1; min-width: 130px; border: 1px solid #e2e8f0; border-radius: 8px; padding: 9px 11px; }
  .kpi .l { font-size: 9.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; color: #64748b; }
  .kpi .v { font-size: 16px; font-weight: 900; margin-top: 3px; font-variant-numeric: tabular-nums; }
  .kv { display: grid; grid-template-columns: 1fr 1fr; gap: 0 24px; margin-bottom: 8px; }
  .kv .row { display: flex; justify-content: space-between; gap: 10px; padding: 5px 2px; border-bottom: 1px solid #f1f5f9; font-size: 12px; }
  .kv .row span { color: #6b7280; }
  .kv .row b { font-weight: 700; text-align: right; }
  .sec { background: #0f172a; color: #fff; padding: 6px 12px; border-radius: 6px; font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; margin: 18px 0 10px; }
  .gsec { border: 1.5px solid #0f172a; border-radius: 8px; padding: 12px 14px; margin-bottom: 14px; page-break-inside: avoid; }
  .ghead { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
  .ghead .gt { font-size: 12px; font-weight: 900; text-transform: uppercase; letter-spacing: 1px; }
  .ghead img { width: 58px; height: 58px; object-fit: cover; border-radius: 6px; border: 1px solid #e2e8f0; }
  .decl { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 9px 11px; font-size: 11.5px; color: #334155; margin-top: 10px; line-height: 1.55; }
  .sigs { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-top: 26px; }
  .sigs3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 22px; margin-top: 26px; }
  .muted { color: #9ca3af; font-style: italic; }
  .foot { margin-top: 20px; padding-top: 8px; border-top: 1px solid #cbd5e1; font-size: 10px; color: #94a3b8; display: flex; justify-content: space-between; gap: 12px; }
  @media print { body { padding: 0; } }
</style></head><body>
<div class="hd">
  <div class="brand">
    <img src="${logo || "/kovon-susu-mark.png"}" alt="" onerror="this.style.display='none'"/>
    <div>
      <div class="bname">${pmEsc(institutionName || "Microfinance")}</div>
      <div class="bsub">${subLine}</div>
    </div>
  </div>
  <div class="doc-t">
    <h1>${pmEsc(title)}</h1>
    ${subtitle ? `<div class="meta">${pmEsc(subtitle)}</div>` : ""}
    <div class="meta">Printed: ${printed}</div>
  </div>
</div>
${body}
<div class="foot"><span>${pmEsc(footerNote)}</span><span>${pmEsc(title)} · ${pmEsc(institutionName || "")}</span></div>
<script>window.onload=()=>{window.print();}${CLOSE_SCRIPT}
</body></html>`;
}

const kvRow = (l, v) => `<div class="row"><span>${pmEsc(l)}</span><b>${v === "" || v == null ? "—" : pmEsc(v)}</b></div>`;

const statusPill = (s) => String(s || "—").toUpperCase();

// ─── 1. PAYMENT SCHEDULE ─────────────────────────────────────────────────────
export function printLoanSchedule({ loan = {}, schedule = [], settings = {}, win = null }) {
  const rows = [...(schedule || [])].sort((a, b) => Number(a.period) - Number(b.period));
  let tP = 0, tI = 0, tA = 0;
  const bodyRows = rows.map((r) => {
    tP += Number(r.principal) || 0;
    tI += Number(r.interest) || 0;
    tA += Number(r.installment) || 0;
    const due = r.dueDate ? String(r.dueDate).slice(0, 10) : "—";
    const paid = r.status === "paid";
    return `<tr>
      <td class="num">${pmEsc(r.period)}</td>
      <td>${pmEsc(due)}</td>
      <td class="num">${pmMoney(r.principal)}</td>
      <td class="num">${pmMoney(r.interest)}</td>
      <td class="num"><b>${pmMoney(r.installment)}</b></td>
      <td class="num">${pmMoney(r.balance)}</td>
      <td>${paid ? "PAID" : "PENDING"}</td>
    </tr>`;
  }).join("");

  const inst = rows.length && rows[0].installment ? pmMoney(rows[0].installment) : "—";
  const body = `
    <div class="kv">
      ${kvRow("Member", loan.customer)}
      ${kvRow("Loan ID", loan.loanId)}
      ${kvRow("Loan type", loan.type)}
      ${kvRow("Principal", pmMoney(loan.amount))}
      ${kvRow("Interest rate", `${loan.rate || 0}%`)}
      ${kvRow("Term", `${loan.term || rows.length} periods`)}
      ${kvRow("Instalment (equal)", inst)}
      ${kvRow("Disbursed", loan.disbursed ? String(loan.disbursed).slice(0, 10) : "Pending")}
      ${kvRow("Total repayable", pmMoney((Number(loan.amount) || 0) + tI))}
      ${kvRow("Balance owed", pmMoney(loan.balance))}
    </div>
    <div class="sec">Repayment schedule · ${rows.length} period${rows.length === 1 ? "" : "s"}</div>
    ${rows.length === 0 ? `<p class="muted">No schedule rows found for this loan.</p>` : `
    <table>
      <thead><tr>
        <th class="num">#</th><th>Due date</th><th class="num">Principal</th>
        <th class="num">Interest</th><th class="num">Instalment</th><th class="num">Balance</th><th>Status</th>
      </tr></thead>
      <tbody>
        ${bodyRows}
        <tr class="tot">
          <td colspan="2">TOTAL</td>
          <td class="num">${pmMoney(tP)}</td>
          <td class="num">${pmMoney(tI)}</td>
          <td class="num">${pmMoney(tA)}</td>
          <td class="num">—</td>
          <td></td>
        </tr>
      </tbody>
    </table>`}
    <div class="sigs3">
      ${sigBlock("Prepared by", "Officer")}
      ${sigBlock("Checked by", "Officer")}
      ${sigBlock("Member signature", loan.customer || "")}
    </div>`;

  openPrint(docShell({
    title: "Payment Schedule",
    logo: settings.loansPrintLogo || "",
    subtitle: `${loan.loanId || ""} · ${loan.customer || ""}`,
    institutionName: settings.institutionName,
    institutionAddress: settings.address,
    institutionPhone: settings.phone,
    body,
    footerNote: "System-generated schedule — valid without signature where marked.",
  }), 560, 800, win);
}

// ─── 2. PAYMENT HISTORY ──────────────────────────────────────────────────────
export function printLoanPaymentHistory({ loan = {}, payments = [], settings = {}, win = null }) {
  const rows = [...(payments || [])].sort(
    (a, b) => String(b.date || "").localeCompare(String(a.date || "")) || String(b.receiptNo || "").localeCompare(String(a.receiptNo || ""))
  );
  let tA = 0, tP = 0, tI = 0;
  const bodyRows = rows.map((p) => {
    tA += Number(p.amount) || 0;
    tP += Number(p.principalPart) || 0;
    tI += Number(p.interestPart) || 0;
    return `<tr>
      <td>${pmEsc(p.date || "—")}</td>
      <td>${pmEsc(p.receiptNo || "—")}</td>
      <td class="num">${pmEsc(p.period ?? "—")}</td>
      <td class="num"><b>${pmMoney(p.amount)}</b></td>
      <td class="num">${pmMoney(p.principalPart)}</td>
      <td class="num">${pmMoney(p.interestPart)}</td>
      <td class="num">${pmMoney(p.balanceAfter)}</td>
      <td>${pmEsc(p.tellerName || "—")}</td>
    </tr>`;
  }).join("");

  const body = `
    <div class="kv">
      ${kvRow("Member", loan.customer)}
      ${kvRow("Loan ID", loan.loanId)}
      ${kvRow("Principal", pmMoney(loan.amount))}
      ${kvRow("Balance owed", pmMoney(loan.balance))}
      ${kvRow("Payments received", String(rows.length))}
      ${kvRow("Total paid", pmMoney(tA))}
    </div>
    <div class="sec">Payments ledger</div>
    ${rows.length === 0 ? `<p class="muted">No payments recorded for this loan yet.</p>` : `
    <table>
      <thead><tr>
        <th>Date</th><th>Receipt</th><th class="num">Period</th><th class="num">Amount</th>
        <th class="num">Principal</th><th class="num">Interest</th><th class="num">Balance after</th><th>Teller</th>
      </tr></thead>
      <tbody>
        ${bodyRows}
        <tr class="tot">
          <td colspan="3">TOTAL · ${rows.length} payment${rows.length === 1 ? "" : "s"}</td>
          <td class="num">${pmMoney(tA)}</td>
          <td class="num">${pmMoney(tP)}</td>
          <td class="num">${pmMoney(tI)}</td>
          <td colspan="2"></td>
        </tr>
      </tbody>
    </table>`}
    <div class="sigs3">
      ${sigBlock("Prepared by", "Officer")}
      ${sigBlock("Certified by", "Branch manager")}
      ${sigBlock("Member signature", loan.customer || "")}
    </div>`;

  openPrint(docShell({
    title: "Payment History",
    logo: settings.loansPrintLogo || "",
    subtitle: `${loan.loanId || ""} · ${loan.customer || ""}`,
    institutionName: settings.institutionName,
    institutionAddress: settings.address,
    institutionPhone: settings.phone,
    body,
    footerNote: "Official payments ledger — figures in GHS.",
  }), 560, 800, win);
}

// ─── 3. GUARANTOR FORM ───────────────────────────────────────────────────────
export function printGuarantorForm({ loan = {}, customer = {}, guarantors = [], settings = {}, win = null }) {
  const gSections = guarantors.length === 0
    ? `<p class="muted">No guarantors recorded for this loan. Complete the sections below by hand.</p>` +
      [1, 2].map((n) => `
      <div class="gsec">
        <div class="ghead"><div class="gt">Guarantor ${n}</div></div>
        <div class="kv">
          ${kvRow("Full name", "")}
          ${kvRow("National ID / Ghana Card", "")}
          ${kvRow("Phone", "")}
          ${kvRow("Occupation", "")}
          ${kvRow("Address", "")}
          ${kvRow("Relationship to member", "")}
        </div>
        <div class="decl">I agree to act as a guarantor for the borrower named above in respect of the loan described herein, and I accept joint responsibility for repayment should the borrower default.</div>
        <div class="sigs">${sigBlock("Guarantor signature", "")}${sigBlock("Officer witness", "")}</div>
      </div>`).join("")
    : guarantors.map((g, i) => {
        let photo = "";
        try { photo = getPhotoUrl({ ...g, collectionId: "guarantors" }) || ""; } catch { photo = ""; }
        return `
      <div class="gsec">
        <div class="ghead">
          <div class="gt">Guarantor ${i + 1}${guarantors.length > 1 ? ` of ${guarantors.length}` : ""}</div>
          ${photo ? `<img src="${photo}" alt="" onerror="this.style.display='none'"/>` : ""}
        </div>
        <div class="kv">
          ${kvRow("Full name", g.name)}
          ${kvRow("National ID / Ghana Card", g.nationalId || g.nationalID || g.idNumber)}
          ${kvRow("Phone", g.phone)}
          ${kvRow("Occupation", g.occupation)}
          ${kvRow("Address", g.address)}
          ${kvRow("Email", g.email)}
          ${kvRow("Relationship to member", g.relationship)}
        </div>
        <div class="decl">I, the undersigned, agree to act as guarantor for ${loan.customer || "the borrower"} (Loan ${loan.loanId || "—"}) in respect of the loan described in the application, and I accept joint responsibility for repayment should the borrower default.</div>
        <div class="sigs">${sigBlock(`${g.name || "Guarantor"} — signature`, "Guarantor")}${sigBlock("Officer witness", "Officer")}</div>
      </div>`;
      }).join("");

  const body = `
    <div class="sec">1. Borrower</div>
    <div class="kv">
      ${kvRow("Full name", customer.name || loan.customer)}
      ${kvRow("Member ID", customer.memberId)}
      ${kvRow("Phone", customer.phone)}
      ${kvRow("Address", customer.address)}
      ${kvRow("ID / Ghana Card", customer.idNumber || customer.nationalId)}
      ${kvRow("Occupation / Business", customer.occupation || customer.business || customer.employment)}
    </div>
    <div class="sec">2. Loan under guarantee</div>
    <div class="kv">
      ${kvRow("Loan ID", loan.loanId)}
      ${kvRow("Principal", pmMoney(loan.amount))}
      ${kvRow("Total repayable", pmMoney((Number(loan.amount) || 0) + (Number(loan.totalRepayable) > Number(loan.amount) ? Number(loan.totalRepayable) - Number(loan.amount) : 0)))}
      ${kvRow("Balance owed", pmMoney(loan.balance))}
      ${kvRow("Interest rate", `${loan.rate || 0}%`)}
      ${kvRow("Term", `${loan.term || "—"} periods`)}
      ${kvRow("Purpose", loan.purpose)}
      ${kvRow("Disbursed", loan.disbursed ? String(loan.disbursed).slice(0, 10) : "Pending")}
    </div>
    <div class="sec">3. Guarantor(s)</div>
    ${gSections}
    <div class="sigs3">
      ${sigBlock("Member signature", loan.customer || "")}
      ${sigBlock("Officer signature", "Officer")}
      ${sigBlock("Authorised signatory", "Company")}
    </div>`;

  openPrint(docShell({
    title: "Guarantor Form",
    logo: settings.loansPrintLogo || "",
    subtitle: `${loan.loanId || ""} · ${loan.customer || ""}`,
    institutionName: settings.institutionName,
    institutionAddress: settings.address,
    institutionPhone: settings.phone,
    body,
    footerNote: "Guarantor declarations form part of the loan application records.",
  }), 560, 820, win);
}

// ─── 4. MEMBER SAVINGS STATEMENT ─────────────────────────────────────────────
export function printMemberSavingsStatement({ customer = {}, transactions = [], periodLabel = "All time", settings = {} }) {
  // Rows arrive pre-balanced over the member's FULL history (the caller
  // balances first, then filters) — render the given balanceAfter as-is;
  // recomputing here would restart the running balance at 0 for every period.
  const rows = [...(transactions || [])].sort(
    (a, b) => String(b.date || "").localeCompare(String(a.date || ""))
  );
  let dep = 0, wdr = 0;
  const bodyRows = rows.map((t) => {
    const isDep = t.type === "deposit" || t.type === "opening";
    if (isDep) dep += Number(t.amount) || 0; else wdr += Number(t.amount) || 0;
    const kindLabel = t.type === "opening" ? "Opening" : isDep ? "Deposit" : "Withdrawal";
    return `<tr>
      <td>${pmEsc(t.date || "—")}</td>
      <td>${kindLabel}${t.isAdminCut || String(t.description || "").includes("[ADMIN CUT]") ? " (admin)" : ""}</td>
      <td class="num" style="color:${isDep ? "#059669" : "#dc2626"};font-weight:700;">${isDep ? "+" : "−"} ${pmMoney(t.amount)}</td>
      <td class="num">${t.balanceAfter != null ? pmMoney(t.balanceAfter) : "—"}</td>
      <td>${pmEsc(t.description || "—")}</td>
    </tr>`;
  }).join("");

  const body = `
    <div class="kv">
      ${kvRow("Member", customer.name)}
      ${kvRow("Member ID", customer.memberId)}
      ${kvRow("Phone", customer.phone)}
      ${kvRow("Current savings balance", pmMoney(customer.savings))}
      ${kvRow("Statement period", periodLabel)}
      ${kvRow("Entries", String(rows.length))}
    </div>
    <div class="kpis">
      <div class="kpi"><div class="l">Deposits</div><div class="v" style="color:#059669;">${pmMoney(dep)}</div></div>
      <div class="kpi"><div class="l">Withdrawals</div><div class="v" style="color:#dc2626;">${pmMoney(wdr)}</div></div>
      <div class="kpi"><div class="l">Net change</div><div class="v">${pmMoney(dep - wdr)}</div></div>
      <div class="kpi"><div class="l">Transactions</div><div class="v">${rows.length}</div></div>
    </div>
    <div class="sec">Transaction history · ${periodLabel}</div>
    ${rows.length === 0 ? `<p class="muted">No transactions in this period.</p>` : `
    <table>
      <thead><tr><th>Date</th><th>Type</th><th class="num">Amount</th><th class="num">Balance after</th><th>Description</th></tr></thead>
      <tbody>${bodyRows}</tbody>
    </table>`}
    <div class="sigs3">
      ${sigBlock("Prepared by", "Officer")}
      ${sigBlock("Certified by", "Branch manager")}
      ${sigBlock("Member signature", customer.name || "")}
    </div>`;

  openPrint(docShell({
    title: "Savings Statement",
    logo: settings.savingsPrintLogo || "",
    subtitle: `${customer.memberId || ""} · ${periodLabel}`,
    institutionName: settings.institutionName,
    institutionAddress: settings.address,
    institutionPhone: settings.phone,
    body,
    footerNote: "Statement of savings transactions — figures in GHS.",
  }), 560, 800);
}

// ─── 5. COMPANY SAVINGS LEDGER ───────────────────────────────────────────────
export function printSavingsLedger({ transactions = [], periodLabel = "All time", settings = {} }) {
  const rows = [...(transactions || [])].sort(
    (a, b) => String(b.date || "").localeCompare(String(a.date || "")) || String(b.id || "").localeCompare(String(a.id || ""))
  );
  let dep = 0, wdr = 0;
  const bodyRows = rows.map((t) => {
    const isDep = t.type === "deposit" || t.type === "opening";
    if (isDep) dep += Number(t.amount) || 0; else wdr += Number(t.amount) || 0;
    const kindLabel = t.type === "opening" ? "Opening" : isDep ? "Deposit" : "Withdrawal";
    return `<tr>
      <td>${pmEsc(t.date || "—")}</td>
      <td>${pmEsc(t.memberId || "—")}</td>
      <td>${pmEsc(t.customerName || "—")}</td>
      <td>${kindLabel}${t.isAdminCut || String(t.description || "").includes("[ADMIN CUT]") ? " (admin)" : ""}</td>
      <td class="num" style="color:${isDep ? "#059669" : "#dc2626"};font-weight:700;">${isDep ? "+" : "−"} ${pmMoney(t.amount)}</td>
      <td>${pmEsc(t.description || "—")}</td>
      <td class="num">${pmMoney(t.balanceAfter)}</td>
    </tr>`;
  }).join("");

  const body = `
    <div class="kpis">
      <div class="kpi"><div class="l">Period</div><div class="v" style="font-size:13px;">${pmEsc(periodLabel)}</div></div>
      <div class="kpi"><div class="l">Deposits</div><div class="v" style="color:#059669;">${pmMoney(dep)}</div></div>
      <div class="kpi"><div class="l">Withdrawals</div><div class="v" style="color:#dc2626;">${pmMoney(wdr)}</div></div>
      <div class="kpi"><div class="l">Net change</div><div class="v">${pmMoney(dep - wdr)}</div></div>
      <div class="kpi"><div class="l">Entries</div><div class="v">${rows.length}</div></div>
    </div>
    <div class="sec">Savings transaction ledger · ${periodLabel}</div>
    ${rows.length === 0 ? `<p class="muted">No savings transactions in this period.</p>` : `
    <table>
      <thead><tr><th>Date</th><th>Member ID</th><th>Member</th><th>Type</th><th class="num">Amount</th><th>Description</th><th class="num">Balance after</th></tr></thead>
      <tbody>${bodyRows}</tbody>
    </table>`}
    <div class="sigs3">
      ${sigBlock("Prepared by", "Officer")}
      ${sigBlock("Certified by", "Branch manager")}
      ${sigBlock("Authorised signatory", "Company")}
    </div>`;

  openPrint(docShell({
    title: "Savings Transaction History",
    logo: settings.savingsPrintLogo || "",
    subtitle: periodLabel,
    institutionName: settings.institutionName,
    institutionAddress: settings.address,
    institutionPhone: settings.phone,
    body,
    footerNote: "Company savings ledger — figures in GHS.",
  }), 580, 840);
}

// ─── 6. COMPANY LOANS REPORT ─────────────────────────────────────────────────
export function printLoansReport({ loans = [], customers = [], periodLabel = "All time", periodMonth = "", periodRange = null, settings = {}, title = "Loans Report" }) {
  const custById = new Map((customers || []).map((c) => [c.id, c]));
  // Period = loans DISBURSED inside the window (pending loans have no
  // disbursement date and are excluded when a period is active).
  const dayOf = (l) => String(l?.disbursed || "").slice(0, 10);
  const rows = [...(loans || [])]
    .filter((l) => {
      const d = dayOf(l);
      if (periodRange) {
        return d && (!periodRange.from || d >= periodRange.from) && (!periodRange.to || d <= periodRange.to);
      }
      if (periodMonth) return d.slice(0, 7) === periodMonth;
      return true;
    })
    .sort((a, b) => String(a.loanId || "").localeCompare(String(b.loanId || "")));
  const byStatus = { active: { n: 0, principal: 0, outstanding: 0 }, pending: { n: 0, principal: 0, outstanding: 0 }, closed: { n: 0, principal: 0, outstanding: 0 } };
  let principal = 0, outstanding = 0;
  const bodyRows = rows.map((l) => {
    const st = byStatus[l.status] ? l.status : "pending";
    byStatus[st].n += 1;
    byStatus[st].principal += Number(l.amount) || 0;
    byStatus[st].outstanding += Number(l.balance) || 0;
    principal += Number(l.amount) || 0;
    outstanding += Number(l.balance) || 0;
    const c = custById.get(l.customerId);
    return `<tr>
      <td>${pmEsc(l.loanId || "—")}</td>
      <td>${pmEsc(l.customer || "—")}</td>
      <td>${pmEsc(c?.memberId || "—")}</td>
      <td class="num">${pmMoney(l.amount)}</td>
      <td class="num">${pmMoney(l.balance)}</td>
      <td class="num">${pmEsc(l.rate || "—")}%</td>
      <td class="num">${pmEsc(l.term || "—")}</td>
      <td>${statusPill(l.status)}</td>
      <td>${pmEsc(l.disbursed ? String(l.disbursed).slice(0, 10) : "Pending")}</td>
    </tr>`;
  }).join("");

  const disbursedInPeriod = periodRange
    ? rows.filter((l) => {
        const d = l.disbursed ? String(l.disbursed).slice(0, 10) : "";
        return d && (!periodRange.from || d >= periodRange.from) && (!periodRange.to || d <= periodRange.to);
      }).length
    : periodMonth
      ? rows.filter((l) => l.disbursed && String(l.disbursed).slice(0, 7) === periodMonth).length
      : null;

  const body = `
    <div class="kpis">
      <div class="kpi"><div class="l">Total loans</div><div class="v">${rows.length}</div></div>
      <div class="kpi"><div class="l">Active</div><div class="v" style="color:#059669;">${byStatus.active.n}</div></div>
      <div class="kpi"><div class="l">Pending</div><div class="v" style="color:#f59e0b;">${byStatus.pending.n}</div></div>
      <div class="kpi"><div class="l">Closed</div><div class="v" style="color:#64748b;">${byStatus.closed.n}</div></div>
      <div class="kpi"><div class="l">Principal disbursed</div><div class="v">${pmMoney(principal)}</div></div>
      <div class="kpi"><div class="l">Outstanding book</div><div class="v" style="color:#0f6b4f;">${pmMoney(outstanding)}</div></div>
      ${disbursedInPeriod != null ? `<div class="kpi"><div class="l">Disbursed in ${pmEsc(periodLabel)}</div><div class="v">${disbursedInPeriod}</div></div>` : ""}
    </div>
    <div class="sec">Portfolio by status</div>
    <table>
      <thead><tr><th>Status</th><th class="num">Loans</th><th class="num">Principal</th><th class="num">Outstanding</th></tr></thead>
      <tbody>
        <tr><td>ACTIVE</td><td class="num">${byStatus.active.n}</td><td class="num">${pmMoney(byStatus.active.principal)}</td><td class="num">${pmMoney(byStatus.active.outstanding)}</td></tr>
        <tr><td>PENDING</td><td class="num">${byStatus.pending.n}</td><td class="num">${pmMoney(byStatus.pending.principal)}</td><td class="num">${pmMoney(byStatus.pending.outstanding)}</td></tr>
        <tr><td>CLOSED</td><td class="num">${byStatus.closed.n}</td><td class="num">${pmMoney(byStatus.closed.principal)}</td><td class="num">${pmMoney(byStatus.closed.outstanding)}</td></tr>
        <tr class="tot"><td>TOTAL</td><td class="num">${rows.length}</td><td class="num">${pmMoney(principal)}</td><td class="num">${pmMoney(outstanding)}</td></tr>
      </tbody>
    </table>
    <div class="sec">Loan schedule · all loans</div>
    ${rows.length === 0 ? `<p class="muted">No loans on the books.</p>` : `
    <table>
      <thead><tr>
        <th>Loan ID</th><th>Member</th><th>Member ID</th><th class="num">Principal</th>
        <th class="num">Balance</th><th class="num">Rate</th><th class="num">Term</th><th>Status</th><th>Disbursed</th>
      </tr></thead>
      <tbody>${bodyRows}
        <tr class="tot"><td colspan="3">TOTAL</td><td class="num">${pmMoney(principal)}</td><td class="num">${pmMoney(outstanding)}</td><td colspan="4"></td></tr>
      </tbody>
    </table>`}
    <div class="sigs3">
      ${sigBlock("Prepared by", "Officer")}
      ${sigBlock("Certified by", "Branch manager")}
      ${sigBlock("Authorised signatory", "Company")}
    </div>`;

  openPrint(docShell({
    title,
    logo: settings.loansPrintLogo || "",
    subtitle: `As of ${new Date().toISOString().slice(0, 10)} · ${periodLabel}`,
    institutionName: settings.loansPrintName || settings.institutionName,
    institutionAddress: settings.address,
    institutionPhone: settings.phone,
    body,
    footerNote: "Company loans portfolio report — figures in GHS.",
  }), 600, 860);
}

// ─── 7. COMPANY SAVINGS REPORT ───────────────────────────────────────────────
export function printSavingsReport({
  customers = [],
  transactions = [],
  periodLabel = "All time",
  periodMonth = "",
  periodRange = null,
  settings = {},
  pool: poolArg,
  activeSavers: activeArg,
}) {
  // Flow KPIs and the ledger honor the report period; pool/active-savers stay
  // as-of-today balances (a balance is not a period flow).
  const dayOf = (t) => String(t?.date || t?.created || "").slice(0, 10);
  const rows = [...(transactions || [])]
    .filter((t) => {
      const d = dayOf(t);
      if (periodRange) {
        return d && (!periodRange.from || d >= periodRange.from) && (!periodRange.to || d <= periodRange.to);
      }
      if (periodMonth) return d.slice(0, 7) === periodMonth;
      return true;
    })
    .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  let dep = 0, wdr = 0, adminCut = 0;
  for (const t of rows) {
    if (t.type === "deposit" || t.type === "opening") {
      dep += Number(t.amount) || 0;
      if (t.type === "deposit" && (t.isAdminCut || String(t.description || "").includes("[ADMIN CUT]"))) adminCut += Number(t.amount) || 0;
    } else {
      wdr += Number(t.amount) || 0;
    }
  }
  // Caller may pass tx-derived totals across ALL cycles; raw customer.savings
  // stays as the fallback for callers that don't (Reports page).
  const pool = poolArg != null ? Number(poolArg) || 0 : (customers || []).reduce((s, c) => s + (Number(c.savings) || 0), 0);
  const activeSavers = activeArg != null ? Number(activeArg) || 0 : (customers || []).filter((c) => (Number(c.savings) || 0) > 0).length;
  const MAX = 300;
  const shown = rows.slice(0, MAX);
  const bodyRows = shown.map((t) => {
    const isDep = t.type === "deposit" || t.type === "opening";
    const kindLabel = t.type === "opening" ? "Opening" : isDep ? "Deposit" : "Withdrawal";
    return `<tr>
      <td>${pmEsc(t.date || "—")}</td>
      <td>${pmEsc(t.memberId || "—")}</td>
      <td>${pmEsc(t.customerName || "—")}</td>
      <td>${kindLabel}</td>
      <td class="num" style="color:${isDep ? "#059669" : "#dc2626"};font-weight:700;">${isDep ? "+" : "−"} ${pmMoney(t.amount)}</td>
      <td>${pmEsc(t.description || "—")}</td>
    </tr>`;
  }).join("");

  const body = `
    <div class="kpis">
      <div class="kpi"><div class="l">Client savings pool</div><div class="v" style="color:#059669;">${pmMoney(pool)}</div></div>
      <div class="kpi"><div class="l">Members</div><div class="v">${(customers || []).length}</div></div>
      <div class="kpi"><div class="l">Active savers</div><div class="v" style="color:#0f6b4f;">${activeSavers}</div></div>
      <div class="kpi"><div class="l">Deposits · ${pmEsc(periodLabel)}</div><div class="v" style="color:#059669;">${pmMoney(dep)}</div></div>
      <div class="kpi"><div class="l">Withdrawals · ${pmEsc(periodLabel)}</div><div class="v" style="color:#dc2626;">${pmMoney(wdr)}</div></div>
      <div class="kpi"><div class="l">Net change · ${pmEsc(periodLabel)}</div><div class="v">${pmMoney(dep - wdr)}</div></div>
      <div class="kpi"><div class="l">Admin cuts in period</div><div class="v" style="color:#f59e0b;">${pmMoney(adminCut)}</div></div>
      <div class="kpi"><div class="l">Entries in period</div><div class="v">${rows.length}</div></div>
    </div>
    <div class="sec">Transaction history · ${periodLabel}${rows.length > MAX ? ` (first ${MAX} of ${rows.length})` : ""}</div>
    ${rows.length === 0 ? `<p class="muted">No savings transactions in this period.</p>` : `
    <table>
      <thead><tr><th>Date</th><th>Member ID</th><th>Member</th><th>Type</th><th class="num">Amount</th><th>Description</th></tr></thead>
      <tbody>${bodyRows}</tbody>
    </table>`}
    <div class="sigs3">
      ${sigBlock("Prepared by", "Officer")}
      ${sigBlock("Certified by", "Branch manager")}
      ${sigBlock("Authorised signatory", "Company")}
    </div>`;

  openPrint(docShell({
    title: "Savings Report",
    logo: settings.savingsPrintLogo || "",
    subtitle: `As of ${new Date().toISOString().slice(0, 10)} · ${periodLabel}`,
    institutionName: settings.savingsPrintName || settings.institutionName,
    institutionAddress: settings.address,
    institutionPhone: settings.phone,
    body,
    footerNote: "Company savings report — figures in GHS.",
  }), 600, 860);
}

// ─── COMPANY INCOME REPORT ─────────────────────────────────────────────────
export function printIncomeReport({ income = [], expenses = [], periodLabel = "All time", settings = {} }) {
  const groupTotals = (arr) => {
    const m = new Map();
    for (const e of arr) {
      const k = e?.category || "Other";
      const cur = m.get(k) || { amount: 0, entries: 0 };
      cur.amount += Number(e?.amount) || 0;
      cur.entries += 1;
      m.set(k, cur);
    }
    return [...m.entries()].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.amount - a.amount);
  };
  const inc = groupTotals(income);
  const exp = groupTotals(expenses);
  const totalIncome = income.reduce((s, e) => s + (Number(e?.amount) || 0), 0);
  const totalExpenses = expenses.reduce((s, e) => s + (Number(e?.amount) || 0), 0);
  const net = totalIncome - totalExpenses;

  const catTable = (rows, kind) =>
    rows.length === 0
      ? `<p class="muted">No ${kind === "income" ? "income" : "expense"} entries in this period.</p>`
      : `<table>
        <thead><tr><th>Category</th><th class="num">Entries</th><th class="num">Amount</th></tr></thead>
        <tbody>${rows
          .map(
            (r) => `<tr>
          <td>${pmEsc(r.name)}</td>
          <td class="num">${r.entries}</td>
          <td class="num" style="color:${kind === "income" ? "#059669" : "#dc2626"};font-weight:700;">${kind === "income" ? "" : "− "}${pmMoney(r.amount)}</td>
        </tr>`
          )
          .join("")}</tbody>
      </table>`;

  const ledger = [
    ...income.map((e) => ({ ...e, _t: "Income" })),
    ...expenses.map((e) => ({ ...e, _t: "Expense" })),
  ].sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  const MAX = 300;
  const ledgerRows = ledger
    .slice(0, MAX)
    .map(
      (e) => `<tr>
      <td>${pmEsc(e.date || "—")}</td>
      <td>${e._t}</td>
      <td>${pmEsc(e.category || "Other")}</td>
      <td>${pmEsc(e.description || "—")}</td>
      <td class="num" style="color:${e._t === "Income" ? "#059669" : "#dc2626"};font-weight:700;">${e._t === "Income" ? "+" : "−"} ${pmMoney(e.amount)}</td>
    </tr>`
    )
    .join("");

  const body = `
    <div class="kpis">
      <div class="kpi"><div class="l">Total income</div><div class="v" style="color:#059669;">${pmMoney(totalIncome)}</div></div>
      <div class="kpi"><div class="l">Total expenses</div><div class="v" style="color:#dc2626;">${pmMoney(totalExpenses)}</div></div>
      <div class="kpi"><div class="l">Net surplus</div><div class="v" style="color:${net >= 0 ? "#059669" : "#dc2626"};">${pmMoney(net)}</div></div>
    </div>
    <div class="sec">Income by category</div>
    ${catTable(inc, "income")}
    <div class="sec">Expenses by category</div>
    ${catTable(exp, "expense")}
    <div class="sec">Ledger · ${pmEsc(periodLabel)}${ledger.length > MAX ? ` (first ${MAX} of ${ledger.length})` : ""}</div>
    ${
      ledger.length === 0
        ? `<p class="muted">No entries in this period.</p>`
        : `<table>
      <thead><tr><th>Date</th><th>Type</th><th>Category</th><th>Description</th><th class="num">Amount</th></tr></thead>
      <tbody>${ledgerRows}</tbody>
    </table>`
    }
    <div class="sigs3">
      ${sigBlock("Prepared by", "Officer")}
      ${sigBlock("Certified by", "Branch manager")}
      ${sigBlock("Authorised signatory", "Company")}
    </div>`;

  openPrint(
    docShell({
      title: "Income Statement",
      subtitle: `Period · ${periodLabel}`,
      institutionName: settings.institutionName,
      institutionAddress: settings.address,
      institutionPhone: settings.phone,
      logo: "",
      body,
      footerNote: "Company income report — figures in GHS.",
    }),
    600,
    860
  );
}

// ─── COMPANY REVENUE REPORT ────────────────────────────────────────────────
export function printRevenueReport({ income = [], settings = {}, source = "all", periodLabel = "" }) {
  const asOf = todayStr();
  const rep = revenueReport(income, { source }, asOf);
  const srcLabels = { all: "All income sources", savings: "Savings income", loans: "Loans income", fees: "Fees income" };
  const k = rep.kpis;
  const mom = k.month_comparison;
  const year = rep.selected.year;
  const maxMonth = Math.max(1, ...rep.monthly.map((m) => Number(m.amount) || 0));

  const monthRows = rep.monthly
    .map((m) => {
      const pct = Math.max(2, Math.round(((Number(m.amount) || 0) / maxMonth) * 100));
      return `<tr${m.isFuture ? ` style="opacity:.45"` : ""}>
      <td>${pmEsc(m.labelLong || m.label)} ${year}</td>
      <td class="num">${m.entries}</td>
      <td class="num" style="font-weight:700;">${m.isFuture && !m.amount ? "—" : pmMoney(m.amount)}</td>
      <td><div style="background:#e5e7eb;height:8px;border-radius:4px;width:110px;"><div style="background:#178361;height:8px;border-radius:4px;width:${pct}%;"></div></div></td>
    </tr>`;
    })
    .join("");

  const yearTotalP = rep.categories.reduce((s, c) => s + (Number(c.amountP) || 0), 0);
  const catRows = rep.categories
    .map(
      (c) => `<tr>
      <td>${pmEsc(c.name)}</td>
      <td class="num">${c.entries}</td>
      <td class="num" style="font-weight:700;">${pmMoney(c.amount)}</td>
      <td class="num">${yearTotalP ? (((Number(c.amountP) || 0) * 100) / yearTotalP).toFixed(1) : "0.0"}%</td>
    </tr>`
    )
    .join("");

  const cmp = rep.comparison;
  const cmpPct = cmp.percent == null ? "—" : `${cmp.percent > 0 ? "+" : ""}${cmp.percent}%`;

  const body = `
    <div class="kpis">
      <div class="kpi"><div class="l">${pmEsc(k.current_month.label)}</div><div class="v" style="color:#178361;">${pmMoney(k.current_month.amount)}</div>
        <div class="l" style="margin-top:4px;">vs ${pmEsc(k.last_month.label)}: ${mom.percent == null ? "—" : `${mom.percent > 0 ? "+" : ""}${mom.percent}%`}</div></div>
      <div class="kpi"><div class="l">Last month</div><div class="v">${pmMoney(k.last_month.amount)}</div></div>
      <div class="kpi"><div class="l">Year to date ${k.current_ytd.year}</div><div class="v">${pmMoney(k.current_ytd.amount)}</div></div>
    </div>
    <div class="sec">Revenue by month — ${year}</div>
    <table>
      <thead><tr><th>Month</th><th class="num">Entries</th><th class="num">Amount</th><th>Trend</th></tr></thead>
      <tbody>${monthRows}</tbody>
    </table>
    <div class="sec">Revenue by category — ${year}</div>
    ${
      rep.categories.length === 0
        ? `<p class="muted">No revenue recorded in ${year}.</p>`
        : `<table>
      <thead><tr><th>Category</th><th class="num">Entries</th><th class="num">Amount</th><th class="num">Share</th></tr></thead>
      <tbody>${catRows}</tbody>
    </table>`
    }
    <div class="sec">Year-on-year</div>
    <table>
      <thead><tr><th>Period</th><th class="num">Total</th></tr></thead>
      <tbody>
        <tr><td>${year}${rep.selected.isYtd ? " (year to date)" : ""}</td><td class="num" style="font-weight:700;">${pmMoney(rep.selected.amount)}</td></tr>
        <tr><td>${rep.compare.year}${rep.compare.isYtd ? " (year to date)" : ""}</td><td class="num">${pmMoney(rep.compare.amount)}</td></tr>
        <tr><td><strong>Change</strong></td><td class="num" style="color:${(cmp.deltaP || 0) >= 0 ? "#059669" : "#dc2626"};font-weight:700;">${cmpPct} (${pmMoney(cmp.delta)})</td></tr>
      </tbody>
    </table>
    <div class="sigs3">
      ${sigBlock("Prepared by", "Officer")}
      ${sigBlock("Certified by", "Branch manager")}
      ${sigBlock("Authorised signatory", "Company")}
    </div>`;

  openPrint(
    docShell({
      title: "Revenue Report",
      subtitle: `As of ${asOf}${periodLabel && periodLabel !== "All time" ? ` · ${periodLabel}` : ""} · ${srcLabels[rep.source] || srcLabels.all} · Financial year January–December`,
      institutionName: settings.institutionName,
      institutionAddress: settings.address,
      institutionPhone: settings.phone,
      logo: "",
      body,
      footerNote: "Company revenue report — figures in GHS.",
    }),
    600,
    860
  );
}
