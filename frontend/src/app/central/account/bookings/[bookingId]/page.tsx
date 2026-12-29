import { Suspense } from "react";
import { notFound } from "next/navigation";
import { CentralFooter } from "@/components/shell/central-footer";
import { CentralHeader } from "@/components/shell/central-header";
import { BookingReceipt, getBooking } from "@/features/guest-account";
import { HeaderAccount } from "@/features/guest-auth";
import { requireGuest } from "@/lib/auth/guest";

export const metadata = { title: "Booking" };

type BookingProps = Pick<PageProps<"/central/account/bookings/[bookingId]">, "params">;

export default function Page({ params }: BookingProps) {
  return (
    <div className="relative flex flex-1 flex-col">
      {/* The glass header needs something dark behind it. */}
      <div aria-hidden="true" className="h-24 bg-brand-tropical" />
      <CentralHeader action={<HeaderAccount />} />
      <main id="main-content" tabIndex={-1} className="page-container flex-1 py-10 outline-none">
        <Suspense fallback={<p role="status" className="text-sm text-muted-foreground">Loading your booking…</p>}>
          <Details params={params} />
        </Suspense>
      </main>
      <CentralFooter />
    </div>
  );
}

async function Details({ params }: BookingProps) {
  const { bookingId } = await params;
  await requireGuest(`/account/bookings/${encodeURIComponent(bookingId)}`);
  const booking = await getBooking(bookingId);
  if (!booking) notFound();
  return <BookingReceipt booking={booking} />;
}
