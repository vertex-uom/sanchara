import { Suspense } from "react";
import { CentralFooter } from "@/components/shell/central-footer";
import { CentralHeader } from "@/components/shell/central-header";
import { AccountDashboard, AccountDashboardSkeleton } from "@/features/guest-account";
import { HeaderAccount } from "@/features/guest-auth";
import { requireGuest } from "@/lib/auth/guest";

export const metadata = { title: "My account" };

// Traveller Dashboard: bookings and profile. Signed-out visitors go to sign-in.
export default function Page() {
  return (
    <div className="relative flex flex-1 flex-col">
      <CentralHeader action={<HeaderAccount />} />
      <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
        <Suspense fallback={<AccountDashboardSkeleton />}>
          <Account />
        </Suspense>
      </main>
      <CentralFooter />
    </div>
  );
}

async function Account() {
  return <AccountDashboard guest={await requireGuest("/account")} />;
}
