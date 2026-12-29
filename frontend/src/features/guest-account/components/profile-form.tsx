"use client";

import { useActionState, type ComponentProps } from "react";
import type { Guest } from "@/lib/auth/guest";
import { useAuthForm } from "@/lib/forms/use-auth-form";
import { cn } from "@/lib/utils";
import { updateProfile } from "../actions";
import { initialProfileState, type ProfileFormState } from "../form-state";
import { profileSchema } from "../schema";

export type ProfileField = "fullName" | "mobile" | "whatsapp" | "residency";

// `focusField` is the field the traveller chose to edit.
type ProfileFormProps = { guest: Guest; focusField: ProfileField; onSaved: () => void; onCancel: () => void };

export function ProfileForm({ guest, focusField, onSaved, onCancel }: ProfileFormProps) {
  const [state, action, pending] = useActionState(async (previous: ProfileFormState, formData: FormData) => {
    const next = await updateProfile(previous, formData);
    if (next.saved) onSaved();
    return next;
  }, initialProfileState);
  const { formRef, errors, onSubmit, onBlur, onChange } = useAuthForm(profileSchema, state);

  const residency = state.values?.residency ?? guest.residency ?? "";

  return (
    <form ref={formRef} action={action} onSubmit={onSubmit} onBlur={onBlur} onChange={onChange} noValidate className="mt-3 space-y-4">
      {state.message ? (
        <p data-form-message="" tabIndex={-1} role="alert" className="rounded-2xl border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive outline-none">
          {state.message}
        </p>
      ) : null}
      <Field
        id="profile-name"
        name="fullName"
        label="Full name"
        autoComplete="name"
        defaultValue={state.values?.fullName ?? guest.fullName}
        error={errors.fullName}
        required
        autoFocus={focusField === "fullName"}
      />
      <div>
        <label htmlFor="profile-residency" className={labelClass}>
          Rate type
        </label>
        {/* The key re-applies the default: React resets the form after each submit. */}
        <select
          key={residency}
          id="profile-residency"
          name="residency"
          defaultValue={residency}
          autoFocus={focusField === "residency"}
          aria-invalid={errors.residency ? true : undefined}
          aria-describedby={errors.residency ? "profile-residency-error" : "profile-residency-hint"}
          className={controlClass}
        >
          <option value="">Not chosen</option>
          <option value="resident">Resident (LKR)</option>
          <option value="non-resident">Non-resident (USD)</option>
        </select>
        <p id="profile-residency-hint" className="mt-1.5 pl-1 text-xs text-muted-foreground">
          Sri Lankan residents pay in LKR, everyone else in USD.
        </p>
        {errors.residency ? (
          <p id="profile-residency-error" className="mt-1.5 pl-1 text-xs text-destructive">
            {errors.residency}
          </p>
        ) : null}
      </div>
      <Field
        id="profile-mobile"
        name="mobile"
        type="tel"
        label="Mobile number"
        autoFocus={focusField === "mobile"}
        hint="With country code. Leave empty to remove it."
        autoComplete="tel"
        placeholder="+94 77 123 4567"
        defaultValue={state.values?.mobile ?? guest.mobile ?? ""}
        error={errors.mobile}
      />
      <Field
        id="profile-whatsapp"
        name="whatsapp"
        type="tel"
        label="WhatsApp number"
        autoFocus={focusField === "whatsapp"}
        hint="Add it to get booking messages on WhatsApp too."
        autoComplete="tel"
        placeholder="+94 77 123 4567"
        defaultValue={state.values?.whatsapp ?? guest.whatsapp ?? ""}
        error={errors.whatsapp}
      />
      <div className="flex flex-wrap gap-3 pt-1">
        <button
          type="submit"
          disabled={pending}
          className="focus-ring inline-flex min-h-12 items-center justify-center rounded-full bg-brand-tropical px-7 text-sm font-medium text-white shadow-md transition-opacity hover:opacity-90 disabled:cursor-wait disabled:opacity-80 motion-reduce:transition-none"
        >
          {pending ? "Saving…" : "Save changes"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={pending}
          className="focus-ring inline-flex min-h-12 items-center justify-center rounded-full border border-brand-tropical px-7 text-sm font-medium text-brand-tropical transition-colors hover:bg-brand-aqua disabled:opacity-80 motion-reduce:transition-none"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

const labelClass = "mb-1.5 block text-sm font-medium text-brand-tropical";
const controlClass =
  "focus-ring h-12 w-full rounded-2xl border border-brand-lagoon bg-white px-4 text-sm text-brand-tropical placeholder:text-muted-foreground";

type FieldProps = ComponentProps<"input"> & { id: string; label: string; hint?: string; error?: string };

function Field({ id, label, hint, error, ...input }: FieldProps) {
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ") || undefined;
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(controlClass, error && "border-destructive")}
        {...input}
      />
      {hint ? (
        <p id={`${id}-hint`} className="mt-1.5 pl-1 text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 pl-1 text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
