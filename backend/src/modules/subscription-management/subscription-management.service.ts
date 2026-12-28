import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/errors/app-exception.js';
import { isoDay } from '../../common/time/sri-lanka-time.js';
import type { Invoice, Plan } from '../../generated/prisma/client.js';
import {
  auditDetails,
  auditText,
  type AuditChange,
} from '../audit/audit-details.js';
import { AuditService } from '../audit/audit.service.js';
import { PropertiesService } from '../properties/properties.service.js';
import { StaffService, type SignedInStaff } from '../staff/staff.service.js';
import { SubscriptionsService } from '../subscriptions/subscriptions.service.js';
import { colomboDay, nextRenewal } from './billing-dates.js';

type Money = { amountMinor: number; currency: string };
type LimitKey = 'properties' | 'units' | 'staff';
type FeatureKey =
  'website' | 'reports' | 'whatsapp' | 'multiProperty' | 'auditTrail';

// What the API returns; matches the frontend's types (features/subscription/types.ts).
export type PlanView = {
  id: string;
  name: string;
  price: Money | null;
  limits: Record<LimitKey, number | null>;
  features: { key: FeatureKey; label: string; included: boolean }[];
};
export type UsageView = {
  key: LimitKey;
  label: string;
  used: number;
  limit: number | null;
};
export type InvoiceView = {
  id: string;
  number: string;
  issuedOn: string;
  description: string;
  amount: Money | null;
  tax: Money | null;
  total: Money | null;
  status: 'paid' | 'due' | 'failed';
};
export type SubscriptionView = {
  plan: PlanView;
  status: 'active' | 'trial' | 'past-due' | 'cancelled';
  renewsOn: string;
  trialEndsOn: string | null;
  billingCycle: string | null;
  scheduledPlan: { id: string; name: string; effectiveOn: string } | null;
  usage: UsageView[];
  plans: PlanView[];
  invoices: InvoiceView[];
};
export type SubscriptionSummaryView = {
  planName: string;
  renewsOn: string;
  whatsapp: { used: number; limit: number } | null;
};

const FEATURES: {
  key: FeatureKey;
  label: string;
  read: (plan: Plan) => boolean;
}[] = [
  { key: 'website', label: 'Booking website', read: (plan) => plan.hasWebsite },
  { key: 'reports', label: 'Reports', read: (plan) => plan.hasReports },
  {
    key: 'whatsapp',
    label: 'WhatsApp messages',
    read: (plan) => plan.hasWhatsapp,
  },
  {
    key: 'multiProperty',
    label: 'More than one property',
    read: (plan) => plan.hasMultiProperty,
  },
  {
    key: 'auditTrail',
    label: 'Audit trail',
    read: (plan) => plan.hasAuditTrail,
  },
];

const LIMIT_LABELS: Record<LimitKey, string> = {
  properties: 'Properties',
  units: 'Units',
  staff: 'Staff accounts',
};

const toPlanView = (plan: Plan): PlanView => ({
  id: plan.code,
  name: plan.name,
  price: { amountMinor: plan.monthlyPriceMinor, currency: plan.currency },
  limits: {
    properties: plan.propertyLimit,
    units: plan.unitLimit,
    staff: plan.staffLimit,
  },
  features: FEATURES.map(({ key, label, read }) => ({
    key,
    label,
    included: read(plan),
  })),
});

const toInvoiceView = (invoice: Invoice): InvoiceView => ({
  id: invoice.id,
  number: invoice.number,
  issuedOn: isoDay(invoice.issuedOn),
  description: invoice.description,
  amount: { amountMinor: invoice.amountMinor, currency: invoice.currency },
  tax:
    invoice.taxMinor === null
      ? null
      : { amountMinor: invoice.taxMinor, currency: invoice.currency },
  total: { amountMinor: invoice.totalMinor, currency: invoice.currency },
  status:
    invoice.status === 'PAID'
      ? 'paid'
      : invoice.status === 'FAILED'
        ? 'failed'
        : 'due',
});

