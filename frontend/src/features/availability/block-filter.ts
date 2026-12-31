// Which date blocks to list. Kept in the page address so it can be shared and
// reloaded: /availability/{unitId}?from=2027-01-01&to=2027-01-31. Each part is optional.
export type BlockFilter = { unitId?: string; from?: string; to?: string };

const KEYS = ["unitId", "from", "to"] as const;

export function hasBlockFilter(filter: BlockFilter) {
  return KEYS.some((key) => filter[key]);
}

function toQuery(filter: BlockFilter, keys: readonly (keyof BlockFilter)[]) {
  const params = new URLSearchParams();
  for (const key of keys) {
    const value = filter[key];
    if (value) params.set(key, value);
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}

// For the API: everything as a query, "?unitId=...&from=...".
export function blockFilterQuery(filter: BlockFilter) {
  return toQuery(filter, KEYS);
}

export function availabilityPath(propertyId: string) {
  return `/p/${propertyId}/availability`;
}

// The page listing these blocks: the unit is part of the path.
export function blockListPath(propertyId: string, filter: BlockFilter) {
  const unit = filter.unitId ? `/${encodeURIComponent(filter.unitId)}` : "";
  return `${availabilityPath(propertyId)}${unit}${toQuery(filter, ["from", "to"])}`;
}

// The page of one block.
export function blockPath(propertyId: string, blockId: string) {
  return `${availabilityPath(propertyId)}/blocks/${blockId}`;
}
