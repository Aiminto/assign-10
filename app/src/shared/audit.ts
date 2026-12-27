import { Schema, model, models } from 'mongoose';

import { newId } from './ids';

export interface AuditEntry {
  actorUserId: string | null;
  action: string;
  targetType: string;
  targetId: string;
  requestId: string;
  payload?: Record<string, unknown>;
}

/**
 * Append-only audit record (FR-ADMIN-03, NFR-SEC-09). There is deliberately
 * no update or delete path — the pre-hooks below fail closed if one ever
 * appears. Never pass secrets or passwords in `payload`: it is stored verbatim.
 */
const auditLogSchema = new Schema(
  {
    _id: { type: String, required: true, default: () => newId() },
    actor_user_id: { type: String, default: null },
    action: { type: String, required: true },
    target_type: { type: String, required: true },
    target_id: { type: String, required: true },
    request_id: { type: String, required: true },
    payload_json: { type: String, required: true },
  },
  {
    collection: 'audit_logs',
    timestamps: { createdAt: 'created_at', updatedAt: false },
  },
);

auditLogSchema.index({ actor_user_id: 1, created_at: -1 });
auditLogSchema.index({ action: 1, created_at: -1 });
auditLogSchema.index({ target_type: 1, target_id: 1 });

auditLogSchema.pre(
  [
    'updateOne',
    'updateMany',
    'findOneAndUpdate',
    'deleteOne',
    'deleteMany',
    'findOneAndDelete',
  ],
  function () {
    throw new Error('audit_logs is append-only');
  },
);

export const AuditLog = models.AuditLog ?? model('AuditLog', auditLogSchema);

export async function recordAudit(entry: AuditEntry): Promise<void> {
  await AuditLog.create({
    actor_user_id: entry.actorUserId,
    action: entry.action,
    target_type: entry.targetType,
    target_id: entry.targetId,
    request_id: entry.requestId,
    payload_json: JSON.stringify(entry.payload ?? {}),
  });
}
