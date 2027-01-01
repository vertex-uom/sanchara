# Notifications: API contract

System (in-app) notifications, shown by the bell. **Never email or WhatsApp.**

- **Company staff** (Back Office bell): today the only source is platform announcements
  ([announcements-api-contract.md](announcements-api-contract.md)); other modules (bookings,
  payments, holds…) can add notifications later without changing the tables.
- **Platform admins** (admin console bell): see [Admin notifications](#admin-notifications).
  They are separate tables and a separate API; nothing is shared with staff notifications
  but the severity type and the bell.

Follows [backend-architecture.md](backend-architecture.md): REST under `/v1`, one error
shape `{ status, code, message, fieldErrors }`.

## How staff notifications work

- **One row per notification, with a recipient rule.** Who sees it: active staff with one
  of its `roles`, in a company whose status is in `company_statuses`, and only company
  `company_id` when set. An "all staff" announcement is one row, not one per person.
- **Per-person state is a receipt**, created only when a staff member reads or dismisses
  a notification.
- **Live** = started, not ended, not withdrawn. Ended and withdrawn notifications
  disappear from every feed.
- **Announcements** (module `notifications`, `AnnouncementNotificationsListener`):
  - `announcement.published` → creates or refreshes the notification for that announcement
    (unique per announcement, so repeated events are harmless);
  - `announcement.withdrawn` → marks it withdrawn;
  - on start-up it catches up with `AnnouncementsService.liveAnnouncements()` in case
    events were missed;
  - recipients: the announcement's roles, in **active and suspended** companies (not
    companies still in setup);
  - severity follows the announcement type, as in the admin console: feature → success,
    maintenance → info, policy → info, reminder → warning, urgent → critical. Category is
    always `system`.

## Staff API

All routes need a staff session (`Authorization: Bearer <staff token>`; 401 otherwise).

| Method and path | Result |
|---|---|
| `GET /v1/notifications` | `200 { items, unreadCount }`: the newest 30 live notifications for this staff member (dismissed ones left out), newest first, and the total unread |
| `POST /v1/notifications/{id}/read` | `204`. Repeating it changes nothing. |
| `POST /v1/notifications/{id}/dismiss` | `204`; also marks it read. `409 NOT_DISMISSIBLE` when it must stay until it ends. |
| `POST /v1/notifications/read-all` | `204`: every live unread notification of this staff member (up to 500) |

`404 NOT_FOUND` when the notification doesn't exist, isn't addressed to this staff member,
isn't live, or was dismissed by them.

