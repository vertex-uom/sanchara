import { AdminSkeleton } from "./ui";
import { KPI_GRID } from "./kpi-card";

// Placeholder for the main region while a console tab loads. The sidebar and
// top bar stay put; only this swaps in. It waits 150ms before fading in so
// fast navigations never flash it.
export function AdminPageSkeleton() {
  return (
    <div
      aria-busy="true"
      className="flex flex-col gap-5 transition-opacity delay-150 duration-150 starting:opacity-0 motion-reduce:transition-none"
    >
      <span className="sr-only">Loading page</span>
      <div>
        <AdminSkeleton className="h-8 w-72 max-w-full sm:h-9" />
        <AdminSkeleton className="mt-2 h-4 w-96 max-w-full" />
      </div>
      <div className={KPI_GRID}>
        {Array.from({ length: 4 }, (_, i) => (
          <AdminSkeleton key={i} className="h-37.5 rounded-[14px]" />
        ))}
      </div>
      <AdminSkeleton className="h-80 rounded-[14px]" />
    </div>
  );
}
