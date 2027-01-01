"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2, Mail, type LucideIcon } from "lucide-react";
import { AdminDialog, AdminDialogClose } from "../components/dialog";
import { AdminButton } from "../components/ui";
import type { OnboardingItem } from "../types";
import { reissueOwnerInvite } from "./actions";

// Row actions for a company whose Owner has not signed in. Both email the
// Owner a new invite link (the API has one call for it); the old link stops
// working and the new one is never shown to the admin.

function useReissue(companyId: string) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  function onOpenChange(next: boolean) {
    setOpen(next);
    if (!next) setMessage(null);
  }
  function confirm() {
    startTransition(async () => {
      const result = await reissueOwnerInvite(companyId);
      if (!result.ok) return setMessage(result.message);
      onOpenChange(false);
      // The row shows the new link's expiry.
      router.refresh();
    });
  }
  return { open, onOpenChange, message, pending, confirm };
}

export function ResendEmailDialog({ item }: { item: OnboardingItem }) {
  const reissue = useReissue(item.companyId);
  return (
    <AdminDialog
      open={reissue.open}
      onOpenChange={reissue.onOpenChange}
      trigger={
        <AdminButton icon={Mail} className="h-8 px-2.5 text-xs">
          Resend<span className="sr-only"> sign-in email</span>
        </AdminButton>
      }
      title="Resend the sign-in details?"
      description={`A new invite link is emailed to ${item.ownerEmail}; the current link stops working. Only the Owner receives it.`}
      footer={<Footer icon={Mail} label="Send email" pending={reissue.pending} onConfirm={reissue.confirm} />}
    >
      <p className="rounded-[10px] bg-admin-muted px-3 py-2.5 text-xs leading-snug text-admin-body">
        {item.companyName} · {item.ownerName}. The link is never shown to you.
      </p>
      <Refusal message={reissue.message} />
    </AdminDialog>
  );
}

export function RegenerateDialog({ item }: { item: OnboardingItem }) {
  const reissue = useReissue(item.companyId);
  return (
    <AdminDialog
      open={reissue.open}
      onOpenChange={reissue.onOpenChange}
      trigger={
        <AdminButton icon={KeyRound} className="h-8 px-2.5 text-xs">
          Regenerate<span className="sr-only"> credentials</span>
        </AdminButton>
      }
      title="Regenerate the Owner's credentials?"
      description={`The current link stops working. A new one, valid for 72 hours, is emailed to ${item.ownerEmail}.`}
      footer={<Footer icon={KeyRound} label="Regenerate and email" pending={reissue.pending} onConfirm={reissue.confirm} />}
    >
      <p className="rounded-[10px] bg-admin-muted px-3 py-2.5 text-xs leading-snug text-admin-body">
        {item.companyName} · {item.ownerName}. The new link goes to the Owner only and is never shown to you.
      </p>
      <Refusal message={reissue.message} />
    </AdminDialog>
  );
}

function Footer({ icon, label, pending, onConfirm }: { icon: LucideIcon; label: string; pending: boolean; onConfirm: () => void }) {
  return (
    <>
      <AdminDialogClose asChild>
        <AdminButton>Cancel</AdminButton>
      </AdminDialogClose>
      <AdminButton
        icon={pending ? Loader2 : icon}
        variant="primary"
        onClick={onConfirm}
        disabled={pending}
        aria-busy={pending || undefined}
        className={pending ? "[&>svg]:animate-spin" : undefined}
      >
        {pending ? "Sending…" : label}
      </AdminButton>
    </>
  );
}

function Refusal({ message }: { message: string | null }) {
  return message ? (
    <p role="alert" className="rounded-[10px] bg-admin-danger-soft px-3 py-2.5 text-[12.5px] text-admin-danger">
      {message}
    </p>
  ) : null;
}
