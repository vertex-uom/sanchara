"use client";

import Link from "next/link";
import { DropdownMenu } from "radix-ui";
import { Zap } from "lucide-react";
import { QUICK_ACTIONS } from "./quick-actions";
import { ICON_STROKE } from "./sidebar-modes";

// Header button: a menu of links to the tasks an admin starts most often.
// Radix handles the keyboard (arrows, Enter, Escape) and closes it on choosing.
export function QuickActionsMenu() {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className="focus-ring flex min-h-11 shrink-0 items-center gap-2 rounded-lg bg-admin-primary px-3.5 py-2.25 text-sm font-medium text-white transition-colors hover:bg-admin-primary/90 motion-reduce:transition-none sm:min-h-0">
        <Zap aria-hidden="true" strokeWidth={ICON_STROKE} className="size-4 sm:hidden" />
        <span className="hidden sm:inline">Quick actions</span>
        <span className="sr-only sm:hidden">Quick actions</span>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className="z-50 w-72 max-w-[calc(100vw-32px)] rounded-xl border border-admin-border bg-admin-card p-1.5 text-admin-heading shadow-lg">
          {QUICK_ACTIONS.map(({ label, description, href, icon: Icon }) => (
            <DropdownMenu.Item key={href} asChild className="flex min-h-11 cursor-pointer items-start gap-2.5 rounded-lg px-2 py-2 outline-none data-highlighted:bg-admin-muted">
              <Link href={href}>
                <Icon aria-hidden="true" strokeWidth={ICON_STROKE} className="mt-0.5 size-4 shrink-0 text-admin-icon" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{label}</span>
                  <span className="block text-[11.5px] leading-snug text-admin-muted-text">{description}</span>
                </span>
              </Link>
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
