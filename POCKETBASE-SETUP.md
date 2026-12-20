# PocketBase Setup — Required Fields for the Updated App

> ⚠️ **Do this before pointing the updated web app at your existing PocketBase.**
> The app was rebuilt across several rounds; newer rounds need extra
> collections and fields (`audit_logs`, teller limits, registry fields…,
> **v6 — the loan/savings customer split: `loan_customers` collection**,
> and **v7 — savings cycles backfilled into ordered 31-slot cycles**).
> Run the **automatic updater** below — or work through the sections in order —
> until a re-run reports *"Everything is already up to date"*.
>
> **Upgrading an existing database?** Re-run the updater after every app
> update. Skipping it on the loan/savings split makes *Register New Loan
> Customer* fail with *"Missing or invalid collection context"* (the
> `loan_customers` collection does not exist yet).

## ⚡ Automatic updater (recommended)

Instead of adding everything by hand, run the updater — it creates any missing
collections, adds any missing fields/options, and repairs known type mistakes:

```bash
# Node.js (Mac / Linux / Windows with Node installed)
node update-pocketbase-schema.mjs                               # prompts for everything
node update-pocketbase-schema.mjs http://127.0.0.1:8090 admin@example.com yourpw

# Windows without Node.js — PowerShell (ships with every Windows PC)
update-pocketbase-powershell.bat                                # double-click
#   or: powershell -NoProfile -ExecutionPolicy Bypass -File update-pocketbase-schema.ps1

# Windows with Node.js — double-click
update-pocketbase.bat
```

> The Node (`.mjs`) and PowerShell (`.ps1`) versions are the same updater —
> use whichever fits the machine. The `.ps1` needs nothing installed.

It asks for your PocketBase URL and an **admin (superuser) account**
(Admin UI → Settings → Superusers), then:

- creates `cash_sessions`, `pending_approvals`, and `audit_logs` if missing;
- creates the **v6 `loan_customers`** collection (the loan book) and copies
  every existing borrower into it under the **same record id**, so existing
  loans and repayments keep resolving;
- adds every field and select option listed in this guide (teller limits,
  `scheduleSplit`, `source`, the `opening` option, `role`, …) — including
  `customers.openingBalance`;
- **converts `customers.phone` and `loan_customers.phone` to text** (a
  numeric phone field crashes the customer-list search) and rewrites the
  existing number values as text;
- **repoints `loans.customerId` / `loan_payments.customerId`** to
  `loan_customers` on databases created before the split (without this,
  applying for a loan for a new L- member fails relation validation);
- **repairs `loan_payments.date`** if it is an `autodate` field — autodate
  silently overwrites the date the app sends, and the Daily Transactions /
  Teller Desk pages compare dates exactly, so payments would vanish from those
  views — and rewrites existing timestamp values as `YYYY-MM-DD`;
- **backfills savings cycles (v7)**: groups each member's uncycled
  (pre-cycles) deposits into ordered 31-slot cycles — tags
  `savings_transactions.cycleId` and writes `customers.cycles` — so existing
  members show real cycle chips in number order (never more than 31 rows)
  instead of one flat 1..N history. Idempotent; a member with three completed
  cycles shows C1–C3 and the next deposit opens Cycle 4;
- changes **nothing else**: no amounts or balances are changed;
  touched (only those date strings are rewritten).

Safe to re-run any time: a second run reports *"Everything is already up to
date"*. Works with current PocketBase (v0.23+) and older v0.13–0.22 servers.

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

## Fields to add — Teller Desk (2 settings fields + 2 collections)

Added for the teller flow (cash drawer + supervisor approvals). Without these,
the Teller Desk cannot save drawer sessions or approval requests.

### `settings` — 2 more fields

| # | Field name | Type | Used by |
|---|------------|------|---------|
| 15 | `tellerDailyLimit` | Number | Settings → max total a single teller may process per day (default `0` = unlimited) |
| 16 | `tellerApprovalThreshold` | Number | Settings → single transactions above this amount go to a supervisor for approval (default `0` = off) |

### New collection: `cash_sessions`

| Field | Type | Notes |
|-------|------|-------|
| tellerId | text | Users record ID of the teller |
| tellerName | text | Display name |
| date | text | ISO date `YYYY-MM-DD` (one open drawer per teller per day) |
| openingFloat | number | Cash declared when the drawer opens |
| status | select: `open`, `closed` | |
| countedCash | number | Cash counted at end of day |
| variance | number | counted − expected (`0` = balanced) |
| note | text | Optional |
| openedAt | text | ISO timestamp |
| closedAt | text | ISO timestamp |

### New collection: `pending_approvals`

| Field | Type | Notes |
|-------|------|-------|
| type | select: `deposit`, `withdrawal`, `repayment` | |
| customerId | text | Target member record ID |
| memberId | text | Display member ID |
| memberName | text | Display name |
| loanId | text | Repayment target (empty for savings types) |
| loanRef | text | Human-readable loan ID |
| scheduleItemId | text | Schedule row the repayment must hit |
| amount | number | Requested amount |
| note | text | Narration from the teller |
| tellerId | text | Who requested |
| tellerName | text | Display name |
| status | select: `pending`, `approved`, `rejected` | |
| decidedBy | text | Supervisor user ID |
| decidedByName | text | Display name |
| decidedAt | text | ISO timestamp |
| receiptNo | text | Receipt of the posted transaction (filled on approve) |

