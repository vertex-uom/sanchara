import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/errors/app-exception.js';
import {
  DAY_MS,
  startOfSriLankaDay,
} from '../../common/time/sri-lanka-time.js';
import { AuditService } from '../audit/audit.service.js';
import { PropertiesService } from '../properties/properties.service.js';
import {
  ROLE_NAMES,
  StaffService,
  type SignedInStaff,
} from '../staff/staff.service.js';
import {
  toActivityView,
  toRecordView,
  propertyOf,
  type ActivityView,
  type AuditRecordView,
  type Person,
} from './audit-presenter.js';
import {
  AUDIT_CATEGORIES,
  AUDIT_MAX_RANGE_DAYS,
  AUDIT_PAGE_SIZE,
  type ActivityQueryDto,
  type AuditCategory,
  type AuditQueryDto,
} from './dto/audit-query.dto.js';

// What GET /audit returns; matches the frontend's AuditPage (features/audit/types.ts).
export type AuditPageView = {
  entries: AuditRecordView[];
  total: number;
  page: number;
  pageSize: number;
  // Per category for the current filters, the category itself not applied, so chips match the rows.
  counts: Record<'all' | AuditCategory, number>;
  // People in this property's trail for the range, for the Staff filter.
  actors: { id: string; name: string }[];
};

// Overview's recent activity: how many by default, and how many entries to read
// per one shown (some belong to other properties).
const DEFAULT_ACTIVITY_LIMIT = 3;
const ACTIVITY_READ_FACTOR = 10;
const invalid = (fieldErrors: Record<string, string[]>) =>
  new AppException(
    HttpStatus.BAD_REQUEST,
    'VALIDATION_FAILED',
    'Some fields are invalid.',
    fieldErrors,
  );
const notFound = () =>
  new AppException(
    HttpStatus.NOT_FOUND,
    'NOT_FOUND',
    'That audit record no longer exists.',
  );

// The Audit Trail (Owner only) and Overview's recent activity (Owner and Manager).
// Shows one property's entries plus company-wide ones (staff accounts).
@Injectable()
export class AuditTrailService {
  constructor(
    private readonly audit: AuditService,
    private readonly properties: PropertiesService,
    private readonly staff: StaffService,
  ) {}

  async page(
    actor: SignedInStaff,
    propertyId: string,
    query: AuditQueryDto,
  ): Promise<AuditPageView> {
    await this.properties.requireForCompany(propertyId, actor.company.id);
    const since = startOfSriLankaDay(query.from);
    const until = new Date(startOfSriLankaDay(query.to).getTime() + DAY_MS);
    if (Number.isNaN(since.getTime()))
      throw invalid({ from: ['Enter the start date.'] });
    if (Number.isNaN(until.getTime()))
      throw invalid({ to: ['Enter the end date.'] });
    if (until <= since)
      throw invalid({
        to: ['The end date must be on or after the start date.'],
      });
    if ((until.getTime() - since.getTime()) / DAY_MS > AUDIT_MAX_RANGE_DAYS)
      throw invalid({ to: ['Choose a range of a year or less.'] });

    const people = await this.people(actor.company.id);
    const inRange = (
      await this.audit.listStaffEntriesForCompany(
        actor.company.id,
        since,
        until,
      )
    )
      .filter((entry) => this.inScope(propertyOf(entry), propertyId))
      .map((entry) => toRecordView(entry, people))
      .filter((record): record is AuditRecordView => record !== null);

    const search = query.q?.toLowerCase();
    const others = inRange.filter(
      (record) =>
        (!query.staffId || record.actor.id === query.staffId) &&
        (!query.role || record.actor.role === query.role) &&
        (!query.action || record.action === query.action) &&
        (!search ||
          [record.record, record.unit ?? '', record.actor.name].some((text) =>
            text.toLowerCase().includes(search),
          )),
    );
    const matching = others.filter(
      (record) => !query.category || record.category === query.category,
    );

    const counts = Object.fromEntries(
      ['all', ...AUDIT_CATEGORIES].map((key) => [key, 0]),
    ) as AuditPageView['counts'];
    for (const record of others) {
      counts.all += 1;
      counts[record.category] += 1;
    }
    // A page past the end shows the last page.
    const page = Math.min(
      query.page ?? 1,
      Math.max(1, Math.ceil(matching.length / AUDIT_PAGE_SIZE)),
    );
    const actors = [
      ...new Map(
        inRange.map((record) => [record.actor.id, record.actor.name]),
      ).entries(),
    ]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return {
      entries: matching.slice(
        (page - 1) * AUDIT_PAGE_SIZE,
        page * AUDIT_PAGE_SIZE,
      ),
      total: matching.length,
      page,
      pageSize: AUDIT_PAGE_SIZE,
      counts,
      actors,
    };
  }

  async entry(
    actor: SignedInStaff,
    propertyId: string,
    entryId: string,
  ): Promise<AuditRecordView> {
    await this.properties.requireForCompany(propertyId, actor.company.id);
    const entry = await this.audit.findForCompany(actor.company.id, entryId);
    if (
      !entry ||
      entry.actorType !== 'STAFF' ||
      !this.inScope(propertyOf(entry), propertyId)
    )
      throw notFound();
    const record = toRecordView(entry, await this.people(actor.company.id));
    if (!record) throw notFound();
    return record;
  }

  async activity(
    actor: SignedInStaff,
    propertyId: string,
    query: ActivityQueryDto,
  ): Promise<ActivityView[]> {
    await this.properties.requireForCompany(propertyId, actor.company.id);
    const limit = query.limit ?? DEFAULT_ACTIVITY_LIMIT;
    const people = await this.people(actor.company.id);
    return (
      await this.audit.listRecentStaffEntriesForCompany(
        actor.company.id,
        limit * ACTIVITY_READ_FACTOR,
      )
    )
      .filter((entry) => this.inScope(propertyOf(entry), propertyId))
      .map((entry) => toActivityView(entry, people))
      .filter((item): item is ActivityView => item !== null)
      .slice(0, limit);
  }

  private inScope(entryProperty: string | null, propertyId: string) {
    return entryProperty === null || entryProperty === propertyId;
  }

  // Everyone in the company, deactivated accounts included, for names and current roles.
  private async people(companyId: string): Promise<Map<string, Person>> {
    const members = await this.staff.listForCompany(companyId, {});
    return new Map(
      members.map((member) => [
        member.id,
        { name: member.fullName, role: ROLE_NAMES[member.role] },
      ]),
    );
  }
}
