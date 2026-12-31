"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { toApiError } from "@/lib/api-client/errors";
import { FOCUS_SCOPE } from "../status-tokens";
import type { RoomType, RoomUnit } from "../types";

// What the user asked to delete.
export type DeleteTarget = { kind: "unit"; unit: RoomUnit } | { kind: "room-type"; roomType: RoomType };

type DeleteDialogProps = {
  target: DeleteTarget;
  // How many units use the room type being deleted.
  unitCount: number;
  onClose: () => void;
  // Rejects with an ApiError when it can't be deleted.
  onDelete: (target: DeleteTarget) => Promise<void>;
  // Re-reads the lists quietly (after a refusal, they may be out of date).
  onRefresh: () => void;
};

// Asks before deleting a unit or a room type. A room type that still has
// units can't be deleted, so it explains that instead.
export function DeleteDialog({ target, unitCount, onClose, onDelete, onRefresh }: DeleteDialogProps) {
  const toast = useToast();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isUnit = target.kind === "unit";
  const name = isUnit ? target.unit.name : target.roomType.name;
  const hasUnits = !isUnit && unitCount > 0;

  async function confirm() {
    setPending(true);
    setError(null);
    try {
      await onDelete(target);
      toast(isUnit ? "Unit deleted" : "Room type deleted");
      onClose();
    } catch (failure) {
      setError(toApiError(failure).message);
      onRefresh();
      setPending(false);
    }
  }

  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={isUnit ? "Delete this unit?" : "Delete this room type?"}
      confirmLabel="Delete"
      confirmDisabled={hasUnits}
      onConfirm={() => void confirm()}
      pending={pending}
      error={error}
      className={FOCUS_SCOPE}
    >
      <p>
        <span className="font-semibold text-foreground">{name}</span>{" "}
        {isUnit
          ? "and its date blocks will be deleted. This can't be undone."
          : hasUnits
            ? `still has ${unitCount} ${unitCount === 1 ? "unit" : "units"}. Move them to another room type or delete them first.`
            : "will be deleted. This can't be undone."}
      </p>
    </ConfirmDialog>
  );
}
