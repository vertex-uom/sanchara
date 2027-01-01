import "server-only";
import { cache } from "react";
import { apiError, type ApiError } from "@/lib/api-client/errors";
import { ApiError as RequestError } from "@/lib/api-client/server";
import { staffFetch } from "@/lib/auth/current-staff";
import type {
  PropertyImage,
  PropertySettings,
  PropertyStatus,
  PropertySummary,
  SettingsSection,
} from "../types";
import type { SectionValue } from "../validation";

// What the API returns (GET /v1/properties, GET /v1/properties/:id/settings).
type ApiPropertySummary = PropertySummary & { status: PropertyStatus };
type ApiPropertySettings = Omit<
  PropertySettings,
  "imageUrl" | "logoUrl" | "images" | "coverImageId"
>;

// The logo and gallery come from the API (/v1/properties/{id}/media); images
// are served by the API at paths the browser loads from NEXT_PUBLIC_API_URL.
type ApiMedia = {
  logoUrl: string | null;
  images: PropertyImage[];
  coverImageId: string | null;
};

// "/v1/media/…" as a URL the browser can load.
const browserUrl = (path: string | null) =>
  path
    ? new URL(
        path,
        process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000",
      ).toString()
    : null;

function forBrowser(media: ApiMedia): ApiMedia {
  return {
    logoUrl: browserUrl(media.logoUrl),
    images: media.images.map((image) => ({
      ...image,
      url: browserUrl(image.url)!,
    })),
    coverImageId: media.coverImageId,
  };
}

// The cover photo, else the logo, stands in for the property.
function thumbnail(media: ApiMedia) {
  return (
    media.images.find((image) => image.id === media.coverImageId)?.url ??
    media.logoUrl
  );
}

// API failures as the form's error shape (first message per field).
function toFormError(error: unknown): ApiError {
  if (!(error instanceof RequestError)) throw error;
  const fieldErrors = Object.fromEntries(
    Object.entries(error.fieldErrors).map(([field, messages]) => [
      field,
      messages[0],
    ]),
  );
  if (error.code === "VALIDATION_FAILED")
    return apiError(
      422,
      error.code,
      "Fix the highlighted fields, then save again.",
      fieldErrors,
    );
  return apiError(error.status, error.code, error.message, fieldErrors);
}

const settingsPath = (propertyId: string) =>
  `/v1/properties/${encodeURIComponent(propertyId)}`;

// The signed-in user's company properties, oldest first. Once per request.
export const getCompanyProperties = cache(
  async (): Promise<PropertySummary[]> => {
    const { properties } = await staffFetch<{
      properties: ApiPropertySummary[];
    }>("/v1/properties");
    return properties.map(({ id, name, town, country, imageUrl }) => ({
      id,
      name,
      town,
      country,
      imageUrl: browserUrl(imageUrl),
    }));
  },
);

// Owner only (the API refuses everyone else). Null when the property isn't the company's.
export async function getPropertySettings(
  propertyId: string,
): Promise<PropertySettings | null> {
  try {
    const [{ property }, apiMedia] = await Promise.all([
      staffFetch<{ property: ApiPropertySettings }>(
        `${settingsPath(propertyId)}/settings`,
      ),
      staffFetch<ApiMedia>(`${settingsPath(propertyId)}/media`),
    ]);
    const media = forBrowser(apiMedia);
    return { ...property, ...media, imageUrl: thumbnail(media) };
  } catch (error) {
    if (
      error instanceof RequestError &&
      (error.status === 404 || error.status === 400)
    )
      return null;
    throw error;
  }
}

// Saves one "Edit settings" tab. Images saves captions only.
export async function updateSection<S extends SettingsSection>(
  propertyId: string,
  version: number,
  section: S,
  value: SectionValue[S],
): Promise<ApiError | null> {
  if (section === "images")
    return saveCaptions(propertyId, value as SectionValue["images"]);
  const body = section === "amenities" ? { amenities: value } : value;
  try {
    await staffFetch(`${settingsPath(propertyId)}/settings/${section}`, {
      method: "PUT",
      body: { ...body, version },
    });
    return null;
  } catch (error) {
    return toFormError(error);
  }
}

export async function setPropertyStatus(
  propertyId: string,
  status: PropertyStatus,
): Promise<ApiError | null> {
  try {
    await staffFetch(`${settingsPath(propertyId)}/status`, {
      method: "PUT",
      body: { status },
    });
    return null;
  } catch (error) {
    return toFormError(error);
  }
}

// One media change through the API (Owner, same company; the API checks).
async function mediaChange(
  propertyId: string,
  path: string,
  method: "POST" | "PUT" | "DELETE",
  body?: unknown,
): Promise<ApiError | null> {
  try {
    await staffFetch(`${settingsPath(propertyId)}/media/${path}`, {
      method,
      body,
    });
    return null;
  } catch (error) {
    return toFormError(error);
  }
}

// A file upload: the image in the "file" field.
function uploadForm(file: { bytes: ArrayBuffer; type: string }) {
  const form = new FormData();
  form.append("file", new Blob([file.bytes], { type: file.type }), "upload");
  return form;
}

function saveCaptions(propertyId: string, captions: Record<string, string>) {
  return mediaChange(propertyId, "captions", "PUT", { captions });
}

export function setPropertyLogo(
  propertyId: string,
  logo: { bytes: ArrayBuffer; type: string } | null,
) {
  return logo
    ? mediaChange(propertyId, "logo", "PUT", uploadForm(logo))
    : mediaChange(propertyId, "logo", "DELETE");
}

// The first photo becomes the cover; the API refuses past the gallery limit (LIMIT).
export function addPropertyImage(
  propertyId: string,
  file: { bytes: ArrayBuffer; type: string },
) {
  return mediaChange(propertyId, "images", "POST", uploadForm(file));
}

// Removing the cover makes the next photo the cover.
export function removePropertyImage(propertyId: string, imageId: string) {
  return mediaChange(
    propertyId,
    `images/${encodeURIComponent(imageId)}`,
    "DELETE",
  );
}

export function setCoverImage(propertyId: string, imageId: string) {
  return mediaChange(propertyId, "cover", "PUT", { imageId });
}
