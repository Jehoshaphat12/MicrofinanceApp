# Production Readiness Audit — Kovon MFI (MicrofinanceApplication)

**Date:** 2026-12-02 · **Scope:** Loans refactor + data-accuracy/wiring audit + full flow testing
**Verdict:** ✅ **Production-ready** (with the noted intentional items below)

---

## 1. Test outcomes

| Suite | Result |
|---|---|
| Playwright end-to-end (`e2e-print-test.mjs`) | **89/89 passed — 0 failures** |
| Console/page errors during full run | **none** |
| ESLint (`src`) | **24 problems** (baseline 27 → 3 dead bindings removed; remainder = pre-existing style/purity warnings, none functional) |
| Production build (`npm run build`) | ✅ `dist/` rebuilt, hashed bundle |
| Lint of files touched this task | **0 errors** |

New checks added this round (all passing):
- `LOANS: Cancel returns to the loans list`
- `FORM: opens as a dedicated page, list replaced`
- `FORM: validation blocks empty submit`
- `FORM: dirty Back shows discard confirmation`
- `FORM: dialog Cancel keeps the form open`
- `FORM: Confirm discards and returns to the list`
- `FORM: untouched form cancels silently`
- `PICKER: member photo loads (seed.svg via file API)`
- `PICKER: broken photo falls back to initials`
- `PICKER: no-photo member shows initials`

---

## 2. Requirement 1 — Full-screen loans form

**Implemented:** the `New Loan` modal is now a dedicated page inside the app layout
(`data-testid="loan-form-page"`, max-width 860 px, sidebar remains visible).

- **Navigation:** open via *New Loan* / row *Edit*; leave via header **← Back**, **Cancel**, or **Esc**.
- **Dirty guard:** a snapshot is taken on open; leaving with changes shows
  *“Discard this application? Your entered details will be lost.”* → **Confirm** discards,
  **Cancel** keeps the form. Untouched forms close silently (per confirmed design).
- **Validation:** empty submit blocked with *“Select member and enter amount”*; amount must be > 0;
  required customer; numeric guards on rate/term/fees. Validation never closes the page.
- **Preserved functionality:** fee prefill from Settings, term→months conversion, flat-rate quote
  preview (exact-period-count), guarantor section, photo upload field, pending-only edit flow,
  Save Changes → `Loan application updated!`. Existing loans list/table/print/export untouched
  (list simply swaps with the form while it is open).

## 3. Requirement 2 — Member selector with profile pictures

- `MemberSelect` (used by **Loans** and **Shares**) shows each member’s photo in the closed
  control and in the dropdown rows.
- Fallback chain: photo URL → image `onError` → **coloured member initials**; members with no
  photo field show initials directly. Broken/missing files (404) never render a broken-image icon.
- Photo URLs come from the PocketBase files API (`/api/files/customers/...`); mock serves a real
  SVG for one member and a deliberate 404 for another to prove the fallback path.
- Search/keyboard/ARIA behaviour unchanged: type-to-filter, Enter selects, Escape closes the
  dropdown first (form-level Escape only when the dropdown is closed), `role="combobox"` + options.

## 4. Requirement 3 — Data accuracy & wiring audit

### Financial figure traces (source → computation → UI)

| Figure | Source | Computation | UI | Status |
|---|---|---|---|---|
| Loan principal/interest/total/monthly | `loanForm` → `loanEngine` (flat `P·r·term`, exact period count) | pure functions, engine unit tests **6/6** | Loans stats, list, detail, quote preview, Excel export | ✅ |
| Loan balance / outstanding | `totalRepayable − repayments` at payment time | stored on record, never re-derived from rate | Loan list “Balance”, customers debt dots, dashboard portfolio | ✅ |
| Repayment schedule | `generateSchedule` (`calcVersion 4`) on approval | deterministic; event-prefix walk **diff 0** in session tests | Repayment table, print, Excel | ✅ |
| Member savings balance | `savingsTransactions` (deposits − withdrawals) | tx-derived `clientTotal` (first 30 deposits − withdrawals = CARRY rule) | Savings page totals, statement, activity log; e2e **CARRY-3500 guard** | ✅ |
| Savings-deposit cash | cash engine `Σ deposits` | tx-derived | Accounting `computeAccounts` | ✅ |
| Loan repayments received | cash engine `Σ(active\|closed)(totalRepayable − balance)` | tx-derived | Accounting cash | ✅ |
| Income statement | P&L rows, revenue set excludes *Loan Repayment / Savings Deposit* | Reports walk | Reports, dashboard trend cards | ✅ |
| Balance sheet | `openingCapital + income − expenses + shareCapital + reserves` | `computeAccounts` (single Cash account, Owner’s Capital from Settings) | Accounting | ✅ (session fix: no double count of the cash account) |
| Books balance | `assets − liabilities − equity`, tolerance 0.005 | `booksBalanced` flag | Accounting banner | ✅ |
| Dashboard cards | context state reduces (active-loan balances, savings, month income/expenses, today’s deposits) | same definitions as Reports (non-revenue income excluded — **fixed this audit**) | Dashboard | ✅ |
| Loan quotes | same `loanEngine` the table uses | quote table equality e2e (flat & declining) | New/Edit loan quote panel | ✅ (session fix: quote now equals table) |

