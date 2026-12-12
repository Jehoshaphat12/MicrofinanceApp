import { fmtCur, fmtDate } from "./formatters";

/**
 * Receipt builders for the per-transaction PRINT buttons (teller desk,
 * Daily Transactions page, admin ledgers). Field sets mirror the receipts
 * shown at deposit / withdrawal / repayment completion time.
 */

export function buildSavingsReceipt(tx, settings) {
  const type =
    tx.type === "withdrawal" ? "Withdrawal" :
    tx.type === "opening" ? "Opening Balance" :
    "Deposit";
  return {
    title: `${type} Receipt`,
    institutionName: settings?.institutionName || "Microfinance",
    logo: settings?.savingsPrintLogo || "",
    fields: [
      { label: "Receipt No", value: tx.receiptNo || "—" },
      { label: "Member", value: `${tx.customerName || ""}${tx.memberId ? ` (${tx.memberId})` : ""}` },
      { label: "Amount", value: fmtCur(tx.amount) },
      { label: "Savings Balance After", value: fmtCur(tx.balanceAfter) },
      { label: "Teller", value: tx.performedByName || "—" },
      { label: "Date", value: fmtDate(tx.created || tx.date) },
    ],
    footer: "Thank you for your transaction",
  };
}

export function buildRepaymentReceipt(p, settings) {
  return {
    title: "Loan Repayment Receipt",
    institutionName: settings?.loansPrintName || settings?.institutionName,
    logo: settings?.loansPrintLogo || "",
    fields: [
      { label: "Receipt No", value: p.receiptNo || "—" },
      { label: "Loan ID", value: p.loanRef || p.loanId || "—" },
      { label: "Member", value: p.customer || "—" },
      { label: "Period", value: p.period != null ? String(p.period) : "—" },
      { label: "Amount Paid", value: fmtCur(p.amount) },
      { label: "Balance After", value: fmtCur(p.balanceAfter) },
      { label: "Received By", value: p.tellerName || "—" },
      { label: "Date", value: fmtDate(p.created || p.date) },
    ],
    footer: "Thank you for your business.",
  };
}
