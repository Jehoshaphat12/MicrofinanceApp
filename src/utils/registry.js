/**
 * Registry tags — Loan customers vs Savings customers.
 *
 * One company, two independent member lists. Records created BEFORE tags
 * existed (or tagged "both") appear on BOTH sides so nothing disappears
 * on upgrade; every new registration carries an explicit tag.
 */

/** Can this customer appear on the given page? Legacy = both. */
export function visibleFor(c, registry) {
  if (!registry) return true;
  const r = c?.registry;
  if (!r || r === "both") return true;
  return r === registry;
}

/** Short badge label for a registry tag. */
export const registryLabel = (c) =>
  !c?.registry || c.registry === "both"
    ? "Both"
    : c.registry === "loan"
    ? "Loan"
    : "Savings";
