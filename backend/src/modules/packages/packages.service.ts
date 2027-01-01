import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/errors/app-exception.js';
import { MINOR_UNITS } from '../../common/money.js';
import type { Db } from '../../common/prisma/db.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import type {
  PackageItemKind,
  PackagePayment,
  PackageStatus,
  PackageTheme,
} from '../../generated/prisma/client.js';
import {
  auditDetails,
  auditMoney,
  auditText,
  type AuditChange,
} from '../audit/audit-details.js';
import { AuditService } from '../audit/audit.service.js';
import { PropertiesService } from '../properties/properties.service.js';
import type { SignedInStaff } from '../staff/staff.service.js';
import {
  PACKAGE_LIMITS,
  type CreatePackageDto,
  type ItemKindName,
  type ListPackagesQueryDto,
  type PackageStatusName,
  type PackageThemeName,
  type PaymentModeName,
  type SavePackageDto,
} from './dto/package.dto.js';
import {
  packageTotals,
  type Money,
  type PackageTotals,
} from './package-totals.js';
import {
  PackagesRepository,
  type DayData,
  type PackageWithDays,
} from './packages.repository.js';

// What the API returns; matches the frontend's types (features/packages/types.ts).
export type PackageItemView = {
  id: string;
  kind: ItemKindName;
  name: string;
  description: string;
  payment: PaymentModeName;
  price: Money | null;
  // Rooms only. TODO(availability): null until the availability module answers it.
  availability: null;
};
export type PackageDayView = {
  id: string;
  title: string;
  note: string;
  items: PackageItemView[];
};
export type PackageDetailView = {
  id: string;
  name: string;
  tagline: string;
  theme: PackageThemeName;
  status: PackageStatusName;
  nights: number;
  days: PackageDayView[];
  totals: PackageTotals;
  version: number;
};
export type PackageSummaryView = Pick<
  PackageDetailView,
  'id' | 'name' | 'theme' | 'status' | 'nights'
> & { fromPrice: Money };
export type PackageListView = {
  packages: PackageSummaryView[];
  counts: Record<PackageStatusName | 'all', number>;
};

const STATUS = { active: 'ACTIVE', draft: 'DRAFT' } as const satisfies Record<
  PackageStatusName,
  PackageStatus
>;
const THEME = {
  surf: 'SURF',
  wellness: 'WELLNESS',
  'hill-country': 'HILL_COUNTRY',
  general: 'GENERAL',
} as const satisfies Record<PackageThemeName, PackageTheme>;
const KIND = {
  room: 'ROOM',
  meal: 'MEAL',
  transfer: 'TRANSFER',
  activity: 'ACTIVITY',
} as const satisfies Record<ItemKindName, PackageItemKind>;
const PAYMENT = {
  online: 'ONLINE',
  property: 'PROPERTY',
} as const satisfies Record<PaymentModeName, PackagePayment>;
const nameOf = <T extends string>(map: Record<T, string>, value: string) =>
  (Object.keys(map) as T[]).find((key) => map[key] === value)!;

