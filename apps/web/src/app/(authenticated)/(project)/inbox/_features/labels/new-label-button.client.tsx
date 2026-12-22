"use client";

import { LABELS_PER_ORGANIZATION } from "@/app/_domains/feedback/_helpers/feedback-label";
import { useActiveOrganization } from "@/lib/auth";
import { Button } from "@workspace/ui/components/button";
import { Plus } from "lucide-react";
import { useState } from "react";
import { LabelFormDialog } from "./label-form-dialog.client";

type NewLabelButtonProps = {
  /** Every Label of the Organization. */
  labels: { color: string }[];
};

export function NewLabelButton({ labels }: NewLabelButtonProps) {
  const { data: activeOrg } = useActiveOrganization();
  const [isOpen, setIsOpen] = useState(false);
  if (!activeOrg) return null;

  const isAtLimit = labels.length >= LABELS_PER_ORGANIZATION;

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="mt-1 h-7 w-full justify-start gap-2 px-1 font-normal text-muted-foreground has-[>svg]:px-1"
        onClick={() => setIsOpen(true)}
        disabled={isAtLimit}
      >
        <Plus aria-hidden className="size-4" />
        New label
      </Button>
      {isAtLimit && (
        <p className="px-1 text-xs text-muted-foreground">
          This organization has {LABELS_PER_ORGANIZATION} labels, the most it
          can have.
        </p>
      )}
      <LabelFormDialog
        target={{
          kind: "create",
          organizationId: activeOrg.id,
          usedColors: labels.map((label) => label.color),
        }}
        open={isOpen}
        onOpenChange={setIsOpen}
      />
    </>
  );
}
