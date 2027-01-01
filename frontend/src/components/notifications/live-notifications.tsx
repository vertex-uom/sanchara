"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { notificationLabels } from "./labels";
import { NotificationBell } from "./notification-bell";
import type { NotificationChangeResult, NotificationFeedResult, NotificationItemData, NotificationVariant } from "./types";

type Feed = { notifications: NotificationItemData[]; unreadCount: number };

type LiveNotificationsProps = {
  variant: NotificationVariant;
  // The dashboard's server actions (its own API and session).
  load: () => Promise<NotificationFeedResult>;
  markRead: (id: string) => Promise<NotificationChangeResult>;
  markAllRead: () => Promise<NotificationChangeResult>;
};

// A notification bell on live data: loads on mount and whenever the panel
// opens; marking as read updates at once and reloads if the API refuses.
export function LiveNotifications({ variant, load, markRead, markAllRead }: LiveNotificationsProps) {
  const [feed, setFeed] = useState<Feed>({ notifications: [], unreadCount: 0 });
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const reload = useCallback(() => {
    startTransition(async () => {
      const result = await load();
      setLoaded(true);
      if (result.ok) {
        setFeed({ notifications: result.notifications, unreadCount: result.unreadCount });
        setError(null);
      } else {
        setError(result.message);
      }
    });
  }, [load]);

  useEffect(() => reload(), [reload]);

  function markAsRead(id: string) {
    setFeed((current) => ({
      notifications: current.notifications.map((item) => (item.id === id ? { ...item, read: true } : item)),
      unreadCount: Math.max(current.unreadCount - (current.notifications.some((item) => item.id === id && !item.read) ? 1 : 0), 0),
    }));
    startTransition(async () => {
      if (!(await markRead(id)).ok) reload();
    });
  }

  function markAllAsRead() {
    setFeed((current) => ({ notifications: current.notifications.map((item) => ({ ...item, read: true })), unreadCount: 0 }));
    startTransition(async () => {
      if (!(await markAllRead()).ok) reload();
    });
  }

  return (
    <NotificationBell
      variant={variant}
      notifications={feed.notifications}
      unreadCount={feed.unreadCount}
      labels={notificationLabels}
      isLoading={!loaded}
      error={error}
      onRetry={reload}
      onOpenChange={(open) => {
        if (open) reload();
      }}
      onMarkAsRead={markAsRead}
      onMarkAllAsRead={markAllAsRead}
    />
  );
}
