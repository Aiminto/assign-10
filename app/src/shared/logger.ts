import pino, { type Logger } from 'pino';

/**
 * Structured logging (NFR-OPS-02). Level comes from validated config; tests
 * run at `error` so only unexpected failures produce output.
 */
export function createLogger(level: string): Logger {
  return pino({ level });
}

export type { Logger };
