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
  await page.locator(".m-select-input").fill("Selorm", { timeout: 8000 });
  await page.waitForTimeout(400);
  await page.locator('.m-select-item:has-text("Selorm")').first().click({ timeout: 8000 });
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
  await page.locator('input[placeholder="Search member or loan ID…"]').fill("Selorm", { timeout: 8000 });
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
  await page.locator(".m-select-input").fill("Selorm", { timeout: 8000 });
  await page.waitForTimeout(400);
  await page.locator('.m-select-item:has-text("Selorm")').first().click({ timeout: 8000 });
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
  await page.locator('input[placeholder="Search member or loan ID…"]').fill("Selorm", { timeout: 8000 });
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
  await page.locator(".m-select-input").fill("Selorm", { timeout: 8000 });
  await page.waitForTimeout(400);
  await page.locator('.m-select-item:has-text("Selorm")').first().click({ timeout: 8000 });
  await page.locator('input[placeholder="e.g. 5000"]').fill("1000");
  await page.locator('input[placeholder="Default: 18%"]').fill("10");
  await page.locator('input[placeholder="e.g. 12 months"]').fill("6");
  await page.locator('button:has-text("Submit Application")').click({ timeout: 8000 });
  await page.waitForTimeout(1000);
  await page.locator('input[placeholder="Search member or loan ID…"]').fill("Selorm", { timeout: 8000 });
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
  guardTxt.includes("Insufficient available balance")
    ? ok("GUARD: over-withdrawal blocked — balance can't be exceeded", guardTxt.slice(0, 90))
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
  // first-cycle gate: Sena has no custom amount yet — set the slot here
  await page.locator('[data-testid="customamount-prompt"]').waitFor({ state: "visible", timeout: 8000 });
  await page.locator('[data-testid="customamount-input"]').fill("50");
  await page.locator('[data-testid="customamount-confirm"]').click();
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

  // ── ACCOUNTING: company income withdraw / deposit (password-gated) ──
  const iwBtn = await page.locator('[data-testid="income-withdraw-btn"]').count();
  const idBtn = await page.locator('[data-testid="income-deposit-btn"]').count();
  iwBtn === 1 && idBtn === 1
    ? ok("ACCOUNTING: income Withdraw/Deposit buttons (admin)")
    : fail("ACCOUNTING: income buttons", `w=${iwBtn} d=${idBtn}`);

  await page.locator('[data-testid="income-withdraw-btn"]').click();
  try {
    await page.locator('[data-testid="income-move-modal"]').waitFor({ state: "visible", timeout: 4000 });
    await page.fill('[data-testid="income-move-amount"]', "1");
    await page.fill('[data-testid="income-move-password"]', "definitely-wrong");
    await page.click('[data-testid="income-move-confirm"]');
    await page.waitForTimeout(900);
    const imErr = await page.locator('[data-testid="income-move-error"]').innerText().catch(() => "");
    imErr.includes("Wrong password")
      ? ok("ACCOUNTING: income withdraw — wrong password rejected")
      : fail("ACCOUNTING: income password gate", `err="${imErr}"`);

    await page.fill('[data-testid="income-move-password"]', "password");
    await page.click('[data-testid="income-move-confirm"]');
    await page.waitForTimeout(1500);
    const imGone = (await page.locator('[data-testid="income-move-modal"]').count()) === 0;
    imGone
      ? ok("ACCOUNTING: income withdraw recorded with correct password")
      : fail("ACCOUNTING: income withdraw", "modal still open after confirm");

    const stillBalanced = await page.getByText("Books balance", { exact: false }).first().isVisible().catch(() => false);
    stillBalanced
      ? ok("ACCOUNTING: books still balance after income withdrawal")
      : fail("ACCOUNTING: books balance", "banner not green after withdrawal");

    await page.locator("button", { hasText: /^Expenses$/ }).first().click();
    await page.waitForTimeout(500);
    const imRow = await page.locator("table tbody tr", { hasText: "Income Withdrawal" }).count();
    imRow > 0
      ? ok("ACCOUNTING: Income Withdrawal row in expenses ledger")
      : fail("ACCOUNTING: expenses ledger", "Income Withdrawal row not found");
  } catch (e) {
    fail("ACCOUNTING: income withdraw flow", String(e.message || e).slice(0, 140));
  }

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

  // Loans member picker reads the loan book ONLY: borrowers (Afua) and
  // loan-only members (Selorm) shown; savings-only members hidden
  await nav("Loans");
  await page.locator('button:has-text("New Loan")').first().click({ timeout: 8000 });
  await page.waitForSelector('.m-select-input', { timeout: 8000 });
  const msInput = page.locator('.m-select-input').first();
  await msInput.click();
  await msInput.fill("Afua");
  await page.waitForTimeout(400);
  const loanBookShown = (await page.locator('.m-select-item:has-text("Afua")').count()) > 0;
  await msInput.fill("Selorm");
  await page.waitForTimeout(400);
  const loanOnlyShown = (await page.locator('.m-select-item:has-text("Selorm")').count()) > 0;
  await msInput.fill("Kofi");
  await page.waitForTimeout(400);
  const savingsHidden =
    (await page.locator('.m-select-item:has-text("Kofi")').count()) === 0 &&
    (await page.locator('.m-select-empty').count()) > 0;
  await msInput.fill("Reg Save");
  await page.waitForTimeout(400);
  const regSaveHidden = (await page.locator('.m-select-item:has-text("Reg Save")').count()) === 0;
  loanBookShown && loanOnlyShown && savingsHidden && regSaveHidden
    ? ok("REGISTRY: Loans picker strict — loan book shown, savings-only hidden")
    : fail("REGISTRY: Loans picker", `loanBook=${loanBookShown} loanOnly=${loanOnlyShown} savingsHidden=${savingsHidden} regSave=${regSaveHidden}`);
  await page.locator('button:text-is("Cancel")').first().click({ timeout: 8000 });
  await page.waitForTimeout(400);

  // Loan Customers LIST reads the loan book only: borrowers present,
  // savings-only members absent
  await nav("Loan Customers");
  await page.locator('input[placeholder*="Search by name"]').fill("Kofi");
  await page.waitForTimeout(400);
  const kofiAbsent = !(await page.locator("body").innerText()).includes("Kofi Dragbe");
  await page.locator('input[placeholder*="Search by name"]').fill("Afua");
  await page.waitForTimeout(400);
  const afuaPresent = (await page.locator("body").innerText()).includes("Afua Danso");
  kofiAbsent && afuaPresent
    ? ok("REGISTRY: Loan Customers list is the loan book (Afua in, Kofi out)")
    : fail("REGISTRY: loan list", `kofiAbsent=${kofiAbsent} afuaPresent=${afuaPresent}`);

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

  // ── CYCLES: concurrent savings cycles (up to 3, per-cycle slot amounts) ──
  // close the details sheet — its overlay blocks the sidebar
  await page.locator('.m-sheet-actions button:has-text("Close")').first().click({ timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(500);
  await nav("Savings");
  await page.waitForSelector('input[placeholder*="Search member name"]', { timeout: 8000 });
  await page.locator('input[placeholder*="Search member name"]').fill("Reg Save");
  await page.waitForTimeout(400);
  await page.locator(".st-member").filter({ hasText: "Reg Save Member" }).first().click({ timeout: 8000 });
  await page.waitForSelector('[data-testid="new-cycle-btn"]', { timeout: 8000 });
  ok("CYCLES: member ledger shows the + New cycle button");

  // open cycle 1 at GHS 25 per deposit
  await page.locator('[data-testid="new-cycle-btn"]').first().click();
  await page.waitForSelector('[data-testid="new-cycle-modal"]', { timeout: 5000 });
  await page.fill('[data-testid="new-cycle-amount"]', "25");
  await page.click('[data-testid="new-cycle-confirm"]');
  try {
    await page.waitForFunction(() => document.body.innerText.includes("Cycle 1 opened at"), null, { timeout: 8000 });
    ok("CYCLES: cycle 1 opened at GHS 25 per deposit");
  } catch {
    fail("CYCLES: open cycle 1", "success toast not shown");
  }

  // deposit 25 → lands in cycle 1 (dated in the past: daily lists stay untouched)
  await page.locator('button:has-text("+ Deposit")').first().click({ timeout: 8000 });
  await page.waitForSelector('[data-testid="deposit-cycle-picker"]', { timeout: 5000 });
  const pick1 = await page.locator('[data-testid="deposit-cycle-1"]').getAttribute("class").catch(() => "");
  pick1.includes("active")
    ? ok("CYCLES: deposit modal pre-selects the open cycle")
    : fail("CYCLES: preselect", `class="${pick1}"`);
  await page.fill('.modal input[type="number"]', "25");
  await page.fill('.modal input[type="date"]', "2026-11-15");
  await page.locator('.modal button:has-text("Confirm")').first().click();
  try {
    await page.waitForFunction(
      () => {
        const chips = [...document.querySelectorAll(".cycle-strip .cycle-chip")];
        const c1 = chips.find((c) => c.querySelector(".cc-num")?.textContent?.trim() === "C1");
        return c1 && c1.innerText.includes("1/31") && document.querySelector(".lh-balance")?.innerText.includes("175");
      },
      null, { timeout: 10000 }
    );
    ok("CYCLES: cycle 1 shows 1/31 after its first deposit");
  } catch {
    fail("CYCLES: cycle 1 progress", "chip/balance never reached 1/31 + GHS 175");
  }

  // open cycle 2 concurrently at GHS 30
  await page.locator('[data-testid="new-cycle-btn"]').first().click();
  await page.waitForSelector('[data-testid="new-cycle-modal"]', { timeout: 5000 });
  await page.fill('[data-testid="new-cycle-amount"]', "30");
  await page.click('[data-testid="new-cycle-confirm"]');
  try {
    await page.waitForFunction(() => document.body.innerText.includes("Cycle 2 opened at"), null, { timeout: 8000 });
    ok("CYCLES: cycle 2 open alongside cycle 1");
  } catch {
    fail("CYCLES: open cycle 2", "success toast not shown");
  }

  // deposit 30 → amount match re-routes the pre-select to cycle 2
  await page.locator('button:has-text("+ Deposit")').first().click({ timeout: 8000 });
  await page.waitForSelector('[data-testid="deposit-cycle-picker"]', { timeout: 5000 });
  await page.fill('.modal input[type="number"]', "30");
  await page.waitForTimeout(300);
  const pick2 = await page.locator('[data-testid="deposit-cycle-2"]').getAttribute("class").catch(() => "");
  pick2.includes("active")
    ? ok("CYCLES: typing 30 re-routes the pre-select to cycle 2 (amount match)")
    : fail("CYCLES: amount-match routing", `class="${pick2}"`);
  await page.fill('.modal input[type="date"]', "2026-11-15");
  await page.locator('.modal button:has-text("Confirm")').first().click();
  try {
    await page.waitForFunction(
      () => {
        const chips = [...document.querySelectorAll(".cycle-strip .cycle-chip")];
        const c2 = chips.find((c) => c.querySelector(".cc-num")?.textContent?.trim() === "C2");
        return c2 && c2.innerText.includes("1/31") && document.querySelector(".lh-balance")?.innerText.includes("205");
      },
      null, { timeout: 10000 }
    );
    ok("CYCLES: both cycles hold 1/31 at the same time");
  } catch {
    fail("CYCLES: concurrent progress", "C2 chip/balance never reached 1/31 + GHS 205");
  }

  // one account balance: opening is 150 after the LOCK editor's adjustment
  // (100 → 150), + 25 + 30 = 205
  const cyHero = await page.locator(".lh-balance").innerText().catch(() => "");
  cyHero.includes("205")
    ? ok("CYCLES: single balance = 150 opening + 25 + 30")
    : fail("CYCLES: balance", `hero="${cyHero}"`);

  // withdrawal reservation = sum of open cuts (25 + 30 = 55) → available 150;
  // 160 lands in the cut zone → the prompt asks about the remaining GHS 45
  try {
    await page.locator('button:has-text("− Withdraw")').first().click({ timeout: 8000 });
    await page.waitForSelector('.modal input[type="number"]', { timeout: 5000 });
    await page.fill('.modal input[type="number"]', "160");
    await page.fill('.modal input[type="date"]', "2026-11-15");
    await page.locator('.modal button:has-text("Confirm")').first().click();
    await page.waitForSelector('[data-testid="cut-confirm"]', { timeout: 7000 });
    const zoneTxt = await page.locator('[data-testid="cut-confirm"]').innerText();
    zoneTxt.includes("GHS 45") && zoneTxt.toLowerCase().includes("sweep to admin")
      ? ok("CYCLES: cut-zone withdrawal prompts about the remaining cut (GHS 45)")
      : fail("CYCLES: cut-zone prompt", zoneTxt.replace(/\s+/g, " ").slice(0, 180));
    await page.locator(".cut-btn-ghost").click();
    await page.waitForTimeout(300);

    // above the FULL balance stays denied outright (cuts reserved)
    await page.fill('.modal input[type="number"]', "210");
    await page.locator('.modal button:has-text("Confirm")').first().click();
    await page.waitForFunction(() => document.body.innerText.includes("reserved"), null, { timeout: 7000 });
    ok("CYCLES: withdrawal above balance blocked — GHS 55 of cuts reserved");

    // full-balance confirm lists each cycle's cut (cancel — no money moves)
    await page.fill('.modal input[type="number"]', "205");
    await page.locator('.modal button:has-text("Confirm")').first().click();
    await page.waitForSelector('[data-testid="cut-confirm"]', { timeout: 7000 });
    const ccTxt = await page.locator('[data-testid="cut-confirm"]').innerText();
    ccTxt.includes("Cycle 1") && ccTxt.includes("Cycle 2")
      ? ok("CYCLES: full-balance confirm lists every open cycle's cut")
      : fail("CYCLES: cut list", ccTxt.replace(/\n/g, " | ").slice(0, 160));
    await page.locator(".cut-btn-ghost").click();
    await page.waitForTimeout(400);

    // close the still-open withdrawal modal — its overlay blocks the sidebar
    await page.locator('.modal button:has-text("Cancel")').first().click({ timeout: 4000 }).catch(() => {});
    await page.waitForTimeout(400);
  } catch (e) {
    fail("CYCLES: withdrawal flow", String(e.message || e).slice(0, 150));
    // never leave an overlay up — it would block every later navigation
    await page.keyboard.press("Escape").catch(() => {});
    await page.locator('.modal button:has-text("Cancel")').first().click({ timeout: 2000 }).catch(() => {});
    await page.locator(".cut-btn-ghost").first().click({ timeout: 1500 }).catch(() => {});
    await page.waitForTimeout(300);
  }

  // ── CYCLES-MULTI: the exact reported scenario — C1 + C2 open together,
  // deposit into each, complete C1, then the next cycle must number as C3
  // (never a second C2), chips stay in number order, no view > 31 slots,
  // and the deposit modal must never claim "No cycle yet" while cycles exist ──
  try {
    await page.locator('button:has-text("Back to accounts")').first().click({ timeout: 8000 });
    await nav("Savings Customers");
    await page.waitForTimeout(400);
    await page.locator('button:has-text("New Customer")').first().click({ timeout: 8000 });
    await page.waitForSelector('h2:has-text("Register New Savings Customer")', { timeout: 5000 });
    await page.locator('input[placeholder="e.g. Kwame Asante"]').fill("Cycle Multi Member", { timeout: 5000 });
    await page.locator('input[placeholder="e.g. 0550-123456"]').fill("0711 555 666");
    await page.locator('button:has-text("Register Customer")').click();
    const cmOk = await page.waitForFunction(() => document.body.innerText.includes("Customer registered!"), null, { timeout: 8000 }).then(() => true).catch(() => false);
    cmOk
      ? ok("CYCLES-MULTI: fixture member created")
      : fail("CYCLES-MULTI fixture", "registration toast missing");

    await nav("Savings");
    await page.waitForSelector('input[placeholder*="Search member name"]', { timeout: 8000 });
    await page.locator('input[placeholder*="Search member name"]').fill("Cycle Multi");
    await page.waitForTimeout(400);
    await page.locator(".st-member").filter({ hasText: "Cycle Multi Member" }).first().click({ timeout: 8000 });
    await page.waitForSelector('[data-testid="new-cycle-btn"]', { timeout: 8000 });

    // C1 @25 and C2 @30 open side by side
    await page.locator('[data-testid="new-cycle-btn"]').first().click();
    await page.waitForSelector('[data-testid="new-cycle-modal"]', { timeout: 5000 });
    await page.fill('[data-testid="new-cycle-amount"]', "25");
    await page.click('[data-testid="new-cycle-confirm"]');
    await page.waitForFunction(() => document.body.innerText.includes("Cycle 1 opened"), null, { timeout: 8000 });
    await page.locator('[data-testid="new-cycle-btn"]').first().click();
    await page.waitForSelector('[data-testid="new-cycle-modal"]', { timeout: 5000 });
    await page.fill('[data-testid="new-cycle-amount"]', "30");
    await page.click('[data-testid="new-cycle-confirm"]');
    await page.waitForFunction(() => document.body.innerText.includes("Cycle 2 opened"), null, { timeout: 8000 });
    const twoChips = await page.locator('[data-testid="cycle-chip-2"]').count();
    twoChips === 1
      ? ok("CYCLES-MULTI: C1 and C2 open side by side")
      : fail("CYCLES-MULTI open", `chip2=${twoChips}`);

    // deposit into CYCLE 1 while cycle 2 is active (amount-match preselect)
    await page.locator('button:has-text("+ Deposit")').first().click({ timeout: 8000 });
    await page.waitForSelector('[data-testid="deposit-cycle-picker"]', { timeout: 5000 });
    await page.fill('.modal input[type="number"]', "25");
    await page.waitForTimeout(300);
    (await page.locator('[data-testid="deposit-cycle-1"]').getAttribute("class")).includes("active")
      ? ok("CYCLES-MULTI: 25 pre-selects cycle 1 while cycle 2 is open")
      : fail("CYCLES-MULTI preselect", "cycle 1 not active for 25");
    await page.fill('.modal input[type="date"]', "2026-11-17");
    await page.locator('.modal button:has-text("Confirm")').first().click();
    await page.waitForFunction(() => document.querySelector('[data-testid="cycle-chip-1"]')?.textContent.includes("1/31"), null, { timeout: 8000 });
    ok("CYCLES-MULTI: deposit landed in cycle 1 (1/31)");

    // deposit into CYCLE 2
    await page.locator('button:has-text("+ Deposit")').first().click({ timeout: 8000 });
    await page.waitForSelector('[data-testid="deposit-cycle-picker"]', { timeout: 5000 });
    await page.fill('.modal input[type="number"]', "30");
    await page.waitForTimeout(300);
    (await page.locator('[data-testid="deposit-cycle-2"]').getAttribute("class")).includes("active")
      ? ok("CYCLES-MULTI: 30 pre-selects cycle 2")
      : fail("CYCLES-MULTI preselect 2", "cycle 2 not active for 30");
    await page.fill('.modal input[type="date"]', "2026-11-17");
    await page.locator('.modal button:has-text("Confirm")').first().click();
    await page.waitForFunction(() => document.querySelector('[data-testid="cycle-chip-2"]')?.textContent.includes("1/31"), null, { timeout: 8000 });
    ok("CYCLES-MULTI: deposit landed in cycle 2 (1/31)");

    // complete cycle 1: explicit pick, 750 = 30 × 25 fills slots 2..31
    await page.locator('button:has-text("+ Deposit")').first().click({ timeout: 8000 });
    await page.waitForSelector('[data-testid="deposit-cycle-picker"]', { timeout: 5000 });
    const hintN = await page.locator('[data-testid="first-deposit-hint"]').count();
    hintN === 0
      ? ok("CYCLES-MULTI: deposit modal shows the picker, not 'No cycle yet'")
      : fail("CYCLES-MULTI modal", "first-deposit-hint shown despite open cycles");
    await page.locator('[data-testid="deposit-cycle-1"]').click();
    await page.fill('.modal input[type="number"]', "750");
    await page.fill('.modal input[type="date"]', "2026-11-17");
    await page.locator('.modal button:has-text("Confirm")').first().click();
    await page.waitForFunction(
      () => document.querySelector('[data-testid="cycle-chip-1"]')?.classList.contains("complete"),
      null,
      { timeout: 25000 }
    );
    ok("CYCLES-MULTI: cycle 1 completed at 31/31 via explicit pick + auto-split");

    // member keeps 30 of every 31 slots → 25 + 30 + 725 credited = GHS 780
    const balM = await page.locator(".lh-balance").innerText().catch(() => "");
    balM.includes("780")
      ? ok("CYCLES-MULTI: balance = GHS 780 (31st slot cut to admin)")
      : fail("CYCLES-MULTI balance", `bal=${JSON.stringify(balM)}`);

    // the NEXT cycle after completing C1 must number as C3 — never C2 again
    await page.locator('[data-testid="new-cycle-btn"]').first().click();
    await page.waitForSelector('[data-testid="new-cycle-modal"]', { timeout: 5000 });
    await page.fill('[data-testid="new-cycle-amount"]', "40");
    await page.click('[data-testid="new-cycle-confirm"]');
    const c3Toast = await page.waitForFunction(() => document.body.innerText.includes("Cycle 3 opened"), null, { timeout: 8000 }).then(() => true).catch(() => false);
    const dupC2 = await page.locator('[data-testid="cycle-chip-2"]').count();
    c3Toast && dupC2 === 1
      ? ok("CYCLES-MULTI: next cycle numbers as C3 (no second cycle 2)")
      : fail("CYCLES-MULTI numbering", `c3Toast=${c3Toast} chip2count=${dupC2}`);

    // chips render in strict number order — Cycle 3 never before Cycle 2
    const chipOrder = await page.evaluate(() =>
      Array.from(document.querySelectorAll('.cycle-strip [data-testid^="cycle-chip-"]'))
        .map((e) => e.getAttribute("data-testid"))
    );
    JSON.stringify(chipOrder) === JSON.stringify(["cycle-chip-1", "cycle-chip-2", "cycle-chip-3"])
      ? ok("CYCLES-MULTI: chips ordered C1 → C2 → C3")
      : fail("CYCLES-MULTI order", JSON.stringify(chipOrder));

    // no view ever exceeds the 31-slot cap
    const rowsM = await page.locator(".ledger tbody tr").count();
    rowsM <= 31
      ? ok("CYCLES-MULTI: active view never exceeds 31 slots", `rows=${rowsM}`)
      : fail("CYCLES-MULTI slots", `rows=${rowsM} > 31`);
  } catch (e) {
    fail("CYCLES-MULTI", String(e.message || e).slice(0, 150));
    await page.keyboard.press("Escape").catch(() => {});
    await page.locator('.modal button:has-text("Cancel")').first().click({ timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(300);
  }

  // ── CYCLES-AMOUNTS: different slot amounts per cycle — C1 @50, C2 @100;
  // 200 must record as 4×50 into C1, 500 as 5×100 into C2, and the slots
  // calculator must follow the SELECTED cycle's amount ──
  try {
    await page.locator('button:has-text("Back to accounts")').first().click({ timeout: 8000 });
    await nav("Savings Customers");
    await page.waitForTimeout(400);
    await page.locator('button:has-text("New Customer")').first().click({ timeout: 8000 });
    await page.waitForSelector('h2:has-text("Register New Savings Customer")', { timeout: 5000 });
    await page.locator('input[placeholder="e.g. Kwame Asante"]').fill("Cycle Amounts Member", { timeout: 5000 });
    await page.locator('input[placeholder="e.g. 0550-123456"]').fill("0711 777 888");
    await page.locator('button:has-text("Register Customer")').click();
    const caOk = await page.waitForFunction(() => document.body.innerText.includes("Customer registered!"), null, { timeout: 8000 }).then(() => true).catch(() => false);
    caOk
      ? ok("CYCLES-AMOUNTS: fixture member created")
      : fail("CYCLES-AMOUNTS fixture", "registration toast missing");

    await nav("Savings");
    await page.waitForSelector('input[placeholder*="Search member name"]', { timeout: 8000 });
    await page.locator('input[placeholder*="Search member name"]').fill("Cycle Amounts");
    await page.waitForTimeout(400);
    await page.locator(".st-member").filter({ hasText: "Cycle Amounts Member" }).first().click({ timeout: 8000 });
    await page.waitForSelector('[data-testid="new-cycle-btn"]', { timeout: 8000 });

    // C1 @ GHS 50 and C2 @ GHS 100
    await page.locator('[data-testid="new-cycle-btn"]').first().click();
    await page.waitForSelector('[data-testid="new-cycle-modal"]', { timeout: 5000 });
    await page.fill('[data-testid="new-cycle-amount"]', "50");
    await page.click('[data-testid="new-cycle-confirm"]');
    await page.waitForFunction(() => document.body.innerText.includes("Cycle 1 opened"), null, { timeout: 8000 });
    await page.locator('[data-testid="new-cycle-btn"]').first().click();
    await page.waitForSelector('[data-testid="new-cycle-modal"]', { timeout: 5000 });
    await page.fill('[data-testid="new-cycle-amount"]', "100");
    await page.click('[data-testid="new-cycle-confirm"]');
    await page.waitForFunction(() => document.body.innerText.includes("Cycle 2 opened"), null, { timeout: 8000 });

    // 200 into C1: the calculator must switch with the selection
    await page.locator('button:has-text("+ Deposit")').first().click({ timeout: 8000 });
    await page.waitForSelector('[data-testid="deposit-cycle-picker"]', { timeout: 5000 });
    await page.fill('.modal input[type="number"]', "200");
    await page.waitForTimeout(300);
    const prevNone = await page.locator(".split-box").innerText().catch(() => "");
    prevNone.includes("single deposit of GHS 200")
      ? ok("CYCLES-AMOUNTS: before selection the calculator shows the raw amount")
      : fail("CYCLES-AMOUNTS preview-none", prevNone.replace(/\s+/g, " ").slice(0, 120));
    await page.locator('[data-testid="deposit-cycle-1"]').click();
    await page.waitForTimeout(250);
    const prevC1 = await page.locator(".split-box").innerText().catch(() => "");
    prevC1.includes("4 deposits") && prevC1.includes("GHS 50")
      ? ok("CYCLES-AMOUNTS: selecting C1 recalculates to 4 deposits of GHS 50", prevC1.replace(/\s+/g, " ").slice(0, 90))
      : fail("CYCLES-AMOUNTS preview-C1", prevC1.replace(/\s+/g, " ").slice(0, 140));
    await page.locator('[data-testid="deposit-cycle-2"]').click();
    await page.waitForTimeout(250);
    const prevC2 = await page.locator(".split-box").innerText().catch(() => "");
    prevC2.includes("2 deposits") && prevC2.includes("GHS 100")
      ? ok("CYCLES-AMOUNTS: switching to C2 recalculates to 2 deposits of GHS 100", prevC2.replace(/\s+/g, " ").slice(0, 90))
      : fail("CYCLES-AMOUNTS preview-C2", prevC2.replace(/\s+/g, " ").slice(0, 140));
    // back to C1 and record the 200
    await page.locator('[data-testid="deposit-cycle-1"]').click();
    await page.fill('.modal input[type="date"]', "2026-11-18");
    await page.locator('.modal button:has-text("Confirm")').first().click();
    await page.waitForFunction(() => document.querySelector('[data-testid="cycle-chip-1"]')?.textContent.includes("4/31"), null, { timeout: 12000 });
    ok("CYCLES-AMOUNTS: 200 recorded into C1 as 4 slots (4/31)");

    // 500 into C2 → 5 × 100
    await page.locator('button:has-text("+ Deposit")').first().click({ timeout: 8000 });
    await page.waitForSelector('[data-testid="deposit-cycle-picker"]', { timeout: 5000 });
    await page.fill('.modal input[type="number"]', "500");
    await page.waitForTimeout(300);
    await page.locator('[data-testid="deposit-cycle-2"]').click();
    await page.waitForTimeout(250);
    const prev500 = await page.locator(".split-box").innerText().catch(() => "");
    prev500.includes("5 deposits") && prev500.includes("GHS 100")
      ? ok("CYCLES-AMOUNTS: 500 on C2 calculates 5 deposits of GHS 100", prev500.replace(/\s+/g, " ").slice(0, 90))
      : fail("CYCLES-AMOUNTS preview-500", prev500.replace(/\s+/g, " ").slice(0, 140));
    await page.fill('.modal input[type="date"]', "2026-11-18");
    await page.locator('.modal button:has-text("Confirm")').first().click();
    await page.waitForFunction(() => document.querySelector('[data-testid="cycle-chip-2"]')?.textContent.includes("5/31"), null, { timeout: 12000 });
    const caChips = await page.evaluate(() => ({
      c1: document.querySelector('[data-testid="cycle-chip-1"]')?.textContent || "",
      c2: document.querySelector('[data-testid="cycle-chip-2"]')?.textContent || "",
      bal: document.querySelector(".lh-balance")?.innerText || "",
    }));
    caChips.c1.includes("4/31") && caChips.c2.includes("5/31") && caChips.bal.includes("700")
      ? ok("CYCLES-AMOUNTS: C1=4/31, C2=5/31, balance GHS 700 — amounts land in their own cycles")
      : fail("CYCLES-AMOUNTS record", JSON.stringify(caChips));
  } catch (e) {
    fail("CYCLES-AMOUNTS", String(e.message || e).slice(0, 150));
    await page.keyboard.press("Escape").catch(() => {});
    await page.locator('.modal button:has-text("Cancel")').first().click({ timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(300);
  }

  // ── WITHDRAW-CYCLE: withdrawals attach to the opened cycle, never take a
  // slot, and the cut-zone prompt decides the fate of the remaining cut ──
  try {
    await page.locator('button:has-text("Back to accounts")').first().click({ timeout: 8000 }).catch(() => {});
    await nav("Savings Customers");
    await page.waitForTimeout(400);
    await page.locator('button:has-text("New Customer")').first().click({ timeout: 8000 });
    await page.waitForSelector('h2:has-text("Register New Savings Customer")', { timeout: 5000 });
    await page.locator('input[placeholder="e.g. Kwame Asante"]').fill("Withdraw Cycle Member", { timeout: 5000 });
    await page.locator('input[placeholder="e.g. 0550-123456"]').fill("0712 333 444");
    await page.locator('button:has-text("Register Customer")').click();
    await page.waitForFunction(() => document.body.innerText.includes("Customer registered!"), null, { timeout: 8000 });
    await nav("Savings");
    await page.waitForSelector('input[placeholder*="Search member name"]', { timeout: 8000 });
    await page.locator('input[placeholder*="Search member name"]').fill("Withdraw Cycle");
    await page.waitForTimeout(400);
    await page.locator(".st-member").filter({ hasText: "Withdraw Cycle Member" }).first().click({ timeout: 8000 });
    await page.waitForSelector('[data-testid="new-cycle-btn"]', { timeout: 8000 });

    // 5 deposits × 30 → balance 150, cycle 1 at 5/31
    for (let i = 0; i < 5; i++) {
      await page.locator('button:has-text("+ Deposit")').first().click({ timeout: 8000 });
      await page.locator('.modal input[type="number"]').fill("30");
      await page.locator('button:text-is("Confirm")').click();
      // first deposit hits the custom-amount gate (fresh member) → set 30
      const gateN = await page.locator('[data-testid="customamount-prompt"]').count();
      if (gateN === 1) {
        await page.locator('[data-testid="customamount-input"]').fill("30");
        await page.locator('[data-testid="customamount-confirm"]').click();
      }
      await page.waitForFunction(() => document.body.innerText.includes("Transaction of GHS 30 recorded"), null, { timeout: 8000 });
      await page.waitForTimeout(350);
    }
    const wcChip = await page.locator('[data-testid="cycle-chip-1"]').innerText().catch(() => "");
    const wcBal = await page.locator(".lh-balance").innerText().catch(() => "");
    wcChip.includes("5/31") && wcBal.trim() === "GHS 150"
      ? ok("WITHDRAW: 5×30 deposits — cycle 5/31, balance GHS 150", wcBal.trim())
      : fail("WITHDRAW: setup", `chip=${JSON.stringify(wcChip)} bal=${JSON.stringify(wcBal)}`);

    // 120 of 150 leaves exactly the 30 cut → prompt decides its fate
    await page.locator('button:has-text("− Withdraw")').first().click({ timeout: 8000 });
    await page.waitForSelector('.modal input[type="number"]', { timeout: 5000 });
    await page.fill('.modal input[type="number"]', "120");
    await page.locator('.modal button:has-text("Confirm")').first().click();
    await page.waitForSelector('[data-testid="cut-confirm"]', { timeout: 7000 });
    const wTxt = await page.locator('[data-testid="cut-confirm"]').innerText();
    wTxt.toLowerCase().includes("sweep to admin") && wTxt.includes("GHS 30") && wTxt.includes("Deduct GHS 30 to admin's income")
      ? ok("WITHDRAW: cut-zone prompt offers to sweep the remaining GHS 30")
      : fail("WITHDRAW: cut-zone prompt", wTxt.replace(/\s+/g, " ").slice(0, 180));
    await page.locator('[data-testid="cut-include"]').click();
    await page.waitForFunction(() => document.body.innerText.includes("GHS 30 added to admin income"), null, { timeout: 8000 });
    await page.waitForTimeout(600);

    // the withdrawal shows INSIDE the cycle (—, no slot), slots stay 5/31
    const wRows = await page.locator(".ledger .withdraw-row").count();
    const wNo = await page.locator(".ledger .withdraw-row .no-cell").first().innerText().catch(() => "");
    const wcChip2 = await page.locator('[data-testid="cycle-chip-1"]').innerText().catch(() => "");
    const wcBal2 = await page.locator(".lh-balance").innerText().catch(() => "");
    wRows >= 2 && wNo.trim() === "—" && wcChip2.includes("5/31") && wcBal2.trim() === "GHS 0"
      ? ok("WITHDRAW: rows inside the cycle (—), slot count untouched, balance GHS 0")
      : fail("WITHDRAW: cycle rows", `rows=${wRows} no=${JSON.stringify(wNo)} chip=${JSON.stringify(wcChip2)} bal=${JSON.stringify(wcBal2)}`);

    // the cycle continues after the early-exit sweep
    await page.locator('button:has-text("+ Deposit")').first().click({ timeout: 8000 });
    await page.locator('.modal input[type="number"]').fill("10");
    await page.locator('button:text-is("Confirm")').click();
    await page.waitForFunction(() => document.body.innerText.includes("Transaction of GHS 10 recorded"), null, { timeout: 8000 });
    await page.waitForTimeout(500);
    const wcChip3 = await page.locator('[data-testid="cycle-chip-1"]').innerText().catch(() => "");
    const wcBal3 = await page.locator(".lh-balance").innerText().catch(() => "");
    wcChip3.includes("6/31") && wcBal3.trim() === "GHS 10"
      ? ok("WITHDRAW: cycle continues — 6/31, balance GHS 10", wcBal3.trim())
      : fail("WITHDRAW: continue", `chip=${JSON.stringify(wcChip3)} bal=${JSON.stringify(wcBal3)}`);
  } catch (e) {
    fail("WITHDRAW-CYCLE", String(e.message || e).slice(0, 150));
    await page.keyboard.press("Escape").catch(() => {});
    await page.locator('.modal button:has-text("Cancel")').first().click({ timeout: 2000 }).catch(() => {});
    await page.locator(".cut-btn-ghost").first().click({ timeout: 1500 }).catch(() => {});
    await page.waitForTimeout(300);
  }

  // ── B3. History-only members see their cycles from deposits; the deposit
  // modal offers the first-deposit hint (history is never converted); the
  // first deposit opens Cycle 1 at the member's custom amount ──
  try {
    await page.locator('button:has-text("Back to accounts")').first().click({ timeout: 8000 });
    await page.locator('input[placeholder="Search member name or ID…"]').fill("Adjoa");
    await page.waitForTimeout(400);
    await page.locator(".st-member").first().click({ timeout: 8000 });
    await page.waitForTimeout(600);
    const legacyChips = await page.locator('[data-testid^="cycle-chip-"]').count();
    const balA = await page.locator(".lh-balance").innerText().catch(() => "");
    const noCycleChip = await page.locator('.hero-chip:has-text("No cycle yet")').count();
    const histHeroN = await page.locator('.hero-chip:has-text("Cycle 1")').count();
    legacyChips >= 1 && balA.trim() === "GHS 100" && noCycleChip === 0 && histHeroN >= 1
      ? ok("B3: history-only member shows their cycles from deposits (never 'No cycle yet')", `bal=${balA.trim()} chips=${legacyChips}`)
      : fail("B3: legacy display", `chips=${legacyChips} bal=${JSON.stringify(balA)} noCycleChip=${noCycleChip} histHero=${histHeroN}`);
    const histRows = await page.locator(".ledger tbody tr").count();
    histRows >= 1
      ? ok("B3: pre-cycles history renders as plain rows", `rows=${histRows}`)
      : fail("B3: history rows", `rows=${histRows}`);
    // the deposit modal must NOT convert history — it shows the first-deposit
    // hint (no picker) and the deposit itself will open Cycle 1
    await page.locator('button:has-text("+ Deposit")').first().click({ timeout: 8000 });
    await page.waitForSelector('[data-testid="first-deposit-hint"]', { timeout: 8000 });
    const hintN1 = await page.locator('[data-testid="first-deposit-hint"]').count();
    const pickChips1 = await page.locator('[data-testid="deposit-cycle-picker"] .cycle-chip').count();
    hintN1 === 1 && pickChips1 === 0
      ? ok("B3: deposit modal shows the first-deposit hint (history never converted)", `hintN=${hintN1}`)
      : fail("B3: first-deposit hint", `hint=${hintN1} pickerChips=${pickChips1}`);
    // 100 with custom 50 → opens Cycle 1 and lands as 2 × 50 (slot rule)
    await page.locator('.modal input[type="number"]').fill("100");
    await page.locator('button:text-is("Confirm")').click();
    await page.waitForFunction(() => document.body.innerText.includes("Cycle 1 opened at"), null, { timeout: 8000 });
    await page.waitForTimeout(600);
    const adChip = await page.locator('[data-testid="cycle-chip-1"]').innerText().catch(() => "");
    const adBal = await page.locator(".lh-balance").innerText().catch(() => "");
    adChip.includes("2/31") && adBal.trim() === "GHS 200"
      ? ok("B3: first deposit opens Cycle 1 at custom amount (2×50, GHS 200)", adBal.trim())
      : fail("B3: first deposit", `chip=${JSON.stringify(adChip)} bal=${JSON.stringify(adBal)}`);
  } catch (e) {
    fail("B3: legacy display", String(e.message || e).slice(0, 150));
    await page.keyboard.press("Escape").catch(() => {});
    await page.waitForTimeout(300);
  }
  // first deposit OPENS the cycle (Kwabena — 1 seed deposit stays history,
  // no records; custom 20 → Cycle 1 opens at 20, balance 20 + 20 = 40;
  // Sena already opened her cycle in the DATE test above)
  try {
    await page.locator('button:has-text("Back to accounts")').first().click({ timeout: 8000 });
    await page.locator('input[placeholder="Search member name or ID…"]').fill("Kwabena");
    await page.waitForTimeout(400);
    await page.locator(".st-member").first().click({ timeout: 8000 });
    await page.waitForTimeout(600);
    await page.locator('button:has-text("+ Deposit")').first().click({ timeout: 8000 });
    await page.waitForSelector('[data-testid="first-deposit-hint"]', { timeout: 8000 });
    ok("B3: reopened modal shows the first-deposit hint (seed history not converted)");
    await page.locator('.modal input[type="number"]').fill("20");
    await page.locator('button:text-is("Confirm")').click();
    await page.waitForFunction(() => document.body.innerText.includes("Transaction of GHS 20 recorded"), null, { timeout: 8000 });
    await page.waitForTimeout(600);
    const chip1 = await page.locator('[data-testid="cycle-chip-1"]').count();
    const navTxt2 = await page.locator("body").innerText();
    const balS = await page.locator(".lh-balance").innerText().catch(() => "");
    chip1 >= 1 && navTxt2.includes("Cycle 1 of 1") && balS.trim() === "GHS 40"
      ? ok("B3: deposit continued Cycle 1 (chip + nav + balance)", balS.trim())
      : fail("B3: continued cycle", `chip1=${chip1} nav=${navTxt2.includes("Cycle 1 of 1")} bal=${JSON.stringify(balS)}`);
    // the reopened modal must SEE the cycle that deposit just opened — it
    // used to keep the pre-deposit snapshot and claim "No cycle yet"
    await page.locator('button:has-text("+ Deposit")').first().click({ timeout: 8000 });
    await page.waitForSelector('[data-testid="deposit-cycle-picker"]', { timeout: 5000 });
    const reopenChips = await page.locator('[data-testid="deposit-cycle-picker"] .cycle-chip').count();
    reopenChips >= 1
      ? ok("B3: reopened deposit modal shows the opened cycle (not 'No cycle yet')")
      : fail("B3: modal stale", `pickerChips=${reopenChips}`);
    await page.locator('.modal button:has-text("Cancel")').first().click();
    await page.waitForTimeout(300);
  } catch (e) {
    fail("B3: first deposit opens cycle", String(e.message || e).slice(0, 150));
    await page.keyboard.press("Escape").catch(() => {});
    await page.waitForTimeout(300);
  }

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

  // tellers may CREATE loan applications (saved pending → admin approves);
  // Approve stays hidden on the list
  await tp.locator('nav button:has-text("Loans")').first().click();
  await tp.waitForTimeout(600);
  const nlBtn = await tp.locator('button:has-text("New Loan")').count();
  const apBtn = await tp.locator('button:has-text("Approve")').count();
  nlBtn >= 1 && apBtn === 0
    ? ok("TELLER: Loans page — New Loan available; Approve hidden")
    : fail("TELLER: Loans gating", `new=${nlBtn} approve=${apBtn}`);
  // submit a real application → saved as pending
  try {
    await tp.locator('button:has-text("New Loan")').first().click({ timeout: 8000 });
    await tp.waitForSelector('[data-testid="loan-form-page"]', { timeout: 8000 });
    ok("TELLER: New Loan application form opens");
    await tp.locator(".m-select-input").click({ timeout: 8000 });
    await tp.locator(".m-select-input").fill("Kwabena", { timeout: 8000 });
    await tp.waitForTimeout(400);
    await tp.locator('.m-select-item:has-text("Kwabena")').first().click({ timeout: 8000 });
    await tp.locator('input[placeholder="e.g. 5000"]').fill("700");
    await tp.locator('input[placeholder="Default: 18%"]').fill("10");
    await tp.locator('input[placeholder="e.g. 12 months"]').fill("3");
    await tp.locator('button:has-text("Submit Application")').click({ timeout: 8000 });
    await tp.waitForSelector('[data-testid="loan-form-page"]', { state: "detached", timeout: 10000 });
    ok("TELLER: application submitted (saved pending → admin approves)");
  } catch (e) {
    fail("TELLER: loan submission", String(e.message || e).slice(0, 150));
    await tp.locator('button:text-is("Cancel")').first().click({ timeout: 3000 }).catch(() => {});
    await tp.waitForTimeout(400);
  }
  // pending application → Edit available for teller on the row, Approve/Reject admin-only
  try {
    await tp.locator('button:has-text("Pending")').first().click({ timeout: 8000 });
    await tp.waitForTimeout(500);
    const pendRow = tp.locator("tr").filter({ hasText: "Kwabena" }).first();
    const rEdit = await pendRow.locator('button:has-text("Edit")').count();
    const rAppr = await pendRow.locator('button:has-text("Approve")').count();
    const rRej = await pendRow.locator('button:has-text("Reject")').count();
    if (rEdit >= 1 && rAppr === 0 && rRej === 0) {
      await pendRow.locator('button:has-text("Edit")').first().click({ timeout: 8000 });
      await tp.waitForSelector('[data-testid="loan-form-page"]', { timeout: 8000 });
      ok("TELLER: pending loan — Edit opens application form; Approve/Reject hidden", `edit=${rEdit}`);
      await tp.locator('button:text-is("Cancel")').first().click({ timeout: 8000 });
      await tp.waitForSelector('[data-testid="loan-form-page"]', { state: "detached", timeout: 8000 });
    } else {
      fail("TELLER: pending loan gates", `edit=${rEdit} approve=${rAppr} reject=${rRej}`);
    }
    await tp.waitForTimeout(400);
  } catch (e) {
    fail("TELLER: pending loan edit", String(e.message || e).slice(0, 150));
    await tp.locator('button:text-is("Cancel")').first().click({ timeout: 3000 }).catch(() => {});
    await tp.locator('button:text-is("Back")').first().click({ timeout: 2000 }).catch(() => {});
    await tp.waitForTimeout(300);
  }
  // active loan → Pay button available on the detail modal's schedule
  try {
    await tp.locator('button:has-text("Active")').first().click({ timeout: 8000 });
    await tp.waitForTimeout(500);
    const actRow = tp.locator("tr").filter({ hasText: "L-2026-KR82M1" }).first();
    await actRow.locator('button:has-text("Details")').first().click({ timeout: 8000 });
    await tp.waitForSelector('[data-testid="loan-details"]', { timeout: 8000 });
    await tp.locator('button:has-text("Load Repayment Schedule")').first().click({ timeout: 8000 }).catch(() => {});
    await tp.waitForSelector('table:has-text("Due Date")', { timeout: 10000 });
    const payN = await tp.locator('[data-testid="loan-details"] button:text-is("Pay")').count();
    payN >= 1
      ? ok("TELLER: active loan details — Pay available on the schedule")
      : fail("TELLER: loan pay", `Pay buttons=${payN}`);
    await tp.locator('button:text-is("Close")').last().click({ timeout: 5000 });
    await tp.waitForTimeout(400);
  } catch (e) {
    fail("TELLER: active loan pay", String(e.message || e).slice(0, 150));
    await tp.locator('button:text-is("Close")').last().click({ timeout: 3000 }).catch(() => {});
    await tp.keyboard.press("Escape").catch(() => {});
    await tp.waitForTimeout(300);
  }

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
  ncLoan >= 1 && ncSav >= 1
    ? ok("TELLER: can add loan + savings customers (New Customer on both pages)")
    : fail("TELLER: customer pages gating", `loan=${ncLoan} savings=${ncSav}`);
  // detail sheet lets the teller edit a customer (both registries share it)
  try {
    await tp.locator('button:has-text("View")').first().click({ timeout: 8000 });
    await tp.locator('button:has-text("Edit Customer")').waitFor({ state: "visible", timeout: 5000 });
    await tp.locator('button:has-text("Edit Customer")').click({ timeout: 5000 });
    await tp.waitForSelector('h2:has-text("Edit Customer")', { timeout: 5000 });
    ok("TELLER: can edit customers (edit modal opens from detail sheet)");
    // the sheet closes itself when Edit opens (setDetailId(null)) — only the modal remains
    await tp.locator('button:text-is("Cancel")').first().click({ timeout: 4000 });
    await tp.waitForTimeout(300);
  } catch (e) {
    fail("TELLER: customer edit", String(e.message || e).slice(0, 150));
    await tp.keyboard.press("Escape").catch(() => {});
    await tp.waitForTimeout(300);
  }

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
  // savings picker lists only savings-side customers (loan-only Kofi hidden)
  await tp.locator('[data-testid="teller-action-deposit"]').click();
  await tp.locator('[data-testid="teller-tx-modal"]').waitFor({ state: "visible", timeout: 5000 });
  await tp.locator('[data-testid="teller-tx-member"]').fill("Sena");
  await tp.waitForTimeout(300);
  const savSenaN = await tp.locator('[data-testid="teller-tx-member-option"]').count();
  savSenaN >= 1
    ? ok("TELLER: savings picker lists savings-side customers", `Sena ×${savSenaN}`)
    : fail("TELLER: savings picker", "Sena missing from deposit search");
  // loan-only fixture: Selorm (L-001) lives in the loan book, never in savings
  await tp.locator('[data-testid="teller-tx-member"]').fill("Selorm");
  await tp.waitForTimeout(300);
  const savKofiN = await tp.locator('[data-testid="teller-tx-member-option"]').count();
  savKofiN === 0
    ? ok("TELLER: savings picker hides loan-only members")
    : fail("TELLER: savings picker", `Selorm shown ×${savKofiN} (loan-only)`);
  await tp.locator('[data-testid="teller-tx-modal"] button:has-text("Cancel")').click();

  // first teller deposit hits the desk gate — Afua has history but no custom
  // amount; the teller sets 100 here, then the 75 opens Cycle 1 at 100 and
  // the receipt notes it
  await tp.locator('[data-testid="teller-action-deposit"]').click();
  await tp.locator('[data-testid="teller-tx-modal"]').waitFor({ state: "visible", timeout: 5000 });
  await tp.locator('[data-testid="teller-tx-member"]').fill("Afua");
  await tp.waitForTimeout(300);
  const afuaOptN = await tp.locator('[data-testid="teller-tx-member-option"]').count();
  if (afuaOptN >= 1) {
    await tp.locator('[data-testid="teller-tx-member-option"]').first().click();
    await tp.locator('[data-testid="teller-tx-amount"]').fill("75");
    await tp.locator('[data-testid="teller-tx-submit"]').click();
    // desk first-cycle gate: teller types the slot size right here
    await tp.locator('[data-testid="customamount-prompt"]').waitFor({ state: "visible", timeout: 8000 });
    await tp.locator('[data-testid="customamount-input"]').fill("100");
    await tp.locator('[data-testid="customamount-confirm"]').click();
    await tp.locator('[data-testid="teller-receipt"]').waitFor({ state: "visible", timeout: 8000 });
    const rc2 = await tp.locator('[data-testid="teller-receipt"]').innerText();
    // the gate-set first deposit OPENS Cycle 1 at GHS 100 — the receipt
    // Note carries that fact (res.warning), so it must be present now
    rc2.includes("GHS 75") && rc2.includes("Cycle 1 opened")
      ? ok("TELLER: desk gate → deposit opens Cycle 1 (receipt notes it)", rc2.replace(/\n/g, "|").slice(0, 130))
      : fail("TELLER: deposit cycle", rc2.replace(/\n/g, "|").slice(0, 180));
    await tp.locator('[data-testid="teller-receipt"] button:has-text("Done")').click();
  } else {
    fail("TELLER: first deposit cycle", "Afua not in savings picker");
  }

  // cash drawer: open with float, close balanced
  await tp.locator('[data-testid="teller-open-drawer"]').click();
  await tp.locator('[data-testid="teller-float-input"]').fill("1000");
  await tp.locator('[data-testid="teller-float-submit"]').click();
  await tp.locator('[data-testid="teller-drawer-panel"]', { hasText: "Expected cash" }).waitFor({ state: "visible", timeout: 5000 });
  ok("TELLER: drawer opens with opening float");
  await tp.locator('[data-testid="teller-close-drawer"]').click();
  await tp.locator('[data-testid="teller-count-input"]').fill("1575"); // 1000 float + 500 + 75 deposits
  await tp.locator('[data-testid="teller-count-submit"]').click();
  await tp.locator('[data-testid="teller-drawer-closed"]').waitFor({ state: "visible", timeout: 5000 });
  const drTxt = await tp.locator('[data-testid="teller-drawer-closed"]').innerText();
  drTxt.includes("Balanced")
    ? ok("TELLER: end-of-day count balances (variance 0)")
    : fail("TELLER: drawer close", drTxt.slice(0, 120).replace(/\n/g, "|"));

  // ── TELLER: actually CREATES one customer in each book (not just the button) ──
  try {
    await tp.locator("nav button", { hasText: /^Savings Customers$/ }).first().click();
    await tp.waitForTimeout(500);
    await tp.locator('button:has-text("New Customer")').first().click({ timeout: 8000 });
    await tp.waitForSelector('h2:has-text("Register New Savings Customer")', { timeout: 5000 });
    await tp.locator('input[placeholder="e.g. Kwame Asante"]').fill("Teller Sav Member", { timeout: 5000 });
    await tp.locator('input[placeholder="e.g. 0550-123456"]').fill("0711 222 333");
    await tp.locator('button:has-text("Register Customer")').click();
    const tSavOk = await tp.waitForFunction(() => document.body.innerText.includes("Customer registered!"), null, { timeout: 8000 }).then(() => true).catch(() => false);
    await tp.locator("nav button", { hasText: /^Loan Customers$/ }).first().click();
    await tp.waitForTimeout(500);
    await tp.locator('button:has-text("New Customer")').first().click({ timeout: 8000 });
    await tp.waitForSelector('h2:has-text("Register New Loan Customer")', { timeout: 5000 });
    await tp.locator('input[placeholder="e.g. Kwame Asante"]').fill("Teller Loan Member", { timeout: 5000 });
    await tp.locator('input[placeholder="e.g. 0550-123456"]').fill("0711 444 555");
    await tp.locator('button:has-text("Register Customer")').click();
    const tLoanOk = await tp.waitForFunction(() => document.body.innerText.includes("Customer registered!"), null, { timeout: 8000 }).then(() => true).catch(() => false);
    tSavOk && tLoanOk
      ? ok("TELLER-CUST: teller creates a savings customer AND a loan customer")
      : fail("TELLER-CUST create", `sav=${tSavOk} loan=${tLoanOk}`);
    // each lands in its own book with the right ID prefix…
    await tp.locator("nav button", { hasText: /^Savings Customers$/ }).first().click();
    await tp.waitForTimeout(400);
    await tp.locator('input[placeholder*="Search by name"]').fill("Teller Sav");
    await tp.waitForTimeout(400);
    const tSavTxt = await tp.locator("tbody").innerText().catch(() => "");
    await tp.locator("nav button", { hasText: /^Loan Customers$/ }).first().click();
    await tp.waitForTimeout(400);
    await tp.locator('input[placeholder*="Search by name"]').fill("Teller Loan");
    await tp.waitForTimeout(400);
    const tLoanTxt = await tp.locator("tbody").innerText().catch(() => "");
    // …and neither member leaks onto the other book's page
    await tp.locator('input[placeholder*="Search by name"]').fill("Teller Sav");
    await tp.waitForTimeout(400);
    const crossLoan = (await tp.locator("tbody").innerText().catch(() => "")).includes("Teller Sav Member");
    await tp.locator("nav button", { hasText: /^Savings Customers$/ }).first().click();
    await tp.waitForTimeout(400);
    await tp.locator('input[placeholder*="Search by name"]').fill("Teller Loan");
    await tp.waitForTimeout(400);
    const crossSav = (await tp.locator("tbody").innerText().catch(() => "")).includes("Teller Loan Member");
    const savOK = /\bM-\d{3}\b/.test(tSavTxt) && tSavTxt.includes("Teller Sav Member");
    const loanOK = /\bL-\d{3}\b/.test(tLoanTxt) && tLoanTxt.includes("Teller Loan Member");
    savOK && loanOK && !crossLoan && !crossSav
      ? ok("TELLER-CUST: M- id on savings book, L- id on loan book, no cross-leak")
      : fail("TELLER-CUST books", `sav=${savOK} loan=${loanOK} crossLoan=${crossLoan} crossSav=${crossSav}`);

    // View must open the LOAN customer's own detail — it used to look the
    // record up in the savings list and silently do nothing
    await tp.locator("nav button", { hasText: /^Loan Customers$/ }).first().click();
    await tp.waitForTimeout(400);
    await tp.locator('input[placeholder*="Search by name"]').fill("Teller Loan");
    await tp.waitForTimeout(400);
    await tp.locator('button:has-text("View")').first().click({ timeout: 8000 });
    const lvSheet = await tp.waitForSelector('.m-profile-head:has-text("Teller Loan Member")', { timeout: 5000 }).then(() => true).catch(() => false);
    const lvActions = (await tp.locator(".m-sheet-actions").count()) > 0;
    lvSheet && lvActions
      ? ok("LOAN-VIEW: View opens the loan customer's detail sheet")
      : fail("LOAN-VIEW", `sheet=${lvSheet} actions=${lvActions}`);

    // Loan history page: empty state for a member with no loans yet
    await tp.locator('button:has-text("Loan history")').first().click({ timeout: 5000 });
    const lhEmpty = await tp.waitForSelector('[data-testid="loan-history"]', { timeout: 5000 }).then(() => true).catch(() => false);
    const lhEmptyTxt = lhEmpty ? await tp.locator('[data-testid="loan-history"]').innerText().catch(() => "") : "";
    lhEmpty && lhEmptyTxt.includes("No loans on file")
      ? ok("LOAN-HISTORY: empty state shows for a member with no loans")
      : fail("LOAN-HISTORY empty", `shown=${lhEmpty} txt=${lhEmptyTxt.slice(0, 60)}`);
    await tp.locator('.m-sheet-actions button:has-text("Close")').click({ timeout: 5000 }).catch(() => {});
    await tp.waitForTimeout(400);

    // Selorm (L-001) has loans → history lists them all and prints
    await tp.locator('input[placeholder*="Search by name"]').fill("Selorm");
    await tp.waitForTimeout(400);
    await tp.locator('button:has-text("View")').first().click({ timeout: 8000 });
    await tp.waitForSelector('.m-profile-head', { timeout: 5000 });
    await tp.locator('button:has-text("Loan history")').first().click({ timeout: 5000 });
    const lhRows = await tp.locator('[data-testid="loan-history"] .m-loan-item').count();
    lhRows >= 1
      ? ok("LOAN-HISTORY: lists every loan the member has taken", `rows=${lhRows}`)
      : fail("LOAN-HISTORY rows", `rows=${lhRows}`);
    const [lhPopup] = await Promise.all([
      tp.waitForEvent("popup", { timeout: 12000 }),
      tp.locator('[data-testid="print-loan-history"]').click({ timeout: 5000 }),
    ]);
    await lhPopup.waitForLoadState("domcontentloaded", { timeout: 12000 });
    const lhHtml = await lhPopup.content();
    lhHtml.includes("Loan History") && lhHtml.includes("Loan ID")
      ? ok("LOAN-HISTORY: print document opens with the member's loans", `len=${lhHtml.length}`)
      : fail("LOAN-HISTORY print", `title=${await lhPopup.title().catch(() => "?")} len=${lhHtml.length}`);
    await lhPopup.close().catch(() => {});
    await tp.locator('.m-sheet-actions button:has-text("Close")').click({ timeout: 5000 }).catch(() => {});
    await tp.waitForTimeout(300);
  } catch (e) {
    fail("TELLER-CUST", String(e.message || e).slice(0, 150));
    await tp.keyboard.press("Escape").catch(() => {});
    await tp.waitForTimeout(300);
  }

  // ── TELLER: New Loan picker offers ONLY loan-book members ──
  try {
    await tp.locator("nav button", { hasText: /^Loans$/ }).first().click();
    await tp.waitForTimeout(500);
    await tp.locator('button:has-text("New Loan")').first().click({ timeout: 8000 });
    await tp.waitForSelector('.m-select-input', { timeout: 8000 });
    const tMs = tp.locator('.m-select-input').first();
    await tMs.click();
    await tMs.fill("Selorm");
    await tp.waitForTimeout(400);
    const tSelormShown = (await tp.locator('.m-select-item:has-text("Selorm")').count()) > 0;
    await tMs.fill("Kofi");
    await tp.waitForTimeout(400);
    const tKofiHidden = (await tp.locator('.m-select-item:has-text("Kofi")').count()) === 0;
    await tp.locator('button:text-is("Cancel")').first().click({ timeout: 8000 });
    await tp.waitForTimeout(300);
    tSelormShown && tKofiHidden
      ? ok("TELLER-LOAN: New Loan picker = loan book only (Selorm in, Kofi out)")
      : fail("TELLER-LOAN picker", `selorm=${tSelormShown} kofiHidden=${tKofiHidden}`);
  } catch (e) {
    fail("TELLER-LOAN picker", String(e.message || e).slice(0, 150));
    await tp.keyboard.press("Escape").catch(() => {});
    await tp.waitForTimeout(300);
  }

  // ── Deposit is no longer offered on the customer detail sheet; the
  // member's first deposit still opens Cycle 1 (via the Savings page) ──
  try {
    // detail sheet: the Deposit button was removed from the savings
    // customer's detail modal — assert it stays gone
    await tp.locator("nav button", { hasText: /^Savings Customers$/ }).first().click();
    await tp.waitForTimeout(500);
    await tp.locator('input[placeholder*="Search by name"]').fill("Teller Sav");
    await tp.waitForTimeout(400);
    await tp.locator('button:has-text("View")').first().click({ timeout: 8000 });
    await tp.locator('.m-sheet-actions').waitFor({ state: "visible", timeout: 5000 });
    const sheetDepN = await tp.locator('.m-sheet-actions button:has-text("Deposit")').count();
    sheetDepN === 0
      ? ok("TELLER-DEPOSIT: no Deposit button on the customer detail sheet (removed)")
      : fail("TELLER-DEPOSIT button", `count=${sheetDepN} — expected 0`);
    await tp.locator('.m-sheet-actions button:has-text("Close")').click({ timeout: 5000 }).catch(() => {});
    await tp.waitForTimeout(400);

    // first deposit opens Cycle 1 — from the member's Savings page grid
    await tp.locator("nav button", { hasText: /^Savings$/ }).first().click();
    await tp.waitForTimeout(500);
    await tp.locator('input[placeholder="Search member name or ID…"]').fill("Teller Sav");
    await tp.waitForTimeout(400);
    await tp.locator(".st-member").first().click({ timeout: 8000 });
    await tp.waitForTimeout(600);
    await tp.locator('button:has-text("+ Deposit")').first().click({ timeout: 8000 });
    await tp.fill('.modal input[type="number"]', "40");
    await tp.fill('.modal input[type="date"]', "2026-11-16");
    await tp.locator('.modal button:has-text("Confirm")').first().click();
    // first-cycle gate: registered without a custom amount → set it here
    await tp.locator('[data-testid="customamount-prompt"]').waitFor({ state: "visible", timeout: 8000 });
    await tp.locator('[data-testid="customamount-input"]').fill("50");
    await tp.locator('[data-testid="customamount-confirm"]').click();
    const depToast = await tp.waitForFunction(
      () => document.body.innerText.includes("Transaction of GHS 40 recorded") && document.body.innerText.includes("Cycle 1 opened"),
      null,
      { timeout: 10000 }
    ).then(() => true).catch(() => false);
    depToast
      ? ok("TELLER-DEPOSIT: member-page deposit executed — Cycle 1 opened")
      : fail("TELLER-DEPOSIT submit", "deposit + 'Cycle 1 opened' toast not shown");

    // member view now shows the cycle the deposit opened
    const postChips = await tp.locator('[data-testid="cycle-chip-1"]').count();
    const postTxt = await tp.locator("body").innerText();
    postChips >= 1 && postTxt.includes("Cycle 1 of 1")
      ? ok("CYCLES-NEW: first deposit opened Cycle 1 (chip + nav)")
      : fail("CYCLES-NEW post", `chip1=${postChips} nav=${postTxt.includes("Cycle 1 of 1")}`);

    // return the teller to the desk for the tests below
    await tp.locator('nav button:has-text("Dashboard")').first().click();
    await tp.waitForSelector('[data-testid="teller-dashboard"]');
  } catch (e) {
    fail("TELLER-DEPOSIT flow", String(e.message || e).slice(0, 150));
    await tp.keyboard.press("Escape").catch(() => {});
    await tp.waitForTimeout(300);
    await tp.locator('nav button:has-text("Dashboard")').first().click().catch(() => {});
    await tp.waitForTimeout(300);
  }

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

  // ── DELETE: permanent removal of deactivated members, both books ──
  console.log("STEP: customer delete (both books)");
  // Active members never offer Delete
  await nav("Savings Customers");
  await page.waitForTimeout(400);
  const activeDeleteN = await page.locator('tbody button:has-text("Delete")').count();
  activeDeleteN === 0
    ? ok("DELETE: active savings members show no Delete button")
    : fail("DELETE: active gating", `Delete buttons ×${activeDeleteN}`);

  // Inactive seed member (Esi — no money records): Delete sits beside Reactivate
  await page.locator('button:has-text("Inactive")').first().click({ timeout: 8000 });
  await page.waitForTimeout(400);
  const esiRow = page.locator("tr").filter({ hasText: "Esi Quartey" }).first();
  const esiBtns = await esiRow.locator("button").allInnerTexts();
  esiBtns.some((t) => t.includes("Delete")) && esiBtns.some((t) => t.includes("Reactivate"))
    ? ok("DELETE: row shows Delete beside Reactivate")
    : fail("DELETE: row buttons", esiBtns.join("|"));

  // Detail sheet offers the pair too — and executes (Esi has zero txs)
  await esiRow.locator('button:has-text("View")').first().click({ timeout: 8000 });
  await page.locator(".m-sheet-actions").waitFor({ state: "visible", timeout: 5000 });
  const sheetBtns = await page.locator(".m-sheet-actions button").allInnerTexts();
  sheetBtns.some((t) => t.includes("Delete")) && sheetBtns.some((t) => t.includes("Reactivate"))
    ? ok("DELETE: detail sheet shows Delete beside Reactivate")
    : fail("DELETE: sheet buttons", sheetBtns.join("|"));
  await page.locator('.m-sheet-actions button:has-text("Delete")').click({ timeout: 5000 });
  await page.waitForFunction(
    () => document.body.innerText.includes("Tap again to delete"),
    null,
    { timeout: 4000 }
  ).catch(() => {});
  const tapAgain = (await page.locator(".m-sheet-actions").innerText()).includes("Tap again to delete");
  if (tapAgain) {
    await page.locator('.m-sheet-actions button:has-text("Tap again to delete")').click({ timeout: 5000 });
    const delToast = await page.waitForFunction(
      () => document.body.innerText.includes("Customer deleted"),
      null,
      { timeout: 8000 }
    ).then(() => true).catch(() => false);
    await page.waitForTimeout(600);
    const esiGone = !(await page.locator("tbody").innerText().catch(() => "")).includes("Esi Quartey");
    delToast && esiGone
      ? ok("DELETE: deactivated savings member deleted from detail sheet")
      : fail("DELETE: sheet delete", `toast=${delToast} gone=${esiGone}`);
  } else {
    fail("DELETE: sheet delete", "no tap-to-confirm state");
  }

  // Savings full cycle: create (M- id) → deactivate → delete
  await nav("Savings Customers");
  await page.locator('button:has-text("New Customer")').first().click({ timeout: 8000 });
  await page.waitForSelector('h2:has-text("Register New Savings Customer")', { timeout: 5000 });
  await page.locator('input[placeholder="e.g. Kwame Asante"]').fill("Delete Me Savings", { timeout: 5000 });
  await page.locator('input[placeholder="e.g. 0550-123456"]').fill("0700 111 222");
  await page.locator('button:has-text("Register Customer")').click();
  const regSavOk = await page.waitForFunction(
    () => document.body.innerText.includes("Customer registered!"),
    null,
    { timeout: 8000 }
  ).then(() => true).catch(() => false);
  regSavOk
    ? ok("DELETE: savings member created for delete cycle")
    : fail("DELETE: savings create", "toast 'Customer registered!' not shown");
  await nav("Savings Customers");
  // same-route nav doesn't remount — the tab state persists, pin it to Active
  await page.locator('button:has-text("Active")').first().click({ timeout: 8000 });
  await page.waitForTimeout(400);
  await page.locator('input[placeholder*="Search by name"]').fill("Delete Me");
  await page.waitForTimeout(400);
  const dmsRowTxt = await page.locator("tbody").innerText().catch(() => "");
  const hasMId = /\bM-\d{3}\b/.test(dmsRowTxt);
  hasMId
    ? ok("DELETE: new savings member carries M- id")
    : fail("DELETE: savings id", dmsRowTxt.slice(0, 100).replace(/\n/g, "|"));
  await page.locator("tr").filter({ hasText: "Delete Me Savings" }).first()
    .locator('button:has-text("Deactivate")').click({ timeout: 8000 });
  await page.locator('[data-testid="confirm-dialog"] button:has-text("Confirm")').click({ timeout: 5000 });
  await page.waitForTimeout(700);
  await page.locator('button:has-text("Inactive")').first().click({ timeout: 8000 });
  await page.waitForTimeout(400);
  const dmsInactive = page.locator("tr").filter({ hasText: "Delete Me Savings" });
  if ((await dmsInactive.count()) >= 1) {
    await dmsInactive.first().locator('button:has-text("Delete")').click({ timeout: 8000 });
    await page.locator('[data-testid="confirm-dialog"] button:has-text("Confirm")').click({ timeout: 5000 });
    const dmsToast = await page.waitForFunction(
      () => document.body.innerText.includes("Customer deleted"),
      null,
      { timeout: 8000 }
    ).then(() => true).catch(() => false);
    await page.waitForTimeout(600);
    const dmsGone = !(await page.locator("tbody").innerText().catch(() => "")).includes("Delete Me Savings");
    dmsToast && dmsGone
      ? ok("DELETE: deactivated savings member deleted (full cycle)")
      : fail("DELETE: savings full cycle", `toast=${dmsToast} gone=${dmsGone}`);
  } else {
    fail("DELETE: savings full cycle", "member missing from Inactive tab after deactivate");
  }

  // Blocked: savings member WITH money records cannot be deleted (Adjoa) —
  // then restored via Reactivate
  await nav("Savings Customers");
  await page.locator('button:has-text("Active")').first().click({ timeout: 8000 });
  // same-route state persists — clear the previous search so Adjoa is listed
  await page.locator('input[placeholder*="Search by name"]').fill("");
  await page.waitForTimeout(400);
  const adjoaRow = page.locator("tr").filter({ hasText: "Adjoa Owusu" }).first();
  await adjoaRow.locator('button:has-text("Deactivate")').click({ timeout: 8000 });
  await page.locator('[data-testid="confirm-dialog"] button:has-text("Confirm")').click({ timeout: 5000 });
  await page.waitForTimeout(700);
  await page.locator('button:has-text("Inactive")').first().click({ timeout: 8000 });
  await page.waitForTimeout(400);
  const adjoaInactive = page.locator("tr").filter({ hasText: "Adjoa Owusu" });
  if ((await adjoaInactive.count()) >= 1) {
    await adjoaInactive.first().locator('button:has-text("Delete")').click({ timeout: 8000 });
    await page.locator('[data-testid="confirm-dialog"] button:has-text("Confirm")').click({ timeout: 5000 });
    const blockToast = await page.waitForFunction(
      () => document.body.innerText.includes("Cannot delete"),
      null,
      { timeout: 8000 }
    ).then(() => true).catch(() => false);
    await page.waitForTimeout(600);
    const stillThere = (await page.locator("tbody").innerText().catch(() => "")).includes("Adjoa Owusu");
    blockToast && stillThere
      ? ok("DELETE: savings member with transactions is blocked")
      : fail("DELETE: savings blocked", `toast=${blockToast} stillThere=${stillThere}`);
    await adjoaInactive.first().locator('button:has-text("Reactivate")').click({ timeout: 8000 });
    await page.waitForTimeout(700);
    await page.locator('button:has-text("Active")').first().click({ timeout: 8000 });
    await page.waitForTimeout(400);
    const restored = (await page.locator("tbody").innerText().catch(() => "")).includes("Adjoa Owusu");
    restored
      ? ok("DELETE: blocked member restored via Reactivate")
      : fail("DELETE: reactivate", "Adjoa missing from active tab after reactivate");
  } else {
    fail("DELETE: savings blocked", "Adjoa missing from Inactive tab after deactivate");
  }

  // Loan book full cycle: create (L- id) → deactivate → delete
  await nav("Loan Customers");
  await page.locator('button:has-text("New Customer")').first().click({ timeout: 8000 });
  await page.waitForSelector('h2:has-text("Register New Loan Customer")', { timeout: 5000 });
  await page.locator('input[placeholder="e.g. Kwame Asante"]').fill("Delete Me Loan", { timeout: 5000 });
  await page.locator('input[placeholder="e.g. 0550-123456"]').fill("0700 333 444");
  await page.locator('button:has-text("Register Customer")').click();
  const regLoanOk = await page.waitForFunction(
    () => document.body.innerText.includes("Customer registered!"),
    null,
    { timeout: 8000 }
  ).then(() => true).catch(() => false);
  regLoanOk
    ? ok("DELETE: loan member created for delete cycle")
    : fail("DELETE: loan create", "toast 'Customer registered!' not shown");
  await nav("Loan Customers");
  await page.locator('button:has-text("Active")').first().click({ timeout: 8000 });
  await page.waitForTimeout(400);
  await page.locator('input[placeholder*="Search by name"]').fill("Delete Me");
  await page.waitForTimeout(400);
  const dmlRowTxt = await page.locator("tbody").innerText().catch(() => "");
  const hasLId = /\bL-\d{3}\b/.test(dmlRowTxt);
  hasLId
    ? ok("DELETE: new loan member carries L- id")
    : fail("DELETE: loan id", dmlRowTxt.slice(0, 100).replace(/\n/g, "|"));
  await page.locator("tr").filter({ hasText: "Delete Me Loan" }).first()
    .locator('button:has-text("Deactivate")').click({ timeout: 8000 });
  await page.locator('[data-testid="confirm-dialog"] button:has-text("Confirm")').click({ timeout: 5000 });
  await page.waitForTimeout(700);
  await page.locator('button:has-text("Inactive")').first().click({ timeout: 8000 });
  await page.waitForTimeout(400);
  const dmlInactive = page.locator("tr").filter({ hasText: "Delete Me Loan" });
  if ((await dmlInactive.count()) >= 1) {
    await dmlInactive.first().locator('button:has-text("Delete")').click({ timeout: 8000 });
    await page.locator('[data-testid="confirm-dialog"] button:has-text("Confirm")').click({ timeout: 5000 });
    const dmlToast = await page.waitForFunction(
      () => document.body.innerText.includes("Customer deleted"),
      null,
      { timeout: 8000 }
    ).then(() => true).catch(() => false);
    await page.waitForTimeout(600);
    const dmlGone = !(await page.locator("tbody").innerText().catch(() => "")).includes("Delete Me Loan");
    dmlToast && dmlGone
      ? ok("DELETE: deactivated loan member deleted (L- full cycle)")
      : fail("DELETE: loan full cycle", `toast=${dmlToast} gone=${dmlGone}`);
  } else {
    fail("DELETE: loan full cycle", "member missing from Inactive tab after deactivate");
  }

  // Loan member WITH loans is blocked (Afua holds an active loan) — then restored
  await nav("Loan Customers");
  await page.locator('button:has-text("Active")').first().click({ timeout: 8000 });
  await page.locator('input[placeholder*="Search by name"]').fill("");
  await page.waitForTimeout(400);
  const afuaRowL = page.locator("tr").filter({ hasText: "Afua Danso" }).first();
  await afuaRowL.locator('button:has-text("Deactivate")').click({ timeout: 8000 });
  await page.locator('[data-testid="confirm-dialog"] button:has-text("Confirm")').click({ timeout: 5000 });
  await page.waitForTimeout(700);
  await page.locator('button:has-text("Inactive")').first().click({ timeout: 8000 });
  await page.waitForTimeout(400);
  const afuaInactiveL = page.locator("tr").filter({ hasText: "Afua Danso" });
  if ((await afuaInactiveL.count()) >= 1) {
    await afuaInactiveL.first().locator('button:has-text("Delete")').click({ timeout: 8000 });
    await page.locator('[data-testid="confirm-dialog"] button:has-text("Confirm")').click({ timeout: 5000 });
    const loanBlockToast = await page.waitForFunction(
      () => document.body.innerText.includes("Cannot delete"),
      null,
      { timeout: 8000 }
    ).then(() => true).catch(() => false);
    await page.waitForTimeout(600);
    const afuaStill = (await page.locator("tbody").innerText().catch(() => "")).includes("Afua Danso");
    loanBlockToast && afuaStill
      ? ok("DELETE: loan member with loans is blocked")
      : fail("DELETE: loan blocked", `toast=${loanBlockToast} still=${afuaStill}`);
    await afuaInactiveL.first().locator('button:has-text("Reactivate")').click({ timeout: 8000 });
    await page.waitForTimeout(700);
    ok("DELETE: blocked loan member reactivated");
  } else {
    fail("DELETE: loan blocked", "Afua missing from Inactive tab after deactivate");
  }

  // ── NAV: savings balance in the details modal ⇄ member cycles view ──
  try {
    await nav("Savings Customers");
    await page.waitForTimeout(400);
    await page.locator('input[placeholder*="Search by name"]').fill("Adjoa");
    await page.waitForTimeout(400);
    await page.locator("tbody tr", { hasText: "Adjoa" }).first().locator('button:has-text("View")').click({ timeout: 8000 });
    await page.locator(".m-sheet-actions").waitFor({ state: "visible", timeout: 5000 });
    ok("NAV: savings customer's details sheet opens");

    // the Savings balance component (not a button) jumps to the cycles view
    await page.locator('[data-testid="savings-stat-link"]').click({ timeout: 8000 });
    await page.waitForTimeout(700);
    const navCycles = (await page.locator("body").innerText()).includes("Adjoa");
    const newCycleBtnN = await page.locator('[data-testid="new-cycle-btn"]').count();
    navCycles && newCycleBtnN >= 1
      ? ok("NAV: balance click opens the member's cycles view on Savings")
      : fail("NAV: to cycles", `member=${navCycles} newCycleBtn=${newCycleBtnN}`);

    // from the cycles view, "Customer details" returns to the details modal
    await page.locator('button:has-text("Customer details")').first().click({ timeout: 8000 });
    await page.waitForTimeout(700);
    const sheetBack = await page.locator(".m-sheet-actions").count();
    const sheetHasAdjoa = (await page.locator("body").innerText()).includes("Adjoa Owusu");
    sheetBack >= 1 && sheetHasAdjoa
      ? ok("NAV: 'Customer details' returns to the details modal")
      : fail("NAV: back to details", `sheet=${sheetBack} adjoa=${sheetHasAdjoa}`);
    await page.locator('.m-sheet-actions button:has-text("Close")').first().click({ timeout: 4000 }).catch(() => {});
    await page.waitForTimeout(300);
  } catch (e) {
    fail("NAV", String(e.message || e).slice(0, 150));
    await page.keyboard.press("Escape").catch(() => {});
    await page.waitForTimeout(300);
  }

  // ── IMPORT: admin uploads an old-system member file (Settings card) ──
  try {
    await nav("Settings");
    await page.waitForTimeout(500);
    await page.locator('[data-testid="import-members-card"]').waitFor({ state: "visible", timeout: 5000 });
    ok("IMPORT: admin Settings shows the import card");

    const impFile = {
      name: "old-customers.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({ items: [
        // phone + name both match an existing member → skipped
        { name: "Adjoa Owusu", phone: "0244 555 0101", memberId: "M-001", savings: 999 },
        // brand-new member → imported with the old balance as opening balance
        { name: "Imported Member", phone: "0991 111 222", memberId: "M-777", savings: 250, customAmount: 25 },
        // same name, different phone → a different person; M-001 is taken → reassign
        { name: "Adjoa Owusu", phone: "0200 000 777", memberId: "M-001", savings: 40 },
      ] })),
    };
    await page.setInputFiles('[data-testid="import-file"]', impFile);
    await page.locator('[data-testid="import-preview"]').waitFor({ state: "visible", timeout: 5000 });
    const impPv = await page.locator('[data-testid="import-preview"]').innerText();
    impPv.includes("3 members found") && impPv.includes("import 2, skip 1")
      ? ok("IMPORT: preview counts imports and skips", impPv.replace(/\s+/g, " ").slice(0, 120))
      : fail("IMPORT: preview", impPv.replace(/\s+/g, " ").slice(0, 140));

    await page.locator('[data-testid="import-confirm"]').click();
    const impToast = await page
      .waitForFunction(() => document.body.innerText.includes("Imported 2 members"), null, { timeout: 20000 })
      .then(() => true)
      .catch(() => false);
    impToast ? ok("IMPORT: import ran (2 imported, 1 skipped)") : fail("IMPORT: run", "no import toast");

    // the imported member lands on the savings side with the old balance
    await nav("Savings Customers");
    await page.waitForTimeout(400);
    await page.locator('input[placeholder*="Search by name"]').fill("Imported Member");
    await page.waitForTimeout(400);
    const impRow = await page.locator("tbody tr").first().innerText().catch(() => "");
    impRow.includes("Imported Member") && impRow.includes("250")
      ? ok("IMPORT: member on Savings Customers with balance 250", impRow.replace(/\s+/g, " ").slice(0, 110))
      : fail("IMPORT: savings row", impRow.replace(/\s+/g, " ").slice(0, 130));

    // never on the loan book
    await nav("Loan Customers");
    await page.waitForTimeout(400);
    await page.locator('input[placeholder*="Search by name"]').fill("Imported Member");
    await page.waitForTimeout(400);
    const loanAbsent = !(await page.locator("body").innerText()).includes("Imported Member");
    loanAbsent ? ok("IMPORT: imported member absent from Loan Customers") : fail("IMPORT: loan leak", "member shows on the loan book");

    // same-name/different-phone row becomes a separate member with a free ID
    await nav("Savings Customers");
    await page.waitForTimeout(400);
    await page.locator('input[placeholder*="Search by name"]').fill("Adjoa");
    await page.waitForTimeout(400);
    const adRows = await page.locator("tbody tr", { hasText: "Adjoa Owusu" }).allInnerTexts();
    const secondAdjoa = adRows.find((t) => t.includes("0200 000 777"));
    adRows.length === 2 && secondAdjoa && !secondAdjoa.includes("M-001")
      ? ok("IMPORT: same-name member imported separately with a free member ID")
      : fail("IMPORT: id collision", `rows=${adRows.length} second=${JSON.stringify(secondAdjoa || "").slice(0, 120)}`);

    // re-upload the same file → everyone already exists → nothing to import
    await nav("Settings");
    await page.waitForTimeout(400);
    await page.setInputFiles('[data-testid="import-file"]', impFile);
    await page.locator('[data-testid="import-preview"]').waitFor({ state: "visible", timeout: 5000 });
    const impPv2 = await page.locator('[data-testid="import-preview"]').innerText();
    const impDisabled = await page.locator('[data-testid="import-confirm"]').isDisabled();
    impPv2.includes("import 0, skip 3") && impDisabled
      ? ok("IMPORT: re-upload skips everyone (idempotent)")
      : fail("IMPORT: idempotence", `pv=${impPv2.replace(/\s+/g, " ").slice(0, 110)} disabled=${impDisabled}`);
    await page.locator('[data-testid="import-cancel"]')
      .click({ timeout: 2000 }).catch(async () => {
        await page.getByRole("button", { name: "Cancel" }).first().click({ timeout: 2000 }).catch(() => {});
      });
    await page.waitForTimeout(200);
  } catch (e) {
    fail("IMPORT", String(e.message || e).slice(0, 150));
    await page.keyboard.press("Escape").catch(() => {});
    await page.waitForTimeout(300);
  }


  // display stays correct → Settings no longer converts → fresh member's
  // first deposit hits the gate → new members unaffected ──
  try {
    await nav("Savings");
    await page.waitForTimeout(600);
    const banner = page.locator('[data-testid="customamount-banner"]');
    const bannerN = await banner.count();
    const bTxt = bannerN ? await banner.innerText() : "";
    const bannerBtns = bannerN ? await banner.locator("button").count() : 0;
    bannerN === 1 && /\d+ members?/.test(bTxt) && bTxt.includes("no custom amount set") && bannerBtns === 1
      ? ok("PROMPT: banner counts members missing a custom amount (dismiss only)", bTxt.replace(/\s+/g, " ").slice(0, 140))
      : fail("PROMPT: banner", `n=${bannerN} btns=${bannerBtns} txt=${bTxt.replace(/\s+/g, " ").slice(0, 100)}`);

    // the single dismiss button hides the banner and remembers per browser
    await page.locator('[data-testid="customamount-dismiss"]').click();
    await page.waitForTimeout(300);
    const goneAfter = await page.locator('[data-testid="customamount-banner"]').count();
    const flagSet = await page.evaluate(() => localStorage.getItem("mfi_custom_amount_banner"));
    goneAfter === 0 && flagSet === "dismissed"
      ? ok("PROMPT: dismiss hides the banner and remembers the choice")
      : fail("PROMPT: dismiss", `gone=${goneAfter} flag=${flagSet}`);

    // history-only member still shows the cycle from history (never converted):
    // Akosua — 1 seed deposit, no records yet → Cycle 1 · 1/31
    await page.locator('input[placeholder="Search member name or ID…"]').fill("Akosua");
    await page.waitForTimeout(400);
    await page.locator(".st-member").first().click({ timeout: 8000 });
    await page.waitForTimeout(500);
    const akHero = await page.locator('.hero-chip:has-text("Cycle 1")').count();
    const akChip = await page.locator('[data-testid="cycle-chip-1"]').innerText().catch(() => "");
    const akNoBadge = await page.locator('.hero-chip:has-text("No cycle yet")').count();
    akHero >= 1 && akNoBadge === 0 && akChip.includes("1/31")
      ? ok("PROMPT: history-only member's cycle shows from deposits (fallback)", akChip.replace(/\s+/g, " "))
      : fail("PROMPT: fallback display", `hero=${akHero} noBadge=${akNoBadge} chip=${JSON.stringify(akChip)}`);
    await page.locator('button:has-text("Back to accounts")').first().click({ timeout: 8000 });
    await page.waitForTimeout(400);

    // Settings no longer offers any conversion (removed with the feature)
    await nav("Settings");
    await page.waitForTimeout(500);
    const sN = await page.locator('[data-testid="convert-legacy-cycles"], [data-testid="settings-convert-card"]').count();
    sN === 0
      ? ok("PROMPT: Settings no longer offers data conversion")
      : fail("PROMPT: settings convert", `count=${sN}`);

    // the dismissed banner stays hidden on revisit; display unchanged
    await nav("Savings");
    await page.waitForTimeout(600);
    const bannerGone = await page.locator('[data-testid="customamount-banner"]').count();
    bannerGone === 0
      ? ok("PROMPT: dismissed banner stays hidden on revisit")
      : fail("PROMPT: banner revisit", `count=${bannerGone}`);
    await page.locator('input[placeholder="Search member name or ID…"]').fill("Akosua");
    await page.waitForTimeout(400);
    await page.locator(".st-member").first().click({ timeout: 8000 });
    await page.waitForTimeout(500);
    const akChip2 = await page.locator('[data-testid="cycle-chip-1"]').innerText().catch(() => "");
    const akHero2 = await page.locator('.hero-chip:has-text("Cycle 1")').count();
    akHero2 >= 1 && akChip2.includes("1/31")
      ? ok("PROMPT: display unchanged without conversion (still 1/31)", akChip2.replace(/\s+/g, " "))
      : fail("PROMPT: post-dismiss display", `hero=${akHero2} chip=${JSON.stringify(akChip2)}`);
    await page.locator('button:has-text("Back to accounts")').first().click({ timeout: 8000 });
    await page.waitForTimeout(300);

    // fresh member: register → auto-open hint → Confirm hits the gate →
    // set the slot → Cycle 1 opens (1/31)
    await nav("Savings Customers");
    await page.waitForTimeout(400);
    await page.locator('button:has-text("New Customer")').first().click({ timeout: 8000 });
    await page.waitForSelector('h2:has-text("Register New Savings Customer")', { timeout: 5000 });
    await page.locator('input[placeholder="e.g. Kwame Asante"]').fill("Prompt Fresh Member", { timeout: 5000 });
    await page.locator('input[placeholder="e.g. 0550-123456"]').fill("0713 444 555");
    await page.locator('button:has-text("Register Customer")').click();
    const pfOk = await page.waitForFunction(() => document.body.innerText.includes("Customer registered!"), null, { timeout: 8000 }).then(() => true).catch(() => false);
    pfOk
      ? ok("PROMPT: new member registered (subsequent-account flow)")
      : fail("PROMPT: new member", "registration toast missing");
    await nav("Savings");
    await page.waitForSelector('input[placeholder*="Search member name"]', { timeout: 8000 });
    await page.locator('input[placeholder*="Search member name"]').fill("Prompt Fresh");
    await page.waitForTimeout(400);
    await page.locator(".st-member").filter({ hasText: "Prompt Fresh Member" }).first().click({ timeout: 8000 });
    await page.waitForSelector('[data-testid="new-cycle-btn"]', { timeout: 8000 });
    await page.locator('button:has-text("+ Deposit")').first().click({ timeout: 8000 });
    await page.locator('[data-testid="first-deposit-hint"]').waitFor({ state: "visible", timeout: 5000 });
    ok("PROMPT: fresh member's first deposit still shows the auto-open hint");
    await page.locator('.modal input[type="number"]').fill("10");
    await page.locator('button:text-is("Confirm")').click();
    // the first-cycle gate asks for the slot size before recording
    await page.locator('[data-testid="customamount-prompt"]').waitFor({ state: "visible", timeout: 8000 });
    await page.locator('[data-testid="customamount-input"]').fill("50");
    await page.locator('[data-testid="customamount-confirm"]').click();
    await page.waitForFunction(() => document.body.innerText.includes("Cycle 1 opened at"), null, { timeout: 8000 });
    await page.waitForTimeout(600);
    const pfChip = await page.locator('[data-testid="cycle-chip-1"]').innerText().catch(() => "");
    pfChip.includes("1/31")
      ? ok("PROMPT: gated first deposit opens Cycle 1 (1/31)", pfChip.replace(/\s+/g, " "))
      : fail("PROMPT: fresh member deposit", `chip=${JSON.stringify(pfChip)}`);
    await page.locator('.modal button:has-text("Cancel"), button:has-text("Cancel")').first().click({ timeout: 2000 }).catch(() => {});
    await page.keyboard.press("Escape").catch(() => {});
    await page.waitForTimeout(300);
  } catch (e) {
    fail("PROMPT", String(e.message || e).slice(0, 150));
    await page.keyboard.press("Escape").catch(() => {});
    await page.waitForTimeout(300);
  }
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
