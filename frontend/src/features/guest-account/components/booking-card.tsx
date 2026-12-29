import Link from "next/link";
import { ArrowRight, BedDouble, CalendarDays, Globe, ImageOff, Package, ReceiptText, Star, Users } from "lucide-react";
import { RemoteImage } from "@/components/ui/remote-image";
import { formatMoney } from "@/lib/format/money";
import { cn } from "@/lib/utils";
import { formatGuests, formatStay, placeName } from "../format";
import { cardClass, outlineButtonClass } from "../styles";
import type { Booking } from "../types";
import { CancellationDialog } from "./cancellation-dialog";
import { StatusChip } from "./status-chip";

const factClass = "flex items-center gap-1.5";
const factIconClass = "size-4 shrink-0 text-brand-teal";

export function BookingCard({ booking, siteUrl }: { booking: Booking; siteUrl: string }) {
  const { property, status, reviewRating } = booking;
  const { name, typeName, imageUrl, websiteHost, phone, whatsapp } = property;
  const stay = formatStay(booking.checkIn, booking.checkOut);

  return (
    <article aria-label={`${name}, ${stay}`} className={cn(cardClass, "grid gap-4 p-3 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-5")}>
      {imageUrl ? (
        <RemoteImage src={imageUrl} alt="" width={480} height={480} className="aspect-video size-full rounded-2xl bg-brand-aqua object-cover sm:aspect-auto sm:max-h-60" />
      ) : (
        <div aria-hidden="true" className="flex min-h-40 items-center justify-center rounded-2xl bg-brand-aqua">
          <ImageOff className="size-8 text-brand-teal/60" />
        </div>
      )}

      <div className="min-w-0 px-2 pb-2 sm:px-0 sm:py-2 sm:pr-2">
        <div className="flex items-start justify-between gap-3">
          <p className="pt-1 text-xs text-muted-foreground">
            {placeName(property)} · {typeName}
          </p>
          <StatusChip status={status} />
        </div>
        <div className="mt-1 flex flex-wrap items-baseline gap-x-3">
          <h3 className="text-lg font-semibold text-brand-tropical">{name}</h3>
          <a href={siteUrl} className="focus-ring inline-flex min-w-0 items-center gap-1 rounded-sm text-xs font-medium break-all text-brand-deep-teal hover:underline">
            {websiteHost}
            <ArrowRight aria-hidden="true" className="size-3 shrink-0" />
          </a>
        </div>

        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-brand-tropical">
          <li className={factClass}>
            <BedDouble aria-hidden="true" className={factIconClass} />
            {booking.room}
          </li>
          <li className={factClass}>
            <CalendarDays aria-hidden="true" className={factIconClass} />
            {stay}
          </li>
          <li className={factClass}>
            <Users aria-hidden="true" className={factIconClass} />
            {formatGuests(booking.guests)}
          </li>
        </ul>

        {booking.packageNote ? (
          <p className="mt-3 flex items-start gap-2 rounded-xl bg-orange-50 px-3 py-2 text-xs text-orange-900">
            <Package aria-hidden="true" className="size-4 shrink-0" />
            {booking.packageNote}
          </p>
        ) : null}

        <p className="mt-3 text-lg font-semibold text-brand-deep-teal">{formatMoney(booking.total)}</p>
        <p className="text-xs text-muted-foreground">
          {booking.paymentNote} · Ref {booking.reference}
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          {status === "confirmed" ? (
            <>
              <a href={siteUrl} className={outlineButtonClass}>
                <Globe aria-hidden="true" className="size-4" />
                View on property site
              </a>
              <CancellationDialog propertyName={name} reference={booking.reference} stay={stay} phone={phone} whatsapp={whatsapp} />
            </>
          ) : (
            <Link href={`/account/bookings/${booking.id}`} className={outlineButtonClass}>
              <ReceiptText aria-hidden="true" className="size-4" />
              {status === "cancelled" ? "View booking" : "View receipt"}
            </Link>
          )}
          {status !== "checked-out" ? null : reviewRating === null ? (
            <span aria-disabled="true" title="Coming soon" className="inline-flex min-h-11 cursor-not-allowed items-center gap-2 rounded-full bg-brand-deep-teal/75 px-4 text-sm font-medium text-white">
              <Star aria-hidden="true" className="size-4" />
              Write a review
              <span className="sr-only"> (coming soon)</span>
            </span>
          ) : (
            <p className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-emerald-50 px-4 text-sm font-medium text-emerald-800">
              <span aria-hidden="true">{"★".repeat(reviewRating)}</span>
              Reviewed<span className="sr-only">, {reviewRating} out of 5 stars</span>
            </p>
          )}
        </div>
      </div>
    </article>
  );
}
