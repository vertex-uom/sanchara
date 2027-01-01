import "server-only";
import { cache } from "react";
import { ApiError } from "@/lib/api-client/server";
import { adminFetch } from "@/lib/auth/admin";
import { colomboDateKey, formatDateOnly } from "@/lib/format/dates";
import type { AccountKpi, CompanyAccount, CompanyAccountDetail, CompanyAccountStatus, CompanyBilling, CompanyFilters, EnforcementEntry, Paged, SubscriptionState } from "../types";

// Accounts & Enforcement from the API (/v1/admin/companies, /v1/admin/enforcement).

type ApiStatus = "active" | "pending-setup" | "suspended-by-admin" | "suspended-non-payment";

type ApiCompanyRow = {
  id: string;
  name: string;
  subdomain: string;
  location: string;
  plan: { code: string; name: string } | null;
  propertyCount: number;
  staffCount: number;
  status: ApiStatus;
  joinedAt: string;
};

type ApiCompanyDetail = ApiCompanyRow & {
  legalName: string | null;
  registrationNo: string | null;
  owner: { name: string; email: string; phone: string | null; status: string } | null;
  subscription: { status: string; planName: string; startedAt: string } | null;
  billing: (CompanyBilling & { state: Exclude<SubscriptionState, "none"> }) | null;
  properties: { id: string; name: string; city: string; status: string }[];
  staff: { owners: number; managers: number; frontDesk: number };
  siteHosts: string[];
  websiteRequestId: string | null;
  history: EnforcementEntry[];
};

const STATUSES: Record<ApiStatus, CompanyAccountStatus> = {
  active: "active",
  "pending-setup": "pending",
  "suspended-by-admin": "suspended-admin",
  "suspended-non-payment": "suspended-nonpayment",
};

const STATUS_FILTERS: Partial<Record<CompanyFilters["status"], string>> = {
  active: "active",
  pending: "pending-setup",
  suspended: "suspended",
  "suspended-admin": "suspended-by-admin",
  "suspended-nonpayment": "suspended-non-payment",
};

function joinedAfter(period: CompanyFilters["period"]): string | null {
  const now = Date.now();
  if (period === "7d") return new Date(now - 7 * 864e5).toISOString();
  if (period === "30d") return new Date(now - 30 * 864e5).toISOString();
  if (period === "month") {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Colombo", year: "numeric", month: "2-digit" }).format(now);
    return new Date(`${today}-01T00:00:00+05:30`).toISOString();
  }
  return null;
}

function toAccount(row: ApiCompanyRow): CompanyAccount {
  return {
    id: row.id,
    name: row.name,
    location: row.location || "—",
    plan: row.plan?.name ?? "No plan",
    propertyCount: row.propertyCount,
    staffCount: row.staffCount,
    status: STATUSES[row.status],
    // "2026-10-30": the Colombo date the company joined.
    joinedAt: colomboDateKey(new Date(row.joinedAt)),
  };
}

// The chip and the line under the plan name.
function subscriptionOf({ billing }: ApiCompanyDetail): CompanyAccountDetail["subscription"] {
  if (!billing) return { state: "none", detail: "No plan chosen yet" };
  const { state, trialDays, trialEndsOn, paidUntil } = billing;
  const day = (date: string | null) => (date ? formatDateOnly(date) : "");
  const details: Record<typeof state, string> = {
    "not-started": trialDays > 0 ? `${trialDays}-day trial starts when the Owner accepts the invite` : "No trial · locked until the first payment is recorded",
    trial: `On trial until ${day(trialEndsOn)}`,
    paid: `Paid until ${day(paidUntil)}`,
    ended: paidUntil ? `Paid time ended on ${day(paidUntil)}` : trialDays > 0 ? `Trial ended on ${day(trialEndsOn)}` : "No trial · nothing paid yet",
    "no-end-date": "No trial or payment on record · access has no end date",
  };
  return { state, detail: details[state] };
}

