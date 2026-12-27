import { Router } from 'express';

import { createRateLimiter, ipKeyGenerator } from '../../http/rate-limit';
import { requireAuth } from './auth.guards';
import { createAuthController } from './auth.controller';
import type { AuthDeps } from './auth.service';

export function authRoutes(deps: AuthDeps): Router {
  const router = Router();
  const controller = createAuthController(deps);

  /**
   * Credential throttling (NFR-SEC-08): keyed by IP *and* account so one
   * attacker cannot lock out other accounts behind the same IP. The body is
   * parsed before the router runs, so `req.body` is available here.
   */
  const credentialLimiter = (prefix: string) =>
    createRateLimiter({
      limit: deps.config.loginRateLimit.max,
      windowMs: deps.config.loginRateLimit.windowMs,
      keyGenerator: (req) => {
        const body = (req.body ?? {}) as { email?: unknown };
        const email = typeof body.email === 'string' ? body.email.toLowerCase() : '';
        return `${prefix}:${ipKeyGenerator(req.ip ?? '')}:${email}`;
      },
    });

  router.get('/auth/csrf', controller.csrf);
  router.post('/auth/register', credentialLimiter('register'), controller.register);
  router.post('/auth/login', credentialLimiter('login'), controller.login);
  router.post('/auth/logout', requireAuth, controller.logout);
  router.get('/auth/me', requireAuth, controller.me);
  router.get('/users/me', requireAuth, controller.me);
  router.patch('/users/me', requireAuth, controller.updateMe);

  return router;
}
