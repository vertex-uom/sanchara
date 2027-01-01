"use client";

import { LiveNotifications } from "@/components/notifications/live-notifications";
import { loadAdminNotifications, markAdminNotificationRead, markAllAdminNotificationsRead } from "./actions";

// The admin console bell on live data: what happened on the platform without
// an admin doing it (a company onboarded or locked, a website request, a
// contact message). Every admin sees the same list, with their own read state.
export function AdminNotifications() {
  return <LiveNotifications variant="admin" load={loadAdminNotifications} markRead={markAdminNotificationRead} markAllRead={markAllAdminNotificationsRead} />;
}
