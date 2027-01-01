import "server-only";
import { apiError, type ApiError } from "@/lib/api-client/errors";
import { ApiError as RequestError } from "@/lib/api-client/server";
import { staffFetch } from "@/lib/auth/current-staff";
import type { PackageFilters } from "../package-params";
import type { PackageDetail, PackageList } from "../types";
import type { NewPackage, ValidPackage } from "../validation";

// Packages come from the API: /v1/properties/{id}/packages. Totals (and the
// USD figure) are worked out there; room availability stays null until the
// availability module answers it.

const packagesPath = (propertyId: string) =>
  `/v1/properties/${encodeURIComponent(propertyId)}/packages`;
const packagePath = (propertyId: string, packageId: string) =>
  `${packagesPath(propertyId)}/${encodeURIComponent(packageId)}`;

// The API's refusal as an ApiError for the editor: first message per field,
// with the API's "priceMinor" keyed as the editor's "price" field.
function toFormError(error: unknown): ApiError {
  if (!(error instanceof RequestError)) throw error;
  const fieldErrors = Object.fromEntries(
    Object.entries(error.fieldErrors).map(([field, messages]) => [
      field.replace(/\.priceMinor$/, ".price"),
      messages[0],
    ]),
  );
  return apiError(error.status, error.code, error.message, fieldErrors);
}

export async function listPackages(
  propertyId: string,
  { status, q }: PackageFilters,
): Promise<PackageList> {
  const query = new URLSearchParams({
    ...(status ? { status } : {}),
    ...(q ? { q } : {}),
  });
  return staffFetch<PackageList>(
    `${packagesPath(propertyId)}${query.size ? `?${query}` : ""}`,
  );
}

// Null when it doesn't exist (or belongs to another property).
export async function getPackage(
  propertyId: string,
  packageId: string,
): Promise<PackageDetail | null> {
  try {
    const { package: detail } = await staffFetch<{ package: PackageDetail }>(
      packagePath(propertyId, packageId),
    );
    return detail;
  } catch (error) {
    if (error instanceof RequestError && error.status === 404) return null;
    throw error;
  }
}

// New packages start as a draft with an empty first day.
export async function createPackage(
  propertyId: string,
  input: NewPackage,
): Promise<{ id: string }> {
  const { package: created } = await staffFetch<{ package: PackageDetail }>(
    packagesPath(propertyId),
    { method: "POST", body: input },
  );
  return { id: created.id };
}

export async function deletePackage(
  propertyId: string,
  packageId: string,
): Promise<ApiError | null> {
  try {
    await staffFetch(packagePath(propertyId, packageId), { method: "DELETE" });
    return null;
  } catch (error) {
    return toFormError(error);
  }
}

// Replaces the package's details and itinerary. Ids the API doesn't know (new
// rows from the editor) get fresh ones. A stale version is refused with 409 STALE.
export async function updatePackage(
  propertyId: string,
  packageId: string,
  version: number,
  input: ValidPackage,
): Promise<ApiError | null> {
  const body = {
    version,
    name: input.name,
    tagline: input.tagline,
    status: input.status,
    nights: input.nights,
    days: input.days.map((day) => ({
      ...(day.id ? { id: day.id } : {}),
      title: day.title,
      note: day.note,
      items: day.items.map((item) => ({
        ...(item.id ? { id: item.id } : {}),
        kind: item.kind,
        name: item.name,
        description: item.description,
        payment: item.payment,
        priceMinor: item.priceRupees === null ? null : item.priceRupees * 100,
      })),
    })),
  };
  try {
    await staffFetch(packagePath(propertyId, packageId), {
      method: "PUT",
      body,
    });
    return null;
  } catch (error) {
    return toFormError(error);
  }
}
