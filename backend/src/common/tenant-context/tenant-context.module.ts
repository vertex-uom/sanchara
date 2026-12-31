import { Global, Module } from '@nestjs/common';
import { CompanyContext } from './company-context.js';

@Global()
@Module({
  providers: [CompanyContext],
  exports: [CompanyContext],
})
export class TenantContextModule {}
