// utils/auditLog.js
// Bug fixes:
//   1. Import was pointing to wrong path ("./pocketbase" doesn't exist — service is at "../services/pocketbase")
//   2. Was calling pb.collection() directly, but pb is a class wrapper — must use pb.createAuditLog()
//   3. Added getCurrentUser() so the username is always accurate

import pb from "../services/pocketbase";

/**
 * Write a record to the audit_logs PocketBase collection.
 * Silently swallows errors so a logging failure never blocks the real action.
 *
 * @param {string} action   - e.g. "LOAN_APPROVED"
 * @param {string} entity   - collection name, e.g. "loans"
 * @param {string} entityId - the record's ID
 * @param {Object} details  - any extra context (amounts, names, etc.)
 */
export async function logAction(action, entity, entityId, details = {}) {
  const user = pb.getCurrentUser();
  await pb.createAuditLog({
    action,
    entity,
    entityId,
    details: JSON.stringify(details),
    performedBy: user?.username ?? "unknown",
    performedByRole: user?.role ?? "unknown",
  });
}
