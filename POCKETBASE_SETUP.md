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