Feed item (matches the bell's `NotificationItemData`, plus `dismissible`):

```json
{
  "id": "01a185dd-…",
  "type": "system",
  "severity": "critical",
  "dashboard": "backoffice",
  "title": "Urgent: change your password if you reused it elsewhere",
  "message": "…",
  "createdAt": "2026-10-29T03:30:00.000Z",
  "read": false,
  "dismissible": false
}
```

`actionLabel` and `href` are included only when the notification has a link (none for
announcements). `createdAt` is when the notification went live.

## Adding another source

Another module raises a domain event; the notifications module listens and calls
`NotificationsRepository.upsertFromSource()` with its own `source_type` (e.g.
`reservation`), a category the bell knows (`booking`, `payment`, `hold`, `no_show`,
`review`, `subscription`, `company`, `website`, `system`), the roles and company statuses,
and `company_id` for company-specific notifications. Listeners must be idempotent.

## Database

Migration `backend/prisma/migrations/20261030090000_notifications`.

```sql
CREATE TYPE notification_severity AS ENUM ('INFO', 'SUCCESS', 'WARNING', 'CRITICAL');

CREATE TABLE notifications (
  id               uuid PRIMARY KEY,             -- UUIDv7
  source_type      varchar(40) NOT NULL,         -- 'announcement'
  source_id        uuid NOT NULL,                -- UNIQUE (source_type, source_id)
  category         varchar(20) NOT NULL,         -- the bell's NotificationType
  severity         notification_severity NOT NULL,
  title            varchar(80)  NOT NULL,        -- plain text; CHECK 1..80 after trim
  message          varchar(400) NOT NULL,        -- plain text; CHECK 1..400 after trim
  action_label     varchar(40),                  -- CHECK both or neither with action_href
  action_href      varchar(300),
  roles            staff_role[],                 -- CHECK at least one
  company_statuses company_status[],             -- CHECK at least one
  company_id       uuid REFERENCES companies(id) ON DELETE CASCADE,  -- null = every company
  dismissible      boolean NOT NULL,
  starts_at        timestamptz(3) NOT NULL,
  ends_at          timestamptz(3),               -- CHECK ends_at > starts_at; null = until withdrawn
  withdrawn_at     timestamptz(3),
  created_at       timestamptz(3) NOT NULL DEFAULT now(),
  updated_at       timestamptz(3) NOT NULL
);
CREATE INDEX notifications_live_idx ON notifications (starts_at DESC) WHERE withdrawn_at IS NULL;

CREATE TABLE notification_receipts (
  notification_id uuid NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  staff_id        uuid NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  read_at         timestamptz(3),
  dismissed_at    timestamptz(3),                -- CHECK read_at or dismissed_at set
  PRIMARY KEY (notification_id, staff_id)
);
```

## Admin notifications

What happened on the platform **without an admin doing it**. Every admin sees the same
list; each has their own read state.

| Kind | Raised when | Bell shows | Link |
|---|---|---|---|
| `company.setup_completed` | the Owner accepts the invite (company becomes active) | success · "Company onboarded" · "The Owner of {company} accepted the invite." | View company → `/accounts/{companyId}` |
| `company.suspended_non_payment` | a company is locked because its trial or paid time ended | warning · "Locked for non-payment" · "{company}: {reason}" | View company → `/accounts/{companyId}` |
| `website.requested` | a company sends a website build request | info · "Website build requested" · "{company} · {reference}" | View request → `/accounts/website-requests/{requestId}` |
| `contact.received` | a visitor sends the contact form | info · "New contact message" · "{name} · {subject}" | View messages → `/contact-messages` |

- **Raised in the transaction of the change** (module `admin-notifications`,
  `AdminNotificationsService`; called by `companies`, `website` and `contact`), so a
  notification exists exactly when the change does. No domain event is involved.
- **One row per event; a receipt per admin who read it.** There is no dismiss.
- **The bell covers the last 30 days.** Older rows stay in the table but leave the feed
  and the unread count. Nothing deletes them yet.
- A company created with no trial and nothing paid is locked as soon as the Owner accepts,
  so it raises both "Company onboarded" and "Locked for non-payment".
- Not raised: what an admin does (suspend, reactivate, record a payment), and a trial
  about to end.

### Admin API

All routes need an admin session (`Authorization: Bearer <admin token>`; 401 otherwise).

| Method and path | Result |
|---|---|
| `GET /v1/admin/notifications` | `200 { items, unreadCount }`: the newest 30 of the last 30 days, newest first, and the total unread in that time |
| `POST /v1/admin/notifications/{id}/read` | `204`. Repeating it changes nothing. `404 NOT_FOUND` when it doesn't exist or is older than 30 days. |
| `POST /v1/admin/notifications/read-all` | `204`: every unread notification of the last 30 days (up to 500) |

Feed item (the bell's `NotificationItemData`):

```json
{
  "id": "01a185dd-…",
  "type": "company",
  "severity": "success",
  "dashboard": "admin",
  "title": "Company onboarded",
  "message": "The Owner of Palm Beach Villas accepted the invite.",
  "createdAt": "2027-01-01T13:30:00.000Z",
  "read": false,
  "actionLabel": "View company",
  "href": "/accounts/0190a1b2-…"
}
```

`type` is `company`, `subscription` (locked for non-payment), `website` or `system`
(contact messages, and any kind this version doesn't know). `href` is a path on the admin
host (no `/admin` prefix).

### Adding another admin notification

Add the kind to `KINDS` (`admin-notifications.rules.ts`) and a method to
`AdminNotificationsService`; call it from the module where the event happens, passing its
open transaction. That module imports `AdminNotificationsModule`, which imports no
feature module.

### Admin tables

Migration `backend/prisma/migrations/20270101190000_admin_notifications`.

```sql
CREATE TABLE admin_notifications (
  id           uuid PRIMARY KEY,             -- UUIDv7
  kind         varchar(40)  NOT NULL,        -- 'company.setup_completed', …
  severity     notification_severity NOT NULL,
  title        varchar(80)  NOT NULL,        -- plain text
  message      varchar(400) NOT NULL,        -- plain text
  action_label varchar(40),                  -- CHECK both or neither with action_href
  action_href  varchar(300),                 -- path on the admin host
  created_at   timestamptz(3) NOT NULL DEFAULT now()
);
CREATE INDEX admin_notifications_created_at_idx ON admin_notifications (created_at);

CREATE TABLE admin_notification_receipts (
  notification_id uuid NOT NULL REFERENCES admin_notifications(id) ON DELETE CASCADE,
  admin_id        uuid NOT NULL REFERENCES platform_admins(id) ON DELETE CASCADE,
  read_at         timestamptz(3) NOT NULL DEFAULT now(),
  PRIMARY KEY (notification_id, admin_id)
);
```

## Frontend

- Both live bells are `components/notifications/live-notifications.tsx`
  (`LiveNotifications`), given the dashboard's Server Actions. It loads on mount and when
  the panel opens; marking as read updates at once and reloads if the API refuses.
- **Admin console bell:** `features/platform-admin/notifications` (`AdminNotifications`).
  Server Actions call the admin API with the admin session (`adminFetch`); an expired
  session goes to the admin sign-in.
- **Back Office bell:** `features/notifications` (`BackofficeNotifications`). Server Actions
  call this API with the staff token from the `__Host-sanchara_staff` cookie
  (`lib/auth/staff-session.ts`).
- **Staff sign-in on the frontend isn't built yet**, so there is no staff cookie and the
  bell shows "Sign in to see your notifications." until it is.
- The traveller bell still uses mock data.