### Wiring checks
- **Navigation:** 9 sidebar items ↔ 9 rendered app pages, 1:1; mobile bottom nav + hamburger
  overlay cover the rest. Every `setPage` target renders; no dead routes.
- **PocketBase service:** every `pb.<method>` called anywhere exists on the service
  (0 missing, 0 dangling); all critical calls exercised by e2e.
- **Context handlers:** `addLoan / updateLoan / closeLoan / rejectLoan / recordPayment /
  createSchedule / deposit / withdraw / buyShares / sellShares` all bound and reachable or
  (for shares) intentionally dormant — see below.
- **Lint:** no unused imports/vars introduced; 3 dead bindings removed this task
  (`photoPreview`, `photoRef`, `setModal` prop on Loans).
- **No placeholders:** no TODO/FIXME markers, no hardcoded currency figures in render paths;
  all totals computed from state/formulas (user rule: never hardcode figures).

### Bugs found & fixed (this task)
1. **Dashboard React key** used `Math.random()` → unstable rows/remounts. Fixed to stable keys.
2. **Dashboard income double-count:** “Company Income / Net Income” included *Loan Repayment* and
   *Savings Deposit* rows that Reports/Accounting exclude → cards disagreed with reports if those
   categories were booked manually. Now filtered with the same revenue set.
3. **Dead bindings:** `photoPreview`/`photoRef` (write-only) and the unused `setModal` prop on
   Loans removed (lint 27 → 24).

*(Earlier session fixes retained: loan quote vs table drift, balance-sheet double count, share
seed mismatch, edit-form state leaking into New Loan, exact-period flat quote.)*

### Intentional / accepted items (no action)
- **Shares page is deliberately unreachable** — documented in code: *“Shares hidden per product
  decision — page code kept, nav entry removed.”* Buy/sell flows remain implemented but dormant.
  Re-enabling = add the sidebar entry back.
- Dashboard/Customers display the `savings` field directly; the write path keeps it in sync with
  transactions, and every money-critical surface (accounting, savings totals, statements) uses
  tx-derived balances (never the raw field).
- 6 unused PocketBase helper methods and commented legacy blocks in Savings — dead code only.
- Mobile bottom nav shows 4 primary destinations; Employees/Reports/Accounting/Activity/Settings
  remain reachable via the hamburger sidebar overlay.

## 5. Requirement 4 — Testing summary

- **Loans flow:** create (flat + declining + percent fees + zero fee) → approve → schedule →
  payments → close; pending edit (prefill 1,200 → row 1,500 → detail 1,680); validation; discard
  guard; quotes; Excel/print exports; activity-log entries.
- **Savings flow:** deposit/withdraw dialogs, cycles, statement, admin cut/connected records,
  CARRY-3500 balance guard, activity log.
- **Member selection:** search, keyboard, ARIA, photo display, 404→initials fallback,
  no-photo→initials, selection feeding loans.
- **Navigation/states:** all 9 pages, mobile viewport, splash/login, toasts, empty states,
  print picker flows, confirm dialogs.
- **Console:** zero page errors across the entire run (the one deliberate 404 — the broken-photo
  probe — is exempted in the harness as the path under test).

## 6. Production deployment

- Single source tree; **demo build** = `dist/` served on :8080; **production build** =
  `VITE_PB_URL=<pb-url> npm run build` (default `VITE_PB_URL=/` → same-origin proxy/hosts config).
- `.env.production` = `VITE_PB_URL=/`.
- Deliverable zip: `Rant-Services-MFI-Hostable.zip` (includes fresh `dist/` + source + seeds).
