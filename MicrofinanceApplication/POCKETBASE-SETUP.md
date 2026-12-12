# PocketBase Setup — Required Fields for the Updated App

> ⚠️ **Do this before pointing the updated web app at your existing PocketBase.**
> The app was rebuilt with these features; two collections now receive fields
> that didn't exist in the original schema. Everything else in your PocketBase
> is already compatible — no other collections, fields, or data changes are
> needed.

## Fields to add — 6 fields, 2 collections

| # | Collection | Field name | Type | Used by |
|---|------------|------------|------|---------|
| 1 | `settings` | `loansPrintName` | Text | Settings page → saved as the name printed on loan printouts (blank = Institution Name) |
| 2 | `settings` | `savingsPrintName` | Text | Settings page → saved as the name printed on savings receipts (blank = Institution Name) |
| 3 | `loans` | `calcVersion` | Number (integer) | New loans are saved with value `4` — marks them for the new schedule engine. **Existing loans stay empty on purpose** (they keep their original math forever) |
| 4 | `loans` | `rateBasis` | Text | New loans are saved with `whole_term` (or the selected rate basis) |
| 5 | `settings` | `loansPrintLogo` | JSON (or Text, size ≥ 500000) | Logo image (data-URL) shown when a custom Loans Printout Name is set |
| 6 | `settings` | `savingsPrintLogo` | JSON (or Text, size ≥ 500000) | Logo image (data-URL) shown when a custom Savings Printout Name is set |

## How to add them (PocketBase Admin UI)

1. Open your PocketBase admin panel: `https://<your-pb-domain>/_/`
2. Go to **Collections**
3. Select **`settings`** → **Add field** → choose **Text**
   - Name: `loansPrintName` → Save
   - Repeat: `savingsPrintName` → Save
   - Name: `loansPrintLogo`, type **JSON** → Save
   - Name: `savingsPrintLogo`, type **JSON** → Save
4. Select **`loans`** → **Add field**
   - Name: `calcVersion`, type **Number** → Save
   - Name: `rateBasis`, type **Text** → Save

## Verify it worked

- [ ] **Settings:** open Settings in the app, type something in *Loans Printout
      Name* and *Savings Printout Name*, click Save, refresh — the values stay.
- [ ] **New loan:** create a loan — no error; in PocketBase → `loans`, the new
      record shows `calcVersion = 4` and `rateBasis = whole_term`.
- [ ] **Old loans:** pre-existing loans still show **no** `calcVersion`
      (correct — they must never be recalculated).

## If you skip this

Depending on your PocketBase version, either:
- saving Settings / creating a loan fails with *"An unrecognized attribute was
  found in the request data"*, or
- the values are silently dropped — worst case, new loans save **without**
  `calcVersion` and get computed with the old engine.

## Not required

Your existing data and schema already cover everything else the updated app
writes: income categories (`Loan Interest`, `Savings Admin Cut`, `Share
Purchase`…), loan payments (`principalPart` / `interestPart`), loan schedule
rows, savings & share transactions, employees, and audit-log actions — all
unchanged from the app you ran before.

---
*Built by Rant Services · Rant Services Investments*
