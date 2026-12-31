"use server";

import { apiError } from "@/lib/api-client/errors";
import { toResult } from "@/lib/api-client/result";
import { can } from "@/lib/auth/permissions";
import { getCurrentStaff } from "@/lib/auth/staff";
import * as rooms from "./server/rooms";
import type { CreateUnitInput, RoomTypeInput, UpdateUnitInput } from "./types";

// Run on the Next.js server; the browser calls these instead of the API.
// The API validates the input and checks that the property is the company's.

async function requireRoomsManager() {
  if (!can(await getCurrentStaff(), "rooms.manage")) {
    throw apiError(403, "forbidden", "You don't have permission to change rooms.");
  }
}

export async function listRoomTypesAction(propertyId: string) {
  return toResult(() => rooms.listRoomTypes(propertyId));
}

export async function listUnitsAction(propertyId: string) {
  return toResult(() => rooms.listUnits(propertyId));
}

export async function createUnitAction(propertyId: string, input: CreateUnitInput) {
  return toResult(async () => {
    await requireRoomsManager();
    return rooms.createUnit(propertyId, input);
  });
}

export async function updateUnitAction(propertyId: string, unitId: string, input: UpdateUnitInput) {
  return toResult(async () => {
    await requireRoomsManager();
    return rooms.updateUnit(propertyId, unitId, input);
  });
}

export async function deleteUnitAction(propertyId: string, unitId: string) {
  return toResult(async () => {
    await requireRoomsManager();
    return rooms.deleteUnit(propertyId, unitId);
  });
}

export async function deleteRoomTypeAction(propertyId: string, roomTypeId: string) {
  return toResult(async () => {
    await requireRoomsManager();
    return rooms.deleteRoomType(propertyId, roomTypeId);
  });
}

export async function createRoomTypeAction(propertyId: string, input: RoomTypeInput) {
  return toResult(async () => {
    await requireRoomsManager();
    return rooms.createRoomType(propertyId, input);
  });
}

export async function updateRoomTypeAction(propertyId: string, roomTypeId: string, input: RoomTypeInput) {
  return toResult(async () => {
    await requireRoomsManager();
    return rooms.updateRoomType(propertyId, roomTypeId, input);
  });
}