const STATUS_LABEL: Record<PackageStatus, string> = {
  ACTIVE: 'Active',
  DRAFT: 'Draft',
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const itemsOf = (pkg: PackageWithDays) => pkg.days.flatMap((day) => day.items);

function toDetail(pkg: PackageWithDays): PackageDetailView {
  return {
    id: pkg.id,
    name: pkg.name,
    tagline: pkg.tagline,
    theme: nameOf(THEME, pkg.theme),
    status: nameOf(STATUS, pkg.status),
    nights: pkg.nights,
    version: pkg.version,
    totals: packageTotals(itemsOf(pkg)),
    days: pkg.days.map((day) => ({
      id: day.id,
      title: day.title,
      note: day.note,
      items: day.items.map((item) => ({
        id: item.id,
        kind: nameOf(KIND, item.kind),
        name: item.name,
        description: item.description,
        payment: nameOf(PAYMENT, item.payment),
        price:
          item.priceMinor === null
            ? null
            : { amountMinor: item.priceMinor, currency: 'LKR' as const },
        availability: null,
      })),
    })),
  };
}

const toSummary = (pkg: PackageWithDays): PackageSummaryView => ({
  id: pkg.id,
  name: pkg.name,
  theme: nameOf(THEME, pkg.theme),
  status: nameOf(STATUS, pkg.status),
  nights: pkg.nights,
  fromPrice: packageTotals(itemsOf(pkg)).payOnline,
});

const itineraryText = (pkg: { days: { items: unknown[] }[] }) => {
  const items = pkg.days.reduce((sum, day) => sum + day.items.length, 0);
  return `${pkg.days.length} ${pkg.days.length === 1 ? 'day' : 'days'}, ${items} ${items === 1 ? 'item' : 'items'}`;
};

const notFound = () =>
  new AppException(
    HttpStatus.NOT_FOUND,
    'NOT_FOUND',
    'That package no longer exists.',
  );
const stale = () =>
  new AppException(
    HttpStatus.CONFLICT,
    'STALE',
    'This package was changed somewhere else. Reload the page to see the latest version.',
  );
const invalid = (fieldErrors: Record<string, string[]>) =>
  new AppException(
    HttpStatus.BAD_REQUEST,
    'VALIDATION_FAILED',
    'Some fields are invalid.',
    fieldErrors,
  );

// Packages of one property. Owner and Manager only; the controller's guard
// checks the role, this service the property.
@Injectable()
export class PackagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly repository: PackagesRepository,
    private readonly properties: PropertiesService,
    private readonly audit: AuditService,
  ) {}

  // Counts are for the filter chips: the search applies, the status filter doesn't.
  async list(
    actor: SignedInStaff,
    propertyId: string,
    query: ListPackagesQueryDto,
  ): Promise<PackageListView> {
    await this.properties.requireForCompany(propertyId, actor.company.id);
    const searched = await this.repository.list(
      actor.company.id,
      propertyId,
      query.q,
    );
    const status = query.status ? STATUS[query.status] : null;
    return {
      packages: searched
        .filter((pkg) => !status || pkg.status === status)
        .map(toSummary),
      counts: {
        all: searched.length,
        active: searched.filter((pkg) => pkg.status === 'ACTIVE').length,
        draft: searched.filter((pkg) => pkg.status === 'DRAFT').length,
      },
    };
  }

  async get(
    actor: SignedInStaff,
    propertyId: string,
    packageId: string,
  ): Promise<PackageDetailView> {
    await this.properties.requireForCompany(propertyId, actor.company.id);
    const pkg = await this.repository.find(
      actor.company.id,
      propertyId,
      packageId,
    );
    if (!pkg) throw notFound();
    return toDetail(pkg);
  }

  async create(
    actor: SignedInStaff,
    propertyId: string,
    input: CreatePackageDto,
  ): Promise<PackageDetailView> {
    await this.properties.requireForCompany(propertyId, actor.company.id);
    const created = await this.prisma.$transaction(async (tx) => {
      const pkg = await this.repository.create(
        actor.company.id,
        propertyId,
        { name: input.name, theme: THEME[input.theme], nights: input.nights },
        tx,
      );
      await this.record(
        actor,
        propertyId,
        'package.created',
        pkg.id,
        pkg.name,
        [
          { field: 'Name', before: null, after: auditText(pkg.name) },
          {
            field: 'Nights',
            before: null,
            after: auditText(String(pkg.nights)),
          },
          {
            field: 'Status',
            before: null,
            after: auditText(STATUS_LABEL[pkg.status]),
          },
        ],
        tx,
      );
      return pkg;
    });
    return toDetail(created);
  }

  // Replaces the details and itinerary in one go; returns the saved package.
  async save(
    actor: SignedInStaff,
    propertyId: string,
    packageId: string,
    input: SavePackageDto,
  ): Promise<PackageDetailView> {
    await this.properties.requireForCompany(propertyId, actor.company.id);
    const days = this.toDays(input);
    return this.prisma.$transaction(async (tx) => {
      const current = await this.repository.find(
        actor.company.id,
        propertyId,
        packageId,
        tx,
      );
      if (!current) throw notFound();
      if (current.version !== input.version) throw stale();

      const details = {
        name: input.name,
        tagline: input.tagline ?? '',
        status: STATUS[input.status],
        nights: input.nights,
      };
      if (
        !(await this.repository.bumpVersion(
          packageId,
          input.version,
          details,
          tx,
        ))
      )
        throw stale();
      await this.repository.replaceDays(
        packageId,
        this.keepOwnIds(days, current),
        tx,
      );
      const saved = (await this.repository.find(
        actor.company.id,
        propertyId,
        packageId,
        tx,
      ))!;

      const changes = this.changesBetween(current, saved);
      if (changes.length)
        await this.record(
          actor,
          propertyId,
          'package.updated',
          saved.id,
          saved.name,
          changes,
          tx,
        );
      return toDetail(saved);
    });
  }

  async delete(
    actor: SignedInStaff,
    propertyId: string,
    packageId: string,
  ): Promise<void> {
    await this.properties.requireForCompany(propertyId, actor.company.id);
    await this.prisma.$transaction(async (tx) => {
      const current = await this.repository.find(
        actor.company.id,
        propertyId,
        packageId,
        tx,
      );
      if (!current) throw notFound();
      await this.repository.delete(packageId, tx);
      await this.record(
        actor,
        propertyId,
        'package.deleted',
        current.id,
        current.name,
        [
          { field: 'Name', before: auditText(current.name), after: null },
          {
            field: 'Itinerary',
            before: auditText(itineraryText(current)),
            after: null,
          },
        ],
        tx,
      );
    });
  }

  // Checks prices against the payment mode and that an active package can be booked.
  // Errors are keyed like the editor's fields ("days.0.items.1.priceMinor").
  private toDays(input: SavePackageDto): DayData[] {
    const errors: Record<string, string[]> = {};
    input.days.forEach((day, dayIndex) =>
      day.items.forEach((item, itemIndex) => {
        const key = `days.${dayIndex}.items.${itemIndex}.priceMinor`;
        if (item.payment === 'property') {
          if (item.priceMinor !== null)
            errors[key] = ['Items paid at the property have no price.'];
        } else if (
          item.priceMinor === null ||
          item.priceMinor < MINOR_UNITS ||
          item.priceMinor > PACKAGE_LIMITS.maxPrice * MINOR_UNITS ||
          item.priceMinor % MINOR_UNITS !== 0
        ) {
          errors[key] = ['Enter a price in whole rupees.'];
        }
      }),
    );
    // Guests pay online to book, so a bookable package needs something to pay for.
    const paysOnline = input.days.some((day) =>
      day.items.some((item) => item.payment === 'online'),
    );
    if (input.status === 'active' && !paysOnline) {
      errors.status = [
        'An active package needs at least one item paid online. Save it as a draft for now.',
      ];
    }
    if (Object.keys(errors).length) throw invalid(errors);

    return input.days.map((day) => ({
      id: day.id,
      title: day.title,
      note: day.note ?? '',
      items: day.items.map((item) => ({
        id: item.id,
        kind: KIND[item.kind],
        name: item.name,
        description: item.description ?? '',
        payment: PAYMENT[item.payment],
        priceMinor: item.payment === 'online' ? item.priceMinor : null,
      })),
    }));
  }

  // Only this package's own day and item ids are kept, each once; others get new ids.
  private keepOwnIds(days: DayData[], current: PackageWithDays): DayData[] {
    const dayIds = new Set(current.days.map((day) => day.id));
    const itemIds = new Set(itemsOf(current).map((item) => item.id));
    const used = new Set<string>();
    const keep = (id: string | undefined, own: Set<string>) => {
      if (!id || !UUID.test(id) || !own.has(id) || used.has(id))
        return undefined;
      used.add(id);
      return id;
    };
    return days.map((day) => ({
      ...day,
      id: keep(day.id, dayIds),
      items: day.items.map((item) => ({ ...item, id: keep(item.id, itemIds) })),
    }));
  }

  private changesBetween(
    before: PackageWithDays,
    after: PackageWithDays,
  ): AuditChange[] {
    const rows: AuditChange[] = [
      {
        field: 'Name',
        before: auditText(before.name),
        after: auditText(after.name),
      },
      {
        field: 'Tagline',
        before: auditText(before.tagline || null),
        after: auditText(after.tagline || null),
      },
      {
        field: 'Status',
        before: auditText(STATUS_LABEL[before.status]),
        after: auditText(STATUS_LABEL[after.status]),
      },
      {
        field: 'Nights',
        before: auditText(String(before.nights)),
        after: auditText(String(after.nights)),
      },
      {
        field: 'Itinerary',
        before: auditText(itineraryText(before)),
        after: auditText(itineraryText(after)),
      },
      {
        field: 'Pay online',
        before: auditMoney(
          packageTotals(itemsOf(before)).payOnline.amountMinor,
          'LKR',
        ),
        after: auditMoney(
          packageTotals(itemsOf(after)).payOnline.amountMinor,
          'LKR',
        ),
      },
    ];
    const itineraryChanged =
      JSON.stringify(this.shape(before)) !== JSON.stringify(this.shape(after));
    return rows.filter((row) =>
      row.field === 'Itinerary'
        ? itineraryChanged
        : JSON.stringify(row.before) !== JSON.stringify(row.after),
    );
  }

  // The itinerary's content, for telling whether it changed.
  private shape(pkg: PackageWithDays) {
    return pkg.days.map((day) => [
      day.title,
      day.note,
      day.items.map((item) => [
        item.kind,
        item.name,
        item.description,
        item.payment,
        item.priceMinor,
      ]),
    ]);
  }

  private record(
    actor: SignedInStaff,
    propertyId: string,
    action: string,
    packageId: string,
    name: string,
    changes: AuditChange[],
    tx: Db,
  ) {
    return this.audit.record(
      {
        actor: { type: 'STAFF', id: actor.id },
        action,
        entity: { type: 'package', id: packageId },
        companyId: actor.company.id,
        details: auditDetails({
          actorRole: actor.role,
          propertyId,
          record: `Package "${name}"`,
          changes,
        }),
      },
      tx,
    );
  }
}
