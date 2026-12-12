<#
  update-pocketbase-schema.ps1 - idempotent PocketBase schema sync for the
  Rant Services MFI app.  PowerShell edition: runs on any Windows PC with
  the PowerShell that ships with Windows (5.1) - no Node.js required.

  Creates any missing collections and adds any missing fields listed in
  POCKETBASE-SETUP.md / POCKETBASE_SETUP.md, including the registry tag
  (Loan vs Savings customer lists), balance lock, weekly split markers,
  teller desk collections, and the `opening` savings type.  Also repairs
  loan_payments.date when it is an autodate field (the app needs plain
  YYYY-MM-DD) and rewrites existing timestamp values.

  Safe to run any number of times: it only ADDS what is missing and never
  modifies or deletes existing data (except those date strings).

  Usage:
    powershell -NoProfile -ExecutionPolicy Bypass -File update-pocketbase-schema.ps1 [url] [email] [password]
    (or double-click update-pocketbase-powershell.bat)

  Defaults: url http://127.0.0.1:8090 (PocketBase's default port)
  Env vars: PB_URL, PB_ADMIN_EMAIL, PB_ADMIN_PASSWORD
  Missing values are prompted interactively.
#>
param(
  [string]$Url = "",
  [string]$Email = "",
  [string]$Password = ""
)

$ErrorActionPreference = "Stop"
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch { }

# ---------------------------------------------------------------- helpers --

$script:Added = @()
$script:Created = 0
$script:ByName = $null

function Write-Info([string]$Msg) { Write-Host $Msg }
function Write-Err([string]$Msg) { Write-Host $Msg -ForegroundColor Red }

# Single HTTP call. Never throws on HTTP errors - returns
# @{ ok; status; data; message } so callers can implement fallbacks.
function Invoke-PB {
  param([string]$Method, [string]$Path, $BodyObj = $null, [string]$Token = "")
  if (-not $Token -and $script:Token) { $Token = $script:Token }
  $headers = @{}
  if ($Token) { $headers["Authorization"] = "Bearer $Token" }
  $body = $null
  if ($null -ne $BodyObj) { $body = ConvertTo-Json -InputObject $BodyObj -Depth 100 -Compress }
  try {
    $params = @{
      Uri             = $script:BaseUrl + $Path
      Method          = $Method
      Headers         = $headers
      ContentType     = "application/json"
      UseBasicParsing = $true
      ErrorAction     = "Stop"
    }
    if ($null -ne $body) { $params["Body"] = $body }
    $resp = Invoke-WebRequest @params
    $data = $null
    if ($resp.Content) { $data = $resp.Content | ConvertFrom-Json }
    return @{ ok = $true; status = [int]$resp.StatusCode; data = $data; message = "" }
  } catch {
    $status = 0
    $message = $_.Exception.Message
    $data = $null
    try { if ($_.Exception.Response) { $status = [int]$_.Exception.Response.StatusCode } } catch { }
    if ($_.ErrorDetails -and $_.ErrorDetails.Message) {
      try {
        $data = $_.ErrorDetails.Message | ConvertFrom-Json
        if ($data.message) { $message = $data.message }
      } catch { $message = $_.ErrorDetails.Message }
    }
    return @{ ok = $false; status = $status; data = $data; message = $message }
  }
}

# Collection update: PATCH (PocketBase >= 0.40) with PUT fallback (older).
function Invoke-Update {
  param([string]$Path, $Body)
  $r = Invoke-PB -Method "PATCH" -Path $Path -BodyObj $Body
  if (-not $r.ok -and ($r.status -eq 404 -or $r.status -eq 405)) {
    $r = Invoke-PB -Method "PUT" -Path $Path -BodyObj $Body
  }
  return $r
}

# ----------------------------------------------------------------- schema --

$Rule = '@request.auth.id != ""'
function Get-Rules {
  return @{
    listRule = $Rule; viewRule = $Rule; createRule = $Rule
    updateRule = $Rule; deleteRule = $Rule
  }
}

