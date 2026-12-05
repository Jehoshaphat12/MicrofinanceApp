/* E2E smoke test — print pickers, documents, dashboard card.
   Run: node e2e-print-test.mjs   (needs: npm i --no-save playwright) */
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";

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
  // ── deterministic fixture: reset mock data to seed ──
  const resetRes = await fetch("http://127.0.0.1:8090/api/__demo/reset", { method: "POST" });
  ok("fixture: demo data reset", `HTTP ${resetRes.status}`);

  // ── login ──
  await page.goto(BASE, { waitUntil: "domcontentloaded", timeout: 20000 });
  await page.fill('input[placeholder="Username"]', "demo@rant.com");
  await page.fill('input[placeholder="Password"]', "password");
  await page.click('button:has-text("Sign In")');
  await page.waitForSelector("text=Loan Portfolio", { timeout: 15000 });
  ok("login → dashboard");

  // ── SETTINGS: per-name logo upload flow ──
  console.log("STEP: settings → custom name + logo upload");
  await nav("Settings");
  await page.waitForTimeout(500);
  // negative: no button while print name is blank
  let logoBtns = await page.locator("button").filter({ hasText: /(?:Set|Change) (?:loan|savings) logo/ }).count();
  logoBtns === 0
    ? ok("SETTINGS: no logo button on ANY field while names are blank")
    : fail("SETTINGS: premature logo button", `found ${logoBtns} (must be 0 on all fields)`);

  const loansNameInput = page.locator('label:text-is("Loans Printout Name") + input');
  await loansNameInput.fill("Rant Credit Union");
  await page.waitForTimeout(300);
  logoBtns = await page.locator('button:has-text("loan logo")').count();
  logoBtns > 0
    ? ok("SETTINGS: logo button appears for custom name")
    : fail("SETTINGS: logo button", "not shown after custom name");
  const savingsBtns = await page.locator('button:has-text("savings logo")').count();
  savingsBtns === 0
    ? ok("SETTINGS: no savings-logo button while savings name still blank")
    : fail("SETTINGS: stray savings logo button", `found ${savingsBtns}`);

  // open modal, upload a tiny PNG, preview, confirm
  await page.locator('button:has-text("loan logo")').first().click();
  await page.locator('h3:has-text("Loan print logo")').waitFor({ state: "visible", timeout: 5000 });
  ok("SETTINGS: logo modal opens");
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64"
  );
  writeFileSync("/tmp/pb-test-logo.png", png);
  await page.setInputFiles('input[type="file"]', "/tmp/pb-test-logo.png");
  await page.locator('img[alt="Logo preview"]').waitFor({ state: "visible", timeout: 5000 });
  ok("SETTINGS: image preview shown after choosing file");
  await page.locator('button:has-text("Use this logo")').click();
  await page.waitForTimeout(400);
  const thumb = await page.locator('img[src^="data:image/png"]').count();
  thumb > 0 ? ok("SETTINGS: thumbnail shown next to field") : fail("SETTINGS: thumbnail", "no data-URL img");

  // save + reload → persists
  await page.locator('button:has-text("Save")').first().click();
  await page.waitForTimeout(900);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1000);
  if (await page.locator('input[placeholder="Username"]').count()) {
    await page.fill('input[placeholder="Username"]', "demo@rant.com");
    await page.fill('input[placeholder="Password"]', "password");
    await page.click('button:has-text("Sign In")');
  }
  await page.waitForSelector('button:has-text("Activity Log")', { timeout: 15000 }); // sidebar = logged in
  await nav("Settings");
  await page.waitForTimeout(600);
  const thumbAfter = await page.locator('img[src^="data:image/png"]').count();
  thumbAfter > 0
    ? ok("SETTINGS: logo persists after reload")
    : fail("SETTINGS: persistence", "thumbnail gone after reload");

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
  html.includes("data:image/png;base64")
    ? ok("LOANS: document embeds the uploaded logo")
    : fail("LOANS: document logo", "data-URL logo not found in print html");
  !html.includes("/rant_logo_md.png")
    ? ok("LOANS: default logo replaced by custom")
    : fail("LOANS: default logo", "still using default rant logo");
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
  html2.includes("/rant_logo_md.png")
    ? ok("REPORTS: savings doc keeps default logo (none set)")
    : fail("REPORTS: savings logo", "expected default logo when no savings logo set");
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
  // ── popup-blocked environment (sandboxed preview): in-app document viewer ──
  console.log("STEP: popup-blocked fallback");
  const ctx2 = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  await ctx2.addInitScript(() => {
    window.open = () => null; // simulate popup blocking (sandbox / blacklisted site)
  });
  const page2 = await ctx2.newPage();
  page2.on("pageerror", (e) => errors.push("pageerror(fallback): " + e.message));
  await page2.goto(BASE, { waitUntil: "domcontentloaded", timeout: 20000 });
  await page2.fill('input[placeholder="Username"]', "demo@rant.com");
  await page2.fill('input[placeholder="Password"]', "password");
  await page2.click('button:has-text("Sign In")');
  await page2.waitForSelector("text=Loan Portfolio", { timeout: 15000 });
  await page2.locator("button", { hasText: /^Loans$/ }).first().click();
  await page2.waitForSelector("table", { timeout: 10000 });
  await page2.locator('table button:has-text("Print")').first().click();
  const dlg2 = page2.locator('[role="dialog"]');
  await dlg2.waitFor({ state: "visible", timeout: 6000 });
  await dlg2.locator('.pp-item:has-text("Payment schedule")').click();
  const fbOverlay = page2.locator("#pp-fallback-overlay");
  await fbOverlay.waitFor({ state: "visible", timeout: 12000 });
  ok("BLOCKED: in-app document viewer opens (no dead-end alert)");
  const frame = page2.frameLocator("#pp-fallback-overlay iframe");
  await frame.locator("text=Payment Schedule").first().waitFor({ state: "visible", timeout: 12000 });
  ok("BLOCKED: document content rendered inside the app");
  await page2.locator("#pp-fb-close").click();
  await fbOverlay.waitFor({ state: "hidden", timeout: 4000 }).catch(() => {});
  const gone = !(await fbOverlay.isVisible().catch(() => false));
  gone ? ok("BLOCKED: Close dismisses the viewer") : fail("BLOCKED: close", "fbOverlay still visible");
  await ctx2.close();
} catch (e) {
  fail("UNCAUGHT", e.message.split("\n")[0]);
} finally {
  await browser.close();
  // leave the demo data clean (seed state) for humans
  try {
    await fetch("http://127.0.0.1:8090/api/__demo/reset", { method: "POST" });
    console.log("fixture: demo data reset at end ✓");
  } catch {}
}

console.log("\n════════ E2E RESULTS ════════");
for (const [st, name, d] of results) console.log(`${st}  ${name}${d ? "  — " + d : ""}`);
console.log("\nConsole/page errors:", errors.length ? "" : "none ✓");
for (const e of errors.slice(0, 10)) console.log("  ·", e.slice(0, 200));
const failed = results.filter((r) => r[0] === "FAIL").length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
