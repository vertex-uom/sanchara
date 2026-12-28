import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/errors/app-exception.js';
import { DAY_MS, sriLankaDay } from '../../common/time/sri-lanka-time.js';
import { PropertiesService } from '../properties/properties.service.js';
import type { SignedInStaff } from '../staff/staff.service.js';
import { SubscriptionManagementService } from '../subscription-management/subscription-management.service.js';

// What the API returns; matches the frontend's AttentionItem (features/overview/types.ts).
export type AttentionItem =
  | { id: string; kind: 'enquiry-holds-expiring'; count: number }
  | { id: string; kind: 'payment-pending'; count: number; holdMinutes: number }
  | { id: string; kind: 'no-shows-marked'; count: number }
  | { id: string; kind: 'whatsapp-usage'; usedRatio: number }
  | { id: string; kind: 'subscription-renewal'; renewsOn: string };

// TODO(confirm): v8 has not set when these show; temporary thresholds.
export const RENEWAL_NOTICE_DAYS = 7;
export const WHATSAPP_WARNING_RATIO = 0.8;

const roundTo2 = (value: number) => Math.round(value * 100) / 100;
const daysUntil = (day: string, today: string) =>
  Math.round(
    (Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) /
      DAY_MS,
  );

// The Overview's "Needs attention" list for one property.
// TODO(reservations): enquiry holds expiring, payments pending and no-shows
// come from the reservations and enquiries modules once they exist.
@Injectable()
export class AttentionService {
  constructor(
    private readonly properties: PropertiesService,
    private readonly subscription: SubscriptionManagementService,
  ) {}

  async items(
    actor: SignedInStaff,
    propertyId: string,
    now = new Date(),
  ): Promise<AttentionItem[]> {
    await this.properties.requireForCompany(propertyId, actor.company.id);
    const items: AttentionItem[] = [];
    const [details, summary] = await Promise.all([
      this.subscription.details(actor),
      this.subscription.summary(actor),
    ]).catch((error: unknown) => {
      // No subscription yet: no subscription items.
      if (error instanceof AppException && error.getStatus() === 404)
        return [null, null] as const;
      throw error;
    });
    if (!details || !summary) return items;

    const { whatsapp } = summary;
    if (
      whatsapp &&
      whatsapp.limit > 0 &&
      whatsapp.used / whatsapp.limit >= WHATSAPP_WARNING_RATIO
    ) {
      items.push({
        id: 'whatsapp-usage',
        kind: 'whatsapp-usage',
        usedRatio: roundTo2(whatsapp.used / whatsapp.limit),
      });
    }
    // A cancelled plan doesn't renew, so there's nothing to remind about.
    if (
      details.status !== 'cancelled' &&
      daysUntil(details.renewsOn, sriLankaDay(now)) <= RENEWAL_NOTICE_DAYS
    ) {
      items.push({
        id: 'subscription-renewal',
        kind: 'subscription-renewal',
        renewsOn: details.renewsOn,
      });
    }
    return items;
  }
}
