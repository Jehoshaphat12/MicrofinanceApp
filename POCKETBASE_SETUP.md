# PocketBase Setup Guide for Rant Microfinance

## 1. Download & Start PocketBase

```bash
# Download from https://pocketbase.io/docs/
./pocketbase serve
# Admin UI: http://localhost:8090/_/
```

## 2. Create Collections in Admin UI

Go to http://localhost:8090/_/ → Collections → New Collection

### `users` (Auth collection — built-in)
No extra fields needed.

### `customers`
| Field | Type | Required |
|-------|------|----------|
| memberId | text | ✓ |
| name | text | ✓ |
| phone | text | ✓ |
| nationalId | text | |
| address | text | |
| nextOfKin | text | |
| nextOfKinPhone | text | |
| joined | text | ✓ |
| status | select: active, inactive | ✓ |
| savings | number | ✓ (default 0) |
| shares | number | ✓ (default 0) |
| photo | file (image) | |

### `loans`
| Field | Type |
|-------|------|
| loanId | text |
| customerId | relation → customers |
| customer | text |
| amount | number |
| balance | number |
| rate | number |
| term | number |
| type | text — flat_rate_monthly, flat_rate_weekly, reducing_monthly, reducing_weekly |
| rateBasis | text — whole_term, per_month, per_week |
| calcVersion | number (integer) — new loans save 4 |
| totalRepayable | number |
| feeType | text — flat, percent |
| feeValue | number |
| feeCollected | bool |
| feeCollectedDate | text |
| processingFee | number |
| disbursed | text |
| nextDue | text |
| status | select: pending, active, closed, rejected |
| purpose | text |
| security | text |

### `employees`
| Field | Type |
|-------|------|
| empId | text |
| name | text |
| role | text |
| dept | text |
| phone | text |
| email | email |
| salary | number |
| joined | text |
| status | select: current, past |

### `income`
| Field | Type |
|-------|------|
| date | text |
| category | text |
| description | text |
| amount | number |

### `expenses`
| Field | Type |
|-------|------|
| date | text |
| category | text |
| description | text |
| amount | number |

### `settings`
| Field | Type |
|-------|------|
| institutionName | text |
| currency | text |
| loansPrintName | text |
| savingsPrintName | text |
| loansPrintLogo | json (data-URL) |
| savingsPrintLogo | json (data-URL) |
| loanInterestRate | number |
| savingsInterestRate | number |
| sharePrice | number |
| maxLoanMultiplier | number |
| processingFeeType | text — flat, percent |
| processingFeeValue | number |
| openingCapital | number |
| address | text |
| phone | text |
| email | text |

### `loan_payments` (payment ledger — one row per repayment, never edited)
| Field | Type |
|-------|------|
| receiptNo | text |
| loanId | relation → loans |
| loanRef | text — human-readable ID e.g. L-2026-ABC123 |
| customerId | relation → customers |
| customer | text |
| scheduleId | relation → loan_schedules |
| period | number |
| amount | number |
| principalPart | number |
| interestPart | number |
| balanceBefore | number |
| balanceAfter | number |
| date | text |
| tellerId | relation → users |
| tellerName | text |
| note | text |

### `savings_transactions`
| Field | Type |
|-------|------|
| customerId | relation → customers |
| customerName | text |
| type | select: deposit, withdrawal |
| amount | number |
| description | text |
| date | text |
| balanceAfter | number |

### `share_transactions`
| Field | Type |
|-------|------|
| customerId | relation → customers |
| customerName | text |
| type | select: buy, sell |
| numShares | number |
| pricePerShare | number |
| totalAmount | number |
| date | text |

## 3. Set API Rules (for each collection)
- List/View: `@request.auth.id != ""`
- Create/Update/Delete: `@request.auth.id != ""`

## 4. Create Initial Data
- Create one user: admin / password
- Create one settings record with your institution details

