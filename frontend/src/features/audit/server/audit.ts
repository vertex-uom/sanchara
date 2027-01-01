import "server-only";
import { ApiError as RequestError } from "@/lib/api-client/server";
import { staffFetch } from "@/lib/auth/current-staff";
import type { AuditFilters } from "../audit-params";
import type { AuditPage, AuditRecord } from "../types";

// The Audit Trail comes from the API: /v1/properties/{id}/audit. Filtering,
// counting and paging happen there (page size 25, Sri Lanka calendar days).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const auditPath = (propertyId: string) =>
  `/v1/properties/${encodeURIComponent(propertyId)}/audit`;

export async function getAuditPage(
  propertyId: string,
  filters: AuditFilters,
): Promise<AuditPage> {
  const query = new URLSearchParams({
    from: filters.from,
    to: filters.to,
    page: String(filters.page),
  });
  if (filters.category) query.set("category", filters.category);
  // A person id that can't be one (an old or edited link) is ignored, like other bad filters.
  if (filters.staffId && UUID.test(filters.staffId))
    query.set("staffId", filters.staffId);
  if (filters.role) query.set("role", filters.role);
  if (filters.action) query.set("action", filters.action);
  if (filters.q) query.set("q", filters.q);
  return staffFetch<AuditPage>(`${auditPath(propertyId)}?${query}`);
}

// Null when it doesn't exist, belongs elsewhere, or isn't an Audit Trail record.
export async function getAuditEntry(
  propertyId: string,
  id: string,
): Promise<AuditRecord | null> {
  if (!UUID.test(id)) return null;
  try {
    const { entry } = await staffFetch<{ entry: AuditRecord }>(
      `${auditPath(propertyId)}/${encodeURIComponent(id)}`,
    );
    return entry;
  } catch (error) {
    if (error instanceof RequestError && error.status === 404) return null;
    throw error;
  }
}
