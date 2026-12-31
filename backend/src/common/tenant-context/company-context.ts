import { Injectable } from '@nestjs/common';

// The seeded owner of both properties (see src/seed.ts).
const DEFAULT_COMPANY_ID = '10000000-0000-4000-8000-000000000001';

// The ONE place that says which company a request is for. There is no login yet,
// so it is a fixed setting; when login exists, read it from the session here.
// Never take it from anything the browser sends.
@Injectable()
export class CompanyContext {
  get companyId(): string {
    return process.env['CURRENT_COMPANY_ID'] ?? DEFAULT_COMPANY_ID;
  }
}