## 5. Run the App
```bash
npm install
npm run dev
```

---

## New Collections (v2 — add these)

### Collection: `loan_schedules`
| Field | Type | Notes |
|-------|------|-------|
| loanId | text | PocketBase record ID of the loan |
| loanRef | text | Human-readable loan ID e.g. L-2025-1234 |
| period | number | Installment number (1, 2, 3…) |
| dueDate | text | ISO date string |
| principal | number | |
| interest | number | |
| installment | number | Total due this period |
| balance | number | Remaining after this period |
| status | select: pending, paid | |
| paidAmount | number | |
| paidDate | text | |

### Collection: `guarantors`
| Field | Type | Notes |
|-------|------|-------|
| loanId | text | PocketBase record ID of the loan |
| name | text | Required |
| phone | text | Required |
| relationship | text | e.g. Sibling, Spouse |
| nationalId | text | |

### Collection: `savings_transactions` (update)
Add field: `memberId` (text) — for display in reports

### Collection: `cash_sessions` (v3 — Teller Desk cash drawer)
| Field | Type | Notes |
|-------|------|-------|
| tellerId | text | Users record ID of the teller |
| tellerName | text | Display name |
| date | text | ISO date YYYY-MM-DD — one open drawer per teller per day |
| openingFloat | number | Cash declared at open |
| status | select: open, closed | |
| countedCash | number | Cash counted at end of day |
| variance | number | counted − expected (0 = balanced) |
| note | text | Optional |
| openedAt | text | ISO timestamp |
| closedAt | text | ISO timestamp |

### Collection: `pending_approvals` (v3 — supervisor approvals)
| Field | Type | Notes |
|-------|------|-------|
| type | select: deposit, withdrawal, repayment | |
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
| status | select: pending, approved, rejected | |
| decidedBy | text | Supervisor user ID |
| decidedByName | text | Display name |
| decidedAt | text | ISO timestamp |
| receiptNo | text | Receipt of the posted transaction (filled on approve) |

### `settings` (v3 — Teller Desk fields)
| Field | Type | Notes |
|-------|------|-------|
| tellerDailyLimit | number | Daily per-teller processing cap (0 = unlimited) |
| tellerApprovalThreshold | number | Above this amount a teller transaction needs supervisor approval (0 = off) |

> Teller accounts: create a `users` record with `role = teller`. On login they
> land on the **Teller Desk** instead of the admin dashboard.

### v4 — Registry lists, balance lock & weekly schedule split

| Collection | Field | Type | Notes |
|------------|-------|------|-------|
| `customers` | `registry` | text | `loan` / `savings` / `both`; **empty = legacy → appears on both lists** |
| `customers` | `balanceLocked` | bool | default `true`; balance edits require the logged-in admin's own password |
| `loans` | `scheduleSplit` | text | set to `weekly` after a split (blocks a second split) |
| `loan_schedules` | `source` | text | `weekly` marks rows created by the split |
| `savings_transactions` | `type` option | select + `opening` | carried-in balance: member money, never cash, no cycle slot |

How it behaves:

- **Two registries** — the **Loan Customers** and **Savings Customers** pages
  are two separate lists (never tabs on one page); *New Customer* inherits the
  page it was created on. Records made before this change appear on both sides.
- **Opening balance** — optional field on new savings customers, booked as an
  `opening` transaction (audit trail). Member details → *Edit balance* →
  admin password → type the total → **Save / Save & Lock**. Saving adjusts the
  opening entry so the transaction-derived balance equals the typed total —
  ledger history is never overwritten.
- **Weekly split** — on an active monthly loan's schedule: *Split remaining
  into weekly payments* converts **every** unpaid monthly installment into
  4 equal payments due the 7th / 14th / 21st / 28th of its month. Totals are
  asserted identical in integer pesewas before anything is written, paid rows
  are never touched, and the loan is marked `scheduleSplit = weekly`.
