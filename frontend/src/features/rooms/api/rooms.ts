import type { CreateUnitInput, RoomType, RoomTypeInput, RoomUnit, UpdateUnitInput } from "../types";

// Contract the UI talks to. rooms.client.ts implements it with the NestJS API.
// Failures reject with an ApiError.
export interface RoomsApi {
  listRoomTypes(propertyId: string): Promise<RoomType[]>;
  listUnits(propertyId: string): Promise<RoomUnit[]>;
  createUnit(propertyId: string, input: CreateUnitInput): Promise<RoomUnit>;
  updateUnit(propertyId: string, unitId: string, input: UpdateUnitInput): Promise<RoomUnit>;
  createRoomType(propertyId: string, input: RoomTypeInput): Promise<RoomType>;
  updateRoomType(propertyId: string, roomTypeId: string, input: RoomTypeInput): Promise<RoomType>;
  // Also deletes the unit's date blocks.
  deleteUnit(propertyId: string, unitId: string): Promise<void>;
  // Refused while the room type has units.
  deleteRoomType(propertyId: string, roomTypeId: string): Promise<void>;
}
