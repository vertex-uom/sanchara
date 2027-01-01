import { formatDateTime, formatRelativeDateTime } from "@/lib/format/dates";
import type { CompanyAccountStatus, EnforcementKind, SubscriptionState, Tone, WebsiteRequestEvent, WebsiteRequestState, WebsiteRequestStatus } from "../types";

// Chip labels and tones for company, subscription and enforcement states
// (Figma Status Chip: success for live, info for not-yet, danger for
// suspensions, warning for money trouble).
export const COMPANY_STATUS_META: Record<CompanyAccountStatus, { label: string; short: string; tone: Tone }> = {
  active: { label: "Active", short: "Active", tone: "success" },
  pending: { label: "Pending setup", short: "Pending", tone: "info" },
  "suspended-admin": { label: "Suspended by admin", short: "Suspended", tone: "danger" },
  "suspended-nonpayment": { label: "Suspended · non-payment", short: "Suspended", tone: "warning" },
  closed: { label: "Closed", short: "Closed", tone: "neutral" },
};

export const SUBSCRIPTION_STATE_META: Record<SubscriptionState, { label: string; tone: Tone }> = {
  "not-started": { label: "Not started", tone: "neutral" },
  trial: { label: "Trial", tone: "info" },
  paid: { label: "Paid", tone: "success" },
  ended: { label: "Unpaid", tone: "danger" },
  "no-end-date": { label: "No end date", tone: "neutral" },
  none: { label: "No plan", tone: "neutral" },
};

export const ENFORCEMENT_KIND_META: Record<EnforcementKind, { label: string; tone: Tone }> = {
  suspended: { label: "Suspended", tone: "danger" },
  reactivated: { label: "Reactivated", tone: "success" },
  "suspended-nonpayment": { label: "Suspended · non-payment", tone: "warning" },
  "reactivated-payment": { label: "Reactivated · paid", tone: "success" },
  closed: { label: "Closed · data deleted", tone: "neutral" },
  warning: { label: "Warning", tone: "info" },
};

export const WEBSITE_REQUEST_STATUS_META: Record<WebsiteRequestStatus, { label: string; tone: Tone; description: string }> = {
  requested: { label: "Requested", tone: "info", description: "Waiting for the team to start the build." },
  "in-progress": { label: "In progress", tone: "warning", description: "The team is building the site." },
  review: { label: "Owner review", tone: "neutral", description: "A preview went to the company; waiting for their approval." },
};

// Open and closed states, for chips on the request page.
export const WEBSITE_REQUEST_STATE_META: Record<WebsiteRequestState, { label: string; tone: Tone; description: string }> = {
  ...WEBSITE_REQUEST_STATUS_META,
  published: { label: "Published", tone: "success", description: "The site is live; the request is closed." },
  cancelled: { label: "Cancelled", tone: "neutral", description: "The company cancelled the request." },
};

export const WEBSITE_REQUEST_EVENT_LABELS: Record<WebsiteRequestEvent["kind"], string> = {
  requested: "Requested",
  updated: "Request changed",
  cancelled: "Cancelled by the company",
  assigned: "Assignment changed",
  "status-changed": "Status changed",
};

// History entries can be a year old (non-payment → closed). Recent entries read
// relatively ("Today, 09:00 AM"); anything from another year keeps its year.
export function formatHistoryDateTime(iso: string, now: Date) {
  const year = (d: Date) => new Intl.DateTimeFormat("en-GB", { year: "numeric", timeZone: "Asia/Colombo" }).format(d);
  return year(new Date(iso)) === year(now) ? formatRelativeDateTime(iso, now) : formatDateTime(iso);
}
