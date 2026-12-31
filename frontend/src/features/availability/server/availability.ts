import "server-only";
import { listRoomTypes, listUnits } from "@/features/rooms";
import { apiFetch, pathId } from "@/lib/api-client/server";
import { blockFilterQuery, type BlockFilter } from "../block-filter";
import type {
  AvailabilityResult,
  AvailabilitySearchParams,
  BlockConflict,
  CreateBlockInput,
  DateBlock,
  PropertyUnits,
} from "../types";

// Availability & Date Blocks calls to the NestJS API (docs/availability-api-contract.md).
const base = (propertyId: string) => `/v1/properties/${pathId(propertyId)}`;

// The same room types and units the Rooms & Units screen shows.
export async function getPropertyUnits(propertyId: string): Promise<PropertyUnits> {
  const [roomTypes, units] = await Promise.all([listRoomTypes(propertyId), listUnits(propertyId)]);
  const byName = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
  return { roomTypes, units: units.toSorted((a, b) => byName.compare(a.name, b.name)) };
}

export function searchAvailability(propertyId: string, { arrival, departure, guests, roomTypeId }: AvailabilitySearchParams) {
  const query = new URLSearchParams({ arrival, departure, guests: String(guests), roomTypeId });
  return apiFetch<AvailabilityResult>(`${base(propertyId)}/availability?${query}`);
}

export function listBlocks(propertyId: string, filter: BlockFilter) {
  return apiFetch<DateBlock[]>(`${base(propertyId)}/blocks${blockFilterQuery(filter)}`);
}

export function getBlock(propertyId: string, blockId: string) {
  return apiFetch<DateBlock>(`${base(propertyId)}/blocks/${pathId(blockId)}`);
}

export function checkBlockConflicts(propertyId: string, input: CreateBlockInput) {
  return apiFetch<BlockConflict[]>(`${base(propertyId)}/blocks/conflicts`, { method: "POST", body: input });
}

export function createBlock(propertyId: string, input: CreateBlockInput) {
  return apiFetch<DateBlock[]>(`${base(propertyId)}/blocks`, { method: "POST", body: input });
}

export function deleteBlock(propertyId: string, blockId: string) {
  return apiFetch<void>(`${base(propertyId)}/blocks/${pathId(blockId)}`, { method: "DELETE" });
}
