"use client";

import { Dialog } from "radix-ui";
import { MessageCircle, Phone, X } from "lucide-react";
import { outlineButtonClass } from "../styles";

type CancellationDialogProps = {
  propertyName: string;
  reference: string;
  stay: string;
  phone: string | null;
  whatsapp: string | null;
};

// Changes nothing itself: it only connects the traveller to the property, whose
// front desk cancels the booking.
export function CancellationDialog({ propertyName, reference, stay, phone, whatsapp }: CancellationDialogProps) {
  const message = `Hello, I would like to cancel my booking ${reference} at ${propertyName} (${stay}).`;
  return (
    <Dialog.Root>
      <Dialog.Trigger className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-full bg-red-50 px-4 text-sm font-medium text-red-700 transition-colors hover:bg-red-100 motion-reduce:transition-none">
        <X aria-hidden="true" className="size-4" />
        Request cancellation
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-3xl bg-white p-6 text-brand-tropical shadow-xl outline-none">
          <Dialog.Title className="pr-10 text-xl font-semibold">Request cancellation</Dialog.Title>
          <Dialog.Description className="mt-2 text-sm text-muted-foreground">
            Contact {propertyName} to cancel booking {reference}. Your booking stays confirmed until their front desk updates it.
          </Dialog.Description>
          <div className="mt-5 flex flex-col gap-3">
            {whatsapp ? (
              <a
                href={`https://wa.me/${whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="focus-ring inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-brand-tropical px-5 text-sm font-medium text-white"
              >
                <MessageCircle aria-hidden="true" className="size-4" />
                Message on WhatsApp
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            ) : null}
            {phone ? (
              <a href={`tel:${phone}`} className={`${outlineButtonClass} justify-center`}>
                <Phone aria-hidden="true" className="size-4" />
                Call {phone}
              </a>
            ) : null}
            {whatsapp || phone ? null : <p className="text-sm">This property hasn&apos;t added a phone number. Please contact them through their website.</p>}
          </div>
          <Dialog.Close aria-label="Close" className="focus-ring absolute top-4 right-4 inline-flex size-11 items-center justify-center rounded-full hover:bg-brand-aqua">
            <X aria-hidden="true" className="size-5" />
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
