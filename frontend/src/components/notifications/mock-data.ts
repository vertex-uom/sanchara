import { MINUTE_MS } from "@/lib/format/dates";
import type { NotificationItemData } from "./types";

const minutesAgo = (now: number, minutes: number) => new Date(now - minutes * MINUTE_MS).toISOString();

// Mock notifications for the traveller dashboard (their bookings, holds and
// reviews). Remove once its notifications API exists.
export function createMockNotifications(now = Date.now()): NotificationItemData[] {
  const ago = (minutes: number) => minutesAgo(now, minutes);

  return [
    {
      id: "ntf-traveller-hold-1",
      type: "hold",
      severity: "warning",
      dashboard: "traveller",
      title: "Complete your booking",
      message: "Your room at Lagoon Villas is held for you",
      createdAt: ago(1),
      read: false,
      actionLabel: "View bookings",
      href: "/account/bookings",
      expiresAt: new Date(now + 9 * MINUTE_MS).toISOString(),
    },
    {
      id: "ntf-traveller-booking-1",
      type: "booking",
      severity: "success",
      dashboard: "traveller",
      title: "Booking confirmed",
      message: "Hill Top Stays, 12-15 Nov, 2 guests",
      createdAt: ago(3 * 60),
      read: false,
      actionLabel: "View booking",
      href: "/account/bookings",
    },
    {
      id: "ntf-traveller-review-1",
      type: "review",
      severity: "info",
      dashboard: "traveller",
      title: "How was your stay?",
      message: "Leave a review for Coral Bay Inn",
      createdAt: ago(3 * 24 * 60),
      read: true,
    },
  ];
}
