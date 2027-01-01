import { parseArgs } from 'node:util';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppConfigModule } from './common/config/config.module.js';
import { PrismaModule } from './common/prisma/prisma.module.js';
import { RedisModule } from './common/redis/redis.module.js';
import { SecurityModule } from './common/security/security.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { AdminsRepository } from './modules/auth/admins/admins.repository.js';
import { AdminsService } from './modules/auth/admins/admins.service.js';
import { DevPasswordReset } from './modules/auth/admins/dev-password-reset.js';
import { PasswordService } from './modules/auth/services/password.service.js';
import { RateLimitService } from './modules/auth/services/rate-limit.service.js';

// Avoid starting the application's billing and announcement timers for a reset.
@Module({
  imports: [AppConfigModule, PrismaModule, RedisModule, SecurityModule, AuditModule],
  providers: [AdminsRepository, AdminsService, PasswordService, RateLimitService, DevPasswordReset],
})
class ResetAdminPasswordModule {}

async function main() {
  const { values } = parseArgs({ options: { email: { type: 'string' } } });
  if (!values.email) throw new Error('Usage: make reset-admin-password email=<email>');
  if (!process.stdout.isTTY) throw new Error('Run this command in a terminal to receive the new password.');

  const app = await NestFactory.createApplicationContext(ResetAdminPasswordModule, { logger: ['warn', 'error'] });
  try {
    const { email, password } = await app.get(DevPasswordReset).reset(values.email);
    console.log(`Reset the password for ${email} and signed out its admin sessions.`);
    console.log(`Password (shown once, store it safely): ${password}`);
  } finally {
    await app.close();
  }
}

await main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Admin password reset failed.');
  process.exitCode = 1;
});
