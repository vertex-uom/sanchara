import { AdminButtonLink } from "../components/ui";
import { QUICK_ACTIONS } from "../quick-actions";

// Shortcuts into the tasks an admin starts most often: the same list as the
// header's Quick actions menu. Each opens the owning tab.
export function QuickActions() {
  return (
    <nav aria-label="Quick actions" className="flex flex-wrap gap-2">
      {QUICK_ACTIONS.map(({ label, href, icon }, index) => (
        <AdminButtonLink key={href} href={href} icon={icon} variant={index === 0 ? "primary" : "secondary"}>
          {label}
        </AdminButtonLink>
      ))}
    </nav>
  );
}
