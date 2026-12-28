import "server-only";
import { apiError, type ApiError } from "@/lib/api-client/errors";
import { ApiError as RequestError } from "@/lib/api-client/server";
import { staffFetch } from "@/lib/auth/current-staff";
import type {
  RatePlan,
  RatesView,
  Residency,
  RoomTypeOption,
  Season,
  TaxLine,
} from "../types";
import type { RateUpdate } from "../validation";

// Rates, plans, seasons and taxes come from the API:
// /v1/properties/{id}/rates, /rate-plans, /seasons and /v1/tax-lines.

// TEMPORARY: room types come from the room-types API once it exists. The rates
// API stores prices against these keys until then.
const ROOM_TYPES: RoomTypeOption[] = [
  { id: "deluxe", name: "Deluxe" },
  { id: "standard", name: "Standard" },
];

// GET /rates: minor units per room type and column ("base" or a season id).
type RatesResponse = {
  planId: string;
  currency: string;
  version: number;
  plans: RatePlan[];
  amounts: Record<string, Record<string, number>>;
};

const propertyPath = (propertyId: string) =>
  `/v1/properties/${encodeURIComponent(propertyId)}`;
const seasonsPath = (propertyId: string) =>
  `${propertyPath(propertyId)}/seasons`;

// The API's refusal as an ApiError for the form (first message per field).
function toFormError(error: unknown): ApiError {
  if (!(error instanceof RequestError)) throw error;
  const fieldErrors = Object.fromEntries(
    Object.entries(error.fieldErrors).map(([field, messages]) => [
      field,
      messages[0],
    ]),
  );
  return apiError(error.status, error.code, error.message, fieldErrors);
}

async function change(
  path: string,
  method: "POST" | "PUT" | "DELETE",
  body?: unknown,
): Promise<ApiError | null> {
  try {
    await staffFetch(path, { method, body });
    return null;
  } catch (error) {
    return toFormError(error);
  }
}

// The grid for one plan and residency. An unknown plan falls back to the first.
export async function getRates(
  propertyId: string,
  planId: string | null,
  residency: Residency,
): Promise<RatesView & { planId: string }> {
  const query = new URLSearchParams({
    residency,
    ...(planId ? { planId } : {}),
  });
  const [rates, seasons] = await Promise.all([
    staffFetch<RatesResponse>(`${propertyPath(propertyId)}/rates?${query}`),
    getSeasons(propertyId),
  ]);
  // Season columns follow the API's seasons; a new season has no amounts yet.
  const grid = Object.fromEntries(
    ROOM_TYPES.map((roomType) => [
      roomType.id,
      Object.fromEntries(
        ["base", ...seasons.map((season) => season.id)].map((column) => {
          const minor = rates.amounts[roomType.id]?.[column];
          return [
            column,
            minor == null
              ? null
              : { amountMinor: minor, currency: rates.currency },
          ];
        }),
      ),
    ]),
  );
  return {
    roomTypes: ROOM_TYPES,
    plans: rates.plans,
    seasons,
    grid,
    currency: rates.currency,
    version: rates.version,
    planId: rates.planId,
  };
}

// Earliest first (the API sorts them).
export async function getSeasons(propertyId: string): Promise<Season[]> {
  const { seasons } = await staffFetch<{ seasons: Season[] }>(
    seasonsPath(propertyId),
  );
  return seasons;
}

export async function getTaxLines(): Promise<TaxLine[]> {
  const { taxLines } = await staffFetch<{ taxLines: TaxLine[] }>(
    "/v1/tax-lines",
  );
  return taxLines;
}

// The API refuses a stale version with 409 STALE.
export async function updateRates(
  propertyId: string,
  planId: string,
  residency: Residency,
  version: number,
  update: RateUpdate,
): Promise<ApiError | null> {
  return change(`${propertyPath(propertyId)}/rates`, "PUT", {
    planId,
    residency,
    version,
    amounts: update,
  });
}

// Copies another plan's rates when asked, so a meal plan can start from Standard.
export async function createPlan(
  propertyId: string,
  input: { name: string; description: string; copyFrom: string | null },
): Promise<{ id: string } | ApiError> {
  try {
    const { plan } = await staffFetch<{ plan: RatePlan }>(
      `${propertyPath(propertyId)}/rate-plans`,
      { method: "POST", body: input },
    );
    return { id: plan.id };
  } catch (error) {
    return toFormError(error);
  }
}

export async function getPlanNames(propertyId: string) {
  const { plans } = await staffFetch<{ plans: RatePlan[] }>(
    `${propertyPath(propertyId)}/rate-plans`,
  );
  return plans.map((plan) => plan.name);
}

export async function getOtherSeasons(
  propertyId: string,
  exceptId: string | null,
) {
  return (await getSeasons(propertyId)).filter(
    (season) => season.id !== exceptId,
  );
}

// Adds when seasonId is null, otherwise edits. The API re-checks overlap and names.
export async function saveSeason(
  propertyId: string,
  seasonId: string | null,
  input: Omit<Season, "id">,
): Promise<ApiError | null> {
  const path = seasonId
    ? `${seasonsPath(propertyId)}/${encodeURIComponent(seasonId)}`
    : seasonsPath(propertyId);
  return change(path, seasonId ? "PUT" : "POST", input);
}

// Those dates then use the base rate; the API deletes the season's prices too.
export async function deleteSeason(
  propertyId: string,
  seasonId: string,
): Promise<ApiError | null> {
  return change(
    `${seasonsPath(propertyId)}/${encodeURIComponent(seasonId)}`,
    "DELETE",
  );
}
