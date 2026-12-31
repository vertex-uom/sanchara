import type { AvailabilityApi } from "./availability";
import { serverAvailabilityApi } from "./availability.client";

export type { AvailabilityApi } from "./availability";

// The implementation the app uses.
export const availabilityApi: AvailabilityApi = serverAvailabilityApi;
