import type { NextFunction, Request, Response } from 'express';

import { isAppError, type FieldError } from '../shared/errors';

/** RFC 9457 problem details — docs/api.md §2. */
export interface Problem {
  type: string;
  title: string;
  status: number;
  code: string;
  detail: string;
  request_id: string;
  errors?: FieldError[];
}

const TITLES: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  413: 'Payload Too Large',
  415: 'Unsupported Media Type',
  422: 'Unprocessable Content',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  503: 'Service Unavailable',
};

const slugify = (code: string): string =>
  code
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/_/g, '-')
    .toLowerCase();

export function buildProblem(
  status: number,
  code: string,
  detail: string,
  requestId: string,
  errors?: FieldError[],
): Problem {
  const problem: Problem = {
    type: `https://api.example/errors/${slugify(code)}`,
    title: TITLES[status] ?? 'Error',
    status,
    code,
    detail,
    request_id: requestId,
  };
  if (errors && errors.length > 0) problem.errors = errors;
  return problem;
}

export function sendProblem(
  res: Response,
  status: number,
  code: string,
  detail: string,
  requestId: string,
  errors?: FieldError[],
): void {
  res
    .status(status)
    .type('application/problem+json')
    .json(buildProblem(status, code, detail, requestId, errors));
}

/** 404 for unmatched routes — docs/api.md §2. */
export function notFoundHandler(req: Request, res: Response): void {
  sendProblem(res, 404, 'NOT_FOUND', 'Route not found.', req.id);
}

interface BodyParseError {
  type?: string;
  status?: number;
  statusCode?: number;
  expose?: boolean;
  message?: string;
}

/**
 * Central error mapping (docs/api.md §2): typed AppErrors and framework
 * errors become `application/problem+json`; unexpected failures are logged
 * and returned as a bare 500 (NFR-SEC-05 — no stack traces or query text).
 */
export function errorHandler(
  err: BodyParseError,
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (res.headersSent) {
    next(err);
    return;
  }
  if (isAppError(err)) {
    sendProblem(res, err.status, err.code, err.message, req.id, err.details);
    return;
  }

  // express.json() body-parser failures (NFR-SEC-04 payload cap).
  const status = err.status ?? err.statusCode;
  if (err.type === 'entity.too.large' || status === 413) {
    sendProblem(res, 413, 'PAYLOAD_TOO_LARGE', 'Request payload is too large.', req.id);
    return;
  }
  if (err.type === 'entity.unsupported.media-type' || status === 415) {
    sendProblem(res, 415, 'UNSUPPORTED_MEDIA_TYPE', 'Unsupported media type.', req.id);
    return;
  }
  if (err.type === 'entity.parse.failed') {
    sendProblem(res, 400, 'INVALID_JSON', 'Request body is not valid JSON.', req.id);
    return;
  }
  if (typeof status === 'number' && status >= 400 && status < 500 && err.expose) {
    sendProblem(
      res,
      status,
      'INVALID_REQUEST',
      err.message ?? 'Invalid request.',
      req.id,
    );
    return;
  }

  // Unexpected failure: log server-side, never leak internals (NFR-SEC-05).
  req.log.error({ err, request_id: req.id }, 'unhandled error');
  sendProblem(res, 500, 'INTERNAL_ERROR', 'An unexpected error occurred.', req.id);
}
