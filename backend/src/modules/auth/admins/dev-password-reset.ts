import { Injectable } from '@nestjs/common';
import { isEmail } from 'class-validator';
import { AppConfig } from '../../../common/config/app-config.service.js';
import { PrismaService } from '../../../common/prisma/prisma.service.js';
import { SessionService } from '../../../common/security/session.service.js';
import { randomToken } from '../../../common/security/tokens.js';
import { normaliseEmail } from '../../../common/validation/normalise.js';
import { AuditService } from '../../audit/audit.service.js';
import { adminLoginKey } from '../services/admin-auth.service.js';
import { PasswordService } from '../services/password.service.js';
import { RateLimitService } from '../services/rate-limit.service.js';
import { ADMIN_ENTITY, AdminsService } from './admins.service.js';

// Registered only in the local recovery CLI, never in the HTTP application.
@Injectable()
export class DevPasswordReset {
  constructor(
    private readonly config: AppConfig,
    private readonly admins: AdminsService,
    private readonly passwords: PasswordService,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly sessions: SessionService,
    private readonly limits: RateLimitService,
  ) {}

  async reset(input: string) {
    if (
      this.config.nodeEnv !== 'development' ||
      new URL(this.config.databaseUrl).hostname !== 'postgres' ||
      new URL(this.config.redisUrl).hostname !== 'redis'
    ) {
      throw new Error('Admin recovery requires the local development Compose stack.');
    }
    const email = normaliseEmail(input);
    if (email.length > 254 || !isEmail(email)) throw new Error('Enter a valid admin email.');

    const admin = await this.admins.findByEmailWithPassword(email);
    if (admin?.status !== 'ACTIVE' || !admin.passwordCredential) {
      throw new Error('No active platform admin with a password uses that email.');
    }

    const password = randomToken(18);
    const hash = await this.passwords.hash(password);
    await this.prisma.$transaction(async (db) => {
      await this.admins.setPasswordHash(admin.id, hash, db);
      await this.audit.record(
        {
          actor: { type: 'SYSTEM' },
          action: 'platform_admin.password_reset',
          entity: { type: ADMIN_ENTITY, id: admin.id },
          details: { via: 'command_line' },
        },
        db,
      );
      // Don't commit an undisclosed password if Redis is unavailable.
      await this.sessions.destroyAll('admin', admin.id);
      await this.limits.clearLoginFailures(adminLoginKey(email));
    });
    return { email, password };
  }
}
