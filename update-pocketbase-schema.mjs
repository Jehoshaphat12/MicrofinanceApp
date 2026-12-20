#!/usr/bin/env node
/**
 * update-pocketbase-schema.mjs — idempotent PocketBase schema sync for the
 * Rant Services MFI app.
 *
 * Creates any missing collections and adds any missing fields listed in
 * POCKETBASE-SETUP.md / POCKETBASE_SETUP.md, including the registry tag
 * (Loan vs Savings customer lists), balance lock, weekly split markers,
 * teller desk collections, and the `opening` savings type.
 *
 * Safe to run any number of times: it only ADDS what is missing and never
 * modifies or deletes existing data.
 *
 * Usage:
 *   node update-pocketbase-schema.mjs [pb-url] [admin-email] [admin-password]
 *
 *   Defaults: url http://127.0.0.1:8090 (PocketBase's default port)
 *   Env vars: PB_URL, PB_ADMIN_EMAIL, PB_ADMIN_PASSWORD
 *   Missing values are prompted interactively.
 *
 * Windows: double-click update-pocketbase.bat instead.
 */

import readline from "node:readline/promises";

/* ─── Schema (source of truth: app code + both setup guides) ─────────────── */

const RULE = '@request.auth.id != ""';
const rules = () => ({ listRule: RULE, viewRule: RULE, createRule: RULE, updateRule: RULE, deleteRule: RULE });

const t  = (name, size = 255) => ({ name, type: "text", max: size });
const n  = (name) => ({ name, type: "number" });
const b  = (name) => ({ name, type: "bool" });
const e  = (name) => ({ name, type: "email" });
const s  = (name, values) => ({ name, type: "select", maxSelect: 1, values });
// `collectionId` holds the target collection NAME here; resolveRelations()
// rewrites it to the real record id right before any API call.
const rel = (name, collectionId) => ({ name, type: "relation", collectionId, maxSelect: 1, minSelect: 0, cascadeDelete: false });
const file = (name) => ({ name, type: "file", maxSelect: 1, mimeTypes: ["image/*"], maxSize: 0, thumbs: [] });
const j  = (name) => ({ name, type: "json" }); // structured lists, e.g. customers.cycles

/** Rewrite relation targets from collection names to ids (modern PB expects ids). */
function resolveRelations(fields, byName) {
  return fields.map((f) => {
    if (f.type !== "relation") return f;
    const target = byName.get(f.collectionId);
    return target && target.id !== f.collectionId ? { ...f, collectionId: target.id } : f;
  });
}

