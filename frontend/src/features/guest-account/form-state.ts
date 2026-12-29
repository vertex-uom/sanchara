import type { FieldErrors } from "@/lib/forms/field-errors";

// Result of the profile Server Action. `values` re-fills the fields after an error.
export type ProfileFormState = {
  message?: string;
  fieldErrors?: FieldErrors;
  values?: { fullName: string; mobile: string; whatsapp: string; residency: string };
  saved?: boolean;
};

export const initialProfileState: ProfileFormState = {};
