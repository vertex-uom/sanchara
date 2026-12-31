import type { BlockFilter } from "../block-filter";
import type {
  AvailabilityResult,
  AvailabilitySearchParams,
  BlockConflict,
  CreateBlockInput,
  DateBlock,
  PropertyUnits,
} from "../types";

// Contract the UI talks to. availability.client.ts implements it with the
// NestJS API. Failures reject with an ApiError.
export interface AvailabilityApi {
  listUnits(propertyId: string): Promise<PropertyUnits>;
  searchAvailability(propertyId: string, params: AvailabilitySearchParams): Promise<AvailabilityResult>;
  listBlocks(propertyId: string, filter: BlockFilter): Promise<DateBlock[]>;
  checkBlockConflicts(propertyId: string, input: CreateBlockInput): Promise<BlockConflict[]>;
  createBlock(propertyId: string, input: CreateBlockInput): Promise<DateBlock[]>;
  deleteBlock(propertyId: string, blockId: string): Promise<void>;
}
