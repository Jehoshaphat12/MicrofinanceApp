// ── Member import from an old copy of the app (Settings → file upload) ──
// Pure helpers: parse the exported customers file (JSON or CSV) and plan the
// import against the current member list. The actual writes happen in
// AppContext.importOldCustomers, which reuses addCustomer (opening-balance
// transaction + audit log), so imported balances behave exactly like a
// registration with an opening balance.

export const normName = (n) => String(n || "").trim().replace(/\s+/g, " ").toLowerCase();
export const normPhone = (p) => String(p || "").replace(/\D/g, "");

// RFC-lite CSV parser: quoted fields, "" escapes, commas/newlines inside quotes.
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  const src = String(text).replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field); field = "";
    } else if (ch === "\n") {
      row.push(field); field = "";
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
    } else if (ch !== "\r") {
      field += ch;
    }
  }
  row.push(field);
  if (row.some((c) => c !== "")) rows.push(row);
  if (rows.length === 0) return [];
  const header = rows[0].map((h) => h.trim());
  return rows.slice(1).map((r) => {
    const obj = {};
    header.forEach((h, i) => { obj[h] = r[i] ?? ""; });
    return obj;
  });
}

function extractJsonRows(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.items)) return data.items;
  if (Array.isArray(data?.records)) return data.records;
  if (Array.isArray(data?.rows)) return data.rows;
  return null;
}

// Case-insensitive field lookup — old exports keep the app's field names but
// CSV headers can arrive any casing (and Excel turns numbers into numbers).
function pick(raw, ...keys) {
  const lower = {};
  for (const [k, v] of Object.entries(raw || {})) lower[String(k).toLowerCase()] = v;
  for (const k of keys) {
    const v = lower[k.toLowerCase()];
    if (v !== undefined && v !== null) return v;
  }
  return "";
}

function normalizeRow(raw) {
  return {
    name: String(pick(raw, "name") ?? "").trim(),
    phone: String(pick(raw, "phone") ?? "").trim(), // phone stays a string (leading zeros)
    memberId: String(pick(raw, "memberId") ?? "").trim(),
    savings: Number(String(pick(raw, "savings") ?? "").replace(/[^\d.-]/g, "")) || 0,
    customAmount: Number(String(pick(raw, "customAmount", "customamount") ?? "").replace(/[^\d.-]/g, "")) || 0,
    joined: String(pick(raw, "joined") ?? "").trim(),
    status: String(pick(raw, "status") ?? "").trim().toLowerCase(),
    address: String(pick(raw, "address") ?? "").trim(),
    nationalId: String(pick(raw, "nationalId", "nationalid") ?? "").trim(),
    nextOfKin: String(pick(raw, "nextOfKin", "nextofkin") ?? "").trim(),
  };
}

// File text → { ok, rows, invalid } | { ok:false, error }
export function parseImportFile(fileName, text) {
  const name = String(fileName || "").toLowerCase();
  let raw = null;
  const trimmed = String(text).trimStart();
  if (name.endsWith(".json") || trimmed.startsWith("[") || trimmed.startsWith("{")) {
    try {
      raw = extractJsonRows(JSON.parse(text));
    } catch {
      return { ok: false, error: "That file is not valid JSON" };
    }
    if (!raw) return { ok: false, error: "No member list found in the JSON (expected an array or an items list)" };
  } else if (name.endsWith(".csv")) {
    raw = parseCsv(text);
  } else {
    return { ok: false, error: "Use a .json or .csv file" };
  }
  if (!Array.isArray(raw) || raw.length === 0) return { ok: false, error: "The file has no rows" };
  const rows = raw.map(normalizeRow);
  const invalid = rows.filter((r) => !r.name).length;
  if (rows.length - invalid === 0) return { ok: false, error: "No rows in the file have a member name" };
  return { ok: true, rows, invalid };
}

// rows (from parseImportFile) + current customers → plan.
// Skip rule: phone AND name both match an existing member (either alone is
// ambiguous — shared phones, common names). Rows without a name are invalid.
// memberId is kept when free; otherwise (or when missing) the next M-### is
// assigned — same sequence the register form uses.
export function planImport(rows, existing) {
  const list = existing || [];
  const usedIds = new Set(list.map((c) => String(c.memberId || "")));
  let maxId = 0;
  for (const c of list) {
    const m = /^M-(\d+)$/.exec(String(c.memberId || ""));
    if (m) maxId = Math.max(maxId, Number(m[1]));
  }
  const valid = rows.filter((r) => r.name);
  const invalid = rows.length - valid.length;
  let skipped = 0;
  const toImport = [];
  for (const row of valid) {
    const dup = list.some(
      (c) => normPhone(c.phone) === normPhone(row.phone) && normName(c.name) === normName(row.name)
    );
    if (dup) { skipped += 1; continue; }
    let memberId = String(row.memberId || "").trim();
    if (!memberId || usedIds.has(memberId)) {
      maxId += 1;
      memberId = `M-${String(maxId).padStart(3, "0")}`;
    }
    usedIds.add(memberId);
    toImport.push({ ...row, finalMemberId: memberId });
    // keep in-list dedupe consistent for later rows of the same file
    list.push({ name: row.name, phone: row.phone, memberId });
  }
  return { total: rows.length, invalid, skipped, toImport };
}
