/**
 * Typed application errors. Every error carries a stable machine-readable
 * `code` that maps 1:1 to the table in docs/api.md §2 (RFC 9457).
 * Stack traces and SQL never reach the client (NFR-SEC-05).
 */
export interface FieldError {
  field: string;
  code: string;
  message: string;
}

export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: FieldError[] | undefined;

  constructor(status: number, code: string, message: string, details?: FieldError[]) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const isAppError = (error: unknown): error is AppError =>
  error instanceof AppError;

export function validation(
  details: FieldError[],
  message = 'Validation failed.',
): AppError {
  return new AppError(422, 'VALIDATION_FAILED', message, details);
}

export const httpErrors = {
  authRequired: (message = 'Authentication required.') =>
    new AppError(401, 'AUTH_REQUIRED', message),
  invalidCredentials: () =>
    new AppError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.'),
  sessionExpired: () => new AppError(401, 'SESSION_EXPIRED', 'Session has expired.'),
  csrfInvalid: () => new AppError(403, 'CSRF_INVALID', 'Missing or invalid CSRF token.'),
  forbidden: (message = 'You are not allowed to perform this action.') =>
    new AppError(403, 'FORBIDDEN', message),
  sellerNotApproved: () =>
    new AppError(403, 'SELLER_NOT_APPROVED', 'Seller account is not approved yet.'),
  suspended: () => new AppError(403, 'SUSPENDED', 'This account is suspended.'),
  notFound: (resource = 'Resource') =>
    new AppError(404, 'NOT_FOUND', `${resource} not found.`),
  emailTaken: () => new AppError(409, 'EMAIL_TAKEN', 'Email is already registered.'),
  stateConflict: (message: string) => new AppError(409, 'STATE_CONFLICT', message),
  validation,
  payloadTooLarge: () =>
    new AppError(413, 'PAYLOAD_TOO_LARGE', 'Request payload is too large.'),
  unsupportedMediaType: () =>
    new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Unsupported media type.'),
  rateLimited: (retryAfter: string) =>
    new AppError(429, 'RATE_LIMITED', `Too many requests. Retry after ${retryAfter}.`),
  illegalTransition: (from: string, to: string) =>
    new AppError(
      422,
      'ILLEGAL_STATE_TRANSITION',
      `Cannot change state from '${from}' to '${to}'.`,
    ),
  reasonTooShort: () =>
    new AppError(422, 'REASON_TOO_SHORT', 'Reason must be at least 10 characters.'),
  missingRequiredAttribute: (fields: string[]) =>
    new AppError(
      422,
      'MISSING_REQUIRED_ATTRIBUTE',
      `Missing required attributes: ${fields.join(', ')}.`,
      fields.map((field) => ({
        field,
        code: 'MISSING_REQUIRED_ATTRIBUTE',
        message: 'This attribute is required for the category.',
      })),
    ),
  attributeTypeMismatch: (details: FieldError[]) =>
    new AppError(
      422,
      'ATTRIBUTE_TYPE_MISMATCH',
      'One or more attribute values do not match their definition.',
      details,
    ),
  unknownFilter: (name: string) =>
    new AppError(400, 'UNKNOWN_FILTER', `Unknown filter '${name}'.`),
  invalidSort: () => new AppError(400, 'INVALID_SORT', 'Invalid sort option.'),
  productHasOrders: () =>
    new AppError(
      409,
      'PRODUCT_HAS_ORDERS',
      'Product is referenced by orders and cannot be deleted; archive it instead.',
    ),
  internal: () => new AppError(500, 'INTERNAL_ERROR', 'An unexpected error occurred.'),
};
