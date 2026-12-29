"use client";

import type { ReactNode } from "react";
import { Tabs } from "radix-ui";

export type BookingTab = { key: string; label: string; count: number; content: ReactNode };

// "My bookings" with its tabs. Cards are rendered on the server and passed in.
export function BookingTabs({ tabs, notice }: { tabs: BookingTab[]; notice: ReactNode }) {
  return (
    <Tabs.Root defaultValue={tabs[0]?.key}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold tracking-tight text-brand-tropical">My bookings</h2>
        <Tabs.List aria-label="Bookings" className="flex max-w-full flex-wrap rounded-3xl border border-brand-lagoon/60 bg-white p-1 shadow-sm">
          {tabs.map(({ key, label, count }) => (
            <Tabs.Trigger
              key={key}
              value={key}
              className="focus-ring min-h-10 rounded-full px-3 text-sm font-medium text-brand-tropical transition-colors data-[state=active]:bg-brand-deep-teal data-[state=active]:text-white motion-reduce:transition-none sm:px-4"
            >
              {label} ({count})
            </Tabs.Trigger>
          ))}
        </Tabs.List>
      </div>
      {notice}
      {tabs.map(({ key, content }) => (
        <Tabs.Content key={key} value={key} className="mt-5 space-y-4 rounded-3xl outline-none focus-visible:ring-2 focus-visible:ring-brand-teal">
          {content}
        </Tabs.Content>
      ))}
    </Tabs.Root>
  );
}
