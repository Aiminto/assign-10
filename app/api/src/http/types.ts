import type { Logger } from 'pino';

import type { Actor } from '../modules/auth/auth.types';

/**
 * Request-scoped context attached by middleware (docs/architecture.md §4).
 * `actor` is resolved from the session cookie on every request; modules
 * receive it explicitly — they never infer identity from globals.
 */
// Express's type augmentation is only expressible as a namespace.
/* eslint-disable @typescript-eslint/no-namespace */
declare global {
  namespace Express {
    interface Request {
      /** Correlates logs and error responses (docs/api.md §2). */
      id: string;
      /** Structured logger bound to this request. */
      log: Logger;
      /** Authenticated identity, or null for guests. */
      actor: Actor | null;
      /** True when a `sid` cookie was presented but did not resolve to a session. */
      sessionInvalid: boolean;
    }
  }
}

export {};
