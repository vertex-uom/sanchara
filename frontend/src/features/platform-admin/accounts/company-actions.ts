"use server";

import { revalidatePath } from "next/cache";
import { ApiError } from "@/lib/api-client/server";
import { adminFetch } from "@/lib/auth/admin";

// Result of a company action; the dialog closes on ok.
export type CompanyActionResult = { ok: true } | { ok: false; message: string };

const COMPANY_ID = /^[0-9a-f-]{36}$/i;
// Refusals whose message the API wrote for the admin to read.
const EXPLAINED = ["INVALID_STATUS", "CONFLICT", "NOT_FOUND", "NO_SUBSCRIPTION", "API_UNREACHABLE"];

// Sends one change to a company, then refreshes the Accounts pages.
async function change(id: string, method: "POST" | "PUT", action: string, body: Record<string, unknown>): Promise<CompanyActionResult> {
  if (!COMPANY_ID.test(id)) return { ok: false, message: "That company no longer exists." };
  try {
    await adminFetch(`/v1/admin/companies/${id}/${action}`, { method, body });
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    const field = Object.values(error.fieldErrors)[0]?.[0];
    if (field) return { ok: false, message: field };
    if (EXPLAINED.includes(error.code)) return { ok: false, message: error.message };
    return { ok: false, message: "Something went wrong. Please try again." };
  }
  revalidatePath("/admin/accounts", "layout");
  return { ok: true };
}

// `reason` is the chosen category plus the note, e.g. "Fraud · chargeback pattern".
export async function suspendCompany(id: string, reason: string) {
  return change(id, "POST", "suspend", { reason });
}

export async function reactivateCompany(id: string, reason: string) {
  return change(id, "POST", "reactivate", { reason });
}

// A payment the platform team received: `months` more paid time for the company.
export async function recordPayment(id: string, months: number, note: string) {
  return change(id, "POST", "payments", { months, note: note.trim() || undefined });
}

// `days` while the Owner hasn't accepted the invite (the trial's length);
// `endsOn` ("2027-01-31") afterwards (its last day).
export async function changeTrial(id: string, trial: { days: number } | { endsOn: string }) {
  return change(id, "PUT", "trial", trial);
}
