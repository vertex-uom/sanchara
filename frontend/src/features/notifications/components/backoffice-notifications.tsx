"use client";

import { LiveNotifications } from "@/components/notifications/live-notifications";
import { loadNotifications, markAllNotificationsRead, markNotificationRead } from "../actions";

// The Back Office bell on live data (the signed-in staff member's notifications).
export function BackofficeNotifications() {
  return <LiveNotifications variant="backoffice" load={loadNotifications} markRead={markNotificationRead} markAllRead={markAllNotificationsRead} />;
}
