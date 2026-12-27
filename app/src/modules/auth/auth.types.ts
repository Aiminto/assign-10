import type { SellerStatus } from '../../shared/db';

export type Role = 'customer' | 'admin';
export type UserStatus = 'active' | 'suspended';
export type { SellerStatus };

/**
 * Authenticated request identity, resolved from the session cookie on every
 * request (docs/architecture.md §4). Modules receive it explicitly — they
 * never infer identity from globals.
 */
export interface Actor {
  userId: string;
  email: string;
  name: string;
  role: Role;
  userStatus: UserStatus;
  sellerStatus: SellerStatus | null;
  /**
   * Id of this user's `SellerProfile` (null when none). Products reference
   * the profile id, so ownership checks compare against this field.
   */
  sellerProfileId: string | null;
  /** Stored token digest, not the raw cookie value (ADR-005). */
  sessionId: string;
}

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  status: UserStatus;
  created_at: string;
  updated_at: string;
}

export interface SessionCredentials {
  token: string;
  expiresAt: Date;
}
