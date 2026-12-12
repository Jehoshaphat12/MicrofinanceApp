/**
 * Registry tags — Loan customers vs Savings customers.
 *
 * One company, two independent member lists. The LOAN side is strict: it
 * shows only customers tagged "loan" (or an explicit "both"). The SAVINGS
 * side is the default home — customers tagged "savings", explicit "both",
 * and legacy records with NO tag at all appear there. Every new
 * registration carries an explicit tag from the page it was created on.
 */

/** Can this customer appear on the given page? Untagged legacy = savings only. */
export function visibleFor(c, registry) {
  if (!registry) return true;
  const r = c?.registry;
  if (registry === "loan") return r === "loan" || r === "both";
  // savings (or any other page): untagged legacy members live here
  return !r || r === "savings" || r === "both";
}

/** Short badge label for a registry tag. */
export const registryLabel = (c) =>
  !c?.registry || c.registry === "savings"
    ? "Savings"
    : c.registry === "loan"
    ? "Loan"
    : "Both";
