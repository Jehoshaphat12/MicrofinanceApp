# PocketBase Setup — Required Fields for the Updated App

> ⚠️ **Do this before pointing the updated web app at your existing PocketBase.**
> The app was rebuilt across several rounds; two collections now carry fields
> that didn't exist in the original schema. Everything else in your PocketBase
> is already compatible — no other collections, field types, or data changes are
> needed. (Already added the first six fields in an earlier round? Skip them —
> only the fee + capital fields below are new since then.)

## Fields to add — 14 fields, 2 collections

### `settings` — 7 fields

| # | Field name | Type | Used by |
|---|------------|------|---------|
| 1 | `loansPrintName` | Text | Settings page → name printed on loan printouts (blank = Institution Name) |
| 2 | `savingsPrintName` | Text | Settings page → name printed on savings receipts (blank = Institution Name) |
| 3 | `loansPrintLogo` | JSON (or Text, size ≥ 500000) | Logo image (data-URL) shown when a custom Loans Printout Name is set |
| 4 | `savingsPrintLogo` | JSON (or Text, size ≥ 500000) | Logo image (data-URL) shown when a custom Savings Printout Name is set |
| 5 | `openingCapital` | Number | Accounting → **Owner's Capital**: the cash the business started with (default `0`). The balance sheet is `openingCapital + income − expenses + share capital + reserves` — without this field the books can't balance |
| 6 | `processingFeeType` | Text | Settings → default fee type for new loan applications: `flat` or `percent` (default `flat`) |
| 7 | `processingFeeValue` | Number | Settings → default fee amount or % (default `0` = no fee until you set one) |

### `loans` — 7 fields

| # | Field name | Type | Used by |
|---|------------|------|---------|
| 8 | `calcVersion` | Number (integer) | New loans are saved with value `4` — marks them for the new schedule engine. **Existing loans stay empty on purpose** (they keep their original math forever) |
| 9 | `rateBasis` | Text | New loans are saved with `whole_term` (or the selected rate basis) |
| 10 | `feeType` | Text | Fee snapshot taken on the application: `flat` or `percent` |
| 11 | `feeValue` | Number | Fee snapshot: flat cedi amount, or % of principal (`0` = no fee) |
| 12 | `feeCollected` | Bool | Set `true` when the processing fee is confirmed at approval |
| 13 | `feeCollectedDate` | Text | Date the fee was collected (`YYYY-MM-DD`) |
| 14 | `processingFee` | Number | Fee amount booked as income at approval (written only when the fee > 0) |

## How to add them (PocketBase Admin UI)

1. Open your PocketBase admin panel: `https://<your-pb-domain>/_/`
2. Go to **Collections**
3. Select **`settings`** → **Add field**
   - Text → `loansPrintName` → Save
   - Text → `savingsPrintName` → Save
   - JSON → `loansPrintLogo` → Save
   - JSON → `savingsPrintLogo` → Save
   - Number → `openingCapital` → Save
   - Text → `processingFeeType` → Save
   - Number → `processingFeeValue` → Save
4. Select **`loans`** → **Add field**
   - Number → `calcVersion` → Save
   - Text → `rateBasis` → Save
   - Text → `feeType` → Save
   - Number → `feeValue` → Save
   - Bool → `feeCollected` → Save
   - Text → `feeCollectedDate` → Save
   - Number → `processingFee` → Save

## Verify it worked

- [ ] **Settings:** open Settings in the app — *Loans Printout Name*,
      *Savings Printout Name*, *Owner's Capital*, *Processing Fee Type* and
      *Processing Fee (GHS)* are all visible. Set a value, Save, refresh —
      the values stay.
- [ ] **New loan:** create a loan — no error; in PocketBase → `loans`, the new
      record shows `calcVersion = 4`, `rateBasis = whole_term`, and the
      `feeType` / `feeValue` you configured.
- [ ] **Old loans:** pre-existing loans still show **no** `calcVersion`
      (correct — they must never be recalculated).
- [ ] **Fee display:** a loan with `feeValue > 0` shows
      `· Fee GHS …` in the loans list and the fee row in Loan Details;
      approving it shows the fee-confirm dialog and books
      *Loan Processing Fee* income.
- [ ] **Accounting:** Accounting page banner shows **books balance**
      (tolerance 0.005) with your `openingCapital` set.

## If you skip this

Depending on your PocketBase version, either:
- saving Settings / creating or approving a loan fails with *"An unrecognized
  attribute was found in the request data"*, or
- the values are silently dropped — worst case, loans save **without** the fee
  snapshot (fee never shows or books), Settings fee changes don't stick, and
  the balance sheet can't include Owner's Capital.

## Not required

Your existing data and schema already cover everything else the updated app
writes:
- **income categories are free text** — `Loan Processing Fee` (new),
  `Loan Interest`, `Savings Admin Cut`, `Share Purchase`, cuts/fines etc. all
  work with no schema change;
- loan payments (`receiptNo`, `principalPart`, `interestPart`,
  `balanceBefore`/`balanceAfter`…), loan schedule rows, guarantors;
- savings & share transactions, employees, audit-log actions — all unchanged
  from the app you ran before;
- `customers.photo` (file field) already exists — the member picker's profile
  photos use it.

---
*Built by Rant Services · Rant Services Investments*
