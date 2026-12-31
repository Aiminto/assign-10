import { recordAudit, AuditLog, type AuditEntry } from '../../shared/audit';
import { httpErrors } from '../../shared/errors';
import { pageMeta, type PageMeta } from '../../shared/pagination';
import { User, type UserRecord } from '../auth/auth.model';
import { deleteSessionsForUser } from '../auth/auth.sessions';
import { resetPasswordByAdmin, toPublicUser } from '../auth/auth.service';
import type { Actor, PublicUser, Role, UserStatus } from '../auth/auth.types';

export interface RequestCtx {
  requestId: string;
}

export interface ListResult<T> {
  items: T[];
  page: PageMeta;
}

export interface UserPatch {
  role?: Role;
  status?: UserStatus;
  new_password?: string;
}

export interface AuditLogView {
  id: string;
  actor_user_id: string | null;
  action: string;
  target_type: string;
  target_id: string;
  request_id: string;
  payload: Record<string, unknown>;
  created_at: string;
}

/** User input is never interpolated into a regex (NFR-SEC-05). */
const escapeRegExp = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export async function listUsers(params: {
  q?: string;
  role?: Role;
  status?: UserStatus;
  limit: number;
  offset: number;
}): Promise<ListResult<PublicUser>> {
  const filter: Record<string, unknown> = {};
  if (params.q) {
    const pattern = new RegExp(escapeRegExp(params.q), 'i');
    filter.$or = [{ email: pattern }, { name: pattern }];
  }
  if (params.role) filter.role = params.role;
  if (params.status) filter.status = params.status;

  const [records, total] = await Promise.all([
    User.find(filter).sort({ created_at: -1 }).skip(params.offset).limit(params.limit),
    User.countDocuments(filter),
  ]);
  return {
    items: records.map(toPublicUser),
    page: pageMeta(params.limit, params.offset, total),
  };
}

export async function getUser(userId: string): Promise<PublicUser> {
  const record = await User.findById(userId);
  if (!record) throw httpErrors.notFound('User');
  return toPublicUser(record);
}

/**
 * Admin user mutation (FR-ADMIN-01):
 * - suspension invalidates every session of the target immediately;
 * - password reset goes through the auth module (OQ-14 admin-assisted reset);
 * - admins cannot change their own role/status (prevents lockout).
 */
export async function updateUser(
  targetUserId: string,
  patch: UserPatch,
  actor: Actor,
  ctx: RequestCtx,
): Promise<PublicUser> {
  const record = await User.findById(targetUserId);
  if (!record) throw httpErrors.notFound('User');

  const isSelf = targetUserId === actor.userId;
  if (isSelf && (patch.role !== undefined || patch.status !== undefined)) {
    throw httpErrors.stateConflict('Cannot change your own role or status.');
  }

  const audits: AuditEntry[] = [];
  const updates: Partial<UserRecord> = {};

  if (patch.role !== undefined && patch.role !== record.role) {
    updates.role = patch.role;
    audits.push({
      actorUserId: actor.userId,
      action: 'user.role_changed',
      targetType: 'user',
      targetId: targetUserId,
      requestId: ctx.requestId,
      payload: { from: record.role, to: patch.role },
    });
  }
  if (patch.status !== undefined && patch.status !== record.status) {
    updates.status = patch.status;
    audits.push({
      actorUserId: actor.userId,
      action: 'user.status_changed',
      targetType: 'user',
      targetId: targetUserId,
      requestId: ctx.requestId,
      payload: { from: record.status, to: patch.status },
    });
  }

  if (Object.keys(updates).length > 0) {
    await User.updateOne({ _id: targetUserId }, updates);
  }
  if (patch.status === 'suspended' && patch.status !== record.status) {
    await deleteSessionsForUser(targetUserId);
  }
  if (patch.new_password !== undefined) {
    await resetPasswordByAdmin(targetUserId, patch.new_password, actor, ctx);
  }
  for (const entry of audits) {
    await recordAudit(entry);
  }

  return getUser(targetUserId);
}

export async function listAuditLogs(params: {
  actorUserId?: string;
  action?: string;
  targetType?: string;
  limit: number;
  offset: number;
}): Promise<ListResult<AuditLogView>> {
  const filter: Record<string, unknown> = {};
  if (params.actorUserId) filter.actor_user_id = params.actorUserId;
  if (params.action) filter.action = params.action;
  if (params.targetType) filter.target_type = params.targetType;

  const [records, total] = await Promise.all([
    AuditLog.find(filter)
      .sort({ created_at: -1 })
      .skip(params.offset)
      .limit(params.limit),
    AuditLog.countDocuments(filter),
  ]);

  const parsePayload = (raw: string): Record<string, unknown> => {
    try {
      const parsed: unknown = JSON.parse(raw);
      return typeof parsed === 'object' && parsed !== null
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  };

  return {
    items: records.map((record) => ({
      id: record._id,
      actor_user_id: record.actor_user_id,
      action: record.action,
      target_type: record.target_type,
      target_id: record.target_id,
      request_id: record.request_id,
      payload: parsePayload(record.payload_json),
      created_at: record.created_at.toISOString(),
    })),
    page: pageMeta(params.limit, params.offset, total),
  };
}
