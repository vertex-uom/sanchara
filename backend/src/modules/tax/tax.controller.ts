import { Controller, Get } from '@nestjs/common';
import { StaffRoles } from '../staff/guards/staff-roles.guard.js';
import { TAX_LINES } from './tax-lines.js';

// Platform tax configuration, read-only for properties (the Rates page's Taxes tab).
@Controller('tax-lines')
@StaffRoles('owner', 'manager')
export class TaxController {
  @Get()
  list() {
    return { taxLines: TAX_LINES };
  }
}
