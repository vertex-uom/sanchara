import type { Booking } from "../types";

const DAY_MS = 24 * 60 * 60 * 1000;

// Not a working number, so nobody real is contacted from a sample.
const SAMPLE_PHONE = "+94110000000";

function property(name: string, town: string, district: string, typeName: string, subdomain: string): Booking["property"] {
  return {
    name,
    town,
    district,
    typeName,
    imageUrl: `/Properties/${encodeURIComponent(name)}.jpg`,
    websiteHost: `${subdomain}.sanchara.localhost`,
    phone: SAMPLE_PHONE,
    whatsapp: SAMPLE_PHONE,
  };
}

// The bookings from the design, dated around today so "upcoming" stays true.
export function sampleBookings(now: Date): Booking[] {
  const day = (offset: number) => new Date(now.getTime() + offset * DAY_MS).toISOString().slice(0, 10);
  const lkr = (amount: number) => ({ amountMinor: amount * 100, currency: "LKR" });

  return [
    {
      id: "sample-1",
      reference: "SH-24081",
      status: "confirmed",
      property: property("Serene Hills Retreat", "Ella", "Badulla", "Wellness retreat", "serenehills"),
      room: "Room 3 · Garden view",
      checkIn: day(14),
      checkOut: day(17),
      guests: 2,
      total: lkr(81000),
      paymentNote: "Paid in full · incl. Service Charge, TDL, SSCL, VAT",
      packageNote: null,
      reviewRating: null,
    },
    {
      id: "sample-2",
      reference: "OB-31107",
      status: "confirmed",
      property: property("Ocean Breeze", "Unawatuna", "Galle", "Guest house", "oceanbreeze"),
      room: "Package · Room 2",
      checkIn: day(40),
      checkOut: day(44),
      guests: 2,
      total: lkr(96400),
      paymentNote: "Pre-bookable items paid online",
      packageNote: "Surf & Stay package: meals, transport and extras are paid at the property.",
      reviewRating: null,
    },
    {
      id: "sample-3",
      reference: "SV-19350",
      status: "checked-out",
      property: property("Sunrise Villa", "Pinnawala", "Matale", "Boutique villa", "sunrisevilla"),
      room: "Villa Suite",
      checkIn: day(-60),
      checkOut: day(-57),
      guests: 3,
      total: { amountMinor: 42000, currency: "USD" },
      paymentNote: "Non-resident rate · exchange rate saved on booking",
      packageNote: null,
      reviewRating: null,
    },
    {
      id: "sample-4",
      reference: "LV-17702",
      status: "checked-out",
      property: property("Lagoon View Bungalow", "Galle", "Galle", "Bungalow", "lagoonview"),
      room: "Bungalow 1",
      checkIn: day(-110),
      checkOut: day(-108),
      guests: 2,
      total: lkr(58200),
      paymentNote: "Paid in full",
      packageNote: null,
      reviewRating: 5,
    },
    {
      id: "sample-5",
      reference: "KL-15523",
      status: "cancelled",
      property: property("Kandy Lake Guest House", "Kandy", "Kandy", "Guest house", "kandylake"),
      room: "Room 5 · Lake view",
      checkIn: day(-30),
      checkOut: day(-28),
      guests: 2,
      total: lkr(34500),
      paymentNote: "Cancelled by the property at your request",
      packageNote: null,
      reviewRating: null,
    },
  ];
}
