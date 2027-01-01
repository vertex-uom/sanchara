import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/errors/app-exception.js';
import type { Db } from '../../common/prisma/db.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { CompaniesService } from '../companies/companies.service.js';
import { accessEndsOn, addDays, type BillingState, billingState, colomboDay, invoiceNumber, MAX_TRIAL_DAYS, paidPeriod, toDateKey, trialEnd } from './billing.rules.js';
import type { Plan } from '../../generated/prisma/client.js';
import { planAuditId, type PlanChanges, planChanges, planPriceText, type PlanTerms, termsOf } from './plan.rules.js';
import { type InvoiceRecord, SubscriptionsRepository } from './subscriptions.repository.js';

export type Money = { amountMinor: number; currency: string };

export type PlanOption = { code: string; name: string; monthlyPrice: Money };

// A plan as the platform team sees it in Platform Configuration.
export type PlanView = {
  code: string;
  name: string;
  tagline: string;
  monthlyPrice: Money;
  // The price as a form takes it, e.g. "6900" or "6900.50".
  monthlyPriceText: string;
  // null = no limit. Only the staff limit is enforced today.
  limits: { properties: number | null; units: number | null; staffAccounts: number | null };
  reports: string[];
  // Companies whose current subscription is on the plan.
  companies: number;
};

export type InvoiceView = {
  id: string;
  // "INV-000042".
  number: string;
  // First and last day paid for, "2027-01-15".
  periodStart: string;
  periodEnd: string;
  months: number;
  amount: Money;
  note: string | null;
  // The admin who recorded it; null when that admin was removed.
  recordedBy: string | null;
  paidAt: string;
};

export type BillingView = {
  state: BillingState;
  trialDays: number;
  // Dates are Sri Lanka calendar days, "2027-01-14"; null when not set.
  trialEndsOn: string | null;
  paidUntil: string | null;
  // The last day with access; null = no end date.
  accessEndsOn: string | null;
  monthlyPrice: Money;
  // Newest first.
  invoices: InvoiceView[];
};

// The newest invoices a company's billing view lists.
const INVOICE_LIST_SIZE = 24;

const noSubscription = () => new AppException(HttpStatus.CONFLICT, 'NO_SUBSCRIPTION', 'This company has no subscription to bill.');
const changedMeanwhile = () => new AppException(HttpStatus.CONFLICT, 'CONFLICT', 'The subscription was changed meanwhile. Reload and try again.');
const noPlan = () => new AppException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'That plan does not exist.');
const planChangedMeanwhile = () => new AppException(HttpStatus.CONFLICT, 'CONFLICT', 'The plan was changed meanwhile. Reload and try again.');

function toPlanView(plan: Plan, companies: number): PlanView {
  return {
    code: plan.code,
    name: plan.name,
    tagline: plan.tagline,
    monthlyPrice: { amountMinor: plan.monthlyPriceMinor, currency: plan.currency },
    monthlyPriceText: planPriceText(plan.monthlyPriceMinor),
    limits: { properties: plan.propertyLimit, units: plan.unitLimit, staffAccounts: plan.staffLimit },
    reports: plan.reports,
    companies,
  };
}

function toInvoiceView(invoice: InvoiceRecord): InvoiceView {
  return {
    id: invoice.id,
    number: invoiceNumber(invoice.sequence),
    periodStart: toDateKey(invoice.periodStart),
    periodEnd: toDateKey(invoice.periodEnd),
    months: invoice.months,
    amount: { amountMinor: invoice.amountMinor, currency: invoice.currency },
    note: invoice.note,
    recordedBy: invoice.recordedBy?.fullName ?? null,
    paidAt: invoice.paidAt.toISOString(),
  };
}