> Each user record's `role` field — **text or select** with the values
> `admin`, `manager`, `auditor`, `teller` — should use `teller` for teller
> accounts; they log in and land on the Teller Desk.

## Fields to add — Registries, Balance Lock & Weekly Split (4 fields + 1 option)

The app now keeps **separate Loan-customer and Savings-customer lists**,
locks savings-balance edits behind the logged-in admin's own password, and can
split a monthly schedule into 4 equal weekly payments. Existing records keep
working with these fields empty:

| Collection | Field | Type | Notes |
|------------|-------|------|-------|
| `customers` | `registry` | text | **Retired in v6** — no longer read or written; a stale value on old records is ignored (see the v6 section below). |
| `customers` | `balanceLocked` | bool (default `true`) | The savings-balance editor on the member's details page stays locked until the logged-in admin re-enters their own password. |
| `loans` | `scheduleSplit` | text | Set to `weekly` after using the split button — prevents splitting twice. |
| `loan_schedules` | `source` | text | Rows created by the split carry `weekly`. |

`savings_transactions.type` must allow the value **`opening`** — it records
money the member already had *before* the app: it counts in the member's
balance but is **never** company cash and never consumes a cycle slot.

> If `type` is a select field, add `opening` to its options; if it is plain
> text, there is nothing to do.

## Fields to add — v6: Two separate customer books (1 new collection)

The app now keeps **loan customers and savings customers in two completely
separate collections** — no shared records, no `both` tag:

| Collection | Change | Notes |
|------------|--------|-------|
| `loan_customers` | **new collection** | The loans book. Fields: `memberId` (text), `name`, `phone`, `nationalId`, `address`, `nextOfKin`, `nextOfKinPhone`, `joined`, `status` (select `active` / `inactive`), `photo` (file). **No** savings, shares, registry, balanceLocked or cycles fields. |
| `customers` | role change | Now the **savings book** only — every record here belongs to the savings group by definition. Existing records and `M-` IDs stay untouched. |
| `loans` · `loan_payments` | `customerId` relation → `loan_customers` | Fresh installs get this automatically; existing databases keep their current relation — the updater creates **same-id twins** so every `customerId` still resolves. |

Rules the app enforces:

- **One group per member.** A member who both saves and borrows gets **one
  record in each book** (same id), never a single `both` record.
- **IDs:** existing `M-` IDs are kept forever; new savings members continue
  the `M-` sequence; **new loan members start at `L-001`, `L-002`…**
- **Delete** appears beside *Reactivate* (and in the detail sheet) **only
  after deactivation**, on both books, behind a confirm dialog — and is
  blocked while the member still has money records (loans / savings / share
  transactions).
- The old `customers.registry` tag is **retired** — the updater leaves any
  stale value in place but nothing reads it.

Run the **automatic updater** (top of this file): it creates
`loan_customers` and copies every existing borrower into it under the same
id — no amounts, balances or IDs change.

## Fields to add — Activity Log & member details (1 collection + 4 fields)

The Activity Log page and the savings *per-deposit amount* feature need these.
Your schema may already have some — the updater adds only what's missing.

### New collection: `audit_logs`

| Field | Type | Notes |
|-------|------|-------|
| action | text | e.g. `LOAN_APPROVED`, `CUSTOMER_CREATED` |
| entity | text | Collection name, e.g. `loans` |
| entityId | text | Record ID the action touched |
| details | text (size ≥ 500000) | JSON string with amounts/names |
| performedBy | text | Username of who did it |
| performedByRole | text | Their role (`admin` / `teller` / …) |

> Without this collection the app still runs — logging failures are swallowed —
> but **Activity Log stays empty** and every action is lost.

### Fields to add

| Collection | Field | Type | Notes |
|------------|-------|------|-------|
| `savings_transactions` | `performedBy` | text | User ID of the teller/admin |
| `savings_transactions` | `performedByName` | text | Display name shown on transactions |
| `customers` | `customAmount` | number | Per-deposit target amount on the member (Savings page chip) |
| `users` | `role` | text **or** select `admin`, `manager`, `auditor`, `teller` | `teller` lands on the Teller Desk |

### ⚠️ `loan_payments.date` must be plain **text**

It must be a **text** field holding `YYYY-MM-DD` — **not** an `autodate`
field. Autodate replaces the date the app sends with a creation timestamp, and
the Daily Transactions + Teller Desk pages compare dates exactly (`===`), so
every loan payment would disappear from those views. The automatic updater
converts the field and rewrites existing values automatically.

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
- savings & share transactions, employees — unchanged from the app you ran
  before (their audit fields are listed above);
- `customers.photo` (file field) already exists — the member picker's profile
  photos use it.

---
*Built by Rant Services · Rant Services Investments*
