import { randomUUID } from 'node:crypto';

import cookieParser from 'cookie-parser';
import express, { type Express, type Router } from 'express';
import helmet from 'helmet';

import {
  CSRF_COOKIE,
  CSRF_HEADER,
  SESSION_COOKIE,
  isMutatingMethod,
  verifyCsrf,
} from './csrf';
import { createCors } from './cors';
import { errorHandler, notFoundHandler, sendProblem } from './problem';
import { createRateLimiter } from './rate-limit';
import { adminRoutes } from '../modules/admin/admin.routes';
import { authRoutes, resolveSession } from '../modules/auth';
import { categoryRoutes, productRoutes } from '../modules/catalog';
import { sellerRoutes } from '../modules/sellers/seller.routes';
import type { Config } from '../shared/config';
import { isDbReady } from '../shared/db';
import { httpErrors } from '../shared/errors';
import type { Logger } from '../shared/logger';

export interface BuildAppOptions {
  config: Config;
  logger: Logger;
}

/** 100 KB request cap (NFR-SEC-04). */
const BODY_LIMIT = '100kb';

export function buildApp(options: BuildAppOptions): Express {
  const { config, logger } = options;

  const app = express();
  app.disable('x-powered-by');
  // One hop for X-Forwarded-For behind the TLS terminator (express-rate-limit
  // requires a bounded value, never `true`).
  app.set('trust proxy', 1);

  app.use(helmet());

  // Request identity + per-request logger (correlates every problem response).
  app.use((req, res, next) => {
    const header = req.headers['x-request-id'];
    req.id =
      typeof header === 'string' && /^[\w.-]{1,128}$/.test(header)
        ? header
        : randomUUID();
    res.setHeader('x-request-id', req.id);
    req.log = logger;
    req.actor = null;
    req.sessionInvalid = false;
    next();
  });

  // Cross-origin allow-list for the separately deployed storefront (ADR-014).
  // Mounted before body parsing and the rate limiter so preflights are
  // answered immediately and never consume the request budget.
  app.use(createCors(config.webOrigins));

  app.use(express.json({ limit: BODY_LIMIT }));
  app.use(cookieParser());

  // Non-JSON bodies are rejected before any handler sees them (api.md §1.1);
  // multipart/* is reserved for media upload (ADR-007, deferred — OQ-28).
  app.use((req, res, next) => {
    if (!isMutatingMethod(req.method)) {
      next();
      return;
    }
    const contentType = req.headers['content-type'];
    const hasBody = (req.headers['content-length'] ?? '') !== '0';
    if (
      hasBody &&
      contentType !== undefined &&
      !contentType.startsWith('application/json') &&
      !contentType.startsWith('multipart/')
    ) {
      sendProblem(res, 415, 'UNSUPPORTED_MEDIA_TYPE', 'Unsupported media type.', req.id);
      return;
    }
    next();
  });

  // CSRF double-submit on every mutation (ADR-005, NFR-SEC-02), then session
  // resolution — both fail closed.
  app.use((req, res, next) => {
    if (isMutatingMethod(req.method)) {
      const ok = verifyCsrf(req.cookies[CSRF_COOKIE], req.headers[CSRF_HEADER]);
      if (!ok) {
        next(httpErrors.csrfInvalid());
        return;
      }
    }
    next();
  });

  app.use(async (req, res, next) => {
    try {
      const token = req.cookies[SESSION_COOKIE];
      if (token) {
        const resolved = await resolveSession(token, config);
        if (resolved) {
          req.actor = resolved.actor;
        } else {
          // Presented-but-dead cookie: clear it so clients stop replaying it.
          req.sessionInvalid = true;
          res.clearCookie(SESSION_COOKIE, { path: '/' });
        }
      }
      next();
    } catch (error) {
      next(error);
    }
  });

  // Global throttle (NFR-SEC-08) keyed by user when authenticated, else IP.
  app.use(
    createRateLimiter({
      limit: config.rateLimit.max,
      windowMs: config.rateLimit.windowMs,
    }),
  );

  // NFR-OPS-02 — liveness and readiness.
  app.get('/healthz', (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.get('/readyz', (_req, res) => {
    if (!isDbReady()) {
      res.status(503).json({ status: 'not_ready' });
      return;
    }
    res.json({ status: 'ready' });
  });

  const v1: Router = express.Router();
  const deps = { config };
  v1.use(authRoutes(deps));
  v1.use(sellerRoutes());
  v1.use(adminRoutes());
  v1.use(categoryRoutes());
  v1.use(productRoutes());
  app.use('/api/v1', v1);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
