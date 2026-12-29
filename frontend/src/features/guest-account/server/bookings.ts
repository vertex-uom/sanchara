import "server-only";
import { headers } from "next/headers";
import type { Booking, BookingGroups } from "../types";
import { sampleBookings } from "./sample-bookings";

// TODO: replace with the bookings API once the reservations module exists.
// Until then development shows samples; production shows no bookings, so a real
// traveller never sees made-up stays.
export const SHOWS_SAMPLE_BOOKINGS = process.env.NODE_ENV !== "production";

async function getBookings(): Promise<Booking[]> {
  return SHOWS_SAMPLE_BOOKINGS ? sampleBookings(new Date()) : [];
}

export async function getBookingGroups(): Promise<BookingGroups> {
  const bookings = await getBookings();
  return {
    upcoming: bookings.filter((booking) => booking.status === "confirmed"),
    past: bookings.filter((booking) => booking.status === "checked-out"),
    cancelled: bookings.filter((booking) => booking.status === "cancelled"),
  };
}

export async function getBooking(id: string): Promise<Booking | null> {
  return (await getBookings()).find((booking) => booking.id === id) ?? null;
}

// Development hosts have no TLS and share the port this page was opened on.
export async function siteOrigin(): Promise<(host: string) => string> {
  if (process.env.NODE_ENV === "production") return (host) => `https://${host}`;
  const port = (await headers()).get("host")?.match(/:\d+$/)?.[0] ?? "";
  return (host) => `http://${host}${port}`;
}
