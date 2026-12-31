import type { NextFunction, Request, Response } from 'express';

/**
 * Explicit CORS allow-list for the separately deployed storefront
 * (ADR-014 §2/§4). Credentials are allowed because the `sid` session and
 * `csrf` cookies must flow; the echoed origin plus `Vary: Origin` keep
 * shared caches from serving one origin's response to another.
 *
 * Origins come from `WEB_ORIGINS` (validated at boot, shared/config.ts).
 * Unknown origins get no CORS headers at all — the browser enforces the
 * block, and an empty preflight answer leaks nothing about our routes.
 */
const ALLOWED_HEADERS = ['content-type', 'x-csrf-token', 'x-request-id'];
const ALLOWED_METHODS = ['GET', 'HEAD', 'POST', 'PATCH', 'DELETE', 'OPTIONS'];
/** Preflight cache lifetime in seconds — short, so config changes propagate. */
const PREFLIGHT_MAX_AGE = '600';

export function createCors(allowedOrigins: readonly string[]) {
  const allowed = new Set(allowedOrigins);

  return (req: Request, res: Response, next: NextFunction): void => {
    const origin = req.headers.origin;
    // A preflight is an OPTIONS carrying `Access-Control-Request-Method`;
    // plain OPTIONS probes fall through to normal routing.
    const isPreflight =
      req.method === 'OPTIONS' &&
      req.headers['access-control-request-method'] !== undefined;

    if (typeof origin !== 'string' || !allowed.has(origin)) {
      if (isPreflight) {
        res.status(204).end();
        return;
      }
      next();
      return;
    }

    res.vary('Origin');
    res.setHeader('access-control-allow-origin', origin);
    res.setHeader('access-control-allow-credentials', 'true');

    if (isPreflight) {
      res.setHeader('access-control-allow-methods', ALLOWED_METHODS.join(', '));
      res.setHeader('access-control-allow-headers', ALLOWED_HEADERS.join(', '));
      res.setHeader('access-control-max-age', PREFLIGHT_MAX_AGE);
      res.status(204).end();
      return;
    }
    next();
  };
}
