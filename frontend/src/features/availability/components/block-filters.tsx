"use client";

import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { hasBlockFilter, type BlockFilter } from "../block-filter";
import type { PropertyUnits } from "../types";
import { DateField } from "./date-field";

type BlockFiltersProps = {
  filter: BlockFilter;
  // Null while loading.
  propertyUnits: PropertyUnits | null;
  // Colombo date ("YYYY-MM-DD").
  today: string;
  onChange: (filter: BlockFilter) => void;
};

// Narrows the date blocks list to one unit and a range of dates.
export function BlockFilters({ filter, propertyUnits, today, onChange }: BlockFiltersProps) {
  const units = propertyUnits?.units ?? [];
  const { unitId = "", from = "", to = "" } = filter;

  return (
    <div role="group" aria-label="Filter date blocks" className="mb-4 grid grid-cols-2 items-end gap-3 md:flex md:flex-wrap">
      <div className="col-span-2 flex flex-col md:col-auto">
        <label htmlFor="block-filter-unit" className="mb-1.5 text-xs font-medium text-office-label">
          Unit
        </label>
        <div className="relative">
          <select
            id="block-filter-unit"
            value={unitId}
            onChange={(event) => onChange({ ...filter, unitId: event.target.value || undefined })}
            className="focus-ring h-11 w-full cursor-pointer appearance-none rounded-lg border border-border bg-card pr-9 pl-3 text-sm text-foreground md:h-10 md:w-44"
          >
            <option value="">All units</option>
            {/* Keeps an id from the page address selected while units load, or when it's unknown. */}
            {unitId && !units.some((unit) => unit.id === unitId) ? <option value={unitId}>Selected unit</option> : null}
            {units.map((unit) => (
              <option key={unit.id} value={unit.id}>
                {unit.name}
              </option>
            ))}
          </select>
          <ChevronDown aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-office-icon" />
        </div>
      </div>
      <DateField
        id="block-filter-from"
        label="From"
        value={from}
        today={today}
        // A range that would end before it starts loses its end.
        onChange={(value) => onChange({ ...filter, from: value, to: to && to < value ? undefined : filter.to })}
      />
      <DateField
        id="block-filter-to"
        label="To"
        value={to}
        today={today}
        minDate={from || undefined}
        onChange={(value) => onChange({ ...filter, to: value })}
      />
      {hasBlockFilter(filter) ? (
        <Button
          type="button"
          variant="outline"
          onClick={() => onChange({})}
          className="focus-ring focus-visible:ring-0 h-11 rounded-lg bg-card px-4 text-sm font-semibold text-brand-tropical md:h-10"
        >
          Clear filters
        </Button>
      ) : null}
    </div>
  );
}
