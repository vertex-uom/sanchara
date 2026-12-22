import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import type { Db } from '../../common/prisma/db.js';
import type { AuditActorType, Prisma } from '../../generated/prisma/client.js';

export type AuditActor = { type: Exclude<AuditActorType, 'SYSTEM'>; id: string } | { type: 'SYSTEM' };

export type AuditRecord = {
  actor: AuditActor;
  // Dotted verb, e.g. "company.created".
  action: string;
  entity: { type: string; id: string };
  companyId?: string | null;
  // Non-secret details only: never passwords, tokens or links.
  details?: Prisma.InputJsonObject;
};

// The one audit log. Any module may record; pass the open transaction so the
// entry commits with the change it describes.
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(entry: AuditRecord, db: Db = this.prisma): Promise<void> {
    await db.auditEntry.create({
      data: {
        actorType: entry.actor.type,
        actorId: entry.actor.type === 'SYSTEM' ? null : entry.actor.id,
        companyId: entry.companyId ?? null,
        action: entry.action,
        entityType: entry.entity.type,
        entityId: entry.entity.id,
        details: entry.details,
      },
    });
  }

  // One entity's history, newest first.
  listForEntity(entityType: string, entityId: string) {
    return this.prisma.auditEntry.findMany({
      where: { entityType, entityId },
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
    });
  }

  // A company's entries made by staff in [since, until), newest first. Read by
  // the Audit Trail. Entries are kept for a year, so the window is at most that;
  // the cap keeps one request bounded.
  listStaffEntriesForCompany(companyId: string, since: Date, until: Date, take = 5000) {
    return this.prisma.auditEntry.findMany({
      where: { companyId, actorType: 'STAFF', occurredAt: { gte: since, lt: until } },
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      take,
    });
  }

  // A company's latest entries made by staff, newest first (Overview's recent activity).
  listRecentStaffEntriesForCompany(companyId: string, take: number) {
    return this.prisma.auditEntry.findMany({
      where: { companyId, actorType: 'STAFF' },
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      take,
    });
  }

  // Null when it doesn't exist or belongs to another company.
  findForCompany(companyId: string, id: string) {
    return this.prisma.auditEntry.findFirst({ where: { id, companyId } });
  }

  // Newest first, only the given actions.
  listByActions(actions: string[], take: number) {
    return this.prisma.auditEntry.findMany({
      where: { action: { in: actions } },
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      take,
    });
  }
}
