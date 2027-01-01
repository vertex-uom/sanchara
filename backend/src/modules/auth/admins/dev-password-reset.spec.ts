import { vi } from 'vitest';
import type { AppConfig } from '../../../common/config/app-config.service.js';
import type { PrismaService } from '../../../common/prisma/prisma.service.js';
import type { SessionService } from '../../../common/security/session.service.js';
import { sha256 } from '../../../common/security/tokens.js';
import { AuditService } from '../../audit/audit.service.js';
import { PasswordService } from '../services/password.service.js';
import type { RateLimitService } from '../services/rate-limit.service.js';
import { AdminsRepository } from './admins.repository.js';
import { AdminsService } from './admins.service.js';
import { DevPasswordReset } from './dev-password-reset.js';

const email = 'admin@example.com';

function setup() {
  const config = {
    nodeEnv: 'development',
    databaseUrl: 'postgresql://postgres/dev',
    redisUrl: 'redis://redis',
  };
  const findUnique = vi
    .fn()
    .mockResolvedValue({
      id: 'a1',
      status: 'ACTIVE',
      passwordCredential: { hash: 'old' },
    });
  const update = vi.fn();
  const create = vi.fn();
  const tx = { adminPasswordCredential: { update }, auditEntry: { create } };
  const prisma = {
    platformAdmin: { findUnique },
    $transaction: (run: (db: typeof tx) => Promise<void>) => run(tx),
  } as unknown as PrismaService;
  const destroyAll = vi.fn();
  const clearLoginFailures = vi.fn();
  const passwords = new PasswordService();
  const service = new DevPasswordReset(
    config as AppConfig,
    new AdminsService(new AdminsRepository(prisma)),
    passwords,
    prisma,
    new AuditService(prisma),
    { destroyAll } as unknown as SessionService,
    { clearLoginFailures } as unknown as RateLimitService,
  );
  return {
    service,
    config,
    findUnique,
    update,
    create,
    destroyAll,
    clearLoginFailures,
    passwords,
  };
}

describe('DevPasswordReset', () => {
  it('updates only the existing credential, audits without secrets and revokes only this admin’s sessions and lock', async () => {
    const {
      service,
      findUnique,
      update,
      create,
      destroyAll,
      clearLoginFailures,
      passwords,
    } = setup();
    const result = await service.reset('  Admin@EXAMPLE.com ');
    expect(result.email).toBe(email);
    expect(findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { email } }),
    );
    expect(update).toHaveBeenCalledWith({
      where: { adminId: 'a1' },
      data: { hash: expect.any(String), changedAt: expect.any(Date) },
    });
    const { hash } = update.mock.calls[0][0].data as { hash: string };
    expect(await passwords.verify(hash, result.password)).toBe(true);
    expect(create).toHaveBeenCalledWith({
      data: {
        actorType: 'SYSTEM',
        actorId: null,
        companyId: null,
        action: 'platform_admin.password_reset',
        entityType: 'platform_admin',
        entityId: 'a1',
        details: { via: 'command_line' },
      },
    });
    expect(destroyAll).toHaveBeenCalledWith('admin', 'a1');
    expect(clearLoginFailures).toHaveBeenCalledWith(`admin:${sha256(email)}`);
  });

  it.each([
    { nodeEnv: 'production' },
    { databaseUrl: 'postgresql://remote/dev' },
    { redisUrl: 'redis://remote' },
  ])(
    'refuses a non-local configuration before looking up an admin: %o',
    async (override) => {
      const { service, config, findUnique } = setup();
      Object.assign(config, override);
      await expect(service.reset(email)).rejects.toThrow('local development');
      expect(findUnique).not.toHaveBeenCalled();
    },
  );

  it.each([
    null,
    { status: 'DISABLED', passwordCredential: {} },
    { status: 'ACTIVE', passwordCredential: null },
  ])(
    'does not create, reactivate or add login methods to an account: %o',
    async (admin) => {
      const { service, findUnique, update, destroyAll } = setup();
      findUnique.mockResolvedValue(admin);
      await expect(service.reset(email)).rejects.toThrow(
        'No active platform admin',
      );
      expect(update).not.toHaveBeenCalled();
      expect(destroyAll).not.toHaveBeenCalled();
    },
  );
});
