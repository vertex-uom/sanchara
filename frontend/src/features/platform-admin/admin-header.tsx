import { Search } from "lucide-react";
import { DashboardNotifications } from "@/components/notifications/dashboard-notifications";
import type { AdminUser } from "@/lib/auth/admin";
import { AdminDrawerButton } from "./admin-sidebar-frame";
import { AdminUserMenu } from "./admin-user-menu";
import { ProvinceFilterMenu } from "./province-filter-menu";
import { QuickActionsMenu } from "./quick-actions-menu";
import { listProvinces, provinceLabel, readProvinceFilter } from "./server/province-filter";
import { ICON_STROKE } from "./sidebar-modes";

// Placeholder copy from the design; the search box is inert until platform
// search lands (see its TODO).
const SEARCH_PLACEHOLDER = "Search owners, properties, users, IDs, tickets…";

// The province filter: options from the API, the current choice from its cookie.
async function RegionSelector() {
  const [provinces, selectedId] = await Promise.all([listProvinces(), readProvinceFilter()]);
  const options = provinces.map((province) => ({ id: province.id, label: provinceLabel(province.name), companies: province.companies }));
  return <ProvinceFilterMenu options={options} selectedId={selectedId} />;
}

// TODO(search): wire to platform search; read-only placeholder for now.
function GlobalSearch() {
  return (
    <div className="hidden min-w-0 flex-1 justify-center md:flex">
      <label className="flex h-10.5 w-full max-w-95 items-center gap-2.5 rounded-full border border-admin-border bg-admin-card px-4 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-(--brand-aqua)">
        <Search aria-hidden="true" strokeWidth={ICON_STROKE} className="size-4.5 shrink-0 text-admin-icon" />
        <span className="sr-only">Search (coming soon)</span>
        <input
          type="search"
          readOnly
          placeholder={SEARCH_PLACEHOLDER}
          className="min-w-0 flex-1 bg-transparent text-[13px] text-admin-heading outline-none placeholder:text-admin-muted-text"
        />
      </label>
    </div>
  );
}

export function AdminHeader({ user }: { user: AdminUser }) {
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 bg-admin-canvas px-4 sm:gap-4 sm:px-6 md:h-20 md:gap-5 md:px-8">
      <AdminDrawerButton />
      <RegionSelector />
      <GlobalSearch />
      <div className="ml-auto flex items-center gap-3 md:gap-5">
        <QuickActionsMenu />
        <DashboardNotifications variant="admin" />
        <AdminUserMenu fullName={user.fullName} roleLabel={user.roleLabel} />
      </div>
    </header>
  );
}
