import type { Config } from '../../shared/config';
import { newToken } from '../../shared/ids';
import { digestToken } from '../../shared/password';
import { Session, User, type SessionRecord } from './auth.model';
import { getSellerProfileRefForUser } from '../sellers/seller.service';
import type { Actor, SessionCredentials } from './auth.types';

/** Sliding expiry is refreshed at most once a day (NFR-SCAL-01: cheap writes). */
const TOUCH_INTERVAL_MS = 24 * 60 * 60 * 1000;

export async function createSession(
  userId: string,
  config: Config,
): Promise<SessionCredentials> {
  const token = newToken();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + config.sessionTtlMs);
  await Session.create({
    _id: digestToken(token, config.sessionSecret),
    user_id: userId,
    created_at: now,
    last_seen_at: now,
    expires_at: expiresAt,
  });
  return { token, expiresAt };
}

export async function deleteSession(tokenHash: string): Promise<void> {
  await Session.deleteOne({ _id: tokenHash });
}

/** Deletes every session of a user (suspension, password change/reset). */
export async function deleteSessionsForUser(
  userId: string,
  exceptTokenHash?: string,
): Promise<void> {
  await Session.deleteMany({
    user_id: userId,
    ...(exceptTokenHash ? { _id: { $ne: exceptTokenHash } } : {}),
  });
}

export interface ResolvedSession {
  actor: Actor;
  tokenHash: string;
}

/**
 * Resolves an opaque cookie token to an actor (ADR-005).
 * Returns null for unknown or expired sessions; expired rows are deleted.
 * `actor.sessionId` is the stored token digest, not the raw token.
 */
export async function resolveSession(
  token: string,
  config: Config,
): Promise<ResolvedSession | null> {
  const tokenHash = digestToken(token, config.sessionSecret);
  const session = (await Session.findById(tokenHash)) as SessionRecord | null;
  if (!session) return null;

  const now = new Date();
  if (session.expires_at.getTime() <= now.getTime()) {
    await deleteSession(tokenHash);
    return null;
  }

  const user = await User.findById(session.user_id);
  if (!user) return null; // dangling reference — treat as no session (fail closed)

  if (now.getTime() - session.last_seen_at.getTime() >= TOUCH_INTERVAL_MS) {
    await Session.updateOne(
      { _id: tokenHash },
      { last_seen_at: now, expires_at: new Date(now.getTime() + config.sessionTtlMs) },
    );
  }

  const sellerRef = await getSellerProfileRefForUser(user._id);
  const actor: Actor = {
    userId: user._id,
    email: user.email,
    name: user.name,
    role: user.role,
    userStatus: user.status,
    sellerStatus: sellerRef?.status ?? null,
    sellerProfileId: sellerRef?.id ?? null,
    sessionId: tokenHash,
  };
  return { actor, tokenHash };
}
