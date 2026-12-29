import type { Money } from "@/lib/format/money";

export type BookingStatus = "confirmed" | "checked-out" | "cancelled";

// One booking as the dashboard shows it. Amounts and notes come ready from the
// API; nothing is recalculated here.
export type Booking = {
  id: string;
  reference: string;
  status: BookingStatus;
  property: {
    name: string;
    town: string;
    district: string;
    typeName: string;
    imageUrl: string | null;
    websiteHost: string;
    phone: string | null;
    whatsapp: string | null;
  };
  room: string;
  // Dates only, e.g. "2026-11-12".
  checkIn: string;
  checkOut: string;
  guests: number;
  total: Money;
  paymentNote: string;
  packageNote: string | null;
  // Stars the traveller gave; null while the stay isn't reviewed.
  reviewRating: number | null;
};

export type BookingGroups = { upcoming: Booking[]; past: Booking[]; cancelled: Booking[] };
