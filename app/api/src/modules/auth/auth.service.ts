import { recordAudit } from '../../shared/audit';
import type { Config } from '../../shared/config';
import { httpErrors, validation } from '../../shared/errors';
import {
  assertPasswordPolicy,
  dummyPasswordHash,
  hashPassword,
  verifyPassword,
} from '../../shared/password';
import { User, type UserRecord } from './auth.model';
import { createSession, deleteSession, deleteSessionsForUser } from './auth.sessions';
import type { Actor, PublicUser, SessionCredentials } from './auth.types';

export interface AuthDeps {
  config: Config;
}

export interface RequestCtx {
  requestId: string;
}

export interface RegisterInput {
  email: string;
  name: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface AuthResult {
  user: PublicUser;
  session: SessionCredentials;
}

/** Normalized identity for storage: trimmed, lowercased email (FR-AUTH-01). */
export const normalizeEmail = (email: string): string => email.trim().toLowerCase();

export function toPublicUser(record: UserRecord): PublicUser {
  return {
    id: record._id,
    email: record.email,
    name: record.name,
    role: record.role,
    status: record.status,
    created_at: record.created_at.toISOString(),
    updated_at: record.updated_at.toISOString(),
  };
}

/** Mongo duplicate-key violation on the unique email index. */
const isDuplicateKey = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  (error as { code?: unknown }).code === 11000;

export async function registerUser(
  deps: AuthDeps,
  input: RegisterInput,
  ctx: RequestCtx,
): Promise<AuthResult> {
  const email = normalizeEmail(input.email);
  assertPasswordPolicy(input.password);

  const existing = await User.findOne({ email }).select('_id');
  if (existing) throw httpErrors.emailTaken();

  const passwordHash = await hashPassword(input.password);
  let record: UserRecord;
  try {
    record = (await User.create({
      email,
      password_hash: passwordHash,
      name: input.name.trim(),
      role: 'customer',
      status: 'active',
    })) as UserRecord;
  } catch (error) {
    // Concurrent registration of the same email hits the unique index.
    if (isDuplicateKey(error)) throw httpErrors.emailTaken();
    throw error;
  }

  await recordAudit({
    actorUserId: record._id,
    action: 'user.registered',
    targetType: 'user',
    targetId: record._id,
    requestId: ctx.requestId,
    payload: { email },
  });

  const session = await createSession(record._id, deps.config);
  return { user: toPublicUser(record), session };
}

export async function loginUser(
  deps: AuthDeps,
  input: LoginInput,
  ctx: RequestCtx,
): Promise<AuthResult> {
  const email = normalizeEmail(input.email);
  const record = await User.findOne({ email });

  // Constant-work path: unknown accounts still pay for a hash verification
  // (FR-AUTH-02 — identical message and timing).
  const stored = record?.password_hash ?? (await dummyPasswordHash());
  const valid = await verifyPassword(input.password, stored);
  if (!record || !valid) throw httpErrors.invalidCredentials();
  if (record.status === 'suspended') throw httpErrors.suspended();

  const session = await createSession(record._id, deps.config);
  await recordAudit({
    actorUserId: record._id,
    action: 'auth.login',
    targetType: 'user',
    targetId: record._id,
    requestId: ctx.requestId,
  });
  return { user: toPublicUser(record), session };
}

export async function logout(actor: Actor, ctx: RequestCtx): Promise<void> {
  await deleteSession(actor.sessionId);
  await recordAudit({
    actorUserId: actor.userId,
    action: 'auth.logout',
    targetType: 'user',
    targetId: actor.userId,
    requestId: ctx.requestId,
  });
}

export async function getProfile(actor: Actor): Promise<PublicUser> {
  const record = await User.findById(actor.userId);
  if (!record) throw httpErrors.notFound('User');
  return toPublicUser(record);
}

/** Renames the caller's account (FR-AUTH-01 profile fields). */
export async function updateName(
  actor: Actor,
  name: string,
  ctx: RequestCtx,
): Promise<void> {
  await User.updateOne({ _id: actor.userId }, { name: name.trim() });
  await recordAudit({
    actorUserId: actor.userId,
    action: 'user.profile_updated',
    targetType: 'user',
    targetId: actor.userId,
    requestId: ctx.requestId,
    payload: { fields: ['name'] },
  });
}

/** Changes the caller's password; every other session is invalidated. */
export async function changeOwnPassword(
  actor: Actor,
  input: { currentPassword: string; newPassword: string },
  ctx: RequestCtx,
): Promise<void> {
  const record = await User.findById(actor.userId);
  if (!record) throw httpErrors.notFound('User');

  const currentValid = await verifyPassword(input.currentPassword, record.password_hash);
  if (!currentValid) {
    throw validation(
      [
        {
          field: 'current_password',
          code: 'PASSWORD_MISMATCH',
          message: 'Current password is incorrect.',
        },
      ],
      'Current password is incorrect.',
    );
  }
  assertPasswordPolicy(input.newPassword, 'new_password');

  await User.updateOne(
    { _id: actor.userId },
    { password_hash: await hashPassword(input.newPassword) },
  );
  await deleteSessionsForUser(actor.userId, actor.sessionId);
  await recordAudit({
    actorUserId: actor.userId,
    action: 'user.password_changed',
    targetType: 'user',
    targetId: actor.userId,
    requestId: ctx.requestId,
  });
}

/**
 * Admin-assisted password reset (OQ-14: no email delivery in the MVP).
 * The new password is never logged or audited; all target sessions die.
 */
export async function resetPasswordByAdmin(
  targetUserId: string,
  newPassword: string,
  actor: Actor,
  ctx: RequestCtx,
): Promise<void> {
  const record = await User.findById(targetUserId).select('_id');
  if (!record) throw httpErrors.notFound('User');
  assertPasswordPolicy(newPassword, 'new_password');

  await User.updateOne(
    { _id: targetUserId },
    { password_hash: await hashPassword(newPassword) },
  );
  await deleteSessionsForUser(targetUserId);
  await recordAudit({
    actorUserId: actor.userId,
    action: 'user.password_reset_by_admin',
    targetType: 'user',
    targetId: targetUserId,
    requestId: ctx.requestId,
  });
}
