import { cn } from "@/lib/utils";
import type { BookingStatus } from "../types";

const STATUS: Record<BookingStatus, { label: string; className: string }> = {
  confirmed: { label: "Confirmed", className: "bg-emerald-50 text-emerald-800" },
  "checked-out": { label: "Checked out", className: "bg-slate-100 text-slate-700" },
  cancelled: { label: "Cancelled", className: "bg-red-50 text-red-800" },
};

export function StatusChip({ status }: { status: BookingStatus }) {
  const { label, className } = STATUS[status];
  return (
    <p className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold", className)}>
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      <span className="sr-only">Status: </span>
      {label}
    </p>
  );
}