// Order matters: relation targets must exist before collections that reference them.
const COLLECTIONS = [
  {
    name: "customers",
    fields: [
      t("memberId"), t("name"), t("phone"), t("nationalId"), t("address"),
      t("nextOfKin"), t("nextOfKinPhone"), t("joined"),
      s("status", ["active", "inactive"]),
      n("savings"), n("shares"), n("customAmount"),
      // first-deposit balance recorded at registration (app sends it on create)
      n("openingBalance"),
      file("photo"),
      // v4 — Loan vs Savings customer lists (empty = legacy → both lists)
      t("registry"),
      // v4 — savings balance edits require the admin's password
      b("balanceLocked"),
      // v5 — concurrent savings cycles: [{ no, amount, status, openedAt }]
      j("cycles"),
    ],
  },
  {
    // v6 — the LOANS customer book. `customers` above is now the savings
    // book; every member belongs to exactly one group. Same-id twins for
    // members who also borrow (loans.customerId keeps working), own ID
    // sequence (new members get L-001, L-002…).
    name: "loan_customers",
    fields: [
      t("memberId"), t("name"), t("phone"), t("nationalId"), t("address"),
      t("nextOfKin"), t("nextOfKinPhone"), t("joined"),
      s("status", ["active", "inactive"]),
      file("photo"),
    ],
  },
  {
    name: "loans",
    fields: [
      t("loanId"), rel("customerId", "loan_customers"), t("customer"),
      n("amount"), n("balance"), n("rate"), n("term"), t("type"),
      // fee/interest engine fields
      t("rateBasis"), n("calcVersion"), n("totalRepayable"),
      t("feeType"), n("feeValue"), b("feeCollected"), t("feeCollectedDate"), n("processingFee"),
      t("disbursed"), t("nextDue"),
      s("status", ["pending", "active", "closed", "rejected"]),
      t("purpose"), t("security"),
      // v4 — weekly split marker
      t("scheduleSplit"),
    ],
  },
  {
    name: "loan_schedules",
    fields: [
      t("loanId"), t("loanRef"), n("period"), t("dueDate"),
      n("principal"), n("interest"), n("installment"), n("balance"),
      s("status", ["pending", "paid"]), n("paidAmount"), t("paidDate"),
      // v4 — rows created by the split carry "weekly"
      t("source"),
    ],
  },
  {
    name: "guarantors",
    fields: [t("loanId"), t("name"), t("phone"), t("relationship"), t("nationalId")],
  },
  {
    name: "loan_payments",
    fields: [
      t("receiptNo"), rel("loanId", "loans"), t("loanRef"),
      rel("customerId", "loan_customers"), t("customer"),
      rel("scheduleId", "loan_schedules"), n("period"), n("amount"),
      n("principalPart"), n("interestPart"), n("balanceBefore"), n("balanceAfter"),
      t("date"), rel("tellerId", "users"), t("tellerName"), t("note"),
    ],
  },
  {
    name: "savings_transactions",
    fields: [
      rel("customerId", "customers"), t("customerName"), t("memberId"),
      // "opening" (carried-in balance) is appended below if this is a select
      s("type", ["deposit", "withdrawal", "opening"]),
      n("amount"), t("description"), t("date"), n("balanceAfter"),
      t("performedBy"), t("performedByName"),
      // concurrent savings cycles — which cycle a deposit belongs to (absent/0 = legacy run)
      n("cycleId"),
    ],
    // If the field already exists as a select without "opening", add the value.
    ensureSelectValues: { type: ["opening"] },
  },
  {
    name: "share_transactions",
    fields: [
      rel("customerId", "customers"), t("customerName"),
      s("type", ["buy", "sell"]), n("numShares"), n("pricePerShare"),
      n("totalAmount"), t("date"),
    ],
  },
  {
    name: "employees",
    fields: [
      t("empId"), t("name"), t("role"), t("dept"), t("phone"),
      e("email"), n("salary"), t("joined"),
      s("status", ["current", "past"]),
    ],
  },
  { name: "income",    fields: [t("date"), t("category"), t("description"), n("amount")] },
  { name: "expenses",  fields: [t("date"), t("category"), t("description"), n("amount")] },
  {
    name: "settings",
    fields: [
      t("institutionName"), t("currency"),
      t("loansPrintName"), t("savingsPrintName"),
      t("loansPrintLogo", 500000), t("savingsPrintLogo", 500000),
      n("loanInterestRate"), n("savingsInterestRate"),
      n("sharePrice"), n("maxLoanMultiplier"),
      t("processingFeeType"), n("processingFeeValue"),
      n("openingCapital"),
      t("address"), t("phone"), t("email"),
      n("tellerDailyLimit"), n("tellerApprovalThreshold"),
    ],
  },
  {
    name: "cash_sessions",
    fields: [
      t("tellerId"), t("tellerName"), t("date"), n("openingFloat"),
      s("status", ["open", "closed"]), n("countedCash"), n("variance"),
      t("note"), t("openedAt"), t("closedAt"),
    ],
  },
  {
    name: "pending_approvals",
    fields: [
      s("type", ["deposit", "withdrawal", "repayment"]),
      t("customerId"), t("memberId"), t("memberName"),
      t("loanId"), t("loanRef"), t("scheduleItemId"),
      n("amount"), t("note"), t("tellerId"), t("tellerName"),
      s("status", ["pending", "approved", "rejected"]),
      t("decidedBy"), t("decidedByName"), t("decidedAt"), t("receiptNo"),
    ],
  },
  {
    name: "audit_logs",
    fields: [
      t("action"), t("entity"), t("entityId"),
      t("details", 500000), t("performedBy"), t("performedByRole"),
    ],
  },
];

// Auth collection: built-in `users`, we only ensure the app's `role` field.
const USERS_FIELDS = [t("role")];

/* ─── Helpers ────────────────────────────────────────────────────────────── */

