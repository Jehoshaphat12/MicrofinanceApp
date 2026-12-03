/**
 * Export utilities — Excel/CSV + all print functions
 */

import { getPhotoUrl } from "../components/common/PhotoUpload";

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

function openPrint(html, w = 520, h = 800) {
  const win = window.open("", "_blank", `width=${w},height=${h}`);
  if (win) { win.document.write(html); win.document.close(); }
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
  <script>window.onload=()=>{window.print();}<\/script>
  </body></html>`;

  openPrint(html, 500, 960);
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
          ? `<div style="font-size:12px;font-weight:800;color:#2d76ff;margin-bottom:10px;">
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
        <span><img src="/rant_logo_sm.png" style=" width: 35px; height: auto; margin-right:10px"/></span>${institutionName}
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

  <script>window.onload=()=>{window.print();}<\/script>
  </body></html>`;

  openPrint(html, 820, 1100);
}

// ─── 3. Standard single receipt (loan repayment, withdrawals) ─────────────────
export function printReceipt(receipt) {
  const { title, fields = [], footer, institutionName = "Microfinance" } = receipt;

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
    .logo span{color:#2d76ff;}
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
    <div class="logo"><span><img src="/rant_logo_md.png" style=" width: 35px; height: auto; margin-right:10px"/></span>${institutionName}</div>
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
  <script>window.onload=()=>{window.print();}<\/script>
  </body></html>`;

  openPrint(html, 480, 720);
}
