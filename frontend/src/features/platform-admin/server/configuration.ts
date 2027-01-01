import "server-only";
import { cache } from "react";
import { adminFetch } from "@/lib/auth/admin";
import { appHosts } from "@/lib/tenant/hosts";
import type { CustomDomain, CustomDomainStatus, DomainSettings, Paged, PlanDefinition, ReservedSubdomain, WebsiteTemplate } from "../types";

// Platform Configuration through the API (GET /v1/admin/configuration): plans
// from `subscriptions`, domain rules from `domains`, templates from `website`.

type ConfigurationResponse = {
  plans: PlanDefinition[];
  domains: { platformDomain: string; reserved: ReservedSubdomain[] };
  websiteTemplates: WebsiteTemplate[];
};

// One call per page render, shared by the tab counts and the active tab.
const getConfiguration = cache((): Promise<ConfigurationResponse> => adminFetch<ConfigurationResponse>("/v1/admin/configuration"));

export async function getPlans(): Promise<PlanDefinition[]> {
  return (await getConfiguration()).plans;
}

// The platform domain and reserved subdomains are the API's rules; the app
// hosts are this web app's own routing (lib/tenant/hosts.ts).
export async function getDomainSettings(): Promise<DomainSettings> {
  return { ...(await getConfiguration()).domains, ...appHosts() };
}

export async function listWebsiteTemplates(): Promise<WebsiteTemplate[]> {
  return (await getConfiguration()).websiteTemplates;
}

// --- Custom domains ---------------------------------------------------------------

export const CUSTOM_DOMAIN_PAGE_SIZE = 8;

// TODO(domains): companies can't add a custom domain yet and the API has none
// to list. Replace these two with the platform-admin API calls when it does;
// the return types stay the same.
export async function listCustomDomains(page: number): Promise<Paged<CustomDomain>> {
  return { items: [], total: 0, page, pageSize: CUSTOM_DOMAIN_PAGE_SIZE };
}

export async function getCustomDomainCounts(): Promise<Record<CustomDomainStatus, number> & { all: number }> {
  return { all: 0, verified: 0, pending: 0, failed: 0 };
}