export async function listCompanies(filters: CompanyFilters): Promise<Paged<CompanyAccount>> {
  const query = new URLSearchParams();
  if (filters.q.trim()) query.set("q", filters.q.trim());
  const status = STATUS_FILTERS[filters.status];
  if (status) query.set("status", status);
  if (filters.plan) query.set("plan", filters.plan);
  if (filters.region) query.set("town", filters.region);
  const after = joinedAfter(filters.period);
  if (after) query.set("joinedAfter", after);
  if (filters.sort !== "newest") query.set("sort", filters.sort);
  if (filters.page > 1) query.set("page", String(filters.page));
  const result = await adminFetch<Paged<ApiCompanyRow>>(`/v1/admin/companies${query.size ? `?${query}` : ""}`);
  return { ...result, items: result.items.map(toAccount) };
}

// Towns (the Region filter) and plans.
export async function getCompanyFilterOptions(): Promise<{ regions: string[]; plans: { code: string; name: string }[] }> {
  const { towns, plans } = await adminFetch<{ towns: string[]; plans: { code: string; name: string }[] }>("/v1/admin/companies/options");
  return { regions: towns, plans };
}

// Null when the id isn't a company.
export async function getCompany(id: string): Promise<CompanyAccountDetail | null> {
  let company: ApiCompanyDetail;
  try {
    company = (await adminFetch<{ company: ApiCompanyDetail }>(`/v1/admin/companies/${encodeURIComponent(id)}`)).company;
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) return null;
    throw error;
  }
  return {
    ...toAccount(company),
    legalName: company.legalName ?? "—",
    registrationNo: company.registrationNo ?? "—",
    ownerName: company.owner ? `${company.owner.name}${company.owner.status === "invited" ? " (invited)" : ""}` : "—",
    contact: company.owner ? [company.owner.email, company.owner.phone].filter(Boolean).join(" · ") : "—",
    siteHosts: company.siteHosts,
    subscription: subscriptionOf(company),
    billing: company.billing,
    properties: company.properties.map((property) => property.name),
    staff: company.staff,
    websiteRequestId: company.websiteRequestId,
    history: company.history,
  };
}

export async function listEnforcementLogPage(page: number): Promise<Paged<EnforcementEntry>> {
  return adminFetch<Paged<EnforcementEntry>>(`/v1/admin/enforcement${page > 1 ? `?page=${page}` : ""}`);
}

// GET /v1/admin/companies/summary.
type AccountsSummary = {
  total: number;
  active: number;
  pendingSetup: number;
  suspendedByAdmin: number;
  suspendedNonPayment: number;
  joinedLast30Days: number;
  enforcementEntries: number;
  // Open requests; dueSoon = due within 48 hours or overdue.
  websiteRequests: { open: number; dueSoon: number };
};

// Every count the Accounts tab shows. One API call per request, shared by the
// section tabs, the KPIs and the Overview work queue.
export const getAccountsSummary = cache((): Promise<AccountsSummary> => adminFetch<AccountsSummary>("/v1/admin/companies/summary"));

export async function getAccountKpis(): Promise<AccountKpi[]> {
  const summary = await getAccountsSummary();
  const requests = summary.websiteRequests;
  const suspended = summary.suspendedByAdmin + summary.suspendedNonPayment;
  const activeShare = summary.total ? Math.round((summary.active / summary.total) * 100) : 0;
  return [
    { key: "companies", count: summary.total, chip: null, note: `${summary.active} active · ${summary.pendingSetup} pending · ${suspended} suspended` },
    { key: "active", count: summary.active, chip: { label: `${activeShare}%`, tone: "success" }, note: `${summary.joinedLast30Days} joined in the last 30 days` },
    {
      key: "suspended",
      count: suspended,
      chip: summary.suspendedByAdmin ? { label: `${summary.suspendedByAdmin} by admin`, tone: "danger" } : null,
      note: `${summary.suspendedNonPayment} for non-payment · access restored on payment`,
    },
    { key: "website-requests", count: requests.open, chip: requests.dueSoon > 0 ? { label: `${requests.dueSoon} due in 48h`, tone: "warning" } : null, note: "Sent from the Back Office" },
  ];
}
