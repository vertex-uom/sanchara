import "server-only";
import { apiError, type ApiError } from "@/lib/api-client/errors";
import { ApiError as RequestError } from "@/lib/api-client/server";
import { staffFetch } from "@/lib/auth/current-staff";
import type {
  Invoice,
  SubscriptionDetails,
  SubscriptionSummary,
} from "../types";

// The company subscription comes from the API: /v1/subscription. Plan names,
// prices, limits and features are configured there; plan changes take effect
// at the next renewal. Payment itself belongs to billing (not built yet).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toApiError(error: unknown): ApiError {
  if (!(error instanceof RequestError)) throw error;
  return apiError(error.status, error.code, error.message);
}

async function act(path: string, body: unknown = {}): Promise<ApiError | null> {
  try {
    await staffFetch(path, { method: "POST", body });
    return null;
  } catch (error) {
    return toApiError(error);
  }
}

export async function getSubscription(): Promise<SubscriptionDetails> {
  const { subscription } = await staffFetch<{
    subscription: SubscriptionDetails;
  }>("/v1/subscription");
  return subscription;
}

// Overview card and sidebar plan card (every staff role).
export async function getSubscriptionSummary(): Promise<SubscriptionSummary> {
  return staffFetch<SubscriptionSummary>("/v1/subscription/summary");
}

// Null when it doesn't exist or belongs to another company.
export async function getInvoice(id: string): Promise<Invoice | null> {
  if (!UUID.test(id)) return null;
  try {
    const { invoice } = await staffFetch<{ invoice: Invoice }>(
      `/v1/subscription/invoices/${encodeURIComponent(id)}`,
    );
    return invoice;
  } catch (error) {
    if (error instanceof RequestError && error.status === 404) return null;
    throw error;
  }
}

// Takes effect at the next renewal; choosing the current plan drops a pending
// change. The API refuses a plan that can't hold today's usage (OVER_LIMIT).
export async function changePlan(planId: string): Promise<ApiError | null> {
  return act("/v1/subscription/plan", { planId });
}

// The plan stays usable until the renewal date.
export async function cancelSubscription(): Promise<ApiError | null> {
  return act("/v1/subscription/cancel");
}

// Undoes a cancellation before the access date.
export async function reactivateSubscription(): Promise<ApiError | null> {
  return act("/v1/subscription/reactivate");
}
