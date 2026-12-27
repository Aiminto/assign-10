import type { NextFunction, Request, Response } from 'express';

import { recordAudit } from '../../shared/audit';
import { httpErrors } from '../../shared/errors';
import type { Actor, Role } from './auth.types';

/**
 * Central authorization guards (docs/api.md §4). Every route declares its
 * guard explicitly; ownership is checked inside the module with `req.actor`.
 * Fail closed: anything not granted is denied (NFR-SEC-03).
 */
function assertAuthenticated(req: Request): asserts req is Request & { actor: Actor } {
  if (!req.actor) {
    // A presented-but-dead cookie is an expired/revoked session (FR-AUTH-04).
    throw req.sessionInvalid ? httpErrors.sessionExpired() : httpErrors.authRequired();
  }
  if (req.actor.userStatus === 'suspended') throw httpErrors.suspended();
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  try {
    assertAuthenticated(req);
    next();
  } catch (error) {
    next(error);
  }
}

/** Narrows `req.actor` after `requireAuth` without non-null assertions. */
export function actorOf(req: Request): Actor {
  assertAuthenticated(req);
  return req.actor;
}

/**
 * FR-AUTH-05: every role denial is audited (`authz.denied`) so escalation
 * attempts are visible to admins in `/admin/audit-logs`.
 */
async function auditDenial(req: Request, required: string): Promise<void> {
  await recordAudit({
    actorUserId: req.actor?.userId ?? null,
    action: 'authz.denied',
    targetType: 'route',
    targetId: `${req.method} ${req.originalUrl.split('?')[0]}`,
    requestId: req.id,
    payload: { required },
  });
}

export function requireRole(role: Role) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      assertAuthenticated(req);
      if (req.actor.role !== role) {
        await auditDenial(req, role);
        throw httpErrors.forbidden();
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}

/** FR-SELL-03: listing requires an approved seller profile (admins bypass). */
export function requireApprovedSeller() {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      assertAuthenticated(req);
      if (req.actor.role === 'admin') {
        next();
        return;
      }
      if (req.actor.sellerStatus !== 'approved') {
        await auditDenial(req, 'approved_seller');
        throw httpErrors.sellerNotApproved();
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}
