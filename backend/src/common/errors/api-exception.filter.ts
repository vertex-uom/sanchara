import { Catch, HttpException, HttpStatus, Logger, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import type { Response } from 'express';
import { ApiException, type ErrorBody } from './api-exception.js';

// Turns every error into { status, code, message, fieldErrors }. Unexpected
// errors are logged here and hidden from the caller.
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(error: unknown, host: ArgumentsHost) {
    const body = this.toBody(error);
    host.switchToHttp().getResponse<Response>().status(body.status).json(body);
  }

  private toBody(error: unknown): ErrorBody {
    if (error instanceof ApiException) {
      return { status: error.getStatus(), code: error.code, message: error.message, fieldErrors: error.fieldErrors };
    }
    if (error instanceof HttpException) {
      const status = error.getStatus();
      const code = status === 404 ? 'not_found' : status < 500 ? 'bad_request' : 'server_error';
      return { status, code, message: error.message, fieldErrors: {} };
    }
    this.logger.error('Unexpected error', error instanceof Error ? error.stack : String(error));
    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      code: 'server_error',
      message: 'Something went wrong. Try again.',
      fieldErrors: {},
    };
  }
}