function New-T([string]$Name, [int]$Max = 255) { return @{ name = $Name; type = "text"; max = $Max } }
function New-N([string]$Name) { return @{ name = $Name; type = "number" } }
function New-B([string]$Name) { return @{ name = $Name; type = "bool" } }
function New-E([string]$Name) { return @{ name = $Name; type = "email" } }
function New-S([string]$Name, [string[]]$Values) { return @{ name = $Name; type = "select"; maxSelect = 1; values = @($Values) } }
# collectionId holds the target collection NAME here; Resolve-Relations
# rewrites it to the real record id right before any API call.
function New-Rel([string]$Name, [string]$CollectionId) {
  return @{ name = $Name; type = "relation"; collectionId = $CollectionId; maxSelect = 1; minSelect = 0; cascadeDelete = $false }
}
function New-File([string]$Name) {
  return @{ name = $Name; type = "file"; maxSelect = 1; mimeTypes = @("image/*"); maxSize = 0; thumbs = @() }
}

function Resolve-Relations {
  param($Fields)
  $out = @()
  foreach ($f in $Fields) {
    if ($f.type -eq "relation" -and $script:ByName.ContainsKey([string]$f.collectionId)) {
      $target = $script:ByName[[string]$f.collectionId]
      if ($target.id -ne $f.collectionId) {
        $f = @{ name = $f.name; type = "relation"; collectionId = $target.id; maxSelect = 1; minSelect = 0; cascadeDelete = $false }
      }
    }
    $out += $f
  }
  return $out
}

# Convert new-style (0.23+) field objects to the legacy (<=0.22) shape.
# Works with both hashtables (our defs) and PSCustomObjects (server data).
function ConvertTo-LegacyField {
  param($F)
  $type = Get-FieldProp $F "type"
  $h = @{}
  if ($F -is [hashtable]) { foreach ($k in $F.Keys) { $h[$k] = $F[$k] } }
  else { foreach ($p in $F.PSObject.Properties) { $h[$p.Name] = $p.Value } }
  if ($type -eq "select" -and $h.ContainsKey("values")) {
    $vals = @($h["values"])
    $h.Remove("values"); $h.Remove("maxSelect")
    $h["options"] = @{ values = $vals }
    return $h
  }
  if ($type -eq "relation" -and $h.ContainsKey("collectionId")) {
    $opts = @{ collectionId = $h["collectionId"]; maxSelect = $h["maxSelect"]; minSelect = $h["minSelect"]; cascadeDelete = $h["cascadeDelete"] }
    foreach ($k in @("collectionId", "maxSelect", "minSelect", "cascadeDelete")) { $h.Remove($k) }
    $h["options"] = $opts
    return $h
  }
  if ($type -eq "file" -and $h.ContainsKey("maxSelect")) {
    $opts = @{ maxSelect = $h["maxSelect"]; mimeTypes = @($h["mimeTypes"]); maxSize = $h["maxSize"]; thumbs = @($h["thumbs"]) }
    foreach ($k in @("maxSelect", "mimeTypes", "maxSize", "thumbs")) { $h.Remove($k) }
    $h["options"] = $opts
    return $h
  }
  if ($type -eq "text" -and $h.ContainsKey("max")) {
    $sz = $h["max"]
    $h.Remove("max")
    $h["size"] = $sz
    return $h
  }
  return $h
}

function ConvertTo-LegacyFields {
  param($Fields)
  $out = @()
  foreach ($f in $Fields) { $out += ConvertTo-LegacyField $f }
  return $out
}

function Get-FieldValues {
  param($F)
  if ((Get-FieldProp $F "type") -ne "select") { return $null }
  $v = Get-FieldProp $F "values"
  if ($v) { return @($v) }
  $opts = Get-FieldProp $F "options"
  if ($opts) {
    $ov = Get-FieldProp $opts "values"
    if ($ov) { return @($ov) }
  }
  return $null
}

function Get-FieldProp {
  param($F, [string]$Name)
  if ($F -is [hashtable]) { return $F[$Name] }
  $p = $F.PSObject.Properties[$Name]
  if ($p) { return $p.Value }
  return $null
}

