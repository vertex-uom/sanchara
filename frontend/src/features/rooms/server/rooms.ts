import "server-only";
import { apiFetch, pathId } from "@/lib/api-client/server";
import type { CreateUnitInput, RoomType, RoomTypeInput, RoomUnit, UpdateUnitInput } from "../types";

// Rooms & Units calls to the NestJS API (docs/rooms-api-contract.md). Every
// screen that needs rooms reads them from here, so they all show the same data.
const base = (propertyId: string) => `/v1/properties/${pathId(propertyId)}`;

export function listRoomTypes(propertyId: string) {
  return apiFetch<RoomType[]>(`${base(propertyId)}/room-types`);
}

export function listUnits(propertyId: string) {
  return apiFetch<RoomUnit[]>(`${base(propertyId)}/units`);
}

export function createUnit(propertyId: string, input: CreateUnitInput) {
  return apiFetch<RoomUnit>(`${base(propertyId)}/units`, { method: "POST", body: input });
}

export function updateUnit(propertyId: string, unitId: string, input: UpdateUnitInput) {
  return apiFetch<RoomUnit>(`${base(propertyId)}/units/${pathId(unitId)}`, { method: "PUT", body: input });
}

export function deleteUnit(propertyId: string, unitId: string) {
  return apiFetch<void>(`${base(propertyId)}/units/${pathId(unitId)}`, { method: "DELETE" });
}

export function deleteRoomType(propertyId: string, roomTypeId: string) {
  return apiFetch<void>(`${base(propertyId)}/room-types/${pathId(roomTypeId)}`, { method: "DELETE" });
}

export function createRoomType(propertyId: string, input: RoomTypeInput) {
  return apiFetch<RoomType>(`${base(propertyId)}/room-types`, { method: "POST", body: input });
}

export function updateRoomType(propertyId: string, roomTypeId: string, input: RoomTypeInput) {
  return apiFetch<RoomType>(`${base(propertyId)}/room-types/${pathId(roomTypeId)}`, { method: "PUT", body: input });
}
