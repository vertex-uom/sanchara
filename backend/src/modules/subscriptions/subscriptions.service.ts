import { Injectable } from '@nestjs/common';
import type { Db } from '../../common/prisma/db.js';
import { SubscriptionsRepository } from './subscriptions.repository.js';

export type PlanOption = { code: string; name: string; monthlyPrice: { amountMinor: number; currency: string } };

// Company subscriptions and the plans they use. Billing (payment, renewal,
// suspension for non-payment) is not built yet, so a subscription becomes
// ACTIVE when the Owner finishes setup. TODO(billing): activate on first payment.
@Injectable()
export class SubscriptionsService {
  constructor(private readonly repository: SubscriptionsRepository) {}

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

  // Pass `db` to join a caller's transaction.
  async activateCurrent(companyId: string, db?: Db): Promise<void> {
    await this.repository.activateCurrent(companyId, db);
  }

  // All offered plans, cheapest first, with limits and features.
  activePlans() {
    return this.repository.activePlans();
  }

  // Null when the company has no current subscription.
  findCurrent(companyId: string, db?: Db) {
    return this.repository.findCurrent(companyId, db);
  }

  scheduleChange(subscriptionId: string, planId: number | null, db?: Db) {
    return this.repository.update(subscriptionId, { scheduledPlanId: planId }, db);
  }

  // Cancelling also drops a scheduled plan change; null cancelledAt undoes it.
  setCancelled(subscriptionId: string, cancelledAt: Date | null, db?: Db) {
    return this.repository.update(subscriptionId, cancelledAt ? { cancelledAt, scheduledPlanId: null } : { cancelledAt: null }, db);
  }

  invoicesFor(companyId: string) {
    return this.repository.invoicesFor(companyId);
  }

  findInvoice(companyId: string, id: string) {
    return this.repository.findInvoice(companyId, id);
  }

  // The company's first subscription. Pass `db` to join a caller's transaction.
  start(companyId: string, planId: number, db?: Db) {
    return this.repository.create({ companyId, planId }, db);
  }
}