# Order matters: relation targets must exist before collections that reference them.
$Collections = @(
  @{
    name = "customers"
    fields = @(
      (New-T "memberId"), (New-T "name"), (New-T "phone"), (New-T "nationalId"), (New-T "address"),
      (New-T "nextOfKin"), (New-T "nextOfKinPhone"), (New-T "joined"),
      (New-S "status" @("active", "inactive")),
      (New-N "savings"), (New-N "shares"), (New-N "customAmount"),
      (New-File "photo"),
      # v4 - Loan vs Savings customer lists (no tag = legacy -> Savings list only)
      (New-T "registry"),
      # v4 - savings balance edits require the admin's password
      (New-B "balanceLocked")
    )
  }
  @{
    name = "loans"
    fields = @(
      (New-T "loanId"), (New-Rel "customerId" "customers"), (New-T "customer"),
      (New-N "amount"), (New-N "balance"), (New-N "rate"), (New-N "term"), (New-T "type"),
      # fee/interest engine fields
      (New-T "rateBasis"), (New-N "calcVersion"), (New-N "totalRepayable"),
      (New-T "feeType"), (New-N "feeValue"), (New-B "feeCollected"), (New-T "feeCollectedDate"), (New-N "processingFee"),
      (New-T "disbursed"), (New-T "nextDue"),
      (New-S "status" @("pending", "active", "closed", "rejected")),
      (New-T "purpose"), (New-T "security"),
      # v4 - weekly split marker
      (New-T "scheduleSplit")
    )
  }
  @{
    name = "loan_schedules"
    fields = @(
      (New-T "loanId"), (New-T "loanRef"), (New-N "period"), (New-T "dueDate"),
      (New-N "principal"), (New-N "interest"), (New-N "installment"), (New-N "balance"),
      (New-S "status" @("pending", "paid")), (New-N "paidAmount"), (New-T "paidDate"),
      # v4 - rows created by the split carry "weekly"
      (New-T "source")
    )
  }
  @{ name = "guarantors"; fields = @((New-T "loanId"), (New-T "name"), (New-T "phone"), (New-T "relationship"), (New-T "nationalId")) }
  @{
    name = "loan_payments"
    fields = @(
      (New-T "receiptNo"), (New-Rel "loanId" "loans"), (New-T "loanRef"),
      (New-Rel "customerId" "customers"), (New-T "customer"),
      (New-Rel "scheduleId" "loan_schedules"), (New-N "period"), (New-N "amount"),
      (New-N "principalPart"), (New-N "interestPart"), (New-N "balanceBefore"), (New-N "balanceAfter"),
      (New-T "date"), (New-Rel "tellerId" "users"), (New-T "tellerName"), (New-T "note")
    )
  }
  @{
    name = "savings_transactions"
    fields = @(
      (New-Rel "customerId" "customers"), (New-T "customerName"), (New-T "memberId"),
      # "opening" (carried-in balance) is appended below if this is a select
      (New-S "type" @("deposit", "withdrawal", "opening")),
      (New-N "amount"), (New-T "description"), (New-T "date"), (New-N "balanceAfter"),
      (New-T "performedBy"), (New-T "performedByName")
    )
    # If the field already exists as a select without "opening", add the value.
    ensureSelectValues = @{ type = @("opening") }
  }
  @{
    name = "share_transactions"
    fields = @(
      (New-Rel "customerId" "customers"), (New-T "customerName"),
      (New-S "type" @("buy", "sell")), (New-N "numShares"), (New-N "pricePerShare"),
      (New-N "totalAmount"), (New-T "date")
    )
  }
  @{
    name = "employees"
    fields = @(
      (New-T "empId"), (New-T "name"), (New-T "role"), (New-T "dept"), (New-T "phone"),
      (New-E "email"), (New-N "salary"), (New-T "joined"),
      (New-S "status" @("current", "past"))
    )
  }
  @{ name = "income";    fields = @((New-T "date"), (New-T "category"), (New-T "description"), (New-N "amount")) }
  @{ name = "expenses";  fields = @((New-T "date"), (New-T "category"), (New-T "description"), (New-N "amount")) }
  @{
    name = "settings"
    fields = @(
      (New-T "institutionName"), (New-T "currency"),
      (New-T "loansPrintName"), (New-T "savingsPrintName"),
      (New-T "loansPrintLogo" 500000), (New-T "savingsPrintLogo" 500000),
      (New-N "loanInterestRate"), (New-N "savingsInterestRate"),
      (New-N "sharePrice"), (New-N "maxLoanMultiplier"),
      (New-T "processingFeeType"), (New-N "processingFeeValue"),
      (New-N "openingCapital"),
      (New-T "address"), (New-T "phone"), (New-T "email"),
      (New-N "tellerDailyLimit"), (New-N "tellerApprovalThreshold")
    )
  }
  @{
    name = "cash_sessions"
    fields = @(
      (New-T "tellerId"), (New-T "tellerName"), (New-T "date"), (New-N "openingFloat"),
      (New-S "status" @("open", "closed")), (New-N "countedCash"), (New-N "variance"),
      (New-T "note"), (New-T "openedAt"), (New-T "closedAt")
    )
  }
  @{
    name = "pending_approvals"
    fields = @(
      (New-S "type" @("deposit", "withdrawal", "repayment")),
      (New-T "customerId"), (New-T "memberId"), (New-T "memberName"),
      (New-T "loanId"), (New-T "loanRef"), (New-T "scheduleItemId"),
      (New-N "amount"), (New-T "note"), (New-T "tellerId"), (New-T "tellerName"),
      (New-S "status" @("pending", "approved", "rejected")),
      (New-T "decidedBy"), (New-T "decidedByName"), (New-T "decidedAt"), (New-T "receiptNo")
    )
  }
  @{
    name = "audit_logs"
    fields = @(
      (New-T "action"), (New-T "entity"), (New-T "entityId"),
      (New-T "details" 500000), (New-T "performedBy"), (New-T "performedByRole")
    )
  }
)

