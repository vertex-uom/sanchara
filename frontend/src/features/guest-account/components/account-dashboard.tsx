import type { ReactNode } from "react";
import Link from "next/link";
import { Info, Star } from "lucide-react";
import type { Guest } from "@/lib/auth/guest";
import { cn } from "@/lib/utils";
import { getBookingGroups, SHOWS_SAMPLE_BOOKINGS, siteOrigin } from "../server/bookings";
import { cardClass, outlineButtonClass } from "../styles";
import type { Booking } from "../types";
import { BookingCard } from "./booking-card";
import { BookingTabs } from "./booking-tabs";
import { ProfileCard } from "./profile-card";

const gridClass = "page-container grid gap-6 py-8 md:py-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_22rem]";

// /account: bookings from every property, beside the traveller's profile.
export async function AccountDashboard({ guest }: { guest: Guest }) {
  const [{ upcoming, past, cancelled }, siteUrl] = await Promise.all([getBookingGroups(), siteOrigin()]);
  const cards = (bookings: Booking[]) =>
    bookings.map((booking) => <BookingCard key={booking.id} booking={booking} siteUrl={siteUrl(booking.property.websiteHost)} />);
  const toReview = past.filter((booking) => booking.reviewRating === null);

  const tabs = [
    {
      key: "upcoming",
      label: "Upcoming",
      count: upcoming.length,
      content: (
        <>
          {upcoming.length ? cards(upcoming) : <Empty action>No upcoming stays yet.</Empty>}
          {past.length ? (
            <section aria-labelledby="past-stays-title" className="space-y-4 pt-4">
              <div className="flex flex-wrap items-baseline gap-x-3">
                <h2 id="past-stays-title" className="text-xl font-semibold tracking-tight text-brand-tropical">
                  Past stays
                </h2>
                <p className="text-sm text-muted-foreground">Review properties you&apos;ve stayed at</p>
              </div>
              {cards(past)}
            </section>
          ) : null}
        </>
      ),
    },
    { key: "past", label: "Past", count: past.length, content: past.length ? cards(past) : <Empty>No past stays yet.</Empty> },
    { key: "cancelled", label: "Cancelled", count: cancelled.length, content: cancelled.length ? cards(cancelled) : <Empty>No cancelled bookings.</Empty> },
  ];

  return (
    <>
      <Hero>
        Hello, <span className="text-brand-cyan">{guest.fullName.split(/\s+/)[0]}.</span>
      </Hero>
      <div className={gridClass}>
        <div className="min-w-0">
          <BookingTabs
            tabs={tabs}
            notice={
              SHOWS_SAMPLE_BOOKINGS ? (
                <p className="mt-4 rounded-2xl border border-dashed border-brand-teal px-4 py-2 text-sm text-brand-tropical">
                  Development only: these are sample bookings, not real ones.
                </p>
              ) : null
            }
          />
        </div>

        <aside aria-label="Your profile and help" className="space-y-4">
          <ProfileCard guest={guest} />

          <section aria-labelledby="cancellations-title" className="rounded-3xl bg-brand-aqua p-5 text-sm text-brand-tropical">
            <h2 id="cancellations-title" className="flex items-center gap-2 font-semibold">
              <Info aria-hidden="true" className="size-4 shrink-0" />
              How cancellations work
            </h2>
            <p className="mt-2">
              Bookings are managed by each property. &ldquo;Request cancellation&rdquo; connects you to the property by WhatsApp or phone, and their front desk updates your booking.
            </p>
            <p className="mt-2 text-xs">Ask the property about its cancellation policy.</p>
          </section>

          <section aria-labelledby="reviews-title" className={cn(cardClass, "p-5")}>
            <h2 id="reviews-title" className="font-semibold text-brand-tropical">
              Your reviews
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              You can review any property after a completed stay. Reviews appear on the Sanchara directory and the property&apos;s site.
            </p>
            {toReview.length ? (
              <ul className="mt-3 space-y-2">
                {toReview.map((booking) => (
                  <li key={booking.id} className="flex items-center gap-3 rounded-2xl bg-brand-aqua/50 px-3 py-2.5">
                    <Star aria-hidden="true" className="size-4 shrink-0 text-brand-blaze" />
                    <span className="min-w-0 text-sm">
                      <span className="block font-semibold text-brand-tropical">{booking.property.name}</span>
                      <span className="block text-xs text-muted-foreground">Waiting for your review</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        </aside>
      </div>
    </>
  );
}

function Hero({ children }: { children: ReactNode }) {
  return (
    <section
      aria-labelledby="account-title"
      className="bg-[linear-gradient(to_top_right,var(--auth-bg-bottom),var(--auth-bg-top)_55%,var(--auth-bg-glow))] text-white"
    >
      <div className="page-container pt-28 pb-10 md:pt-32 md:pb-12">
        <p className="flex items-center gap-3 text-xs font-medium tracking-[0.2em] text-brand-cyan-light uppercase">
          <span aria-hidden="true" className="h-px w-8 bg-brand-cyan-light" />
          Traveller dashboard
        </p>
        <h1 id="account-title" className="mt-3 text-4xl font-semibold tracking-tight break-words sm:text-5xl">
          {children}
        </h1>
        <p className="mt-3 text-base text-white/90">Your bookings from every Sanchara property, in one place.</p>
      </div>
    </section>
  );
}

function Empty({ children, action = false }: { children: ReactNode; action?: boolean }) {
  return (
    <div className="rounded-3xl border border-dashed border-brand-lagoon bg-white px-6 py-12 text-center">
      <p className="font-medium text-brand-tropical">{children}</p>
      {action ? (
        <Link href="/properties" className={cn(outlineButtonClass, "mt-4")}>
          Find a place to stay
        </Link>
      ) : null}
    </div>
  );
}

export function AccountDashboardSkeleton() {
  const block = "animate-pulse rounded-3xl bg-brand-aqua motion-reduce:animate-none";
  return (
    <>
      <Hero>My account</Hero>
      <div role="status" className={gridClass}>
        <span className="sr-only">Loading your bookings…</span>
        <div aria-hidden="true" className="space-y-4">
          <div className={cn(block, "h-56")} />
          <div className={cn(block, "h-56")} />
        </div>
        <div aria-hidden="true" className={cn(block, "h-80")} />
      </div>
    </>
  );
}
