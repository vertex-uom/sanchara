import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { formatDate } from "@/lib/format/dates";
import { cn } from "@/lib/utils";
import { blockListPath } from "../block-filter";
import { BLOCK_REASON_LABELS, formatDateRange } from "../results";
import { FOCUS_SCOPE } from "../status-tokens";
import type { DateBlock } from "../types";

const LINK = "focus-ring inline-flex w-fit items-center gap-1.5 rounded-md text-sm font-medium text-brand-tropical hover:underline";

type BlockDetailsProps = {
  block: DateBlock;
  propertyId: string;
  // The signed-in user; see DateBlocksList.
  createdByName: string;
};

// One date block, opened by its id.
export function BlockDetails({ block, propertyId, createdByName }: BlockDetailsProps) {
  const rows = [
    { label: "Dates", value: formatDateRange(block.startDate, block.endDate) },
    { label: "Reason", value: BLOCK_REASON_LABELS[block.reason] },
    { label: "Note", value: block.note ?? "No note" },
    { label: "Created by", value: `${createdByName}, ${formatDate(new Date(block.createdAt))}` },
  ];

  return (
    <div className={cn(FOCUS_SCOPE, "flex flex-col gap-4")}>
      <Link href={blockListPath(propertyId, { unitId: block.unitId })} className={LINK}>
        <ArrowLeft aria-hidden="true" className="size-4" />
        All blocks for {block.unitName}
      </Link>
      <section aria-labelledby="block-title" className="max-w-xl rounded-xl border border-border bg-card p-4 sm:p-5">
        <h2 id="block-title" className="text-lg font-bold text-foreground">
          {block.unitName}
        </h2>
        <dl className="mt-4 flex flex-col gap-3 text-sm">
          {rows.map((row) => (
            <div key={row.label} className="grid grid-cols-[6rem_1fr] gap-3">
              <dt className="text-office-muted">{row.label}</dt>
              <dd className="break-words text-foreground">{row.value}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
