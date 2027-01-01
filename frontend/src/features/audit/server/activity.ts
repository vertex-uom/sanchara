import "server-only";
import { ApiError as RequestError } from "@/lib/api-client/server";
import { staffFetch } from "@/lib/auth/current-staff";
import type { AuditEntry } from "../types";

// Overview's "Recent activity" from the API: /v1/properties/{id}/activity,
// newest first. Owner and Manager only: Front Desk (which shows the Manager
// layout until its own design arrives) gets an empty list, not an error.
export async function getRecentActivity(
  propertyId: string,
  limit = 3,
): Promise<AuditEntry[]> {
  try {
    const { entries } = await staffFetch<{ entries: AuditEntry[] }>(
      `/v1/properties/${encodeURIComponent(propertyId)}/activity?limit=${limit}`,
    );
    return entries;
  } catch (error) {
    if (error instanceof RequestError && error.status === 403) return [];
    throw error;
  }
}
