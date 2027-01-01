"use client";

import { useState, useTransition, type ReactNode } from "react";
import { ArrowLeft, CheckCircle2, ClipboardCopy, Download, Info, Loader2, Mail, Plus, TriangleAlert } from "lucide-react";
import { formatDateOnly } from "@/lib/format/dates";
import { AdminButton, AdminButtonLink } from "../components/ui";
import { ICON_STROKE } from "../sidebar-modes";
import type { CreatedCompany, OwnerInvite } from "../types";
import { reissueOwnerInvite } from "./actions";
import { onboardingHref } from "./search-params";

// What the company starts with, as chosen in the wizard.
function accessNote({ trialDays, paidUntil }: CreatedCompany["billing"]) {
  if (paidUntil) return `Paid until ${formatDateOnly(paidUntil)}.`;
  return trialDays > 0 ? `The ${trialDays}-day free trial starts that day.` : "There is no trial: the company stays locked until a payment is recorded.";
}

const formatExpiry = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Colombo" }).format(new Date(iso));

// Quotes every cell, and prefixes values a spreadsheet would run as a formula.
const csvCell = (value: string) => `"${(/^[=+\-@\t\r]/.test(value) ? `'${value}` : value).replaceAll('"', '""')}"`;

// One-row CSV with the details the admin passes on to the Owner.
function downloadInviteCsv({ company, property, owner }: CreatedCompany, invite: OwnerInvite) {
  const expires = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo" }).format(new Date(invite.expiresAt));
  const rows = [
    ["Company", "Company site", "Property", "Plan", "Owner name", "Owner email", "Owner phone", "Invite link", "Link expires (Sri Lanka time)"],
    [company.name, company.siteHost, property.name, company.plan.name, owner.fullName, owner.email, owner.phone ?? "", invite.url, expires],
  ];
  // BOM so Excel reads the file as UTF-8.
  const csv = "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${company.subdomain}-owner-invite.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

// Result screen: the company exists, and the Owner's first single-use invite
// link is shown once for the admin to pass on. A replacement link is only ever
// emailed to the Owner, never shown here.
export function InvitePanel({ created, onCreateAnother }: { created: CreatedCompany; onCreateAnother: () => void }) {
  const [invite, setInvite] = useState<OwnerInvite | null>(created.invite);
  // Expiry of a replacement link emailed to the Owner.
  const [emailedUntil, setEmailedUntil] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [regenerating, startRegenerate] = useTransition();
  const { company, owner } = created;

  const regenerate = () =>
    startRegenerate(async () => {
      const result = await reissueOwnerInvite(company.id);
      if (result.ok) {
        setInvite(null);
        setEmailedUntil(result.expiresAt);
        setError(null);
      } else {
        setError(result.message);
      }
    });

  return (
    <div className="flex flex-col gap-5" aria-live="polite">
      <header className="flex items-start gap-3">
        <span aria-hidden="true" className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-admin-success-soft text-admin-success">
          <CheckCircle2 strokeWidth={ICON_STROKE} className="size-5" />
        </span>
        <div className="min-w-0">
          <h2 id="create-company-step-title" className="text-base font-semibold text-admin-heading">
            {company.name} is ready
          </h2>
          <p className="mt-1 text-[12.5px] text-admin-muted-text">
            Pending setup until {owner.fullName} opens the invite link and sets a password. {accessNote(created.billing)}
            {invite ? ` The link works once, until ${formatExpiry(invite.expiresAt)}.` : emailedUntil ? ` The emailed link works once, until ${formatExpiry(emailedUntil)}.` : null}
          </p>
        </div>
      </header>

      {invite ? (
        <>
          <Callout icon={Info} tone="info">
            Send this link to {owner.email} yourself, by email or WhatsApp. Only the Owner should get it: whoever opens it sets the Owner&apos;s password.
          </Callout>
          <Callout icon={TriangleAlert} tone="warning">
            The link is shown only here, now. If it gets lost, email the Owner a new one; the old link then stops working. A new link is never shown to you.
          </Callout>
        </>
      ) : emailedUntil ? (
        <Callout icon={Mail} tone="info">
          A new invite link was emailed to {owner.email}. The earlier link no longer works.
        </Callout>
      ) : (
        <Callout icon={TriangleAlert} tone="danger">
          The company was created, but the invite link couldn&apos;t be issued. Email it to the Owner now.
        </Callout>
      )}

      <section aria-label="Owner invite" className="flex flex-col gap-3 rounded-[10px] border border-admin-border p-4">
        <CopyField label="Owner email" value={owner.email} />
        {invite ? <CopyField label="Invite link" value={invite.url} note="Owner only. Never send it to Managers or Front Desk staff." /> : null}
        <CopyField label="Company site" value={company.siteHost} />
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <AdminButton icon={regenerating ? Loader2 : Mail} onClick={regenerate} disabled={regenerating} aria-busy={regenerating || undefined} className={regenerating ? "[&>svg]:animate-spin" : undefined}>
          {regenerating ? "Sending…" : "Email the Owner a new link"}
        </AdminButton>
        {invite ? (
          <AdminButton icon={Download} onClick={() => downloadInviteCsv(created, invite)}>
            Download CSV
          </AdminButton>
        ) : null}
        {error ? (
          <p role="alert" className="text-xs text-admin-danger">
            {error}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-admin-border pt-4">
        <AdminButtonLink href={onboardingHref()} icon={ArrowLeft}>
          Back to Onboarding
        </AdminButtonLink>
        <AdminButton icon={Plus} onClick={onCreateAnother}>
          Create another company
        </AdminButton>
      </div>
    </div>
  );
}

const CALLOUT_TONE = {
  info: "bg-admin-info-soft text-admin-info",
  warning: "bg-admin-warning-soft text-admin-warning",
  danger: "bg-admin-danger-soft text-admin-danger",
} as const;

function Callout({ icon: Icon, tone, children }: { icon: typeof Info; tone: keyof typeof CALLOUT_TONE; children: ReactNode }) {
  return (
    <p className={`flex items-start gap-2 rounded-[10px] px-3 py-2.5 text-xs leading-snug ${CALLOUT_TONE[tone]}`}>
      <Icon aria-hidden="true" strokeWidth={ICON_STROKE} className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

function CopyField({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[11px] leading-[14px] font-medium text-admin-muted-text">{label}</span>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-md border border-admin-border bg-admin-muted px-3 py-2 font-mono text-[12.5px] text-admin-heading">{value}</code>
        <CopyButton text={value} srLabel={`Copy ${label.toLowerCase()}`} />
      </div>
      {note ? <p className="text-[11px] text-admin-muted-text">{note}</p> : null}
    </div>
  );
}

function CopyButton({ text, srLabel }: { text: string; srLabel: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable (insecure context); the value is selectable on screen.
    }
  };
  return (
    <AdminButton icon={copied ? CheckCircle2 : ClipboardCopy} onClick={copy} aria-label={srLabel} className={copied ? "text-admin-success" : undefined}>
      {copied ? "Copied" : "Copy"}
    </AdminButton>
  );
}