const noSubscription = () =>
  new AppException(
    HttpStatus.NOT_FOUND,
    'NOT_FOUND',
    "This company doesn't have a subscription.",
  );

// The company's plan, usage and invoices (Subscription & Plan). Any staff role
// reads; only the Owner changes, cancels or reactivates.
@Injectable()
export class SubscriptionManagementService {
  constructor(
    private readonly subscriptions: SubscriptionsService,
    private readonly staff: StaffService,
    private readonly properties: PropertiesService,
    private readonly audit: AuditService,
  ) {}

  async details(actor: SignedInStaff): Promise<SubscriptionView> {
    const subscription = await this.current(actor);
    const [usage, plans, invoices] = await Promise.all([
      this.usage(actor.company.id, subscription.plan),
      this.subscriptions.activePlans(),
      this.subscriptions.invoicesFor(actor.company.id),
    ]);
    const renewsOn = this.renewsOn(subscription);
    const trialEndsOn = subscription.trialEndsOn
      ? isoDay(subscription.trialEndsOn)
      : null;
    return {
      plan: toPlanView(subscription.plan),
      status: subscription.cancelledAt
        ? 'cancelled'
        : trialEndsOn && trialEndsOn >= colomboDay(new Date())
          ? 'trial'
          : 'active',
      renewsOn,
      trialEndsOn,
      // Plans are priced monthly (plans.monthly_price_minor).
      billingCycle: 'Monthly',
      scheduledPlan: subscription.scheduledPlan
        ? {
            id: subscription.scheduledPlan.code,
            name: subscription.scheduledPlan.name,
            effectiveOn: renewsOn,
          }
        : null,
      usage,
      plans: plans.map(toPlanView),
      invoices: invoices.map(toInvoiceView),
    };
  }

  // For the Overview card and the sidebar.
  async summary(actor: SignedInStaff): Promise<SubscriptionSummaryView> {
    const subscription = await this.current(actor);
    const { whatsappLimit } = subscription.plan;
    return {
      planName: subscription.plan.name,
      renewsOn: this.renewsOn(subscription),
      // TODO(messaging): messages sent this month, once WhatsApp sending exists.
      whatsapp:
        whatsappLimit === null ? null : { used: 0, limit: whatsappLimit },
    };
  }

  async invoice(actor: SignedInStaff, invoiceId: string): Promise<InvoiceView> {
    const invoice = await this.subscriptions.findInvoice(
      actor.company.id,
      invoiceId,
    );
    if (!invoice)
      throw new AppException(
        HttpStatus.NOT_FOUND,
        'NOT_FOUND',
        'That invoice no longer exists.',
      );
    return toInvoiceView(invoice);
  }

  // Plan changes take effect at the next renewal (TODO(billing): applied by the
  // renewal job). Choosing the current plan drops a pending change. A plan that
  // can't hold today's usage is refused, since limits block.
  async changePlan(
    actor: SignedInStaff,
    planCode: string,
  ): Promise<SubscriptionView> {
    const subscription = await this.current(actor);
    if (subscription.cancelledAt)
      throw new AppException(
        HttpStatus.CONFLICT,
        'CANCELLED',
        'This subscription is cancelled. Reactivate it to change plan.',
      );
    const target = await this.subscriptions.findSelectablePlan(planCode);
    if (!target)
      throw new AppException(
        HttpStatus.NOT_FOUND,
        'NOT_FOUND',
        "That plan isn't available.",
      );

    if (target.id === subscription.planId) {
      if (subscription.scheduledPlan) {
        await this.subscriptions.scheduleChange(subscription.id, null);
        await this.record(
          actor,
          'subscription.plan_change_dropped',
          subscription.id,
          [
            {
              field: 'Next plan',
              before: auditText(subscription.scheduledPlan.name),
              after: auditText(subscription.plan.name),
            },
          ],
        );
      }
      return this.details(actor);
    }

    const over = (await this.usage(actor.company.id, subscription.plan)).filter(
      (item) => {
        const limit = toPlanView(target).limits[item.key];
        return limit !== null && item.used > limit;
      },
    );
    if (over.length) {
      throw new AppException(
        HttpStatus.CONFLICT,
        'OVER_LIMIT',
        `That plan can't hold your current ${over.map((item) => item.label.toLowerCase()).join(', ')}.`,
      );
    }
    await this.subscriptions.scheduleChange(subscription.id, target.id);
    await this.record(
      actor,
      'subscription.plan_change_scheduled',
      subscription.id,
      [
        {
          field: 'Next plan',
          before: auditText(
            subscription.scheduledPlan?.name ?? subscription.plan.name,
          ),
          after: auditText(target.name),
        },
        {
          field: 'From',
          before: null,
          after: { kind: 'date', date: this.renewsOn(subscription) },
        },
      ],
    );
    return this.details(actor);
  }

