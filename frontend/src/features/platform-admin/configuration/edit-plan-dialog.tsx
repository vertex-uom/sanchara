"use client";

import { useId, useState, useTransition } from "react";
import { Info, Pencil, Save } from "lucide-react";
import { Footer, Refusal } from "../accounts/enforcement-actions";
import { MAX_PLAN_LIMIT, PLAN_PRICE_PATTERN, wholeNumber } from "../billing-limits";
import { AdminDialog } from "../components/dialog";
import { AdminField, AdminInput } from "../components/form";
import { AdminButton } from "../components/ui";
import { ICON_STROKE } from "../sidebar-modes";
import type { PlanDefinition } from "../types";
import { updatePlan } from "./actions";

type LimitKey = keyof PlanDefinition["limits"];

const LIMITS: { key: LimitKey; label: string }[] = [
  { key: "properties", label: "Properties" },
  { key: "units", label: "Units" },
  { key: "staffAccounts", label: "Staff accounts" },
];

const limitText = (value: number | null) => (value === null ? "" : String(value));

const fieldsOf = (plan: PlanDefinition) => ({
  price: plan.monthlyPriceText,
  properties: limitText(plan.limits.properties),
  units: limitText(plan.limits.units),
  staffAccounts: limitText(plan.limits.staffAccounts),
});

// Changes a plan's price and limits. The price is sent as typed (the API
// converts it); an empty limit means no limit. Recorded in the audit log.
export function EditPlanDialog({ plan }: { plan: PlanDefinition }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [fields, setFields] = useState(() => fieldsOf(plan));
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // Opens on the plan as it is now, not on what was typed last time.
  function onOpenChange(next: boolean) {
    setOpen(next);
    setMessage(null);
    if (next) setFields(fieldsOf(plan));
  }

  const set = (key: keyof typeof fields) => (event: { target: { value: string } }) => setFields((current) => ({ ...current, [key]: event.target.value }));

  function confirm() {
    const monthlyPrice = fields.price.trim();
    if (!PLAN_PRICE_PATTERN.test(monthlyPrice)) return setMessage("Enter the price as a number with up to 2 decimals, e.g. 6900 or 6900.50.");
    const limits = { properties: null, units: null, staffAccounts: null } as PlanDefinition["limits"];
    for (const { key, label } of LIMITS) {
      const text = fields[key].trim();
      if (text === "") continue;
      const value = wholeNumber(text, 1, MAX_PLAN_LIMIT);
      if (value === null) return setMessage(`${label}: enter a whole number from 1 to ${MAX_PLAN_LIMIT}, or leave it empty for no limit.`);
      limits[key] = value;
    }
    startTransition(async () => {
      const result = await updatePlan(plan.code, { monthlyPrice, limits });
      if (result.ok) onOpenChange(false);
      else setMessage(result.message);
    });
  }

  return (
    <AdminDialog
      open={open}
      onOpenChange={onOpenChange}
      trigger={
        <AdminButton icon={Pencil} aria-label={`Edit the ${plan.name} plan`}>
          Edit
        </AdminButton>
      }
      title={`Edit the ${plan.name} plan`}
      description={`${plan.companies.toLocaleString("en-US")} ${plan.companies === 1 ? "company is" : "companies are"} on this plan.`}
      footer={<Footer icon={Save} variant="primary" pending={pending} onConfirm={confirm} label="Save plan" />}
    >
      <AdminField label={`Price per month (${plan.monthlyPrice.currency})`} htmlFor={`${id}-price`}>
        <AdminInput id={`${id}-price`} inputMode="decimal" value={fields.price} onChange={set("price")} maxLength={10} required />
      </AdminField>
      <div className="grid gap-3 sm:grid-cols-3">
        {LIMITS.map(({ key, label }) => (
          <AdminField key={key} label={label} htmlFor={`${id}-${key}`}>
            <AdminInput id={`${id}-${key}`} inputMode="numeric" value={fields[key]} onChange={set(key)} maxLength={4} placeholder="No limit" />
          </AdminField>
        ))}
      </div>
      <ul className="list-disc space-y-1 rounded-[10px] bg-admin-muted py-2.5 pr-3 pl-7 text-xs leading-snug text-admin-body">
        <li>The new price applies to payments recorded from now on. Payments already recorded keep their amount.</li>
        <li>A lower staff limit removes nobody; it stops new invites once a company is at the limit.</li>
        <li>Leave a limit empty for no limit. Property and unit limits are shown only; nothing enforces them yet.</li>
      </ul>
      <Refusal message={message} />
      <p className="flex items-start gap-2 text-[11px] text-admin-muted-text">
        <Info aria-hidden="true" strokeWidth={ICON_STROKE} className="mt-px size-3.5 shrink-0" />
        <span>Recorded in the audit log under your name.</span>
      </p>
    </AdminDialog>
  );
}
