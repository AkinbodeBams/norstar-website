/** Domain errors mapped to the API error envelope by the middleware. */
export class NotFoundError extends Error {}
export class ConflictError extends Error {
  constructor(message: string, readonly details: string[] = []) { super(message); }
}
export class BusinessRuleError extends Error {
  constructor(message: string, readonly details: string[] = []) { super(message); }
}
export class ValidationError extends Error {
  /** `message` is the prettified Zod issue list. */
  constructor(message: string, readonly issues: string[] = [message]) { super(message); }
}
export class AuthError extends Error {
  constructor(message = "authentication required") { super(message); }
}
export class CsrfError extends Error {
  constructor(message = "missing or invalid CSRF token") { super(message); }
}
