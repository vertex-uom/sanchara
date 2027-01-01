import "server-only";
import { ApiError as RequestError } from "@/lib/api-client/server";
import { staffFetch } from "@/lib/auth/current-staff";
import type { KpiKey, KpiPeriod } from "../config";
import type { Kpi } from "../types";

// One KPI card from the API: /v1/properties/{id}/kpis/{key}?period=...
// Owner and Manager only. Front Desk (which shows the Manager layout until its
// own design arrives) gets an empty card ("–"), not an error.
export async function getKpi(
  propertyId: string,
  key: KpiKey,
  period: KpiPeriod,
): Promise<Kpi> {
  try {
    return await staffFetch<Kpi>(
      `/v1/properties/${encodeURIComponent(propertyId)}/kpis/${key}?period=${period}`,
    );
  } catch (error) {
    if (error instanceof RequestError && error.status === 403) {
      return {
        key,
        period,
        value: { kind: "money", amounts: [] },
        change: null,
        series: [],
      };
    }
    throw error;
  }
}
