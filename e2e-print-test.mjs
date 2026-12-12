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
  if (m.type() !== "error") return;
  const url = (typeof m.location === "function" && m.location()?.url) || "";
  // The broken-photo probe deliberately requests a file the mock 404s —
  // that request failing IS the fallback path under test, not an app error.
  if (url.includes("missing.svg")) return;
  errors.push("console: " + m.text());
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
  try {
    await page.getByText("Kovon", { exact: true }).first().waitFor({ state: "visible", timeout: 5000 });
    ok("BRAND: sidebar shows Kovon");
  } catch { fail("BRAND: sidebar", "Kovon not visible"); }

  // ── SETTINGS: per-name logo upload flow ──
  console.log("STEP: settings → custom name + logo upload");
  await nav("Settings");
  await page.waitForTimeout(500);
  // Kovon seed ships both print names configured → both logo buttons visible
  let logoBtns = await page.locator("button").filter({ hasText: /(?:Set|Change) (?:loan|savings) logo/ }).count();
  logoBtns === 2
    ? ok("KOVON: loan & savings logo buttons shown (print names configured)")
    : fail("KOVON: logo buttons", `expected 2, got ${logoBtns}`);

  // per-field gating: clearing the loans name hides ONLY its button
  const loansNameInput = page.locator('label:text-is("Loans Printout Name") + input');
  await loansNameInput.fill("");
  await page.waitForTimeout(300);
  const loanBtnsCleared = await page.locator('button:has-text("loan logo")').count();
  const savingsBtnsCleared = await page.locator('button:has-text("savings logo")').count();
  loanBtnsCleared === 0 && savingsBtnsCleared > 0
    ? ok("SETTINGS: clearing a print name hides only its own logo button")
    : fail("SETTINGS: per-field gating", `loan=${loanBtnsCleared} savings=${savingsBtnsCleared}`);
  await loansNameInput.fill("Kovon Micro-Credit Enterprise");
  await page.waitForTimeout(300);
  logoBtns = await page.locator('button:has-text("loan logo")').count();
  logoBtns > 0
    ? ok("SETTINGS: loan logo button returns when name is set")
    : fail("SETTINGS: logo button", "not shown after name set");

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
  // splash holds the login screen for ~2s — wait until EITHER the login form
  // (session gone) or the sidebar (session persisted) exists, then branch
  await page.waitForSelector('input[placeholder="Username"], button:has-text("Activity Log")', { timeout: 15000 }).catch(() => {});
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
  html.includes("Kovon Micro-Credit Enterprise")
    ? ok("LOANS: schedule printed under Kovon Micro-Credit name")
    : fail("LOANS: print name", "Kovon Micro-Credit Enterprise missing from schedule");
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
  await page.locator('button:text-is("Cancel")').first().click({ timeout: 8000 }); // form page: Cancel (untouched → silent)
  await page.waitForTimeout(400);
  (await page.locator('[data-testid="loan-form-page"]').count()) === 0 &&
  (await page.locator('button:has-text("New Loan")').first().isVisible().catch(() => false))
    ? ok("LOANS: Cancel returns to the loans list")
    : fail("LOANS: cancel from form", "form page still visible / list not restored");

  // ── PROCESSING FEE: Settings default → loan → confirm at approval → income ──
  console.log("STEP: processing fee → settings default");
  await nav("Settings");
  await page.locator('button:text-is("Financial")').click({ timeout: 8000 });
  await page.waitForTimeout(300);
  await page.locator('label:has-text("Processing Fee (GHS)") + input').fill("50", { timeout: 8000 });
  await page.locator('label:has-text("Owner\'s Capital (GHS)") + input').fill("5000", { timeout: 8000 });
  await page.locator('button:has-text("Save")').first().click({ timeout: 8000 });
  try {
    await page.getByText("Settings saved!", { exact: false }).waitFor({ state: "visible", timeout: 5000 });
    ok("FEE: settings default saved");
  } catch {
    fail("FEE: settings save", "toast 'Settings saved!' not shown");
  }

  console.log("STEP: processing fee → flat loan → confirm dialog → income");
  await nav("Loans");
  await page.locator('button:has-text("New Loan")').first().click({ timeout: 8000 });
  await page.waitForTimeout(600);
  const feeType1 = await page.locator('label:has-text("Processing fee") + div select').inputValue();
  const feeVal1 = await page.locator('input[placeholder="0 = no fee"]').inputValue();
  const feePrev1 = await page.locator('text=Fee at approval').innerText().catch(() => "");
  feeType1 === "flat" && feeVal1 === "50" && feePrev1.includes("GHS 50")
    ? ok("FEE: form prefills Settings default, preview GHS 50")
    : fail("FEE: fee prefill", `type=${feeType1} value=${feeVal1} preview=${feePrev1}`);
  await page.locator(".m-select-input").click();
  await page.locator(".m-select-input").fill("Kofi", { timeout: 8000 });
  await page.waitForTimeout(400);
  await page.locator('.m-select-item:has-text("Kofi")').first().click({ timeout: 8000 });
  await page.locator('input[placeholder="e.g. 5000"]').fill("1000");
  await page.locator('input[placeholder="Default: 18%"]').fill("10");
  await page.locator('input[placeholder="e.g. 12 months"]').fill("6");

  // ★ Flat quote equality: identical terms must quote identically weekly & monthly
  await page.locator('input[placeholder="e.g. 5000"]').fill("2000");
  await page.locator('input[placeholder="e.g. 12 months"]').fill("4");
  await page.locator('select:has(option[value="flat_rate_monthly"])').selectOption("flat_rate_monthly");
  await page.locator('select:has(option[value="per_month"])').selectOption("per_month");
  const readQuote = async () =>
    (await page.locator('text=/Total repayable:/').allInnerTexts().catch(() => [])).find(t => t.includes("GHS")) || "";
  try {
    await page.waitForFunction(() => document.body.innerText.includes("2,800"), null, { timeout: 6000 });
    const monthlyQuote = await readQuote();
    await page.locator('select:has(option[value="flat_rate_weekly"])').selectOption("flat_rate_weekly");
    await page.locator('select:has(option[value="per_week"])').selectOption("per_week");
    await page.waitForFunction(() => document.body.innerText.includes("Weekly repayment"), null, { timeout: 6000 });
    const weeklyQuote = await readQuote();
    monthlyQuote.includes("2,800") && weeklyQuote.includes("2,800")
      ? ok("QUOTE: flat weekly and monthly both quote 2,800 (2,000 / 4 periods / 10%)")
      : fail("QUOTE: flat quote equality", `monthly="${monthlyQuote}" weekly="${weeklyQuote}"`);
  } catch {
    fail("QUOTE: flat quote equality", "preview never showed GHS 2,800");
  }
  // restore the fee-loan parameters: 1,000 / 10% / 6 periods, flat monthly whole-term
  await page.locator('input[placeholder="e.g. 5000"]').fill("1000");
  await page.locator('input[placeholder="e.g. 12 months"]').fill("6");
  await page.locator('select:has(option[value="flat_rate_monthly"])').selectOption("flat_rate_monthly");
  await page.locator('select:has(option[value="whole_term"])').selectOption("whole_term");

  await page.locator('button:has-text("Submit Application")').click({ timeout: 8000 });
  try {
    await page.getByText("Loan application submitted!", { exact: false }).waitFor({ state: "visible", timeout: 5000 });
    ok("FEE: flat loan created");
  } catch {
    fail("FEE: flat loan creation", "toast not shown");
  }
  await page.locator('input[placeholder="Search member or loan ID…"]').fill("Kofi", { timeout: 8000 });
  await page.waitForTimeout(300);

  // ── pending Loan Details: right figures + schedule preview before approval ──
  await page.locator('table button:has-text("Details")').first().click({ timeout: 8000 });
  await page.waitForTimeout(600);
  const rowVal = (label) =>
    page
      .locator(`span:text-is("${label}")`)
      .first()
      .locator("xpath=following-sibling::span[1]")
      .innerText()
      .catch(() => "");
  const calcRow = await rowVal("Type & calculation");
  const rateRow = await rowVal("Interest rate");
  const termRow = await rowVal("Term");
  calcRow.includes("Flat Rate – Monthly") &&
  calcRow.includes("Whole loan term") &&
  rateRow.trim() === "10%" &&
  termRow.includes("6")
    ? ok("PENDING: detail shows type+calculation, rate and term")
    : fail("PENDING: detail rows", `calc="${calcRow}" rate="${rateRow}" term="${termRow}"`);
  const totalRow = await rowVal("Total repayable");
  const repaidRow = await rowVal("Repaid");
  const progressRow = await rowVal("Progress");
  totalRow.includes("1,100") && repaidRow === "Not started" && progressRow === "Not started"
    ? ok("PENDING: figures tell the truth — total as quoted, nothing repaid yet")
    : fail("PENDING: pending figures", `total="${totalRow}" repaid="${repaidRow}" progress="${progressRow}"`);
  await page.locator('button:has-text("Load Repayment Schedule")').click({ timeout: 8000 });
  try {
    await page.getByText("nothing is booked yet", { exact: false }).waitFor({ state: "visible", timeout: 6000 });
    ok("PENDING: schedule preview loads before approval");
  } catch {
    fail("PENDING: schedule preview", "banner not shown after Load");
  }
  const prevRows = await page.locator('table:has-text("Due Date") tbody tr').count();
  prevRows === 6
    ? ok("PENDING: preview lists every period (6 rows)")
    : fail("PENDING: preview rows", `expected 6, got ${prevRows}`);
  await page.mouse.click(8, 8); // close the detail modal
  await page.waitForTimeout(400);

  await page.locator('table button:has-text("Approve")').first().click({ timeout: 8000 });
  const feeDlg = page.locator('[data-testid="fee-confirm"]');
  try {
    await feeDlg.waitFor({ state: "visible", timeout: 6000 });
    const dlgTxt = await feeDlg.innerText();
    dlgTxt.includes("GHS 50")
      ? ok("FEE: approval dialog shows GHS 50")
      : fail("FEE: dialog amount", dlgTxt.replace(/\s+/g, " ").slice(0, 160));
    await feeDlg.locator('button:has-text("Confirm")').click();
    try {
      await page.getByText("Loan approved! Processing fee GHS 50 recorded as income.", { exact: false })
        .waitFor({ state: "visible", timeout: 6000 });
      ok("FEE: confirm records GHS 50 income, loan approved");
    } catch {
      fail("FEE: confirm approve", "fee approval toast not shown");
    }
  } catch {
    fail("FEE: fee-confirm dialog", "did not appear for the flat-fee loan");
  }

  // detail modal shows the fee as collected
  await page.locator('button:has-text("Active")').first().click({ timeout: 8000 });
  await page.waitForTimeout(400);
  await page.locator('table button:has-text("Details")').first().click({ timeout: 8000 });
  await page.waitForTimeout(600);
  const detFeeTxt = await page
    .locator('span:has-text("Processing fee")').first()
    .locator('xpath=following-sibling::span[1]')
    .innerText().catch(() => "");
  detFeeTxt.includes("GHS 50") && detFeeTxt.includes("collected")
    ? ok("FEE: loan detail shows fee collected")
    : fail("FEE: detail fee row", detFeeTxt || "row not found");
  await page.mouse.click(8, 8); // close detail modal
  await page.waitForTimeout(400);

  console.log("STEP: processing fee → percent override per loan");
  await page.locator('button:has-text("New Loan")').first().click({ timeout: 8000 });
  await page.waitForTimeout(600);
  await page.locator('label:has-text("Processing fee") + div select').selectOption("percent");
  await page.locator('input[placeholder="0 = no fee"]').fill("2");
  await page.locator(".m-select-input").click();
  await page.locator(".m-select-input").fill("Kofi", { timeout: 8000 });
  await page.waitForTimeout(400);
  await page.locator('.m-select-item:has-text("Kofi")').first().click({ timeout: 8000 });
  await page.locator('input[placeholder="e.g. 5000"]').fill("1000");
  await page.locator('input[placeholder="Default: 18%"]').fill("10");
  await page.locator('input[placeholder="e.g. 12 months"]').fill("6");
  await page.waitForTimeout(300);
  const feePrev2 = await page.locator('text=Fee at approval').innerText().catch(() => "");
  feePrev2.includes("GHS 20")
    ? ok("FEE: percent override previews GHS 20 (2% × 1000)")
    : fail("FEE: percent preview", feePrev2);
  await page.locator('button:has-text("Submit Application")').click({ timeout: 8000 });
  await page.waitForTimeout(1000);
  await page.locator('input[placeholder="Search member or loan ID…"]').fill("Kofi", { timeout: 8000 });
  await page.waitForTimeout(300);
  await page.locator('table button:has-text("Approve")').first().click({ timeout: 8000 });
  try {
    await feeDlg.waitFor({ state: "visible", timeout: 6000 });
    const dlgTxt2 = await feeDlg.innerText();
    dlgTxt2.includes("GHS 20")
      ? ok("FEE: percent approval dialog shows GHS 20")
      : fail("FEE: percent dialog amount", dlgTxt2.replace(/\s+/g, " ").slice(0, 160));
    await feeDlg.locator('button:has-text("Confirm")').click();
    // gate: wait for this approval to finish before the zero-fee loan
    await page.getByText("Loan approved! Processing fee GHS 20 recorded as income.", { exact: false })
      .waitFor({ state: "visible", timeout: 6000 }).catch(() => {});
  } catch {
    fail("FEE: percent fee-confirm dialog", "did not appear for the percent-fee loan");
  }

  console.log("STEP: processing fee → zero-fee loan approves with no dialog");
  await page.locator('button:has-text("New Loan")').first().click({ timeout: 8000 });
  await page.waitForTimeout(600);
  await page.locator('input[placeholder="0 = no fee"]').fill("0");
  await page.locator(".m-select-input").click();
  await page.locator(".m-select-input").fill("Kofi", { timeout: 8000 });
  await page.waitForTimeout(400);
  await page.locator('.m-select-item:has-text("Kofi")').first().click({ timeout: 8000 });
  await page.locator('input[placeholder="e.g. 5000"]').fill("1000");
  await page.locator('input[placeholder="Default: 18%"]').fill("10");
  await page.locator('input[placeholder="e.g. 12 months"]').fill("6");
  await page.locator('button:has-text("Submit Application")').click({ timeout: 8000 });
  await page.waitForTimeout(1000);
  await page.locator('input[placeholder="Search member or loan ID…"]').fill("Kofi", { timeout: 8000 });
  await page.waitForTimeout(300);
  // clear every prior toast so the poll below only sees this approval's toast
  await page.getByText("Loan application submitted!", { exact: false }).first()
    .waitFor({ state: "detached", timeout: 6000 }).catch(() => {});
  await page.getByText("Loan approved", { exact: false }).first()
    .waitFor({ state: "detached", timeout: 6000 }).catch(() => {});
  const pendingApproveBtns = await page.locator('table button:has-text("Approve")').count();
  await page.locator('table button:has-text("Approve")').first().click({ timeout: 8000 });
  // poll the toast (unique z-index:9999) — captures success OR error text
  const toastEl = page.locator('div[style*="z-index: 9999"]');
  let toastNow = "";
  const zDeadline = Date.now() + 6500;
  while (Date.now() < zDeadline) {
    toastNow = await toastEl.innerText().catch(() => "");
    if (toastNow.trim().length > 0) break;
    await page.waitForTimeout(250);
  }
  const dlgCount3 = await feeDlg.count();
  const approvedDirect = toastNow.includes("Loan approved! Schedule generated.");
  approvedDirect && dlgCount3 === 0
    ? ok("FEE: zero-fee loan approves with NO dialog")
    : fail("FEE: zero-fee approve", `pendingBtns=${pendingApproveBtns} dialogs=${dlgCount3} toast="${toastNow.slice(0, 140)}"`);

  console.log("STEP: processing fee → income rows in Reports");
  await nav("Reports");
  await page.locator("button").filter({ hasText: /^Income$/ }).first().click({ timeout: 8000 });
  await page.waitForTimeout(800);
  // Scope to TODAY's rows: the two approvals book with today's date, while the
  // seeded active-loan fees are historical (November) and must not be counted.
  const todayStr = new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  const feeRows = await page
    .locator("tr")
    .filter({ hasText: "Loan Processing Fee" })
    .filter({ hasText: todayStr })
    .count();
  feeRows === 2
    ? ok("FEE: income holds 2 Loan Processing Fee rows")
    : fail("FEE: fee income rows", `expected 2 today-dated rows, got ${feeRows} (today=${todayStr})`);
  const feeRowTexts = await page.locator('tr:has-text("Loan Processing Fee")').allInnerTexts().catch(() => []);
  const hasFlatAmt = feeRowTexts.some((t) => t.includes("GHS 50"));
  const hasPctAmt = feeRowTexts.some((t) => t.includes("GHS 20"));
  hasFlatAmt && hasPctAmt
    ? ok("FEE: fee amounts recorded (GHS 50 + GHS 20)")
    : fail("FEE: fee amounts", feeRowTexts.join(" | ").slice(0, 200));

  // ── EDIT PENDING: applications stay editable until approval ──
  console.log("STEP: edit pending application");
  await nav("Loans");
  await page.locator('input[placeholder="Search member or loan ID…"]').fill("", { timeout: 8000 });
  await page.locator('button:has-text("Pending")').first().click({ timeout: 8000 });
  await page.waitForTimeout(400);
  const editRow = page.locator('tr:has-text("L-2026-MB90AA")');
  await editRow.locator('button:text-is("Edit")').first().click({ timeout: 8000 });
  await page.waitForTimeout(500);
  const editTitle = await page.locator("h2").filter({ hasText: "Edit Loan Application" }).count();
  const prefilledAmt = await page.locator('input[placeholder="e.g. 5000"]').inputValue().catch(() => "");
  editTitle > 0 && prefilledAmt === "1200"
    ? ok("EDIT: edit form opens prefilled", `amount ${prefilledAmt}`)
    : fail("EDIT: open prefilled", `title=${editTitle} amount="${prefilledAmt}"`);
  await page.locator('input[placeholder="e.g. 5000"]').fill("1500");
  await page.locator('button:has-text("Save Changes")').click({ timeout: 8000 });
  try {
    await page.getByText("Loan application updated!", { exact: false }).waitFor({ state: "visible", timeout: 5000 });
    ok("EDIT: pending application saved");
  } catch {
    fail("EDIT: save", "toast 'Loan application updated!' not shown");
  }
  await page.waitForTimeout(400);
  const editedRowText = await editRow.innerText().catch(() => "");
  // the table row carries the new principal…
  editedRowText.includes("1,500")
    ? ok("EDIT: table row shows the new principal (GHS 1,500)", editedRowText.replace(/\s+/g, " ").slice(0, 120))
    : fail("EDIT: row principal", editedRowText.replace(/\s+/g, " ").slice(0, 160));
  // …and the detail modal must quote the recomputed total (1500 + 2% × 6 = 1680)
  await editRow.locator('button:has-text("Details")').first().click({ timeout: 8000 });
  await page.waitForTimeout(500);
  const totalAfterEdit = await rowVal("Total repayable");
  totalAfterEdit.includes("1,680")
    ? ok("EDIT: detail quotes the updated total (GHS 1,680)")
    : fail("EDIT: updated total", `total="${totalAfterEdit}"`);
  await page.locator('button:text-is("Close")').first().click({ timeout: 8000 }).catch(() => {});

  // ── LOANS → TRANSACTIONS: payment ledger tab (mirrors Savings) ──
  console.log("STEP: loans → transactions ledger");
  await page.locator('[data-testid="tab-loans-transactions"]').click({ timeout: 8000 });
  const payTable = page.locator('[data-testid="loans-payments-table"]');
  await payTable.waitFor({ state: "visible", timeout: 6000 });
  const payRows = await payTable.locator("tbody tr").count();
  payRows >= 1
    ? ok("LOANS-TX: payments ledger opens with rows", `${payRows} rows`)
    : fail("LOANS-TX: ledger", `rows=${payRows}`);
  const payHead = (await payTable.locator("thead").innerText().catch(() => "")).toLowerCase();
  payHead.includes("receipt") && payHead.includes("principal") &&
  payHead.includes("interest") && payHead.includes("balance after")
    ? ok("LOANS-TX: full ledger columns (receipt · principal · interest · balance)")
    : fail("LOANS-TX: columns", payHead.slice(0, 140));
  // search narrows to the seeded receipt (unique across the run)
  const paySearch = page.locator('[data-testid="loans-transactions"] input[placeholder*="Search"]');
  await paySearch.fill("RCP-000001");
  await page.waitForTimeout(400);
  const narrowed = await payTable.locator("tbody tr").count();
  narrowed === 1
    ? ok("LOANS-TX: search narrows to matching receipt")
    : fail("LOANS-TX: search", `rows=${narrowed} (expected 1)`);
  await paySearch.fill("");
  await page.waitForTimeout(300);
  await page.locator('button:has-text("Active")').first().click({ timeout: 8000 });

  // ── FORM PAGE: full-screen loans form — navigation, validation, discard ──
  console.log("STEP: loans form page → nav, validation, discard");
  await nav("Loans");
  await page.locator('button:has-text("New Loan")').first().click({ timeout: 8000 });
  await page.waitForTimeout(500);
  const formOpen = await page.locator('[data-testid="loan-form-page"]').count();
  const listHidden = (await page.locator('button:has-text("New Loan")').count()) === 0;
  formOpen === 1 && listHidden
    ? ok("FORM: opens as a dedicated page, list replaced")
    : fail("FORM: page open", `form=${formOpen} newListBtnHidden=${listHidden}`);
  // validation: empty submit keeps the form open and explains what's missing
  await page.locator('button:has-text("Submit Application")').click({ timeout: 8000 });
  try {
    await page.getByText("Select member and enter amount", { exact: false }).first().waitFor({ state: "visible", timeout: 4000 });
    ok("FORM: validation blocks empty submit");
  } catch {
    fail("FORM: validation", "missing-field toast not shown");
  }
  // dirty → Back asks before discarding; dialog Cancel keeps the form
  await page.locator('input[placeholder="e.g. 5000"]').fill("999");
  await page.locator('button:has-text("← Back")').click({ timeout: 8000 });
  try {
    await page.getByText("Discard this application?", { exact: false }).waitFor({ state: "visible", timeout: 4000 });
    ok("FORM: dirty Back shows discard confirmation");
  } catch {
    fail("FORM: discard prompt", "confirm dialog not shown");
  }
  await page.locator('[data-testid="confirm-dialog"] button:text-is("Cancel")').click({ timeout: 8000 });
  await page.waitForTimeout(300);
  (await page.locator('[data-testid="loan-form-page"]').count()) === 1
    ? ok("FORM: dialog Cancel keeps the form open")
    : fail("FORM: dialog cancel", "form closed unexpectedly");
  // Back again → Confirm discards and the list comes back
  await page.locator('button:has-text("← Back")').click({ timeout: 8000 });
  await page.locator('[data-testid="confirm-dialog"] button:text-is("Confirm")').click({ timeout: 8000 });
  await page.waitForTimeout(400);
  (await page.locator('[data-testid="loan-form-page"]').count()) === 0 &&
  (await page.locator('button:has-text("New Loan")').first().isVisible().catch(() => false))
    ? ok("FORM: Confirm discards and returns to the list")
    : fail("FORM: discard", "did not return to the loans list");

  // ── PICKER PHOTOS: member picker shows photos with clean fallbacks ──
  console.log("STEP: member picker → photos + fallbacks");
  await page.locator('button:has-text("New Loan")').first().click({ timeout: 8000 });
  await page.waitForTimeout(400);
  await page.locator(".m-select-input").click();
  await page.waitForTimeout(600);
  const adjoaImg = page.locator('.m-select-item:has-text("Adjoa Owusu") img');
  const photoLoaded = await adjoaImg.first().evaluate((img) => img.complete && img.naturalWidth > 0).catch(() => false);
  photoLoaded
    ? ok("PICKER: member photo loads (seed.svg via file API)")
    : fail("PICKER: member photo", "Adjoa's photo img missing or not loaded");
  // missing file → onError → coloured initials instead of a broken image
  try {
    await page.waitForFunction(() => {
      const item = [...document.querySelectorAll(".m-select-item")].find((el) => el.textContent.includes("Kwabena Osei"));
      return item && !item.querySelector("img");
    }, null, { timeout: 5000 });
    ok("PICKER: broken photo falls back to initials");
  } catch {
    fail("PICKER: broken-photo fallback", "img never fell back to initials");
  }
  // member with no photo on file → initials from the start
  const kojoImg = await page.locator('.m-select-item:has-text("Kojo Antwi") img').count();
  kojoImg === 0
    ? ok("PICKER: no-photo member shows initials")
    : fail("PICKER: no-photo fallback", `unexpected img count ${kojoImg}`);
  // pristine form → Cancel closes silently (no prompt)
  await page.locator('button:text-is("Cancel")').first().click({ timeout: 8000 });
  await page.waitForTimeout(300);
  (await page.locator('[data-testid="loan-form-page"]').count()) === 0
    ? ok("FORM: untouched form cancels silently")
    : fail("FORM: silent cancel", "form still open");

  // ── REPORTS ──
  await nav("Reports");
  // period presets are always visible at the top of Reports (any tab)
  const presetOpts = (await page.locator('select[aria-label="Report filter mode"] option').allInnerTexts()).join("|");
  presetOpts.includes("All time") && presetOpts.includes("This month") &&
  presetOpts.includes("Last 3 months") && presetOpts.includes("Last 5 months") &&
  presetOpts.includes("This year") && presetOpts.includes("Last year")
    ? ok("REPORTS: period presets available (this month / 3 / 5 / years)")
    : fail("REPORTS: presets", presetOpts.slice(0, 160));
  // range capability on the Reports filter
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
  html2.includes("Kovon Susu Enterprise") && html2.includes("data:image/png;base64")
    ? ok("REPORTS: savings doc carries Kovon Susu branding")
    : fail("REPORTS: savings branding", "Susu name or logo missing from savings report");
  html2.includes("1 Jan 2020") && html2.includes("31 Dec 2030")
    ? ok("REPORTS: custom range label printed", "period shows 1 Jan 2020 – 31 Dec 2030")
    : fail("REPORTS: range label missing", html2.slice(0, 220));
  await popup2.close();

  // print menu covers income + revenue documents
  await page.locator('button:has-text("Print reports")').click({ timeout: 8000 });
  dialog = await openDialog();
  const hasIncomeDoc = await dialog.locator('.pp-item:has-text("Income report")').count();
  const hasRevenueDoc = await dialog.locator('.pp-item:has-text("Revenue report")').count();
  hasIncomeDoc === 1 && hasRevenueDoc === 1
    ? ok("REPORTS: print menu offers income & revenue reports")
    : fail("REPORTS: print menu", `income=${hasIncomeDoc} revenue=${hasRevenueDoc}`);

  const [popup3] = await Promise.all([
    page.waitForEvent("popup", { timeout: 12000 }),
    dialog.locator('.pp-item:has-text("Income report")').click(),
  ]);
  await popup3.waitForLoadState("domcontentloaded", { timeout: 12000 });
  const html3 = await popup3.content();
  (await popup3.title()) === "Income Statement" && html3.includes("Kovon Enterprise") && html3.includes("Net surplus")
    ? ok("REPORTS: income report document", `len=${html3.length}`)
    : fail("REPORTS: income doc", `title=${await popup3.title()} len=${html3.length}`);
  html3.includes("1 Jan 2020") && html3.includes("31 Dec 2030")
    ? ok("REPORTS: income print carries the custom range")
    : fail("REPORTS: income range label", html3.slice(0, 220));
  await popup3.close();

  await page.locator('button:has-text("Print reports")').click({ timeout: 8000 });
  dialog = await openDialog();
  const [popup4] = await Promise.all([
    page.waitForEvent("popup", { timeout: 12000 }),
    dialog.locator('.pp-item:has-text("Revenue report")').click(),
  ]);
  await popup4.waitForLoadState("domcontentloaded", { timeout: 12000 });
  const html4 = await popup4.content();
  (await popup4.title()) === "Revenue Report" && html4.includes("Revenue by month") && html4.includes("January")
    ? ok("REPORTS: revenue report document", `len=${html4.length}`)
    : fail("REPORTS: revenue doc", `title=${await popup4.title()} len=${html4.length}`);
  html4.includes("1 Jan 2020") && html4.includes("31 Dec 2030")
    ? ok("REPORTS: revenue print carries the custom range")
    : fail("REPORTS: revenue range label", html4.slice(0, 220));
  await popup4.close();

  // CSV export covers every scope
  await page.locator('button:has-text("Export CSV")').click({ timeout: 8000 });
  dialog = await openDialog();
  n = await dialog.locator(".pp-item").count();
  n === 5 ? ok("REPORTS: CSV menu covers all 5 scopes") : fail("REPORTS: CSV menu", `got ${n} (want 5)`);
  const [dl] = await Promise.all([
    page.waitForEvent("download", { timeout: 10000 }),
    dialog.locator('.pp-item:has-text("Income statement")').click(),
  ]);
  dl.suggestedFilename().endsWith(".csv")
    ? ok("REPORTS: CSV download", dl.suggestedFilename())
    : fail("REPORTS: CSV download", dl.suggestedFilename());

  // ── BALANCE SHEET: derived statements must genuinely balance ──
  console.log("STEP: balance sheet → books balance");
  await page.locator('button:text-is("Balance")').click({ timeout: 8000 });
  await page.waitForTimeout(500);
  try {
    await page.getByText("Books balance", { exact: false }).first().waitFor({ state: "visible", timeout: 6000 });
    ok("BALANCE: balance sheet shows 'Books balance'");
  } catch {
    fail("BALANCE: books-balance check", "banner not shown");
  }
  const bsRow = (label) =>
    page.locator(`span:text-is("${label}")`).first().locator("xpath=following-sibling::span[1]").innerText().catch(() => "");
  const bsCash = await bsRow("Cash & bank");
  const bsRecv = await bsRow("Loans receivable");
  const bsSav = await bsRow("Members' savings");
  const bsCap = await bsRow("Owner's capital");
  bsCash.includes("GHS") && bsRecv.includes("GHS") && bsSav.includes("GHS") && bsCap.includes("5,000")
    ? ok("BALANCE: assets, liabilities and capital rows present", `capital ${bsCap}`)
    : fail("BALANCE: sheet rows", `cash="${bsCash}" recv="${bsRecv}" sav="${bsSav}" cap="${bsCap}"`);

  // ── SAVINGS: picker opens, Escape closes ──
  await nav("Savings");
  console.log("STEP: savings → Transactions tab");
  await page.locator('button:text-is("Transactions")').first().click({ timeout: 8000 });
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

  // ── FULL WITHDRAWAL: cut prompt → include → income; balance empties, cycle continues ──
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
  cutTxt.includes("Withdraw full balance?") &&
  cutTxt.includes("Deduct admin's cut — pay GHS 40") &&
  cutTxt.includes("Don't deduct admin's cut — pay GHS 50")
    ? ok("CUT: prompt offers deduct / don't-deduct with correct amounts", "pay GHS 40 (deduct) / GHS 50 (don't)")
    : fail("CUT: prompt content", cutTxt.replace(/\s+/g, " ").slice(0, 220));

  await cutPrompt.locator('[data-testid="cut-include"]').click();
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

  // balance is 0 but the cycle stays open: the next deposit continues at slot 6
  await page.locator('button:has-text("+ Deposit")').first().click({ timeout: 8000 });
  await page.locator('.modal input[type="number"]').fill("10");
  await page.locator('button:text-is("Confirm")').click();
  await page.waitForTimeout(1000);
  const chipTxt = await page.locator(".hero-chip", { hasText: "/31" }).innerText().catch(() => "");
  /· 6\/31/.test(chipTxt)
    ? ok("CUT: balance-0 keeps the cycle open — next deposit is slot 6", chipTxt)
    : fail("CUT: cycle continuation", JSON.stringify(chipTxt));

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
  exclTxt.includes("Don't deduct admin's cut — pay GHS 20")
    ? ok("CUT: don't-deduct option offers the full amount", "pay GHS 20 (full balance)")
    : fail("CUT: exclude option", exclTxt.replace(/\s+/g, " ").slice(0, 200));
  await exclPrompt.locator('[data-testid="cut-exclude"]').click();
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
  // Carry-forward: this cycle's Total column must open on cycle 1's client
  // total (230) + the first deposit (10) — not restart at 10.
  const carryCell = await page.locator(".total-cell").first().innerText().catch(() => "");
  carryCell.includes("240")
    ? ok("CARRY: cycle Total continues from prior cycles (230 + 10 = 240)", carryCell.trim())
    : fail("CARRY: first grid Total cell", JSON.stringify(carryCell));
  await page.locator('button:has-text("− Withdraw")').first().click({ timeout: 8000 });
  await page.locator('.modal input[type="number"]').fill("360");
  await page.locator('button:text-is("Confirm")').click();
  const bigPrompt = page.locator('[data-testid="cut-confirm"]');
  await bigPrompt.waitFor({ state: "visible", timeout: 8000 });
  const bigTxt = await bigPrompt.innerText();
  bigTxt.includes("Withdraw full balance?") &&
  bigTxt.includes("Deduct admin's cut — pay GHS 350") &&
  bigTxt.includes("Don't deduct admin's cut — pay GHS 360")
    ? ok("PROMPT: full withdrawal asks about the cut", "pay GHS 350 (deduct) / GHS 360 (don't)")
    : fail("PROMPT: content", bigTxt.replace(/\s+/g, " ").slice(0, 220));
  await bigPrompt.locator('[data-testid="cut-include"]').click();
  await page.waitForTimeout(1400);
  const bigBal = await page.locator(".lh-balance").innerText().catch(() => "");
  bigBal.trim() === "GHS 0"
    ? ok("PROMPT: include empties balance (cycle stays open)", bigBal.trim())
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

  // ── ACCOUNTING: balances view is the default tab and it balances ──
  console.log("STEP: accounting → accounts balances");
  await nav("Accounting");
  try {
    await page.getByText("Books balance", { exact: false }).first().waitFor({ state: "visible", timeout: 6000 });
    ok("ACCOUNTING: accounts tab shows books-balance check");
  } catch {
    fail("ACCOUNTING: books-balance banner", "not shown (default tab not accounts?)");
  }
  const acCap = await bsRow("Owner's capital");
  const acCash = await bsRow("Cash & bank");
  const acRet = await bsRow("Retained earnings");
  acCap.includes("5,000") && acCash.includes("GHS") && acRet.includes("GHS")
    ? ok("ACCOUNTING: capital, cash and retained rows derived", `capital ${acCap}`)
    : fail("ACCOUNTING: account rows", `cap="${acCap}" cash="${acCash}" ret="${acRet}"`);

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

  // ── DAILY ACTIVITY: today cards + last-7-days table ──
  const dailyHead = await page.locator("h3", { hasText: "Daily Activity" }).first().isVisible().catch(() => false);
  dailyHead ? ok("DAILY: section present on dashboard") : fail("DAILY: section", "Daily Activity heading not found");
  const dailyTxCard = await page.getByText("Transactions Today", { exact: false }).count();
  const dailyIncCard = await page.getByText("Interest & Income Today", { exact: false }).count();
  const dailyRepCard = await page.getByText("Repayments Today", { exact: false }).count();
  dailyTxCard > 0 && dailyIncCard > 0 && dailyRepCard > 0
    ? ok("DAILY: today cards present (transactions, income, repayments)")
    : fail("DAILY: today cards", `tx=${dailyTxCard} inc=${dailyIncCard} rep=${dailyRepCard}`);
  const dailyRowsN = await page.locator('[data-testid="daily-activity-table"] tbody tr').count();
  dailyRowsN === 7
    ? ok("DAILY: last-7-days table shows 7 rows")
    : fail("DAILY: table rows", `got ${dailyRowsN}`);
  const dailyTxt = (await page.locator('[data-testid="daily-activity-table"]').innerText().catch(() => "")).toLowerCase();
  dailyTxt.includes("transaction value") && dailyTxt.includes("interest & income")
    ? ok("DAILY: table columns (count · value · income)")
    : fail("DAILY: table columns", dailyTxt.slice(0, 120));

  // ── CROSS-PAGE PARITY: Dashboard income card must equal Revenue analytics ──
  // (same window: month start → as-of today; must hold on any data set)
  console.log("STEP: dashboard ↔ revenue analytics parity");
  const dashCard = await page
    .locator(".stat-card-compact")
    .filter({ hasText: "Company Income" })
    .innerText()
    .catch(() => "");
  const dashM = dashCard.match(/GHS\s*[\d,]+(?:\.\d+)?/);
  await nav("Reports"); // revenue tab is the default landing tab
  const revKpi = await page
    .locator(".rev-kpi")
    .filter({ hasText: "Current month" })
    .locator(".rev-kpi-value")
    .innerText()
    .catch(() => "");
  const revM = revKpi.match(/GHS\s*[\d,]+(?:\.\d+)?/);
  dashM && revM && dashM[0].replace(/\s/g, "") === revM[0].replace(/\s/g, "")
    ? ok(`PARITY: dashboard income ${dashM[0]} == revenue current month ${revM[0]}`)
    : fail("PARITY: dashboard vs revenue", `dashboard="${dashM?.[0] ?? ""}" revenue="${revM?.[0] ?? ""}"`);

  // ── THREE-FEATURE: separate registries · balance lock · weekly split ──────
  console.log("STEP: registries, balance lock, weekly split");

  // ── A. Two independent customer registry PAGES (never tabs on one page) ──
  await nav("Loan Customers");
  (await page.locator("nav button", { hasText: /^Loan Customers$/ }).count()) === 1 &&
  (await page.locator("nav button", { hasText: /^Savings Customers$/ }).count()) === 1
    ? ok("REGISTRY: separate Loan/Savings Customers pages in the sidebar")
    : fail("REGISTRY: sidebar pages", "one of the two entries missing");

  // Create a SAVINGS customer carrying a GHS 100 opening balance —
  // the page itself decides the registry (no picker in the form)
  await nav("Savings Customers");
  await page.locator('button:has-text("New Customer")').first().click({ timeout: 8000 });
  await page.waitForSelector('h2:has-text("Register New Savings Customer")', { timeout: 5000 });
  await page.locator('input[placeholder="e.g. Kwame Asante"]').fill("Reg Save Member", { timeout: 5000 });
  await page.locator('input[placeholder="e.g. 0550-123456"]').fill("0999-777888");
  await page.locator('input[placeholder*="money held before the app"]').fill("100", { timeout: 5000 });
  await page.locator('button:has-text("Register Customer")').click();
  try {
    await page.waitForFunction(
      () => document.body.innerText.includes("Customer registered!"),
      null,
      { timeout: 8000 }
    );
    ok("REGISTRY: savings customer created with GHS 100 opening balance");
  } catch {
    fail("REGISTRY: create savings customer", "toast 'Customer registered!' not shown");
  }

  // Appears on its own Savings Customers page…
  await nav("Savings Customers");
  await page.locator('input[placeholder*="Search by name"]').fill("Reg Save");
  await page.waitForTimeout(400);
  (await page.locator("body").innerText()).includes("Reg Save Member")
    ? ok("REGISTRY: savings customer visible on Savings Customers page")
    : fail("REGISTRY: savings page", "Reg Save Member not found");

  // …and NEVER on the Loan Customers page
  await nav("Loan Customers");
  await page.locator('input[placeholder*="Search by name"]').fill("Reg Save");
  await page.waitForTimeout(400);
  !(await page.locator("body").innerText()).includes("Reg Save Member")
    ? ok("REGISTRY: savings customer hidden from Loan Customers page")
    : fail("REGISTRY: loan page", "savings-only customer leaked into Loan Customers");

  // Loans member picker: strict — only loan-tagged members ("loan"/"both");
  // legacy untagged and savings-only members are hidden
  await nav("Loans");
  await page.locator('button:has-text("New Loan")').first().click({ timeout: 8000 });
  await page.waitForSelector('.m-select-input', { timeout: 8000 });
  const msInput = page.locator('.m-select-input').first();
  await msInput.click();
  await msInput.fill("Kofi");
  await page.waitForTimeout(400);
  const loanTaggedShown = (await page.locator('.m-select-item:has-text("Kofi")').count()) > 0;
  await msInput.fill("Afua");
  await page.waitForTimeout(400);
  const legacyHidden = (await page.locator('.m-select-item:has-text("Afua")').count()) === 0;
  await msInput.fill("Reg Save");
  await page.waitForTimeout(400);
  const savingsHidden =
    (await page.locator('.m-select-item:has-text("Reg Save")').count()) === 0 &&
    (await page.locator('.m-select-empty').count()) > 0;
  loanTaggedShown && legacyHidden && savingsHidden
    ? ok("REGISTRY: Loans picker strict — loan-tagged shown, legacy & savings-only hidden")
    : fail("REGISTRY: Loans picker", `loanTagged=${loanTaggedShown} legacyHidden=${legacyHidden} savingsHidden=${savingsHidden}`);
  await page.locator('button:text-is("Cancel")').first().click({ timeout: 8000 });
  await page.waitForTimeout(400);

  // Loan Customers LIST is strict too: untagged legacy members live on the
  // Savings side only
  await nav("Loan Customers");
  await page.locator('input[placeholder*="Search by name"]').fill("Afua");
  await page.waitForTimeout(400);
  !(await page.locator("body").innerText()).includes("Afua Danso")
    ? ok("REGISTRY: Loan Customers list hides legacy untagged members")
    : fail("REGISTRY: loan list", "legacy untagged customer still visible");

  // The opening balance really shows on the Savings page (tx-derived)
  await nav("Savings");
  await page.waitForSelector('input[placeholder*="Search member name"]', { timeout: 8000 });
  await page.locator('input[placeholder*="Search member name"]').fill("Reg Save");
  await page.waitForTimeout(400);
  const regRow = page.locator("tr").filter({ hasText: "Reg Save Member" }).first();
  const regTxt = await regRow.innerText().catch(() => "");
  regTxt.includes("GHS 100")
    ? ok("REGISTRY: opening balance GHS 100 derived on Savings page")
    : fail("REGISTRY: opening on Savings page", regTxt.replace(/\n/g, " | ").slice(0, 120));

  // ── B. Balance lock: own-admin password gate ──
  // the customer lives on the Savings Customers page
  await nav("Savings Customers");
  await page.locator('input[placeholder*="Search by name"]').fill("Reg Save");
  await page.waitForTimeout(400);
  // desktop rows open the details sheet through the row's View button
  await page
    .locator("tr")
    .filter({ hasText: "Reg Save Member" })
    .locator('button:has-text("View")')
    .click({ timeout: 8000 });
  await page.waitForSelector('text=Account balance', { timeout: 8000 });
  const lockTxt = await page.locator("body").innerText();
  lockTxt.includes("GHS 100") && /\bLOCKED\b/.test(lockTxt)
    ? ok("LOCK: member details show GHS 100, balance locked")
    : fail("LOCK: initial state", `balance100=${lockTxt.includes("GHS 100")} locked=${/\bLOCKED\b/.test(lockTxt)}`);

  await page.locator('button:has-text("Edit balance")').click({ timeout: 5000 });
  await page.waitForSelector('input[placeholder="Your admin password"]', { timeout: 5000 });
  await page.locator('input[placeholder="Your admin password"]').fill("wrongpass");
  await page.locator('button:has-text("Unlock")').click();
  try {
    await page.waitForFunction(
      () => document.body.innerText.includes("Wrong password"),
      null,
      { timeout: 5000 }
    );
    ok("LOCK: wrong admin password denied");
  } catch {
    fail("LOCK: wrong password", "no denial message");
  }

  await page.locator('input[placeholder="Your admin password"]').fill("password");
  await page.locator('button:has-text("Unlock")').click();
  try {
    await page.waitForSelector('button:has-text("Save & Lock")', { timeout: 8000 });
    ok("LOCK: correct admin password unlocks the editor");
  } catch {
    fail("LOCK: correct password", "editor never appeared");
  }
  await page.locator('input[type="number"]').last().fill("150");
  await page.locator('button:has-text("Save & Lock")').click();
  try {
    await page.waitForFunction(
      () => document.body.innerText.includes("Balance saved and locked at GHS 150"),
      null,
      { timeout: 8000 }
    );
    ok("LOCK: balance saved to GHS 150 and re-locked");
  } catch {
    fail("LOCK: save & lock", "success toast not shown");
  }
  // editor must be gone and the locked button back before we assert
  await page.waitForSelector('button:has-text("Edit balance")', { timeout: 8000 }).catch(() => {});
  const afterLock = await page.locator("body").innerText();
  afterLock.includes("GHS 150") && afterLock.includes("Edit balance")
    ? ok("LOCK: details show GHS 150 with editor locked again")
    : fail("LOCK: post-save state", `g150=${afterLock.includes("GHS 150")} edit=${afterLock.includes("Edit balance")}`);

  // ── C. Whole-schedule monthly → 4 equal weekly payments ──
  // the details sheet's overlay blocks the sidebar — close it first
  await page.locator('.m-sheet-actions button:has-text("Close")').first().click({ timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(500);
  await nav("Loans");
  // desktop rows open the loan through the row's Details button
  await page
    .locator("tr")
    .filter({ hasText: "L-2026-KR82M1" })
    .locator('button:has-text("Details")')
    .first()
    .click({ timeout: 8000 });
  await page.waitForSelector('text=Loan Details — L-2026-KR82M1', { timeout: 8000 });
  // schedules load on demand through the Load button
  await page
    .locator('button:has-text("Load Repayment Schedule")')
    .first()
    .click({ timeout: 8000 })
    .catch(() => {});
  await page.waitForSelector('table:has-text("Due Date")', { timeout: 10000 });

  const splitBtn = page.locator('[data-testid="split-weekly-btn"]');
  if ((await splitBtn.count()) > 0) {
    await splitBtn.click();
    await page.waitForSelector('button:has-text("Confirm: split")', { timeout: 5000 });
    await page.locator('button:has-text("Confirm: split")').click();
    try {
      await page.waitForFunction(
        () => document.body.innerText.includes("weekly payments — totals unchanged"),
        null,
        { timeout: 10000 }
      );
      ok("SPLIT: 5 pending monthly installments → 20 weekly (toast confirms)");
    } catch {
      fail("SPLIT: success toast", "not shown");
    }
  } else {
    ok("SPLIT: already split on re-run (button correctly absent)");
  }

  await page.waitForTimeout(600);
  (await page.locator('[data-testid="split-weekly-btn"]').count()) === 0
    ? ok("SPLIT: split button gone after conversion")
    : fail("SPLIT: button state", "split button still visible");

  const schedRows = await page.locator('table:has-text("Due Date") tbody tr').count();
  schedRows === 21
    ? ok("SPLIT: schedule = 1 paid + 20 weekly rows")
    : fail("SPLIT: row count", `expected 21 rows, got ${schedRows}`);

  const schedTxt = await page.locator('table:has-text("Due Date")').innerText();
  schedTxt.includes("235.25") && schedTxt.includes("07 Jan 2027")
    ? ok("SPLIT: 941 → 4 × 235.25 weekly, due 7th (07 Jan 2027)")
    : fail("SPLIT: weekly values/dates", `has235=${schedTxt.includes("235.25")} hasDate=${schedTxt.includes("07 Jan 2027")}`);

  // Totals untouched: loan balance still GHS 4,709.00 (paid row never moved)
  const detailTxt = await page.locator('[data-testid="loan-details"], body').first().innerText().catch(() => "");
  (detailTxt.includes("4,709") || (await page.locator("body").innerText()).includes("4,709"))
    ? ok("SPLIT: loan balance unchanged (GHS 4,709.00)")
    : fail("SPLIT: balance drift", "loan balance no longer 4,709");

  // close the loan modal — its overlay would block every later sidebar click
  await page.locator('button:text-is("Close")').last().click({ timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(400);

  // ── TELLER FLOW: dedicated desk, strict gating, drawer, approvals ──
  console.log("STEP: teller flow");
  const tCtx = await browser.newContext();
  const tp = await tCtx.newPage();
  tp.on("pageerror", (e) => errors.push("pageerror(teller): " + e.message));
  await tp.goto(BASE, { waitUntil: "domcontentloaded", timeout: 20000 });
  await tp.fill('input[placeholder="Username"]', "teller@rant.com");
  await tp.fill('input[placeholder="Password"]', "password");
  await tp.click('button:has-text("Sign In")');
  await tp.waitForSelector('[data-testid="teller-dashboard"]', { timeout: 15000 });
  ok("TELLER: lands on dedicated Teller Desk");

  const qa = await tp.locator('[data-testid="teller-action-deposit"]').count();
  const qw = await tp.locator('[data-testid="teller-action-withdrawal"]').count();
  const qr = await tp.locator('[data-testid="teller-action-repayment"]').count();
  qa === 1 && qw === 1 && qr === 1
    ? ok("TELLER: quick actions (deposit / withdraw / repay)")
    : fail("TELLER: quick actions", `d=${qa} w=${qw} r=${qr}`);

  // strict gating — Loans page is read-only for tellers
  await tp.locator('nav button:has-text("Loans")').first().click();
  await tp.waitForTimeout(600);
  const nlBtn = await tp.locator('button:has-text("New Loan")').count();
  const apBtn = await tp.locator('button:has-text("Approve")').count();
  const payBtn = await tp.locator('button:text-is("Pay")').count();
  nlBtn === 0 && apBtn === 0 && payBtn === 0
    ? ok("TELLER: Loans page read-only (no New Loan / Approve / Pay)")
    : fail("TELLER: Loans gating", `new=${nlBtn} approve=${apBtn} pay=${payBtn}`);

  // strict gating — Savings + Customers
  await tp.locator('nav button:has-text("Savings")').first().click();
  await tp.waitForTimeout(500);
  const depBtn = await tp.locator('button:has-text("+ Deposit")').count();
  const wdBtn = await tp.locator('button:has-text("− Withdraw")').count();
  depBtn === 0 && wdBtn === 0
    ? ok("TELLER: Savings page has no direct deposit/withdraw buttons")
    : fail("TELLER: Savings gating", `dep=${depBtn} wd=${wdBtn}`);
  await tp.locator("nav button", { hasText: /^Loan Customers$/ }).first().click();
  await tp.waitForTimeout(500);
  const ncLoan = await tp.locator('button:has-text("New Customer")').count();
  await tp.locator("nav button", { hasText: /^Savings Customers$/ }).first().click();
  await tp.waitForTimeout(500);
  const ncSav = await tp.locator('button:has-text("New Customer")').count();
  ncLoan === 0 && ncSav === 0
    ? ok("TELLER: both customer pages read-only (no New Customer)")
    : fail("TELLER: customer pages gating", `loan=${ncLoan} savings=${ncSav}`);

  // deposit executes and shows a receipt
  await tp.locator('nav button:has-text("Dashboard")').first().click();
  await tp.waitForSelector('[data-testid="teller-dashboard"]');
  await tp.locator('[data-testid="teller-action-deposit"]').click();
  await tp.locator('[data-testid="teller-tx-modal"]').waitFor({ state: "visible", timeout: 5000 });
  await tp.locator('[data-testid="teller-tx-member-option"]').first().click();
  await tp.locator('[data-testid="teller-tx-amount"]').fill("500");
  await tp.locator('[data-testid="teller-tx-submit"]').click();
  await tp.locator('[data-testid="teller-receipt"]').waitFor({ state: "visible", timeout: 8000 });
  const rcTxt = await tp.locator('[data-testid="teller-receipt"]').innerText();
  rcTxt.includes("Deposit Receipt") && rcTxt.includes("500")
    ? ok("TELLER: deposit executes + receipt shown")
    : fail("TELLER: deposit receipt", rcTxt.slice(0, 100).replace(/\n/g, "|"));
  await tp.locator('[data-testid="teller-receipt"] button:has-text("Done")').click();

  // over-threshold → supervisor approval queue (nothing executes yet)
  await tp.locator('[data-testid="teller-action-deposit"]').click();
  await tp.locator('[data-testid="teller-tx-modal"]').waitFor({ state: "visible", timeout: 5000 });
  await tp.locator('[data-testid="teller-tx-member-option"]').first().click();
  await tp.locator('[data-testid="teller-tx-amount"]').fill("2000");
  await tp.locator('[data-testid="teller-tx-submit"]').click();
  await tp.waitForTimeout(800);
  const pendTxt = await tp.locator('[data-testid="teller-pending-list"]').innerText();
  pendTxt.includes("Deposit") && pendTxt.includes("2,000")
    ? ok("TELLER: over-threshold amount goes to approval queue")
    : fail("TELLER: approval queue", pendTxt.slice(0, 120).replace(/\n/g, "|"));

  // ── repayment opens its OWN modal; only LOAN-registry customers listed ──
  await tp.locator('[data-testid="teller-action-repayment"]').click();
  await tp.locator('[data-testid="teller-repay-modal"]').waitFor({ state: "visible", timeout: 5000 });
  (await tp.locator('[data-testid="teller-tx-modal"]').count()) === 0
    ? ok("TELLER: repayment opens a SEPARATE modal (savings dialog closed)")
    : fail("TELLER: repayment modal", "savings dialog still open");
  await tp.locator('[data-testid="teller-repay-member"]').fill("Kwabena");
  await tp.waitForTimeout(300);
  const repayLoanN = await tp.locator('[data-testid="teller-repay-member-option"]').count();
  repayLoanN >= 1
    ? ok("TELLER: repayment picker lists loan-registry customer", `Kwabena ×${repayLoanN}`)
    : fail("TELLER: repayment picker", "loan customer missing");
  await tp.locator('[data-testid="teller-repay-member"]').fill("Sena");
  await tp.waitForTimeout(300);
  const repayHiddenN = await tp.locator('[data-testid="teller-repay-member-option"]').count();
  repayHiddenN === 0
    ? ok("TELLER: repayment picker hides untagged/savings-only members")
    : fail("TELLER: repayment filter", `Sena shown ×${repayHiddenN}`);
  await tp.locator('[data-testid="teller-repay-modal"] button:has-text("Cancel")').click();
  // savings deposit dialog still searches EVERY customer
  await tp.locator('[data-testid="teller-action-deposit"]').click();
  await tp.locator('[data-testid="teller-tx-modal"]').waitFor({ state: "visible", timeout: 5000 });
  await tp.locator('[data-testid="teller-tx-member"]').fill("Sena");
  await tp.waitForTimeout(300);
  const savAllN = await tp.locator('[data-testid="teller-tx-member-option"]').count();
  savAllN >= 1
    ? ok("TELLER: savings picker unchanged — every customer searchable", `Sena ×${savAllN}`)
    : fail("TELLER: savings picker", "Sena missing from deposit search");
  await tp.locator('[data-testid="teller-tx-modal"] button:has-text("Cancel")').click();

  // cash drawer: open with float, close balanced
  await tp.locator('[data-testid="teller-open-drawer"]').click();
  await tp.locator('[data-testid="teller-float-input"]').fill("1000");
  await tp.locator('[data-testid="teller-float-submit"]').click();
  await tp.locator('[data-testid="teller-drawer-panel"]', { hasText: "Expected cash" }).waitFor({ state: "visible", timeout: 5000 });
  ok("TELLER: drawer opens with opening float");
  await tp.locator('[data-testid="teller-close-drawer"]').click();
  await tp.locator('[data-testid="teller-count-input"]').fill("1500"); // 1000 float + 500 deposit
  await tp.locator('[data-testid="teller-count-submit"]').click();
  await tp.locator('[data-testid="teller-drawer-closed"]').waitFor({ state: "visible", timeout: 5000 });
  const drTxt = await tp.locator('[data-testid="teller-drawer-closed"]').innerText();
  drTxt.includes("Balanced")
    ? ok("TELLER: end-of-day count balances (variance 0)")
    : fail("TELLER: drawer close", drTxt.slice(0, 120).replace(/\n/g, "|"));

  // ── desk toggle: My Transactions Today splits savings ↔ loans ──
  await tp.locator('[data-testid="teller-today-tab-loans"]').click();
  const deskLoansTxt = (await tp.locator('[data-testid="teller-today-table"]').innerText()).toLowerCase();
  !deskLoansTxt.includes("deposit")
    ? ok("TELLER: desk Loans toggle shows no savings rows")
    : fail("TELLER: desk toggle", "deposit visible on Loans side");
  await tp.locator('[data-testid="teller-today-tab-savings"]').click();
  const deskSavTxt = (await tp.locator('[data-testid="teller-today-table"]').innerText()).toLowerCase();
  deskSavTxt.includes("deposit") && !deskSavTxt.includes("repayment")
    ? ok("TELLER: desk Savings toggle shows deposits only")
    : fail("TELLER: desk toggle", deskSavTxt.slice(0, 120).replace(/\n/g, "|"));

  // ── dedicated Daily Transactions page (teller = own transactions) ──
  await tp.locator("nav button", { hasText: /^Daily Transactions$/ }).first().click();
  await tp.waitForSelector('[data-testid="daily-transactions"]', { timeout: 5000 });
  const dtSavTxt = (await tp.locator('[data-testid="daily-tx-table"]').innerText()).toLowerCase();
  dtSavTxt.includes("deposit")
    ? ok("TELLER: Daily Transactions — savings list default (own deposit)")
    : fail("TELLER: daily page", dtSavTxt.slice(0, 120).replace(/\n/g, "|"));
  await tp.locator('[data-testid="daily-tab-loans"]').click();
  const dtLoanTxt = (await tp.locator('[data-testid="daily-tx-table"]').innerText()).toLowerCase();
  !dtLoanTxt.includes("deposit") && !dtLoanTxt.includes("withdrawal")
    ? ok("TELLER: Daily Transactions — loans list separate from savings")
    : fail("TELLER: daily loans", dtLoanTxt.slice(0, 120).replace(/\n/g, "|"));

  // per-row Print opens the real receipt document
  await tp.locator('[data-testid="daily-tab-savings"]').click();
  const [tPrintPop] = await Promise.all([
    tp.waitForEvent("popup", { timeout: 8000 }),
    tp.locator('[data-testid="daily-tx-table"] button:has-text("Print")').first().click(),
  ]);
  await tPrintPop.waitForLoadState("domcontentloaded", { timeout: 8000 });
  const tPrintHtml = await tPrintPop.content();
  tPrintHtml.includes("CUSTOMER COPY") && tPrintHtml.includes("OFFICE COPY") &&
  (tPrintHtml.includes("SAVINGS DEPOSIT") || tPrintHtml.includes("SAVINGS WITHDRAWAL"))
    ? ok("TELLER: daily-tx Print = ORIGINAL two-copy savings receipt", `len=${tPrintHtml.length}`)
    : fail("TELLER: print receipt", `len=${tPrintHtml.length} not the original savings receipt`);
  await tPrintPop.close();

  // ── dedicated teller settings: user menu never opens the admin page ──
  await tp.locator('[data-testid="header-user-menu"]').click();
  await tp.waitForSelector('[data-testid="header-user-dropdown"]', { timeout: 3000 });
  await tp.locator('[data-testid="user-menu-settings"]').click();
  await tp.waitForSelector('[data-testid="teller-settings"]', { timeout: 5000 });
  const tsTxt = await tp.locator("body").innerText();
  !tsTxt.includes("Institution Name") && !tsTxt.includes("Financial Parameters")
    ? ok("TELLER: user menu opens dedicated teller settings, NOT admin settings")
    : fail("TELLER: settings gating", "admin settings content visible");
  tsTxt.includes("GHS 5,000") && tsTxt.includes("GHS 1,000")
    ? ok("TELLER: settings shows daily limit + approval threshold")
    : fail("TELLER: limits shown", tsTxt.slice(0, 160).replace(/\n/g, "|"));

  // sidebar carries a Settings entry for tellers → opens the SAME teller settings
  const navSetN = await tp.locator('nav button:has-text("Settings")').count();
  navSetN >= 1
    ? ok("TELLER: sidebar shows the Settings entry")
    : fail("TELLER: sidebar settings", "no Settings button in teller nav");
  await tp.locator('nav button:has-text("Settings")').first().click();
  await tp.waitForSelector('[data-testid="teller-settings"]', { timeout: 5000 });
  ok("TELLER: sidebar Settings opens the dedicated teller settings page");

  // change password: wrong current password rejected
  await tp.fill('[data-testid="teller-pw-current"]', "wrongpw");
  await tp.fill('[data-testid="teller-pw-new"]', "TellerNew123");
  await tp.fill('[data-testid="teller-pw-confirm"]', "TellerNew123");
  await tp.locator('[data-testid="teller-pw-save"]').click();
  await tp.waitForSelector('[data-testid="teller-pw-error"]', { timeout: 3000 });
  const pwErrTxt = await tp.locator('[data-testid="teller-pw-error"]').innerText();
  pwErrTxt.includes("Current password is incorrect")
    ? ok("TELLER: change-password rejects wrong current password")
    : fail("TELLER: pw verify", pwErrTxt.slice(0, 120));

  // change password: correct current password succeeds
  await tp.fill('[data-testid="teller-pw-current"]', "password");
  await tp.locator('[data-testid="teller-pw-save"]').click();
  try {
    await tp.waitForFunction(
      () => document.body.innerText.includes("Password changed successfully"),
      null,
      { timeout: 8000 }
    );
    ok("TELLER: change-password succeeds with correct current password");
  } catch {
    fail("TELLER: change password", "success toast not shown");
  }
  const cleared = await tp.locator('[data-testid="teller-pw-current"]').inputValue();
  cleared === ""
    ? ok("TELLER: password fields cleared after change")
    : fail("TELLER: fields cleared", `current=${cleared}`);

  // restore the seed password so `teller@rant.com / password` keeps working
  // after the run (the mock DB persists until the next reset)
  await tp.fill('[data-testid="teller-pw-current"]', "TellerNew123");
  await tp.fill('[data-testid="teller-pw-new"]', "password");
  await tp.fill('[data-testid="teller-pw-confirm"]', "password");
  await tp.locator('[data-testid="teller-pw-save"]').click();
  try {
    await tp.waitForFunction(
      () => {
        const el = document.querySelector('[data-testid="teller-pw-current"]');
        return el && el.value === "";
      },
      null,
      { timeout: 8000 }
    );
    ok("TELLER: seed password restored after test");
  } catch {
    fail("TELLER: restore password", "fields did not clear — seed password NOT restored");
  }

  // admin approves the pending request from the Dashboard
  await nav("Dashboard");
  await page.locator('[data-testid="approvals-section"]').waitFor({ state: "visible", timeout: 8000 });
  const appTxt = await page.locator('[data-testid="approvals-section"]').innerText();
  appTxt.includes("Tina Teller") && appTxt.includes("2,000")
    ? ok("ADMIN: sees teller approval request")
    : fail("ADMIN: approvals section", appTxt.slice(0, 120).replace(/\n/g, "|"));
  await page.locator('[data-testid="approval-approve"]').click();
  await page.waitForTimeout(800);
  const goneCount = await page.locator('[data-testid="approvals-section"]').count();
  goneCount === 0 ? ok("ADMIN: approval posts and clears the queue") : fail("ADMIN: approval", "section still visible");

  // ── admin: shared Daily Transactions page (all tellers) ──
  await nav("Daily Transactions");
  await page.waitForSelector('[data-testid="daily-transactions"]', { timeout: 5000 });
  await page.locator('[data-testid="daily-tab-loans"]').click();
  const admLoanTxt = (await page.locator('[data-testid="daily-tx-table"]').innerText()).toLowerCase();
  admLoanTxt.includes("repayment")
    ? ok("ADMIN: Daily Transactions — repayments list populated")
    : fail("ADMIN: daily loans", admLoanTxt.slice(0, 120).replace(/\n/g, "|"));
  await page.locator('[data-testid="daily-tab-savings"]').click();
  const admSavTxt = (await page.locator('[data-testid="daily-tx-table"]').innerText()).toLowerCase();
  admSavTxt.includes("deposit") || admSavTxt.includes("withdrawal")
    ? ok("ADMIN: Daily Transactions — savings list populated")
    : fail("ADMIN: daily savings", admSavTxt.slice(0, 120).replace(/\n/g, "|"));

  // ── admin ledgers: Print button on every transaction row ──
  await nav("Loans");
  await page.locator('[data-testid="tab-loans-transactions"]').click({ timeout: 8000 });
  const loanPrintN = await page.locator('[data-testid="loans-payments-table"] [data-testid^="loan-tx-print"]').count();
  loanPrintN > 0
    ? ok("ADMIN: Loans Transactions ledger — Print on each row", `${loanPrintN} rows`)
    : fail("ADMIN: loans print", "no Print buttons in payments table");

  await nav("Savings");
  await page.locator('button:text-is("Transactions")').first().click({ timeout: 8000 });
  await page.waitForTimeout(500);
  const savPrintN = await page.locator('[data-testid^="savings-tx-print"]').count();
  savPrintN > 0
    ? ok("ADMIN: Savings Transactions — Print on each row", `${savPrintN} rows`)
    : fail("ADMIN: savings print", "no Print buttons in savings transactions");

  await tCtx.close();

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
  fail("UNCAUGHT", e.message.split("\n").slice(0, 5).join(" ⏎ "));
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
