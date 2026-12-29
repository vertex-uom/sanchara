import { z } from "zod";
import { cleanPhone, phoneError, PHONE_MESSAGES } from "@/lib/forms/phone";

// May be empty; spaces, dashes and brackets are dropped before the E.164 check.
const phone = z
  .string()
  .transform(cleanPhone)
  .refine((value) => !phoneError(value, "international"), PHONE_MESSAGES.international);

// Rules for the form (client) and the Server Action, matching the API's
// UpdateProfileDto. The API still validates everything again.
export const profileSchema = z.object({
  fullName: z.string().trim().min(1, "Enter your full name.").max(120, "Use at most 120 characters."),
  mobile: phone,
  whatsapp: phone,
  // "" = not chosen, sent as null.
  residency: z.enum(["", "resident", "non-resident"], "Choose a rate type.").transform((value) => value || null),
});
