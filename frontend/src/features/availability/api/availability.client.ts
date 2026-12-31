import { fromResult } from "@/lib/api-client/result";
import {
  checkBlockConflictsAction,
  createBlockAction,
  deleteBlockAction,
  listBlocksAction,
  listPropertyUnitsAction,
  searchAvailabilityAction,
} from "../actions";
import type { AvailabilityApi } from "./availability";

// The real data: browser → Next.js server (actions.ts) → NestJS → PostgreSQL.
export const serverAvailabilityApi: AvailabilityApi = {
  listUnits: (propertyId) => fromResult(listPropertyUnitsAction(propertyId)),
  searchAvailability: (propertyId, params) => fromResult(searchAvailabilityAction(propertyId, params)),
  listBlocks: (propertyId, filter) => fromResult(listBlocksAction(propertyId, filter)),
  checkBlockConflicts: (propertyId, input) => fromResult(checkBlockConflictsAction(propertyId, input)),
  createBlock: (propertyId, input) => fromResult(createBlockAction(propertyId, input)),
  deleteBlock: (propertyId, blockId) => fromResult(deleteBlockAction(propertyId, blockId)),
};
