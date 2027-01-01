import "server-only";
import { ApiError as RequestError } from "@/lib/api-client/server";
import { staffFetch } from "@/lib/auth/current-staff";
import type { AttentionItem } from "../types";

// The Overview's "Needs attention" from the API: /v1/properties/{id}/attention.
// Owner and Manager only; Front Desk (Manager layout for now) gets an empty list.
export async function getAttentionItems(
  propertyId: string,
): Promise<AttentionItem[]> {
  try {
    const { items } = await staffFetch<{ items: AttentionItem[] }>(
      `/v1/properties/${encodeURIComponent(propertyId)}/attention`,
    );
    return items;
  } catch (error) {
    if (error instanceof RequestError && error.status === 403) return [];
    throw error;
  }
}
