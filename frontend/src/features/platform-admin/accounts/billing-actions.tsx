"use client";

import { useId, useState, useTransition, type ReactNode } from "react";
import { CalendarClock, CreditCard, Info } from "lucide-react";
import { formatDateOnly } from "@/lib/format/dates";
import { formatMoney } from "@/lib/format/money";
import { MAX_PAID_MONTHS, MAX_TRIAL_DAYS, wholeNumber } from "../billing-limits";
import { AdminDialog } from "../components/dialog";
import { AdminField, AdminInput } from "../components/form";
import { AdminButton } from "../components/ui";
import { ICON_STROKE } from "../sidebar-modes";
import type { CompanyAccountDetail, CompanyBilling } from "../types";
import { changeTrial, recordPayment, type CompanyActionResult } from "./company-actions";
import { Footer, Refusal } from "./enforcement-actions";

// Billing actions for a company: record a payment the platform team received,
// and change the trial. There is no payment gateway, so paid time only ever
// changes here; both are recorded in the audit log.

// Open state, the refusal message and the pending flag of one dialog.
function useBillingDialog() {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  function onOpenChange(next: boolean) {
    setOpen(next);
    if (!next) setMessage(null);
  }
  function submit(action: () => Promise<CompanyActionResult>) {
    startTransition(async () => {
      const result = await action();
      if (result.ok) onOpenChange(false);
      else setMessage(result.message);
    });
  }
  return { open, onOpenChange, message, setMessage, pending, submit };
}

export function RecordPaymentDialog({ company, billing }: { company: CompanyAccountDetail; billing: CompanyBilling }) {
  const id = useId();
  const dialog = useBillingDialog();
  const [months, setMonths] = useState("1");
  const [note, setNote] = useState("");
  const count = wholeNumber(months, 1, MAX_PAID_MONTHS);
  const hasAccess = company.subscription.state === "trial" || company.subscription.state === "paid";

  function confirm() {
    if (count === null) return dialog.setMessage(`Enter a whole number of months (1 to ${MAX_PAID_MONTHS}).`);
    dialog.submit(() => recordPayment(company.id, count, note));
  }

  return (
    <AdminDialog
      open={dialog.open}
      onOpenChange={dialog.onOpenChange}
      trigger={
        <AdminButton icon={CreditCard} variant="primary">
          Record payment
        </AdminButton>
      }
      title={`Record a payment for ${company.name}`}
      description="For a payment you have already received. It adds paid time to the company's subscription."
      footer={<Footer icon={CreditCard} variant="primary" pending={dialog.pending} onConfirm={confirm} label="Record payment" />}
    >
      <AdminField label="Months paid for" htmlFor={`${id}-months`}>
        <AdminInput id={`${id}-months`} type="number" inputMode="numeric" min={1} max={MAX_PAID_MONTHS} step={1} value={months} onChange={(event) => setMonths(event.target.value)} required />
      </AdminField>
      <AdminField label="Note (optional)" htmlFor={`${id}-note`}>
        <AdminInput id={`${id}-note`} value={note} onChange={(event) => setNote(event.target.value)} maxLength={200} placeholder="e.g. Bank transfer, reference 4471" />
      </AdminField>
      <Facts>
        <li>
          {count ?? "—"} {count === 1 ? "month" : "months"} × {formatMoney(billing.monthlyPrice)} per month on the {company.plan} plan.
        </li>
        <li>{hasAccess && billing.accessEndsOn ? `Starts the day after the access the company already has (until ${formatDateOnly(billing.accessEndsOn)}).` : "The paid time starts today."}</li>
        {company.status === "suspended-nonpayment" ? <li>Access to the Back Office is restored straight away.</li> : null}
        {company.status === "suspended-admin" ? <li>The company stays suspended by an administrator until it is reactivated.</li> : null}
      </Facts>
      <Refusal message={dialog.message} />
      <AuditNote>Saved as an invoice and in the audit log under your name. A recorded payment can&apos;t be removed here.</AuditNote>
    </AdminDialog>
  );
}

// `today` is the Sri Lanka date, "2027-01-14".
export function ChangeTrialDialog({ company, billing, today }: { company: CompanyAccountDetail; billing: CompanyBilling; today: string }) {
  const id = useId();
  const dialog = useBillingDialog();
  // Until the Owner accepts the invite the trial hasn't started: its length is set. Afterwards, its last day.
  const notStarted = company.status === "pending";
  const [days, setDays] = useState(String(billing.trialDays));
  const [endsOn, setEndsOn] = useState(billing.trialEndsOn ?? today);

  function confirm() {
    if (notStarted) {
      const count = wholeNumber(days, 0, MAX_TRIAL_DAYS);
      if (count === null) return dialog.setMessage(`Enter a whole number of days (0 to ${MAX_TRIAL_DAYS}).`);
      return dialog.submit(() => changeTrial(company.id, { days: count }));
    }
    if (!endsOn) return dialog.setMessage("Choose the last day of the trial.");
    dialog.submit(() => changeTrial(company.id, { endsOn }));
  }

  const paidAhead = billing.paidUntil !== null && billing.paidUntil >= today;

  return (
    <AdminDialog
      open={dialog.open}
      onOpenChange={dialog.onOpenChange}
      trigger={<AdminButton icon={CalendarClock}>Change trial</AdminButton>}
      title={`Change the trial of ${company.name}`}
      description={notStarted ? "The trial starts the day the Owner accepts the invite." : "Move the last day of the trial, in Sri Lanka time."}
      footer={<Footer icon={CalendarClock} variant="primary" pending={dialog.pending} onConfirm={confirm} label="Save trial" />}
    >
      {notStarted ? (
        <AdminField label="Trial length in days (0 = no trial)" htmlFor={`${id}-days`}>
          <AdminInput id={`${id}-days`} type="number" inputMode="numeric" min={0} max={MAX_TRIAL_DAYS} step={1} value={days} onChange={(event) => setDays(event.target.value)} required />
        </AdminField>
      ) : (
        <AdminField label="Last day of the trial" htmlFor={`${id}-ends-on`}>
          <AdminInput id={`${id}-ends-on`} type="date" value={endsOn} onChange={(event) => setEndsOn(event.target.value)} required />
        </AdminField>
      )}
      <Facts>
        {notStarted ? (
          <li>With no trial, the company is locked when the Owner accepts the invite, until a payment is recorded.</li>
        ) : endsOn && endsOn < today ? (
          <li>{paidAhead ? "The trial ends now; the company keeps its paid time." : "The trial ends now: the company is suspended for non-payment until a payment is recorded."}</li>
        ) : (
          <li>{company.status === "suspended-nonpayment" ? "Access to the Back Office is restored straight away." : "The company keeps access until this day, or until its paid time ends if that is later."}</li>
        )}
      </Facts>
      <Refusal message={dialog.message} />
      <AuditNote>Recorded in the audit log under your name.</AuditNote>
    </AdminDialog>
  );
}

function Facts({ children }: { children: ReactNode }) {
  return <ul className="list-disc space-y-1 rounded-[10px] bg-admin-muted py-2.5 pr-3 pl-7 text-xs leading-snug text-admin-body">{children}</ul>;
}

function AuditNote({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 text-[11px] text-admin-muted-text">
      <Info aria-hidden="true" strokeWidth={ICON_STROKE} className="mt-px size-3.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
