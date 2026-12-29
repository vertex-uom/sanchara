import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { formatMoney } from "@/lib/format/money";
import { cn } from "@/lib/utils";
import { formatGuests, formatStay, placeName } from "../format";
import { cardClass, outlineButtonClass } from "../styles";
import type { Booking } from "../types";
import { StatusChip } from "./status-chip";

// /account/bookings/[bookingId]: one booking in full.
export function BookingReceipt({ booking }: { booking: Booking }) {
  const rows: [string, string][] = [
    ["Reference", booking.reference],
    ["Location", placeName(booking.property)],
    ["Room", booking.room],
    ["Stay", formatStay(booking.checkIn, booking.checkOut)],
    ["Guests", formatGuests(booking.guests)],
    ["Payment", booking.paymentNote],
  ];
  return (
    <div className="mx-auto w-full max-w-2xl">
      <Link href="/account" className={outlineButtonClass}>
        <ArrowLeft aria-hidden="true" className="size-4" />
        My bookings
      </Link>
      <section aria-labelledby="booking-title" className={cn(cardClass, "mt-5 p-6 sm:p-8")}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h1 id="booking-title" className="text-2xl font-semibold tracking-tight text-brand-tropical">
            {booking.property.name}
          </h1>
          <StatusChip status={booking.status} />
        </div>
        <dl className="mt-5 divide-y divide-brand-lagoon/40 border-y border-brand-lagoon/40">
          {rows.map(([label, value]) => (
            <div key={label} className="grid gap-1 py-3 text-sm sm:grid-cols-[8rem_1fr]">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-medium text-brand-tropical">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-5 flex items-baseline justify-between gap-3 text-brand-tropical">
          <span className="font-medium">Total</span>
          <span className="text-xl font-semibold">{formatMoney(booking.total)}</span>
        </p>
        {booking.packageNote ? <p className="mt-3 text-sm text-muted-foreground">{booking.packageNote}</p> : null}
      </section>
    </div>
  );
}
