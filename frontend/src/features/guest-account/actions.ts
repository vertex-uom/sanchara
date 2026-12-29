"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { ApiError, apiFetch } from "@/lib/api-client/server";
import { readGuestToken } from "@/lib/auth/guest-session";
import { withReturnTo } from "@/lib/auth/return-to";
import { fieldErrorsFrom } from "@/lib/forms/field-errors";
import type { ProfileFormState } from "./form-state";
import { profileSchema } from "./schema";

const SIGN_IN = withReturnTo("/sign-in", "/account");

// Saves the traveller's details (PATCH /v1/me). An empty number removes it.
export async function updateProfile(_previous: ProfileFormState, formData: FormData): Promise<ProfileFormState> {
  const read = (name: string) => String(formData.get(name) ?? "");
  const values = { fullName: read("fullName"), mobile: read("mobile"), whatsapp: read("whatsapp"), residency: read("residency") };
  const parsed = profileSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: fieldErrorsFrom(parsed.error), values };

  const token = await readGuestToken();
  if (!token) redirect(SIGN_IN);
  try {
    await apiFetch("/v1/me", { method: "PATCH", token, body: parsed.data });
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    // The session ended while the form was open.
    if (error.status === 401) redirect(SIGN_IN);
    if (error.status === 400 && Object.keys(error.fieldErrors).length > 0) {
      const fieldErrors = Object.fromEntries(Object.entries(error.fieldErrors).map(([field, messages]) => [field, messages[0]]));
      return { fieldErrors, values };
    }
    return { message: "Your details couldn't be saved. Please try again.", values };
  }
  // The page and the header both show the name.
  refresh();
  return { saved: true };
}
