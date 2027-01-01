"use client";

import { useState } from "react";
import { NotificationBell } from "./notification-bell";
import { notificationLabels } from "./labels";
import { createMockNotifications } from "./mock-data";

// The Back Office and admin bells are live (LiveNotifications); the traveller's
// still uses mock data.
type DashboardNotificationsProps = {
  variant: "traveller";
};

// Notification bell for the traveller dashboard, on mock data. Replace with
// LiveNotifications when the traveller notifications API exists.
export function DashboardNotifications({ variant }: DashboardNotificationsProps) {
  const [notifications, setNotifications] = useState(() => createMockNotifications());
  const unreadCount = notifications.filter((item) => !item.read).length;

  function markAsRead(id: string) {
    setNotifications((items) => items.map((item) => (item.id === id ? { ...item, read: true } : item)));
  }

  function markAllAsRead() {
    setNotifications((items) => items.map((item) => ({ ...item, read: true })));
  }

  return (
    <NotificationBell
      variant={variant}
      notifications={notifications}
      unreadCount={unreadCount}
      labels={notificationLabels}
      onMarkAsRead={markAsRead}
      onMarkAllAsRead={markAllAsRead}
    />
  );
}
