// Public entry point of the rooms feature.
// DEV ONLY: read-only, loading and error states for app/backoffice/(dev)/rooms-test.
export { RoomsDevVariantView, type RoomsDevVariant } from "./components/rooms-dev-variant";
export { RoomsPage } from "./components/rooms-page";
export { INACTIVE_UNIT_WITH_RESERVATIONS, MAX_GUESTS_MAX, MAX_GUESTS_MIN } from "./constants";
export { useRoomsAndUnits } from "./hooks/use-rooms-and-units";
export { listRoomTypes, listUnits } from "./server/rooms";
export { computeStats, groupUnitsByType } from "./stats";
export type * from "./types";