# Auth collection: built-in `users`, we only ensure the app's `role` field.
$UsersFields = @( (New-T "role") )

# ------------------------------------------------------------ field write --

function Set-CollectionFields {
  param($Col, $Fields, [bool]$Legacy)
  $resolved = Resolve-Relations $Fields
  if ($Legacy) {
    $payload = @{ schema = @(ConvertTo-LegacyFields $resolved) }
  } else {
    $payload = @{ fields = @($resolved) }
  }
  $r = Invoke-Update -Path "/api/collections/$($Col.id)" -Body $payload
  if ($r.ok) { return @{ ok = $true; legacy = $false; message = "" } }
  if ($Legacy) { return @{ ok = $false; legacy = $true; message = $r.message } }
  Write-Host "  (note: new-shape update rejected: $($r.status) $($r.message) - using legacy)"
  $r2 = Invoke-Update -Path "/api/collections/$($Col.id)" -Body @{ schema = @(ConvertTo-LegacyFields $resolved) }
  return @{ ok = $r2.ok; legacy = $true; message = $r2.message }
}

function New-Collection {
  param($Def)
  $resolved = Resolve-Relations $Def.fields
  $rules = Get-Rules
  $payload = @{ name = $Def.name; type = "base"; fields = @($resolved) }
  foreach ($k in $rules.Keys) { $payload[$k] = $rules[$k] }
  $r = Invoke-PB -Method "POST" -Path "/api/collections" -BodyObj $payload
  if ($r.ok) { return @{ ok = $true; data = $r.data; legacy = $false; message = "" } }
  # Server rejected the new shape -> retry with the legacy one.
  $legacyPayload = @{ name = $Def.name; type = "base"; schema = @(ConvertTo-LegacyFields $resolved) }
  foreach ($k in $rules.Keys) { $legacyPayload[$k] = $rules[$k] }
  $r2 = Invoke-PB -Method "POST" -Path "/api/collections" -BodyObj $legacyPayload
  return @{ ok = $r2.ok; data = $r2.data; legacy = $true; message = $r2.message }
}

# ------------------------------------------------------------------- main --

Write-Host ""
Write-Host "== PocketBase schema updater - Rant Services MFI =="
Write-Host ""

if (-not $Url -and $env:PB_URL) { $Url = $env:PB_URL }
if (-not $Email -and $env:PB_ADMIN_EMAIL) { $Email = $env:PB_ADMIN_EMAIL }
if (-not $Password -and $env:PB_ADMIN_PASSWORD) { $Password = $env:PB_ADMIN_PASSWORD }

if (-not $Url) {
  $a = Read-Host "PocketBase URL [http://127.0.0.1:8090]"
  if ($a) { $Url = $a } else { $Url = "http://127.0.0.1:8090" }
}
if ($Url -notmatch "^https?://") { $Url = "http://" + $Url }
$Url = $Url.TrimEnd("/")
if (-not $Email) { $Email = Read-Host "Admin email" }
if (-not $Password) { $Password = Read-Host "Admin password" }
$script:BaseUrl = $Url

# --- Auth: _superusers (0.23+) -> superusers -> admins (<=0.22) ---
$token = ""
$authKind = ""
$authEndpoints = @(
  @{ path = "/api/collections/_superusers/auth-with-password"; kind = "superuser" },
  @{ path = "/api/collections/superusers/auth-with-password";  kind = "superuser" },
  @{ path = "/api/admins/auth-with-password";                  kind = "admin" }
)
foreach ($ep in $authEndpoints) {
  $r = Invoke-PB -Method "POST" -Path $ep.path -BodyObj @{ identity = $Email; password = $Password }
  if ($r.ok -and $r.data.token) { $token = $r.data.token; $authKind = $ep.kind; break }
}
if (-not $token) {
  Write-Err ""
  Write-Err "[!] Could not sign in to $Url."
  Write-Err "  Check the URL and that the account is a PocketBase superuser/admin."
  Write-Err "  (Admin UI -> Settings -> Superusers, or ./pocketbase superuser upsert <email> <pw>)"
  Write-Err ""
  exit 1
}
$script:Token = $token
Write-Info "[OK] Signed in as $Email ($authKind)"
Write-Host ""

