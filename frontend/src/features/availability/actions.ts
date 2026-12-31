"use server";

import { apiError } from "@/lib/api-client/errors";
import { toResult } from "@/lib/api-client/result";
import { can } from "@/lib/auth/permissions";
import { getCurrentStaff } from "@/lib/auth/staff";
import type { BlockFilter } from "./block-filter";
import * as availability from "./server/availability";
import type { AvailabilitySearchParams, CreateBlockInput } from "./types";

// Run on the Next.js server; the browser calls these instead of the API.
// The API validates the input and checks that the property is the company's.

async function requireBlocksManager() {
  if (!can(await getCurrentStaff(), "blocks.manage")) {
    throw apiError(403, "forbidden", "You don't have permission to manage date blocks.");
  }
}

export async function searchAvailabilityAction(propertyId: string, params: AvailabilitySearchParams) {
  return toResult(() => availability.searchAvailability(propertyId, params));
}

export async function listPropertyUnitsAction(propertyId: string) {
  return toResult(() => availability.getPropertyUnits(propertyId));
}

export async function listBlocksAction(propertyId: string, filter: BlockFilter) {
  return toResult(async () => {
    await requireBlocksManager();
    return availability.listBlocks(propertyId, filter);
  });
}

export async function getBlockAction(propertyId: string, blockId: string) {
  return toResult(async () => {
    await requireBlocksManager();
    return availability.getBlock(propertyId, blockId);
  });
}

export async function checkBlockConflictsAction(propertyId: string, input: CreateBlockInput) {
  return toResult(async () => {
    await requireBlocksManager();
    return availability.checkBlockConflicts(propertyId, input);
  });
}

export async function createBlockAction(propertyId: string, input: CreateBlockInput) {
  return toResult(async () => {
    await requireBlocksManager();
    return availability.createBlock(propertyId, input);
  });
}

export async function deleteBlockAction(propertyId: string, blockId: string) {
  return toResult(async () => {
    await requireBlocksManager();
    return availability.deleteBlock(propertyId, blockId);
  });
}
