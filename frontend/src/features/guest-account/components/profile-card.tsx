"use client";

import { useEffect, useRef, useState } from "react";
import { CircleCheck } from "lucide-react";
import type { Guest } from "@/lib/auth/guest";
import { initials } from "@/lib/format/names";
import { cn } from "@/lib/utils";
import { cardClass, outlineButtonClass } from "../styles";
import { ProfileForm, type ProfileField } from "./profile-form";

const RATE_TYPES = { resident: "Resident · LKR", "non-resident": "Non-resident · USD" };

// The traveller's details, switching to a form and back in place.
export function ProfileCard({ guest }: { guest: Guest }) {
  // The field the form opens on; null while just viewing.
  const [editing, setEditing] = useState<ProfileField | null>(null);
  const [saved, setSaved] = useState(false);
  const cardRef = useRef<HTMLElement>(null);
  const lastEdited = useRef<ProfileField | null>(null);

  // Closing the form gives focus back to the button that opened it.
  useEffect(() => {
    if (!editing && lastEdited.current) {
      cardRef.current?.querySelector<HTMLElement>(`[data-edit="${lastEdited.current}"]`)?.focus();
    }
    lastEdited.current = editing;
  }, [editing]);

  function edit(field: ProfileField) {
    setSaved(false);
    setEditing(field);
  }

  const rows: { field: ProfileField; label: string; value: string; action: string }[] = [
    { field: "residency", label: "Rate type", value: guest.residency ? RATE_TYPES[guest.residency] : "Not chosen", action: guest.residency ? "Change" : "Choose" },
    { field: "mobile", label: "Mobile (optional)", value: guest.mobile ?? "Not added", action: guest.mobile ? "Edit" : "Add" },
    { field: "whatsapp", label: "WhatsApp (optional)", value: guest.whatsapp ?? "Not added", action: guest.whatsapp ? "Edit" : "Add" },
  ];

  return (
    <section ref={cardRef} aria-labelledby="profile-title" className={cn(cardClass, "p-5")}>
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-full bg-brand-blaze font-semibold text-white">
          {initials(guest.fullName)}
        </span>
        <div className="min-w-0">
          <h2 id="profile-title" className="font-semibold break-words text-brand-tropical">
            {guest.fullName}
          </h2>
          <p className="text-xs break-words text-muted-foreground">{guest.email}</p>
        </div>
      </div>
      {guest.emailVerified ? (
        <p className="mt-3 inline-flex rounded-full bg-brand-aqua px-3 py-1 text-xs font-semibold text-brand-deep-teal">Email verified</p>
      ) : null}

      {/* Always mounted, so screen readers announce the message when it appears. */}
      <div role="status">
        {saved ? (
          <p className="mt-4 flex items-center gap-2 rounded-2xl bg-brand-aqua px-3 py-2.5 text-sm font-medium text-brand-tropical">
            <CircleCheck aria-hidden="true" className="size-5 shrink-0" />
            Your details have been saved.
          </p>
        ) : null}
      </div>

      <h3 className="mt-4 border-t border-brand-lagoon/40 pt-4 text-sm font-semibold text-brand-tropical">Traveller profile</h3>
      {editing ? (
        <ProfileForm
          guest={guest}
          focusField={editing}
          onSaved={() => {
            setSaved(true);
            setEditing(null);
          }}
          onCancel={() => setEditing(null)}
        />
      ) : (
        <>
          <dl className="mt-1 text-sm">
            {rows.map(({ field, label, value, action }) => (
              <div key={field} className="flex min-h-11 flex-wrap items-center justify-between gap-x-3">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="flex items-center gap-2 text-xs font-semibold text-brand-tropical">
                  {value}
                  <button
                    type="button"
                    data-edit={field}
                    onClick={() => edit(field)}
                    className="focus-ring min-h-11 rounded-sm px-1 text-brand-deep-teal underline-offset-4 hover:underline"
                  >
                    {action}
                    <span className="sr-only"> {label.replace(" (optional)", "")}</span>
                  </button>
                </dd>
              </div>
            ))}
            <div className="flex min-h-11 items-center justify-between gap-3">
              <dt className="text-xs text-muted-foreground">Booking messages</dt>
              <dd className="rounded-full bg-brand-aqua px-3 py-1 text-xs font-semibold text-brand-deep-teal">
                {guest.whatsapp ? "Email + WhatsApp" : "Email"}
              </dd>
            </div>
          </dl>
          <button type="button" data-edit="fullName" onClick={() => edit("fullName")} className={cn(outlineButtonClass, "mt-3 w-full justify-center")}>
            Edit details
          </button>
        </>
      )}
    </section>
  );
}