# --- Existing collections ---
$list = Invoke-PB -Method "GET" -Path "/api/collections?perPage=500" -Token $token
if (-not $list.ok) {
  Write-Err "[!] Could not list collections: $($list.message)"
  exit 1
}
$byName = @{}
foreach ($c in $list.data.items) { $byName[$c.name] = $c }
$script:ByName = $byName

function Get-Fields {
  param($Col)
  if ($Col.fields) { return @($Col.fields) }
  if ($Col.schema) { return @($Col.schema) }
  return @()
}

# --- Create missing collections ---
foreach ($def in $Collections) {
  if ($byName.ContainsKey($def.name)) { continue }
  $res = New-Collection $def
  if (-not $res.ok) {
    Write-Err "[!] failed to create $($def.name): $($res.message)"
    exit 1
  }
  $byName[$def.name] = $res.data
  $script:Created++
  Write-Info "[+] created collection $($def.name) ($($def.fields.Count) fields)"
}

# --- Capture loan_payments.date values BEFORE the type fix ---
$dateFixups = @()
$badDates = 0
if ($byName.ContainsKey("loan_payments")) {
  $lpCol = $byName["loan_payments"]
  $page = 1
  while ($true) {
    $recs = Invoke-PB -Method "GET" -Path "/api/collections/$($lpCol.id)/records?perPage=500&page=$page" -Token $token
    if (-not $recs.ok) { break }
    $items = @()
    if ($recs.data.items) { $items = @($recs.data.items) }
    if ($items.Count -eq 0) { break }
    foreach ($r in $items) {
      if ($r.date) {
        $v = [string]$r.date
        if ($v -match "^\d{4}-\d{2}-\d{2}$") { $clean = $v } else { $clean = $v.Substring(0, [Math]::Min(10, $v.Length)); $badDates++ }
        $dateFixups += @{ id = $r.id; date = $clean }
      }
    }
    $totalPages = 1
    if ($recs.data.totalPages) { $totalPages = [int]$recs.data.totalPages }
    if ($page -ge $totalPages) { break }
    $page++
  }
}

