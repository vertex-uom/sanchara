const DAY_MS = 24 * 60 * 60 * 1000;
// en-GB: en-LK writes ranges month first ("Nov 12 – 15, 2026").
const RANGE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

const utc = (isoDate: string) => new Date(`${isoDate}T00:00:00Z`);

// ("2026-11-12", "2026-11-15") → "12 – 15 Nov 2026 · 3 nights"
export function formatStay(checkIn: string, checkOut: string) {
  const nights = Math.round((utc(checkOut).getTime() - utc(checkIn).getTime()) / DAY_MS);
  return `${RANGE.formatRange(utc(checkIn), utc(checkOut))} · ${nights} night${nights === 1 ? "" : "s"}`;
}

export const formatGuests = (count: number) => `${count} guest${count === 1 ? "" : "s"}`;

export function placeName({ town, district }: { town: string; district: string }) {
  return town === district ? town : `${town}, ${district}`;
}
