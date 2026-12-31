import { HttpException, HttpStatus } from '@nestjs/common';

export type FieldErrors = Record<string, string>;

// The one error shape the API returns (see docs/backend-architecture.md).
export type ErrorBody = { status: number; code: string; message: string; fieldErrors: FieldErrors };

// Throw this for expected failures. `message` is shown to the user as it is.
export class ApiException extends HttpException {
  constructor(
    status: HttpStatus,
    readonly code: string,
    message: string,
    readonly fieldErrors: FieldErrors = {},
  ) {
    super(message, status);
  }
}

export function notFound(code: string, message: string) {
  return new ApiException(HttpStatus.NOT_FOUND, code, message);
}

export function validationFailed(fieldErrors: FieldErrors) {
  return new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, 'validation_failed', 'Check the details and try again.', fieldErrors);
}