// Company subscriptions, the plans they use, and billing. There is no payment
// gateway: a platform admin records each payment. A company has access until
// the later of its trial's end and its paid time; when that passes it is
// suspended for non-payment until a payment is recorded or the trial is made
// longer. A subscription becomes ACTIVE on its first payment.
@Injectable()
export class SubscriptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly repository: SubscriptionsRepository,
    private readonly companies: CompaniesService,
  ) {}

  async plans(): Promise<PlanOption[]> {
    const plans = await this.repository.activePlans();
    return plans.map(({ code, name, monthlyPriceMinor, currency }) => ({
      code,
      name,
      monthlyPrice: { amountMinor: monthlyPriceMinor, currency },
    }));
  }

  // Null when the code is unknown or the plan is no longer offered.
  async findSelectablePlan(code: string) {
    const plan = await this.repository.findPlanByCode(code);
    return plan?.isActive ? plan : null;
  }

  // The plans on offer with their details and how many companies are on each.
  async planCatalogue(): Promise<PlanView[]> {
    const [plans, companies] = await Promise.all([this.repository.activePlans(), this.repository.companiesByPlan()]);
    return plans.map((plan) => toPlanView(plan, companies.get(plan.id) ?? 0));
  }

  // Changes a plan's price and limits. The new price applies to payments
  // recorded from now on (invoices keep their amount); a lower staff limit
  // removes nobody, it only stops new invites. Runs in the caller's
  // transaction. Returns what changed, for the audit log; empty when nothing did.
  async changePlan(code: string, terms: PlanTerms, db: Db): Promise<{ auditId: string; changes: PlanChanges }> {
    const plan = await this.repository.findPlanByCode(code, db);
    if (!plan?.isActive) throw noPlan();
    const before = termsOf(plan);
    const changes = planChanges(before, terms);
    if (Object.keys(changes).length > 0 && !(await this.repository.changePlanTerms(plan.id, before, terms, db))) throw planChangedMeanwhile();
    return { auditId: planAuditId(plan.id), changes };
  }

  // The company's first subscription; the trial of `trialDays` starts when the
  // Owner finishes setup. Pass `db` to join a caller's transaction.
  start(companyId: string, planId: number, trialDays: number, db?: Db) {
    return this.repository.create({ companyId, planId, trialDays }, db);
  }

  // The Owner finished setup: the trial starts today. With no trial and
  // nothing paid the company is suspended for non-payment straight away.
  // Pass `db` to join a caller's transaction.
  async beginAccess(companyId: string, db?: Db, now = new Date()): Promise<void> {
    const subscription = await this.repository.findCurrent(companyId, db);
    if (!subscription) return;
    const today = colomboDay(now);
    const trialEndsOn = trialEnd(today, subscription.trialDays);
    await this.repository.update(subscription.id, { trialEndsOn }, db);
    const end = accessEndsOn({ trialEndsOn, paidUntil: subscription.paidUntil });
    if (end && end < today) await this.companies.suspendForNonPayment(companyId, 'No trial and no payment yet.', db);
  }

  // Records a payment for `months` and adds them to the company's paid time;
  // the first one activates the subscription. Lifts a non-payment suspension.
  // Runs in the caller's transaction.
  async recordPayment(companyId: string, payment: { months: number; note?: string | null; recordedById: string }, db: Db, now = new Date()): Promise<InvoiceView> {
    const subscription = await this.repository.findCurrent(companyId, db);
    if (!subscription) throw noSubscription();
    const today = colomboDay(now);
    const period = paidPeriod(subscription, today, payment.months);
    if (!(await this.repository.extendPaidTime(subscription.id, subscription.paidUntil, period.end, db))) throw changedMeanwhile();
    const invoice = await this.repository.createInvoice(
      {
        companyId,
        subscriptionId: subscription.id,
        periodStart: period.start,
        periodEnd: period.end,
        months: payment.months,
        amountMinor: subscription.plan.monthlyPriceMinor * payment.months,
        currency: subscription.plan.currency,
        note: payment.note ?? null,
        recordedById: payment.recordedById,
      },
      db,
    );
    // changedById stays empty: the history shows it as restored by payment.
    await this.companies.liftNonPaymentSuspension(companyId, { reason: `Payment recorded (${invoiceNumber(invoice.sequence)}).` }, db);
    return toInvoiceView(invoice);
  }

  // Before the trial starts (the Owner hasn't accepted yet) an admin changes
  // its length; after that, its last day. A day in the past ends the trial; a
  // later one gives a suspended-for-non-payment company its access back.
  // Runs in the caller's transaction. Returns what changed, for the audit log.
  async changeTrial(companyId: string, change: { days: number } | { endsOn: Date }, changedById: string, db: Db, now = new Date()) {
    const subscription = await this.repository.findCurrent(companyId, db);
    if (!subscription) throw noSubscription();
    if ('days' in change) {
      await this.repository.update(subscription.id, { trialDays: change.days }, db);
      return { field: 'trialDays' as const, from: subscription.trialDays, to: change.days };
    }
    const today = colomboDay(now);
    if (change.endsOn > addDays(today, MAX_TRIAL_DAYS)) {
      throw new AppException(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'Some fields are invalid.', { endsOn: ['Choose a date within a year from today.'] });
    }
    await this.repository.update(subscription.id, { trialEndsOn: change.endsOn }, db);
    const end = accessEndsOn({ trialEndsOn: change.endsOn, paidUntil: subscription.paidUntil });
    if (end && end < today) await this.companies.suspendForNonPayment(companyId, 'Trial ended without a payment.', db);
    else await this.companies.liftNonPaymentSuspension(companyId, { reason: `Trial extended to ${toDateKey(change.endsOn)}.`, changedById }, db);
    return { field: 'trialEndsOn' as const, from: subscription.trialEndsOn ? toDateKey(subscription.trialEndsOn) : null, to: toDateKey(change.endsOn) };
  }

  // Suspends every active company whose trial or paid time is over. Each
  // suspension is conditional, so running it twice (or on two servers) is
  // safe, and checks the dates again under a lock, so a payment recorded at
  // the same moment is never followed by a suspension.
  async suspendEnded(now = new Date()): Promise<number> {
    const today = colomboDay(now);
    let suspended = 0;
    for (const { companyId, paidUntil } of await this.repository.endedOfActiveCompanies(today)) {
      const reason = paidUntil ? 'Paid time ended without a new payment.' : 'Trial ended without a payment.';
      const moved = await this.prisma.$transaction(async (tx) =>
        (await this.repository.lockIfEnded(companyId, today, tx)) ? this.companies.suspendForNonPayment(companyId, reason, tx) : null,
      );
      if (moved) suspended += 1;
    }
    return suspended;
  }

  // What the platform team sees of a company's billing; null without a subscription.
  async billing(companyId: string, setupPending: boolean, now = new Date()): Promise<BillingView | null> {
    const subscription = await this.repository.findCurrent(companyId);
    if (!subscription) return null;
    const invoices = await this.repository.invoices(companyId, INVOICE_LIST_SIZE);
    const end = accessEndsOn(subscription);
    return {
      state: billingState(subscription, colomboDay(now), setupPending),
      trialDays: subscription.trialDays,
      trialEndsOn: subscription.trialEndsOn ? toDateKey(subscription.trialEndsOn) : null,
      paidUntil: subscription.paidUntil ? toDateKey(subscription.paidUntil) : null,
      accessEndsOn: end ? toDateKey(end) : null,
      monthlyPrice: { amountMinor: subscription.plan.monthlyPriceMinor, currency: subscription.plan.currency },
      invoices: invoices.map(toInvoiceView),
    };
  }
}
