"use server";

import type { NotificationChangeResult, NotificationFeedResult, NotificationItemData } from "@/components/notifications/types";
import { ApiError } from "@/lib/api-client/server";
import { adminFetch } from "@/lib/auth/admin";

// The signed-in admin's system notifications, through the API
// (docs/notifications-api-contract.md). The browser never holds the token; a
// missing or expired session sends the admin to sign-in (adminFetch).

// GET /v1/admin/notifications. `href` is a path on the admin host.
type FeedResponse = { items: NotificationItemData[]; unreadCount: number };

const NOTIFICATION_ID = /^[0-9a-f-]{36}$/i;

function toItem(item: NotificationItemData): NotificationItemData {
  return {
    id: item.id,
    type: item.type,
    severity: item.severity,
    dashboard: item.dashboard,
    title: item.title,
    message: item.message,
    createdAt: item.createdAt,
    read: item.read,
    ...(item.actionLabel && item.href ? { actionLabel: item.actionLabel, href: item.href } : {}),
  };
}

export async function loadAdminNotifications(): Promise<NotificationFeedResult> {
  try {
    const feed = await adminFetch<FeedResponse>("/v1/admin/notifications");
    return { ok: true, notifications: feed.items.map(toItem), unreadCount: feed.unreadCount };
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return { ok: false, message: "Notifications couldn't be loaded. Try again." };
  }
}

async function change(path: string): Promise<NotificationChangeResult> {
  try {
    await adminFetch(path, { method: "POST" });
    return { ok: true };
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return { ok: false };
  }
}

export async function markAdminNotificationRead(id: string): Promise<NotificationChangeResult> {
  if (!NOTIFICATION_ID.test(id)) return { ok: false };
  return change(`/v1/admin/notifications/${id}/read`);
}

export async function markAllAdminNotificationsRead(): Promise<NotificationChangeResult> {
  return change("/v1/admin/notifications/read-all");
}
