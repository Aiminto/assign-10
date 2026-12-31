import { Schema, model, models } from 'mongoose';

import { newId } from '../../shared/ids';
import type { Role, UserStatus } from './auth.types';

export interface UserRecord {
  _id: string;
  email: string;
  password_hash: string;
  name: string;
  role: Role;
  status: UserStatus;
  created_at: Date;
  updated_at: Date;
}

/**
 * Accounts (docs/domain.md §2). Email is stored lowercased and unique —
 * case-insensitive uniqueness is enforced by normalizing before every write
 * and query (FR-AUTH-01), not by a collation.
 */
const userSchema = new Schema<UserRecord>(
  {
    _id: { type: String, required: true, default: () => newId() },
    email: { type: String, required: true, unique: true },
    password_hash: { type: String, required: true },
    name: { type: String, required: true },
    role: { type: String, enum: ['customer', 'admin'], default: 'customer' },
    status: { type: String, enum: ['active', 'suspended'], default: 'active' },
  },
  {
    collection: 'users',
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  },
);

export const User = models.User ?? model<UserRecord>('User', userSchema);

export interface SessionRecord {
  /** HMAC-SHA256 digest of the opaque cookie token (ADR-005). */
  _id: string;
  user_id: string;
  created_at: Date;
  last_seen_at: Date;
  expires_at: Date;
}

/**
 * Server-side sessions: the `_id` is the token digest so a stolen DB read
 * cannot be replayed as a cookie. Expiry is enforced on read (FR-AUTH-04);
 * the `expires_at` index supports the periodic lookup/cleanup path.
 */
const sessionSchema = new Schema<SessionRecord>(
  {
    _id: { type: String, required: true },
    user_id: { type: String, required: true },
    created_at: { type: Date, required: true },
    last_seen_at: { type: Date, required: true },
    expires_at: { type: Date, required: true },
  },
  { collection: 'sessions' },
);

sessionSchema.index({ user_id: 1 });
sessionSchema.index({ expires_at: 1 });

export const Session = models.Session ?? model<SessionRecord>('Session', sessionSchema);
