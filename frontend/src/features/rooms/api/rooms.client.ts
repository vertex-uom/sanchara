import { fromResult } from "@/lib/api-client/result";
import {
  createRoomTypeAction,
  createUnitAction,
  listRoomTypesAction,
  listUnitsAction,
  updateRoomTypeAction,
  updateUnitAction,
} from "../actions";
import type { RoomsApi } from "./rooms";

// The real data: browser → Next.js server (actions.ts) → NestJS → PostgreSQL.
export const serverRoomsApi: RoomsApi = {
  listRoomTypes: (propertyId) => fromResult(listRoomTypesAction(propertyId)),
  listUnits: (propertyId) => fromResult(listUnitsAction(propertyId)),
  createUnit: (propertyId, input) => fromResult(createUnitAction(propertyId, input)),
  updateUnit: (propertyId, unitId, input) => fromResult(updateUnitAction(propertyId, unitId, input)),
  createRoomType: (propertyId, input) => fromResult(createRoomTypeAction(propertyId, input)),
  updateRoomType: (propertyId, roomTypeId, input) => fromResult(updateRoomTypeAction(propertyId, roomTypeId, input)),
};
