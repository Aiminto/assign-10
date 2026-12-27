import type { NextFunction, Request, Response } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';

import { sendProblem } from './problem';

/**
 * Rate-limit rejection as RFC 9457 with `Retry-After` (docs/api.md §1.5).
 * `Retry-After` reflects the remaining window when the store reports it.
 */
export function rateLimitHandler(windowMs: number) {
  return (req: Request, res: Response, _next: NextFunction): void => {
    const rl = (req as Request & { rateLimit?: { resetTime?: number } }).rateLimit;
    const retryAfterSec = rl?.resetTime
      ? Math.max(1, Math.ceil((rl.resetTime - Date.now()) / 1000))
      : Math.max(1, Math.ceil(windowMs / 1000));
    res.setHeader('Retry-After', String(retryAfterSec));
    sendProblem(
      res,
      429,
      'RATE_LIMITED',
      `Too many requests. Retry after ${retryAfterSec}s.`,
      req.id,
    );
  };
}

export interface LimiterSpec {
  limit: number;
  windowMs: number;
  /** Defaults to the authenticated user id, else the client IP. */
  keyGenerator?: (req: Request) => string;
}

/** Global or per-route limiter with the documented problem response. */
export function createRateLimiter(spec: LimiterSpec) {
  return rateLimit({
    limit: spec.limit,
    windowMs: spec.windowMs,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator:
      spec.keyGenerator ?? ((req) => req.actor?.userId ?? ipKeyGenerator(req.ip ?? '')),
    handler: rateLimitHandler(spec.windowMs),
  });
}

export { ipKeyGenerator };