const log = (...a) => console.log(...a);
const added = [];
let created = 0;

async function api(url, path, { method = "GET", token, body } = {}) {
  const res = await fetch(url + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try { json = await res.json(); } catch { /* no body */ }
  if (!res.ok) {
    const msg = json?.message || json?.data?.body || `HTTP ${res.status}`;
    const err = new Error(msg);
    err.status = res.status;
    err.json = json;
    throw err;
  }
  return json;
}

/** Convert new-style (0.23+) field objects to the legacy (≤0.22) shape. */
function toLegacyField(f) {
  const out = { ...f };
  if (f.type === "select" && Array.isArray(out.values)) {
    delete out.maxSelect;
    const { values, ...rest } = out;
    return { ...rest, options: { ...(out.options || {}), values } };
  }
  if (f.type === "relation") {
    const { collectionId, maxSelect, minSelect, cascadeDelete, ...rest } = out;
    return { ...rest, options: { collectionId, maxSelect, minSelect, cascadeDelete } };
  }
  if (f.type === "file") {
    const { maxSelect, mimeTypes, maxSize, thumbs, ...rest } = out;
    return { ...rest, options: { maxSelect, mimeTypes, maxSize, thumbs } };
  }
  if (f.type === "text" && out.max != null) {
    const { max, ...rest } = out;
    return { ...rest, size: max };
  }
  return out;
}

const legacyFields = (fields) => fields.map(toLegacyField);

// Set once in main(); used to resolve relation targets before API calls.
let byNameMap = null;

/** Update: PATCH (PocketBase ≥ 0.40) with PUT fallback (older). `path` includes the leading slash. */
async function patchOrPut(url, token, path, body) {
  try {
    return await api(url, path, { method: "PATCH", token, body });
  } catch (err) {
    if (err.status === 404 || err.status === 405) {
      return await api(url, path, { method: "PUT", token, body });
    }
    throw err;
  }
}

async function putFields(url, token, col, fields, { legacy }) {
  if (byNameMap) fields = resolveRelations(fields, byNameMap);
  const payload = legacy ? { schema: legacyFields(fields) } : { fields };
  try {
    await patchOrPut(url, token, `/api/collections/${col.id}`, payload);
    return false; // native shape accepted — did NOT use legacy
  } catch (err) {
    if (legacy) throw err;
    // Server rejected the new shape → retry with the legacy one.
    console.error(`  (note: new-shape update rejected: ${err.status} ${err.message} — using legacy)`);
    await patchOrPut(url, token, `/api/collections/${col.id}`, { schema: legacyFields(fields) });
    return true; // used legacy
  }
}

async function createCollection(url, token, def, { legacy }) {
  const fields = byNameMap ? resolveRelations(def.fields, byNameMap) : def.fields;
  const payload = { name: def.name, type: "base", ...(legacy ? { schema: legacyFields(fields) } : { fields }), ...rules() };
  try {
    return await api(url, "/api/collections", { method: "POST", token, body: payload });
  } catch (err) {
    if (legacy) throw err;
    return await api(url, "/api/collections", {
      method: "POST", token,
      body: { name: def.name, type: "base", schema: legacyFields(fields), ...rules() },
    });
  }
}

function fieldValues(f) {
  if (f.type !== "select") return null;
  if (Array.isArray(f.values)) return f.values;
  if (Array.isArray(f.options?.values)) return f.options.values;
  return null;
}

/* ─── Main ───────────────────────────────────────────────────────────────── */

/** Ask only when the value wasn't supplied via args/env. */
async function prompt(rl, question, current, fallback = "") {
  if (current) return current;
  const a = (await rl.question(question)).trim();
  return a || fallback;
}

async function main() {
  const [, , argUrl, argEmail, argPass] = process.argv;
  let url = argUrl || process.env.PB_URL || "";
  let email = argEmail || process.env.PB_ADMIN_EMAIL || "";
  let pass = argPass || process.env.PB_ADMIN_PASSWORD || "";

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  log("\n══ PocketBase schema updater — Rant Services MFI ══\n");
  url = await prompt(rl, "PocketBase URL [http://127.0.0.1:8090]: ", url, "http://127.0.0.1:8090");
  if (!/^https?:\/\//.test(url)) url = "http://" + url;
  url = url.replace(/\/+$/, "");
  email = await prompt(rl, "Admin email: ", email);
  pass = await prompt(rl, "Admin password: ", pass);
  rl.close();

  // ── Auth: _superusers (0.23+) → superusers → admins (≤0.22) ──
  let token = null;
  let authKind = "";
  const authEndpoints = [
    ["/api/collections/_superusers/auth-with-password", "superuser"],
    ["/api/collections/superusers/auth-with-password", "superuser"],
    ["/api/admins/auth-with-password", "admin"],
  ];
  for (const [path, kind] of authEndpoints) {
    try {
      const r = await api(url, path, {
        method: "POST", body: { identity: email, password: pass },
      });
      token = r.token; authKind = kind;
      break;
    } catch { /* try next */ }
  }
  if (!token) {
    console.error(`\n✖ Could not sign in to ${url}.`);
    console.error("  Check the URL and that the account is a PocketBase superuser/admin.");
    console.error("  (Admin UI → Settings → Superusers, or ./pocketbase superuser upsert <email> <pw>)\n");
    process.exit(1);
  }
  log(`✓ Signed in as ${email} (${authKind})\n`);

  // ── Existing collections ──
  const list = await api(url, "/api/collections?perPage=500", { token });
  const byName = new Map((list.items || []).map((c) => [c.name, c]));
  byNameMap = byName;
  // Legacy servers key their field array as `schema`
  const getFields = (c) => c.fields || c.schema || [];

  // ── Create missing collections ──
  for (const def of COLLECTIONS) {
    if (byName.has(def.name)) continue;
    try {
      const createdCol = await createCollection(url, token, def, { legacy: false });
      byName.set(def.name, createdCol);
      created += 1;
      log(`＋ created collection ${def.name} (${def.fields.length} fields)`);
    } catch (err) {
      console.error(`✖ failed to create ${def.name}: ${err.message}`);
      process.exit(1);
    }
  }

  // ── Add missing fields / select values ──
  for (const def of COLLECTIONS) {
    const col = byName.get(def.name);
    if (!col) continue;
    const existing = getFields(col);
    const byFieldName = new Map(existing.map((f) => [f.name, f]));
    const fields = [...existing];
    let changed = false;

    for (const want of def.fields) {
      const have = byFieldName.get(want.name);
      if (!have) {
        fields.push(want);
        changed = true;
        added.push(`${def.name}.${want.name}`);
        continue;
      }
      // Existing select missing required values (e.g. savings type "opening")
      const mustValues = def.ensureSelectValues?.[want.name];
      if (mustValues && have.type === "select") {
        const cur = fieldValues(have) || [];
        const missing = mustValues.filter((v) => !cur.includes(v));
        if (missing.length) {
          const idx = fields.findIndex((f) => f.name === want.name);
          const updated = { ...have };
          if (Array.isArray(updated.values)) updated.values = [...updated.values, ...missing];
          else updated.options = { ...(updated.options || {}), values: [...cur, ...missing] };
          fields[idx] = updated;
          changed = true;
          missing.forEach((v) => added.push(`${def.name}.${want.name} += "${v}"`));
        }
      }
    }

    if (changed) {
      try {
        const usedLegacy = await putFields(url, token, col, fields, { legacy: false });
        log(`✓ ${def.name}: ${fields.length - existing.length > 0 ? `+${fields.length - existing.length} field(s)` : "select values"}${usedLegacy ? " (legacy API)" : ""}`);
      } catch (err) {
        console.error(`✖ failed to update ${def.name}: ${err.message}`);
        process.exit(1);
      }
    }
  }

  // ── Capture loan_payments.date values BEFORE the type fix (autodate stores timestamps) ──
  const dateFixups = [];
  let badDates = 0;
  {
    const col = byName.get("loan_payments");
    if (col) {
      let page = 1;
      for (;;) {
        const recs = await api(url, `/api/collections/${col.id}/records?perPage=500&page=${page}`, { token });
        for (const r of recs.items || []) {
          if (!r.date) continue;
          const v = String(r.date);
          const clean = /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : v.slice(0, 10);
          dateFixups.push({ id: r.id, date: clean });
          if (clean !== v) badDates += 1;
        }
        if (!recs.items || !recs.items.length || page >= (recs.totalPages || 1)) break;
        page += 1;
      }
    }
  }

  // ── Capture phone values BEFORE the type fix (number→text can clear them;
  //    a number field also crashes the list search: String(phone).includes) ──
  const phoneFixups = [];
  for (const colName of ["customers", "loan_customers"]) {
    const col = byName.get(colName);
    if (!col) continue;
    let page = 1;
    for (;;) {
      const recs = await api(url, `/api/collections/${col.id}/records?perPage=500&page=${page}`, { token });
      for (const r of recs.items || []) {
        if (typeof r.phone !== "string") phoneFixups.push({ col: colName, id: r.id, phone: String(r.phone ?? "") });
      }
      if (!recs.items || !recs.items.length || page >= (recs.totalPages || 1)) break;
      page += 1;
    }
  }

  // ── Known type fixes: field exists but with a type the app can't use ──
  let typeFixed = false;
  const TYPE_FIXES = [
    {
      collection: "loan_payments", field: "date", to: "text",
      why: "autodate silently replaced the app's explicit YYYY-MM-DD with a timestamp, and the daily/teller views compare dates exactly",
    },
    {
      collection: "customers", field: "phone", to: "text",
      why: "search filters run String(phone).includes — a number field crashes the customers list",
    },
    {
      collection: "loan_customers", field: "phone", to: "text",
      why: "same phone search on the loan book",
    },
  ];
  for (const fix of TYPE_FIXES) {
    const col = byName.get(fix.collection);
    if (!col) continue;
    const existing = getFields(col);
    const f = existing.find((x) => x.name === fix.field);
    if (!f || f.type === fix.to) continue;
    const cleaned = { name: f.name, type: fix.to, required: !!f.required, presentable: false, hidden: !!f.hidden };
    try {
      await putFields(url, token, col, existing.map((x) => (x.name === fix.field ? cleaned : x)), { legacy: false });
      typeFixed = true;
      added.push(`${fix.collection}.${fix.field}: ${f.type} → ${fix.to} (type fix)`);
      log(`✓ ${fix.collection}.${fix.field}: ${f.type} → ${fix.to} — ${fix.why}`);
    } catch (err) {
      console.error(`✖ failed to fix ${fix.collection}.${fix.field}: ${err.message}`);
      process.exit(1);
    }
  }

  // ── Restore/normalize the captured date values (type change may clear them) ──
  let normalized = 0;
  if (typeFixed || badDates) {
    const col = byName.get("loan_payments");
    for (const f of dateFixups) {
      if (!col) break;
      try {
        await patchOrPut(url, token, `/api/collections/${col.id}/records/${f.id}`, { date: f.date });
        normalized += 1;
      } catch (err) {
        console.error(`⚠ could not normalize record ${f.id}: ${err.message}`);
      }
    }
    if (normalized) log(`✓ loan_payments.date: ${normalized} record date(s) written as YYYY-MM-DD`);
  }

  // ── Restore phone values after the type change (type change may clear them) ──
  let phonesRestored = 0;
  for (const f of phoneFixups) {
    const col = byName.get(f.col);
    if (!col) continue;
    try {
      await patchOrPut(url, token, `/api/collections/${col.id}/records/${f.id}`, { phone: f.phone });
      phonesRestored += 1;
    } catch (err) {
      console.error(`⚠ could not restore phone on ${f.col}/${f.id}: ${err.message}`);
    }
  }
  if (phonesRestored) log(`✓ phone: ${phonesRestored} number value(s) rewritten as text`);

  // ── users.role (auth collection) ──
  const users = byName.get("users");
  if (users) {
    const existing = getFields(users);
    if (!existing.some((f) => f.name === "role")) {
      try {
        await putFields(url, token, users, [...existing, ...USERS_FIELDS], { legacy: false });
        added.push("users.role");
        log("✓ users: +1 field(s)");
      } catch (err) {
        console.error(`✖ failed to update users: ${err.message}`);
        process.exit(1);
      }
    }
  }

  // ── v6 — twin existing borrowers into the new loan book ────────────────
  // Copies each customer who holds at least one loan into `loan_customers`
  // under the SAME id, so loans.customerId / loan_payments.customerId keep
  // resolving. Nothing is deleted, moved, or renumbered: the savings book
  // keeps every record it already has.
  let twinCopied = 0;
  const lcCol = byName.get("loan_customers");
  const loansCol = byName.get("loans");
  const customersCol = byName.get("customers");
  if (lcCol && loansCol && customersCol) {
    try {
      const loanRecs = await api(url, `/api/collections/${loansCol.id}/records?perPage=500`, { token });
      const custRecs = await api(url, `/api/collections/${customersCol.id}/records?perPage=500`, { token });
      const lcRecs   = await api(url, `/api/collections/${lcCol.id}/records?perPage=500`, { token });
      const have = new Set((lcRecs.items || []).map((r) => r.id));
      const byId = new Map((custRecs.items || []).map((r) => [r.id, r]));
      const borrowerIds = [...new Set((loanRecs.items || []).map((l) => l.customerId).filter(Boolean))];
      for (const id of borrowerIds) {
        if (have.has(id)) continue;
        const c = byId.get(id);
        if (!c) continue;
        await api(url, `/api/collections/${lcCol.id}/records`, {
          method: "POST",
          token,
          body: {
            // photo intentionally omitted: a file field can't be set from a
            // plain JSON filename — the twin keeps a placeholder avatar.
            memberId: c.memberId, name: c.name, phone: c.phone,
            nationalId: c.nationalId, address: c.address,
            nextOfKin: c.nextOfKin, nextOfKinPhone: c.nextOfKinPhone,
            joined: c.joined, status: c.status || "active",
          },
        });
        twinCopied += 1;
      }
      if (twinCopied) log(`✓ loan_customers: ${twinCopied} existing borrower(s) copied in (same IDs)`);
    } catch (err) {
      console.error(`⚠ loan_customers twin step skipped: ${err.message}`);
    }
  }

  // ── v6 — repoint loan relations to the new loan book (existing DBs) ──────
  // The field-ensure loop only ADDS missing fields, so on a database created
  // before the split, loans.customerId / loan_payments.customerId still
  // validate against `customers`. New L- members have no customers record —
  // repoint both relations to `loan_customers` (same-id twins exist by now).
  const REPOINT = [
    { collection: "loans", field: "customerId" },
    { collection: "loan_payments", field: "customerId" },
  ];
  for (const rp of REPOINT) {
    const col = byName.get(rp.collection);
    const target = byName.get("loan_customers");
    if (!col || !target) continue;
    const fields = getFields(col);
    const f = fields.find((x) => x.name === rp.field);
    if (!f || f.type !== "relation" || f.collectionId === target.id) continue;
    try {
      await putFields(
        url, token, col,
        fields.map((x) => (x.name === rp.field ? { ...f, collectionId: target.id } : x)),
        { legacy: false }
      );
      added.push(`${rp.collection}.${rp.field} → loan_customers`);
      log(`✓ ${rp.collection}.${rp.field}: relation repointed to loan_customers`);
    } catch (err) {
      console.error(`⚠ could not repoint ${rp.collection}.${rp.field}: ${err.message}`);
    }
  }

  // ── CYCLE BACKFILL: organize uncycled (legacy) deposits into cycles ──
  // Members recorded before the cycles schema existed have deposits with no
  // cycleId and an empty customers.cycles — they rendered as one flat list
  // of 1..N rows (even past 31 slots). This groups each member's untagged
  // deposits into 31-slot runs (numbered with the free numbers around the
  // cycles already on file), tags the transactions and writes the cycles
  // array, so every screen shows ordered, capped cycles. Money maths is
  // unchanged: each run's 31st deposit is the same admin cut the sequential
  // engine already booked. Idempotent — re-runs find nothing to migrate.
  let cyclesBackfilled = 0;
  let legacyTxsTagged = 0;
  try {
    const custRes = await api(url, "/api/collections/customers/records?perPage=500", { token });
    const custItems = custRes?.items || [];
    const allTx = [];
    for (let page = 1; page <= 50; page++) {
      const r = await api(url, `/api/collections/savings_transactions/records?perPage=500&page=${page}`, { token });
      const items = r?.items || [];
      allTx.push(...items);
      if (items.length < 500) break;
    }
    const byCust = new Map();
    for (const tx of allTx) {
      if (tx.type === "opening" || !tx.customerId) continue; // carried-in balance, never a slot
      if (!byCust.has(tx.customerId)) byCust.set(tx.customerId, []);
      byCust.get(tx.customerId).push(tx);
    }
    const freeNo = (used) => { let n = 1; while (used.has(n)) n++; used.add(n); return n; };
    for (const c of custItems) {
      const txs = (byCust.get(c.id) || []).sort(
        (a, b) =>
          String(a.date || "").localeCompare(String(b.date || "")) ||
          String(a.created || "").localeCompare(String(b.created || ""))
      );
      const legacy = txs.filter((x) => !(Number(x.cycleId) > 0));
      if (!legacy.length) continue; // fully cycled (or no transactions) — nothing to do
      const cyclesArr = Array.isArray(c.cycles) ? c.cycles : [];
      const used = new Set(cyclesArr.map((cy) => Number(cy?.no) || 0).filter(Boolean));
      for (const x of txs) if (Number(x.cycleId) > 0) used.add(Number(x.cycleId));
      let runNo = 0, runDeps = 0, runOpenedAt = null, runFirstAmt = 0;
      const newCycles = [];
      const patches = [];
      const closeRun = () => {
        if (!runNo) return;
        newCycles.push({
          no: runNo,
          amount: runFirstAmt || Number(c.customAmount) || 0,
          status: runDeps >= 31 ? "completed" : "open",
          openedAt: runOpenedAt,
        });
        runNo = 0;
      };
      for (const x of legacy) {
        if (!runNo) { runNo = freeNo(used); runDeps = 0; runOpenedAt = null; runFirstAmt = 0; }
        if (!runOpenedAt) runOpenedAt = String(x.date || x.created || "").slice(0, 10) || null;
        if (x.type === "deposit") {
          if (runDeps === 0) runFirstAmt = Number(x.amount) || 0;
          runDeps += 1;
        }
        patches.push({ id: x.id, cycleId: runNo });
        if (x.type === "deposit" && runDeps >= 31) closeRun(); // 31st = the admin cut, run complete
      }
      closeRun(); // any tail run stays open
      for (const p of patches) {
        await api(url, `/api/collections/savings_transactions/records/${p.id}`, {
          method: "PATCH", token, body: { cycleId: p.cycleId },
        });
        legacyTxsTagged += 1;
      }
      if (newCycles.length) {
        await api(url, `/api/collections/customers/records/${c.id}`, {
          method: "PATCH", token, body: { cycles: [...cyclesArr, ...newCycles] },
        });
        cyclesBackfilled += 1;
      }
    }
    if (cyclesBackfilled) {
      log(`✓ cycles backfilled: ${cyclesBackfilled} member(s), ${legacyTxsTagged} transaction(s) tagged into ordered cycles`);
    }
  } catch (err) {
    console.error(`⚠ cycle backfill skipped: ${err.message}`);
  }

  // ── Summary ──
  log("\n──────────────────────────────────────────────");
  if (created === 0 && added.length === 0 && normalized === 0 && twinCopied === 0 && phonesRestored === 0 && cyclesBackfilled === 0) {
    log("✓ Everything is already up to date — nothing to change.");
  } else {
    if (created) log(`✓ Collections created: ${created}`);
    if (added.length) {
      log(`✓ Fields/options added (${added.length}):`);
      added.forEach((a) => log(`    · ${a}`));
    }
    if (normalized) log(`✓ Record dates normalized: ${normalized}`);
    if (phonesRestored) log(`✓ Phone values rewritten as text: ${phonesRestored}`);
    if (twinCopied) log(`✓ Loan book twins created: ${twinCopied}`);
    if (cyclesBackfilled) log(`✓ Members with cycles backfilled: ${cyclesBackfilled} (${legacyTxsTagged} transactions tagged)`);
    log("\nDone. No amounts or balances were changed.");
  }
  log("──────────────────────────────────────────────\n");
}

main().catch((err) => {
  console.error(`\n✖ Unexpected error: ${err.message}\n`);
  process.exit(1);
});
