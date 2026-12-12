/** Domain errors. `code` maps to a translated message where possible. */
export class AppError extends Error {
  constructor(public code: string, public status = 400, public details?: unknown) {
    super(code);
  }
}
export class ForbiddenError extends AppError {
  constructor(code = "forbidden") {
    super(code, 403);
  }
}
export class NotFoundError extends AppError {
  constructor(code = "not_found") {
    super(code, 404);
  }
}
export class ValidationError extends AppError {
  constructor(public fieldErrors: Record<string, string[]>, code = "validation") {
    super(code, 422, fieldErrors);
  }
}
