/* E2E smoke test — print pickers, documents, dashboard card.
   Run: node e2e-print-test.mjs   (needs: npm i --no-save playwright) */
import { chromium } from "playwright";

const BASE = "http://127.0.0.1:5173";
const results = [];
const errors = [];
const ok = (n, d = "") => results.push(["PASS", n, d]);
const fail = (n, d = "") => results.push(["FAIL", n, d]);

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
const page = await ctx.newPage();
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => {
  if (m.type() === "error") errors.push("console: " + m.text());
});

const nav = async (label) => {
  console.log(`STEP: nav → ${label}`);
  await page.locator("button", { hasText: new RegExp(`^${label}$`) }).first().click({ timeout: 8000 });
  await page.waitForTimeout(700);
};

const openDialog = async () => {
  const d = page.locator('[role="dialog"]');
  await d.waitFor({ state: "visible", timeout: 6000 });
  return d;
};

try {
  // ── login ──
  await page.goto(BASE, { waitUntil: "domcontentloaded", timeout: 20000 });
  await page.fill('input[placeholder="Username"]', "demo@rant.com");
  await page.fill('input[placeholder="Password"]', "password");
  await page.click('button:has-text("Sign In")');
  await page.waitForSelector("text=Loan Portfolio", { timeout: 15000 });
  ok("login → dashboard");

  // ── LOANS: row print button opens picker, styled, fixed overlay ──
  await nav("Loans");
  await page.waitForSelector("table", { timeout: 10000 });
  const rowPrint = page.locator('table button:has-text("Print")').first();
  await rowPrint.click();
  let dialog = await openDialog();
  let n = await dialog.locator(".pp-item").count();
  n === 4 ? ok("LOANS: picker opens from row", `${n} items`) : fail("LOANS: picker items", `got ${n}`);

  const overlay = await page.evaluate(() => {
    const d = document.querySelector('[role="dialog"]');
    const cs = d ? getComputedStyle(d.parentElement) : null;
    return cs ? { position: cs.position, zIndex: cs.zIndex, bg: cs.backgroundColor } : null;
  });
  overlay && overlay.position === "fixed"
    ? ok("LOANS: picker is fixed overlay", JSON.stringify(overlay))
    : fail("LOANS: picker overlay", JSON.stringify(overlay));

  const btn = await rowPrint.evaluate((el) => {
    const cs = getComputedStyle(el);
    return { border: cs.borderTopWidth, bg: cs.backgroundColor, display: cs.display };
  });
  parseFloat(btn.border) > 0 && btn.display.includes("inline")
    ? ok("LOANS: print button styled", JSON.stringify(btn))
    : fail("LOANS: print button styling", JSON.stringify(btn));

  // item click → real A4 document popup (not the app screen)
  const [popup] = await Promise.all([
    page.waitForEvent("popup", { timeout: 12000 }),
    dialog.locator('.pp-item:has-text("Payment schedule")').click(),
  ]);
  await popup.waitForLoadState("domcontentloaded", { timeout: 12000 });
  const html = await popup.content();
  /schedule|instal|balance|Loan ID/i.test(html) && !/Loan Portfolio/.test(html.slice(0, 800))
    ? ok("LOANS: payment schedule document", `title="${await popup.title()}" len=${html.length}`)
    : fail("LOANS: document content", html.slice(0, 300));
  await popup.close();

  // detail modal print button ("Print documents" only exists in the detail modal)
  await page.locator('table button:has-text("Details")').first().click();
  await page.waitForTimeout(800);
  await page.locator('button:has-text("Print documents")').first().click({ timeout: 10000 });
  dialog = await openDialog();
  n = await dialog.locator(".pp-item").count();
  n === 4 ? ok("LOANS: picker opens from detail", `${n} items`) : fail("LOANS: detail picker", `got ${n}`);
  await page.keyboard.press("Escape"); // close picker (modal stays)
  await page.waitForTimeout(300);
  await page.mouse.click(8, 8); // click backdrop → closes detail modal
  await page.waitForTimeout(500);

  // ── New Loan form offers "Per week" rate basis ──
  console.log("STEP: new loan form → rate basis options");
  await page.locator('button:has-text("New Loan")').first().click({ timeout: 8000 });
  await page.waitForTimeout(700);
  const weeklyOpt = await page.locator('select option:has-text("Per week")').count();
  weeklyOpt > 0
    ? ok("LOANS: form offers Per week rate basis")
    : fail("LOANS: Per week option", "not found in any select");
  await page.mouse.click(8, 8); // backdrop closes the new-loan overlay
  await page.waitForTimeout(500);

  // ── REPORTS ──
  await nav("Reports");
  console.log("STEP: reports Print reports click");
  await page.locator('button:has-text("Print reports")').click({ timeout: 8000 });
  dialog = await openDialog();
  n = await dialog.locator(".pp-item").count();
  n >= 2 ? ok("REPORTS: picker opens", `${n} items`) : fail("REPORTS: picker", `got ${n}`);
  const [popup2] = await Promise.all([
    page.waitForEvent("popup", { timeout: 12000 }),
    dialog.locator('.pp-item:has-text("Savings report")').click(),
  ]);
  await popup2.waitForLoadState("domcontentloaded", { timeout: 12000 });
  const html2 = await popup2.content();
  /savings|ledger|statement|member/i.test(html2) && !/Revenue, month by month/.test(html2.slice(0, 1200))
    ? ok("REPORTS: savings report document", `title="${await popup2.title()}" len=${html2.length}`)
    : fail("REPORTS: document content", html2.slice(0, 300));
  await popup2.close();

  // ── SAVINGS: picker opens, Escape closes ──
  await nav("Savings");
  console.log("STEP: savings → Transactions tab");
  await page.locator('button:has-text("Transactions")').first().click({ timeout: 8000 });
  await page.waitForTimeout(500);
  console.log("STEP: savings toolbar Print click");
  await page.locator('button:has-text("Print")').first().click({ timeout: 8000 });
  dialog = await openDialog();
  n = await dialog.locator(".pp-item").count();
  n >= 2 ? ok("SAVINGS: picker opens", `${n} items`) : fail("SAVINGS: picker", `got ${n}`);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  const stillVisible = await page.locator('[role="dialog"]').isVisible().catch(() => false);
  !stillVisible ? ok("SAVINGS: Escape closes picker") : fail("SAVINGS: Escape close", "still visible");

  // ── DASHBOARD: Monthly Expenses card ──
  await nav("Dashboard");
  const expVisible = await page.locator("text=Monthly Expenses").first().isVisible().catch(() => false);
  expVisible ? ok("DASHBOARD: Monthly Expenses card present") : fail("DASHBOARD: Monthly Expenses card", "not found");
  const expValue = await page
    .locator("text=Monthly Expenses")
    .first()
    .evaluate((el) => el.closest("div")?.parentElement?.textContent || "")
    .catch(() => "");
  ok("DASHBOARD: card text", expValue.slice(0, 120));
} catch (e) {
  fail("UNCAUGHT", e.message.split("\n")[0]);
} finally {
  await browser.close();
}

console.log("\n════════ E2E RESULTS ════════");
for (const [st, name, d] of results) console.log(`${st}  ${name}${d ? "  — " + d : ""}`);
console.log("\nConsole/page errors:", errors.length ? "" : "none ✓");
for (const e of errors.slice(0, 10)) console.log("  ·", e.slice(0, 200));
const failed = results.filter((r) => r[0] === "FAIL").length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
