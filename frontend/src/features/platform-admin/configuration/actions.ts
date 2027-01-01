"use server";

import { revalidatePath } from "next/cache";
import { ApiError } from "@/lib/api-client/server";
import { adminFetch } from "@/lib/auth/admin";

// Result of a plan change; the dialog closes on ok.
export type PlanActionResult = { ok: true } | { ok: false; message: string };

// `monthlyPrice` as typed ("6900" or "6900.50": the API converts it); each
// limit is a number, or null for no limit.
export type PlanChange = {
  monthlyPrice: string;
  limits: { properties: number | null; units: number | null; staffAccounts: number | null };
};

const PLAN_CODE = /^[A-Z][A-Z0-9_]{0,31}$/;
// Refusals whose message the API wrote for the admin to read.
const EXPLAINED = ["NOT_FOUND", "CONFLICT", "API_UNREACHABLE"];

// Changes a plan's price and limits (PUT /v1/admin/configuration/plans/{code}).
export async function updatePlan(code: string, change: PlanChange): Promise<PlanActionResult> {
  if (!PLAN_CODE.test(code)) return { ok: false, message: "That plan does not exist." };
  try {
    await adminFetch(`/v1/admin/configuration/plans/${code}`, { method: "PUT", body: change });
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    const field = Object.values(error.fieldErrors)[0]?.[0];
    if (field) return { ok: false, message: field };
    if (EXPLAINED.includes(error.code)) return { ok: false, message: error.message };
    return { ok: false, message: "Something went wrong. Please try again." };
  }
  // The price also shows in onboarding and on each company's billing.
  revalidatePath("/admin", "layout");
  return { ok: true };
}
