import type { RoomsApi } from "./rooms";
import { serverRoomsApi } from "./rooms.client";

export type { RoomsApi } from "./rooms";

// The implementation the app uses.
export const roomsApi: RoomsApi = serverRoomsApi;