  // The plan stays usable until the renewal date. Cancelling twice changes nothing.
  async cancel(actor: SignedInStaff): Promise<SubscriptionView> {
    const subscription = await this.current(actor);
    if (!subscription.cancelledAt) {
      await this.subscriptions.setCancelled(subscription.id, new Date());
      await this.record(actor, 'subscription.cancelled', subscription.id, [
        {
          field: 'Status',
          before: auditText('Active'),
          after: auditText('Cancelled'),
        },
        {
          field: 'Usable until',
          before: null,
          after: { kind: 'date', date: this.renewsOn(subscription) },
        },
      ]);
    }
    return this.details(actor);
  }

  // Undoes a cancellation before the access date: the plan renews as before.
  // TODO(confirm): v8 has not said how to restart after access has ended.
  async reactivate(actor: SignedInStaff): Promise<SubscriptionView> {
    const subscription = await this.current(actor);
    if (!subscription.cancelledAt)
      throw new AppException(
        HttpStatus.CONFLICT,
        'NOT_CANCELLED',
        'This subscription is already active.',
      );
    await this.subscriptions.setCancelled(subscription.id, null);
    await this.record(actor, 'subscription.reactivated', subscription.id, [
      {
        field: 'Status',
        before: auditText('Cancelled'),
        after: auditText('Active'),
      },
    ]);
    return this.details(actor);
  }

  private async current(actor: SignedInStaff) {
    const subscription = await this.subscriptions.findCurrent(actor.company.id);
    if (!subscription) throw noSubscription();
    return subscription;
  }

  // A cancelled plan ends on the renewal after it was cancelled, so that date stays put.
  private renewsOn(subscription: {
    startedAt: Date;
    cancelledAt: Date | null;
  }) {
    return nextRenewal(
      subscription.startedAt,
      subscription.cancelledAt ?? new Date(),
    );
  }

  private async usage(companyId: string, plan: Plan): Promise<UsageView[]> {
    const [properties, seats] = await Promise.all([
      this.properties.countForCompany(companyId),
      this.staff.seatUsage(companyId),
    ]);
    return [
      {
        key: 'properties',
        label: LIMIT_LABELS.properties,
        used: properties,
        limit: plan.propertyLimit,
      },
      // TODO(rooms): units in use, once the units module exists.
      {
        key: 'units',
        label: LIMIT_LABELS.units,
        used: 0,
        limit: plan.unitLimit,
      },
      {
        key: 'staff',
        label: LIMIT_LABELS.staff,
        used: seats.used,
        limit: plan.staffLimit,
      },
    ];
  }

  // Company-wide, so no property.
  private record(
    actor: SignedInStaff,
    action: string,
    subscriptionId: string,
    changes: AuditChange[],
  ) {
    return this.audit.record({
      actor: { type: 'STAFF', id: actor.id },
      action,
      entity: { type: 'subscription', id: subscriptionId },
      companyId: actor.company.id,
      details: auditDetails({
        actorRole: actor.role,
        propertyId: null,
        record: 'Subscription',
        changes,
      }),
    });
  }
}