# --- Add missing fields / select values ---
foreach ($def in $Collections) {
  if (-not $byName.ContainsKey($def.name)) { continue }
  $col = $byName[$def.name]
  $existing = Get-Fields $col
  $byFieldName = @{}
  foreach ($f in $existing) { if ($f.name) { $byFieldName[[string]$f.name] = $f } }
  $fields = @($existing)
  $changed = $false

  foreach ($want in $def.fields) {
    $have = $null
    if ($byFieldName.ContainsKey([string]$want.name)) { $have = $byFieldName[[string]$want.name] }
    if (-not $have) {
      $fields += $want
      $changed = $true
      $script:Added += "$($def.name).$($want.name)"
      continue
    }
    # Existing select missing required values (e.g. savings type "opening")
    if ($def.ensureSelectValues -and $def.ensureSelectValues.ContainsKey([string]$want.name)) {
      $mustValues = @($def.ensureSelectValues[[string]$want.name])
      if ($have.type -eq "select") {
        $cur = @(Get-FieldValues $have)
        $missing = @($mustValues | Where-Object { $cur -notcontains $_ })
        if ($missing.Count -gt 0) {
          for ($i = 0; $i -lt $fields.Count; $i++) {
            if ($fields[$i].name -eq $want.name) {
              if ($fields[$i] -is [hashtable]) {
                $vals = @($fields[$i]["values"]) + $missing
                $fields[$i]["values"] = $vals
              } elseif (($fields[$i].PSObject.Properties.Name -contains "values")) {
                $fields[$i].values = @($fields[$i].values) + $missing
              } elseif ($fields[$i].PSObject.Properties.Name -contains "options") {
                $fields[$i].options.values = @($fields[$i].options.values) + $missing
              }
              break
            }
          }
          $changed = $true
          foreach ($v in $missing) { $script:Added += "$($def.name).$($want.name) += `"$v`"" }
        }
      }
    }
  }

  if ($changed) {
    $res = Set-CollectionFields $col $fields $false
    if (-not $res.ok) {
      Write-Err "[!] failed to update $($def.name): $($res.message)"
      exit 1
    }
    $delta = $fields.Count - $existing.Count
    $suffix = ""
    if ($res.legacy) { $suffix = " (legacy API)" }
    if ($delta -gt 0) { Write-Info "[OK] $($def.name): +$delta field(s)$suffix" }
    else { Write-Info "[OK] $($def.name): select values$suffix" }
  }
}

# --- Known type fixes: field exists but with a type the app can't use ---
$typeFixed = $false
$typeFixes = @(
  @{
    collection = "loan_payments"; field = "date"; to = "text"
    why = "autodate silently replaced the app's explicit YYYY-MM-DD with a timestamp, and the daily/teller views compare dates exactly"
  }
)
foreach ($fix in $typeFixes) {
  if (-not $byName.ContainsKey($fix.collection)) { continue }
  $col = $byName[$fix.collection]
  $existing = Get-Fields $col
  $f = $null
  foreach ($x in $existing) { if ($x.name -eq $fix.field) { $f = $x; break } }
  if (-not $f -or $f.type -eq $fix.to) { continue }
  $req = $false
  if (Get-FieldProp $f "required") { $req = $true }
  $hid = $false
  if (Get-FieldProp $f "hidden") { $hid = $true }
  $cleaned = @{ name = $f.name; type = $fix.to; required = $req; presentable = $false; hidden = $hid }
  $newFields = @()
  foreach ($x in $existing) {
    if ($x.name -eq $fix.field) { $newFields += $cleaned } else { $newFields += $x }
  }
  $res = Set-CollectionFields $col $newFields $false
  if (-not $res.ok) {
    Write-Err "[!] failed to fix $($fix.collection).$($fix.field): $($res.message)"
    exit 1
  }
  $typeFixed = $true
  $script:Added += "$($fix.collection).$($fix.field): $($f.type) -> $($fix.to) (type fix)"
  Write-Info "[OK] $($fix.collection).$($fix.field): $($f.type) -> $($fix.to) - $($fix.why)"
}

# --- Restore/normalize the captured date values (type change may clear them) ---
$normalized = 0
if (($typeFixed -or $badDates -gt 0) -and $dateFixups.Count -gt 0 -and $byName.ContainsKey("loan_payments")) {
  $lpCol = $byName["loan_payments"]
  foreach ($fx in $dateFixups) {
    $r = Invoke-Update -Path "/api/collections/$($lpCol.id)/records/$($fx.id)" -Body @{ date = $fx.date }
    if ($r.ok) { $normalized++ }
    else { Write-Host "  (warning: could not normalize record $($fx.id): $($r.message))" }
  }
  if ($normalized -gt 0) { Write-Info "[OK] loan_payments.date: $normalized record date(s) written as YYYY-MM-DD" }
}

# --- users.role (auth collection) ---
if ($byName.ContainsKey("users")) {
  $users = $byName["users"]
  $existing = Get-Fields $users
  $hasRole = $false
  foreach ($f in $existing) { if ($f.name -eq "role") { $hasRole = $true; break } }
  if (-not $hasRole) {
    $res = Set-CollectionFields $users (@($existing) + @($UsersFields)) $false
    if (-not $res.ok) {
      Write-Err "[!] failed to update users: $($res.message)"
      exit 1
    }
    $script:Added += "users.role"
    Write-Info "[OK] users: +1 field(s)"
  }
}

# --- Summary ---
Write-Host ""
Write-Host "--------------------------------------------"
if ($script:Created -eq 0 -and $script:Added.Count -eq 0 -and $normalized -eq 0) {
  Write-Info "[OK] Everything is already up to date - nothing to change."
} else {
  if ($script:Created -gt 0) { Write-Info "[OK] Collections created: $($script:Created)" }
  if ($script:Added.Count -gt 0) {
    Write-Info "[OK] Fields/options added ($($script:Added.Count)):"
    foreach ($a in $script:Added) { Write-Host "    - $a" }
  }
  if ($normalized -gt 0) { Write-Info "[OK] Record dates normalized: $normalized" }
  Write-Host ""
  Write-Info "Done. No amounts, balances, or other record data were changed."
}
Write-Host "--------------------------------------------"
Write-Host ""
exit 0
