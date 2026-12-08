/**
 * Loan processing-fee maths — the ONE place a fee amount is derived, so the
 * loan form preview, the approval confirm dialog, the loan detail and the
 * income posting can never disagree.
 *
 * A loan snapshots `feeType` ("flat" | "percent") and `feeValue` at creation
 * (pre-filled from Settings, overridable per loan). Value 0 = no fee, which
 * keeps every pre-feature loan behaving exactly as before.
 */

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

/** Fee amount for a loan (or a { amount, feeType, feeValue } form state). */
export function feeOf(rec) {
  const value = Number(rec?.feeValue) || 0;
  if (value <= 0) return 0;
  if (rec?.feeType === "percent") {
    const principal = Number(rec?.amount) || 0;
    if (principal <= 0) return 0;
    return round2((principal * value) / 100);
  }
  return round2(value); // flat
}

/** Human label for the fee config, e.g. "Flat fee" / "2% of principal". */
export function feeLabel(rec) {
  const value = Number(rec?.feeValue) || 0;
  if (value <= 0) return "None";
  if (rec?.feeType === "percent") return `${value}% of principal`;
  return "Flat fee";
}
