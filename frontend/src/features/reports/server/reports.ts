import "server-only";
import { staffFetch } from "@/lib/auth/current-staff";
import { ALL_ROOM_TYPES } from "../config";
import type { ReportFilters } from "../report-filters";
import type { ReportsData } from "../types";

// The Reports page from the API: /v1/properties/{id}/reports (Owner only).
// Which reports show depends on the plan; figures are worked out there.
export async function getReports(
  propertyId: string,
  { from, to, roomType }: Pick<ReportFilters, "from" | "to" | "roomType">,
): Promise<ReportsData> {
  const query = new URLSearchParams({ from, to });
  if (roomType !== ALL_ROOM_TYPES) query.set("roomType", roomType);
  return staffFetch<ReportsData>(
    `/v1/properties/${encodeURIComponent(propertyId)}/reports?${query}`,
  );
}
