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
  // range capability on the Reports filter (Income tab hosts the controls)
  await page.locator('button:text-is("Income")').first().click({ timeout: 8000 });
  await page.locator('select[aria-label="Report filter mode"]').selectOption("range");
  await page.locator('input[aria-label="Report from date"]').fill("2020-01-01");
  await page.locator('input[aria-label="Report to date"]').fill("2030-12-31");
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
  html2.includes("1 Jan 2020") && html2.includes("31 Dec 2030")
    ? ok("REPORTS: custom range label printed", "period shows 1 Jan 2020 – 31 Dec 2030")
    : fail("REPORTS: range label missing", html2.slice(0, 220));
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

  // ── CUSTOM RANGE: ledger — presets keep a "Custom range…" option with From/To inputs ──
  await page.locator('select[aria-label="Filter by period"]').selectOption("custom");
  await page.locator('input[aria-label="From date"]').first().fill("2020-01-01");
  await page.locator('input[aria-label="To date"]').first().fill("2030-12-31");
  await page.waitForTimeout(300);
  await page.locator('button:has-text("Print")').first().click({ timeout: 8000 });
  dialog = await openDialog();
  const [popupR] = await Promise.all([
    page.waitForEvent("popup", { timeout: 12000 }),
    dialog.locator('.pp-item:has-text("Transaction history")').click(),
  ]);
  await popupR.waitForLoadState("domcontentloaded", { timeout: 12000 });
  const htmlR = await popupR.content();
  htmlR.includes("1 Jan 2020") && htmlR.includes("31 Dec 2030")
    ? ok("LEDGER: custom range label printed", "Period shows 1 Jan 2020 – 31 Dec 2030")
    : fail("LEDGER: range label missing", htmlR.slice(0, 220));
  await popupR.close();

  // ── CUSTOM RANGE: member statement gets the same From/To control ──
  await page.locator('button:text-is("Accounts")').first().click({ timeout: 8000 });
  await page.waitForTimeout(300);
  await page.locator(".st-member").first().click({ timeout: 8000 });
  await page.waitForTimeout(400);
  // member detail: switch to its Transactions sub-tab (controls live there)
  const memberRoot = page.locator('button:has-text("Back to accounts")').locator("xpath=..");
  await memberRoot.locator('button:text-is("Transactions")').click({ timeout: 8000 });
  await page.waitForTimeout(300);
  await page.locator('select[aria-label="Filter mode"]').selectOption("range");
  await page.locator('input[aria-label="Statement from date"]').fill("2020-01-01");
  await page.locator('input[aria-label="Statement to date"]').fill("2030-12-31");
  await page.locator('button:has-text("Print")').first().click({ timeout: 8000 });
  dialog = await openDialog();
  const [popupS] = await Promise.all([
    page.waitForEvent("popup", { timeout: 12000 }),
    dialog.locator('.pp-item:has-text("Savings statement")').click(),
  ]);
  await popupS.waitForLoadState("domcontentloaded", { timeout: 12000 });
  const htmlS = await popupS.content();
  htmlS.includes("Statement period") && htmlS.includes("1 Jan 2020") && htmlS.includes("31 Dec 2030")
    ? ok("STATEMENT: custom range printed", "Statement period shows the From–To range")
    : fail("STATEMENT: range label missing", htmlS.slice(0, 220));
  await popupS.close();

  // ── EARLY FULL WITHDRAWAL (≤5 slots): cut prompt → include → income + cycle restart ──
  await page.locator('button:has-text("Back to accounts")').click({ timeout: 8000 });
  await page.waitForTimeout(400);
  await page.locator('input[placeholder="Search member name or ID…"]').fill("Kojo");
  await page.waitForTimeout(400);
  await page.locator(".st-member").first().click({ timeout: 8000 });
  await page.waitForTimeout(400);
  const mRoot = page.locator('button:has-text("Back to accounts")').locator("xpath=..");
  await mRoot.locator('button:text-is("Savings")').click({ timeout: 8000 }); // deposit grid
  await page.waitForTimeout(300);

  // deposit GHS 50 → auto-split into 5 slots of GHS 10 (Yaw's customAmount = 10)
  await page.locator('button:has-text("+ Deposit")').first().click({ timeout: 8000 });
  await page.locator('.modal input[type="number"]').fill("50");
  const splitTxt = await page.locator(".split-box").innerText().catch(() => "");
  splitTxt.includes("5 deposits")
    ? ok("CUT: auto-split creates 5 slots", splitTxt.replace(/\s+/g, " ").slice(0, 90))
    : fail("CUT: auto-split", splitTxt.slice(0, 140));
  await page.locator('button:text-is("Confirm")').click();
  await page.waitForTimeout(1000);

  // full-balance withdrawal → both options with correct amounts
  await page.locator('button:has-text("− Withdraw")').first().click({ timeout: 8000 });
  await page.locator('.modal input[type="number"]').fill("50");
  const [popupW] = await Promise.all([
    page.waitForEvent("popup", { timeout: 12000 }),
    page.locator('button:text-is("Confirm & Print")').click({ timeout: 8000 }),
  ]);
  const cutPrompt = page.locator('[data-testid="cut-confirm"]');
  await cutPrompt.waitFor({ state: "visible", timeout: 8000 });
  const cutTxt = await cutPrompt.innerText();
  cutTxt.includes("Include the admin's cut?") &&
  cutTxt.includes("Include cut — pay GHS 40") &&
  cutTxt.includes("Exclude cut — pay GHS 50")
    ? ok("CUT: prompt shows include/exclude with correct amounts", "pay GHS 40 (include) / GHS 50 (exclude)")
    : fail("CUT: prompt content", cutTxt.replace(/\s+/g, " ").slice(0, 220));

  await cutPrompt.locator('button:has-text("Include cut")').click();
  await page.waitForTimeout(1400);
  const rcpt = await popupW.content().catch(() => "");
  rcpt.includes("WITHDRAWAL") && rcpt.includes("GHS 40.00")
    ? ok("CUT: receipt shows the paid amount (GHS 40.00)", "held window filled with receipt")
    : fail("CUT: receipt content", rcpt.slice(0, 200));
  await popupW.close().catch(() => {});

  const balTxt = await page.locator(".lh-balance").innerText().catch(() => "");
  balTxt.trim() === "GHS 0"
    ? ok("CUT: include → member balance emptied", balTxt.trim())
    : fail("CUT: balance after include", JSON.stringify(balTxt));

  // balance is 0 → cycle restarts: the next deposit is slot 1 of a fresh cycle
  await page.locator('button:has-text("+ Deposit")').first().click({ timeout: 8000 });
  await page.locator('.modal input[type="number"]').fill("10");
  await page.locator('button:text-is("Confirm")').click();
  await page.waitForTimeout(1000);
  const chipTxt = await page.locator(".hero-chip", { hasText: "/31" }).innerText().catch(() => "");
  /· 1\/31/.test(chipTxt)
    ? ok("CUT: balance-0 restarts the cycle — next deposit is slot 1", chipTxt)
    : fail("CUT: cycle restart", JSON.stringify(chipTxt));

  // exclude path: one more deposit → full withdrawal → Exclude pays everything, posts nothing
  await page.locator('button:has-text("+ Deposit")').first().click({ timeout: 8000 });
  await page.locator('.modal input[type="number"]').fill("10");
  await page.locator('button:text-is("Confirm")').click();
  await page.waitForTimeout(1000);
  await page.locator('button:has-text("− Withdraw")').first().click({ timeout: 8000 });
  await page.locator('.modal input[type="number"]').fill("20");
  await page.locator('button:text-is("Confirm")').click();
  const exclPrompt = page.locator('[data-testid="cut-confirm"]');
  await exclPrompt.waitFor({ state: "visible", timeout: 8000 });
  const exclTxt = await exclPrompt.innerText();
  exclTxt.includes("Exclude cut — pay GHS 20")
    ? ok("CUT: exclude option offers the full amount", "Exclude cut — pay GHS 20")
    : fail("CUT: exclude option", exclTxt.replace(/\s+/g, " ").slice(0, 200));
  await exclPrompt.locator('button:has-text("Exclude cut")').click();
  await page.waitForTimeout(1200);
  const balEx = await page.locator(".lh-balance").innerText().catch(() => "");
  balEx.trim() === "GHS 0"
    ? ok("CUT: exclude → full amount paid, balance emptied", balEx.trim())
    : fail("CUT: balance after exclude", JSON.stringify(balEx));

  // income: exactly one Savings Admin Cut row (include added it; exclude must add none)
  await page.locator('button:has-text("Back to accounts")').click({ timeout: 8000 });
  await nav("Reports");
  await page.locator('button:text-is("Income")').first().click({ timeout: 8000 });
  await page.waitForTimeout(500);
  const cutRows = await page.locator('td:has-text("Savings Admin Cut")').count();
  cutRows === 1
    ? ok("CUT: income holds exactly one Savings Admin Cut row", `rows=${cutRows}`)
    : fail("CUT: income rows", `expected1, got ${cutRows}`);

  // ── GUARD: never withdraw more than the displayed balance (Ama: shown 100, typed 200) ──
  await nav("Savings");
  await page.locator('input[placeholder="Search member name or ID…"]').fill("Adjoa");
  await page.waitForTimeout(400);
  await page.locator(".st-member").first().click({ timeout: 8000 });
  await page.waitForTimeout(400);
  const amaBal = await page.locator(".lh-balance").innerText().catch(() => "");
  amaBal.trim() === "GHS 100"
    ? ok("GUARD: displayed balance equals transaction sum", amaBal.trim())
    : fail("GUARD: Ama balance", JSON.stringify(amaBal));
  await page.locator('button:has-text("− Withdraw")').first().click({ timeout: 8000 });
  await page.locator('.modal input[type="number"]').fill("200");
  await page.locator('button:text-is("Confirm")').click();
  const guardToast = page.getByText("Insufficient available balance", { exact: false });
  await guardToast.waitFor({ state: "visible", timeout: 4000 });
  const guardTxt = await guardToast.innerText();
  guardTxt.includes("reserved for admin's cut")
    ? ok("GUARD: over-withdrawal blocked — cut reservation applied", guardTxt.slice(0, 90))
    : fail("GUARD: toast text", guardTxt.slice(0, 140));
  const promptGone = (await page.locator('[data-testid="cut-confirm"]').count()) === 0;
  const formStillOpen = (await page.locator(".modal").count()) >= 1;
  promptGone && formStillOpen
    ? ok("GUARD: no prompt, withdrawal form stays open, nothing recorded")
    : fail("GUARD: state", `promptGone=${promptGone} formOpen=${formStillOpen}`);
  await page.locator('button:text-is("Cancel")').click();

  // ── FULL CYCLE: the 31st deposit feeds income, never the member's balance ──
  await page.locator('button:has-text("Back to accounts")').click({ timeout: 8000 });
  await page.waitForTimeout(400);
  await page.locator('input[placeholder="Search member name or ID…"]').fill("Kojo");
  await page.waitForTimeout(400);
  await page.locator(".st-member").first().click({ timeout: 8000 });
  await page.waitForTimeout(400);
  await page.locator('button:has-text("+ Deposit")').first().click({ timeout: 8000 });
  await page.locator('.modal input[type="number"]').fill("310");
  await page.locator('button:text-is("Confirm")').click();
  await page.getByText("Transaction of GHS 310 recorded").waitFor({ state: "visible", timeout: 30000 });
  await page.waitForTimeout(400);
  const compBal = await page.locator(".lh-balance").innerText().catch(() => "");
  compBal.trim() === "GHS 300"
    ? ok("CYCLE: 31 slots — 30 credit the member, the 31st is the cut", compBal.trim())
    : fail("CYCLE: balance after completion", JSON.stringify(compBal));

  // ── >5 SLOTS: a full-balance request now prompts about the cut too ──
  await page.locator('button:has-text("+ Deposit")').first().click({ timeout: 8000 });
  await page.locator('.modal input[type="number"]').fill("60");
  await page.locator('button:text-is("Confirm")').click();
  await page.getByText("Transaction of GHS 60 recorded").waitFor({ state: "visible", timeout: 20000 });
  await page.waitForTimeout(400);
  // Carry-forward: this cycle's Total column must open on the prior cycles'
  // closing balance (300) + the first deposit (10) — not restart at 10.
  const carryCell = await page.locator(".total-cell").first().innerText().catch(() => "");
  carryCell.includes("310")
    ? ok("CARRY: cycle Total continues from prior cycles (300 + 10 = 310)", carryCell.trim())
    : fail("CARRY: first grid Total cell", JSON.stringify(carryCell));
  await page.locator('button:has-text("− Withdraw")').first().click({ timeout: 8000 });
  await page.locator('.modal input[type="number"]').fill("360");
  await page.locator('button:text-is("Confirm")').click();
  const bigPrompt = page.locator('[data-testid="cut-confirm"]');
  await bigPrompt.waitFor({ state: "visible", timeout: 8000 });
  const bigTxt = await bigPrompt.innerText();
  bigTxt.includes("This cycle has 6 deposits") &&
  bigTxt.includes("Include cut — pay GHS 350") &&
  bigTxt.includes("Exclude cut — pay GHS 360")
    ? ok("PROMPT: 6-slot full withdrawal asks about the cut", "pay GHS 350 (include) / GHS 360 (exclude)")
    : fail("PROMPT: 6-slot content", bigTxt.replace(/\s+/g, " ").slice(0, 220));
  await bigPrompt.locator('button:has-text("Include cut")').click();
  await page.waitForTimeout(1400);
  const bigBal = await page.locator(".lh-balance").innerText().catch(() => "");
  bigBal.trim() === "GHS 0"
    ? ok("PROMPT: include empties balance → cycle restarts", bigBal.trim())
    : fail("PROMPT: balance after include", JSON.stringify(bigBal));

  // ── the date the admin picks on the deposit form is the date on record ──
  await page.locator('button:has-text("Back to accounts")').click({ timeout: 8000 });
  await page.waitForTimeout(400);
  await page.locator('input[placeholder="Search member name or ID…"]').fill("Sena");
  await page.waitForTimeout(400);
  await page.locator(".st-member").first().click({ timeout: 8000 });
  await page.waitForTimeout(400);
  await page.locator('button:has-text("+ Deposit")').first().click({ timeout: 8000 });
  await page.locator('.modal input[type="number"]').fill("20");
  await page.locator('.modal input[type="date"]').fill("2026-11-15");
  await page.locator('button:text-is("Confirm")').click();
  await page.getByText("Transaction of GHS 20 recorded").waitFor({ state: "visible", timeout: 15000 });
  await page.waitForTimeout(400);
  const dateCell = await page.locator('td:has-text("2026-11-15")').first().isVisible().catch(() => false);
  dateCell
    ? ok("DATE: picked deposit date lands on the record", "2026-11-15 shown in the grid")
    : fail("DATE: deposit date", "picked date not on the grid");

  // ── Admin Income stat = every earned cut (2 includes + 1 completion = GHS 30) ──
  await page.locator('button:has-text("Back to accounts")').click({ timeout: 8000 });
  await page.waitForTimeout(500);
  const adminIncome = await page
    .locator(".stat-card", { hasText: "Admin Income" })
    .locator(".stat-value")
    .innerText()
    .catch(() => "");
  adminIncome.trim() === "GHS 30"
    ? ok("CONNECTED: Admin Income stat = all earned cuts", adminIncome.trim())
    : fail("CONNECTED: Admin Income stat", JSON.stringify(adminIncome));

  // ── Reports income: include + completion + include = exactly3 rows ──
  await nav("Reports");
  await page.locator('button:text-is("Income")').first().click({ timeout: 8000 });
  await page.waitForTimeout(500);
  const finalCutRows = await page.locator('td:has-text("Savings Admin Cut")').count();
  finalCutRows === 3
    ? ok("CONNECTED: Reports income holds every cut", `rows=${finalCutRows}`)
    : fail("CONNECTED: income rows", `expected 3, got ${finalCutRows}`);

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
