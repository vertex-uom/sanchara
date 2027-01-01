import { Building2, Megaphone, Plus, Search, type LucideIcon } from "lucide-react";
import { adminNavItem } from "./nav";

// The tasks an admin starts most often, defined once. The header's Quick
// actions menu and the Overview shortcuts both render this list.
export type QuickAction = { label: string; description: string; href: string; icon: LucideIcon };

export const QUICK_ACTIONS: readonly QuickAction[] = [
  { label: "Create company", description: "Open a company with its first property and Owner.", href: `${adminNavItem("onboarding").href}/new`, icon: Plus },
  { label: "Find a company", description: "Record a payment, change a trial, suspend or reactivate.", href: adminNavItem("accounts").href, icon: Building2 },
  { label: "Search user", description: "Owners, managers and front desk staff of any company.", href: adminNavItem("users").href, icon: Search },
  { label: "Create announcement", description: "A system notification for company staff.", href: adminNavItem("announcements").href, icon: Megaphone },
];
