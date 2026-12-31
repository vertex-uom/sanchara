import { ValidationPipe, type INestApplication, type ValidationError } from '@nestjs/common';
import { validationFailed } from './common/errors/api-exception.js';
import { ApiExceptionFilter } from './common/errors/api-exception.filter.js';

function toValidationError(errors: ValidationError[]) {
  return validationFailed(
    Object.fromEntries(errors.map((error) => [error.property, Object.values(error.constraints ?? {})[0] ?? 'Check this value.'])),
  );
}

// Settings shared by the real app and the end-to-end tests.
export function configureApp(app: INestApplication) {
  app.setGlobalPrefix('v1', { exclude: ['/', 'health'] });
  // Unknown fields are dropped, so read-only fields sent by a client are ignored.
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, transform: true, stopAtFirstError: true, exceptionFactory: toValidationError }),
  );
  app.useGlobalFilters(new ApiExceptionFilter());
}
