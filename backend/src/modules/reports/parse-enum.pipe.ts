import { HttpStatus, Injectable, type PipeTransform } from '@nestjs/common';
import { AppException } from '../../common/errors/app-exception.js';

// A path parameter that must be one of a few names; anything else is a 404,
// like an unknown path.
@Injectable()
export class ParseEnumPipe<T extends string> implements PipeTransform<
  string,
  T
> {
  constructor(private readonly values: readonly T[]) {}

  transform(value: string): T {
    if (!(this.values as readonly string[]).includes(value))
      throw new AppException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Not found.');
    return value as T;
  }
}
