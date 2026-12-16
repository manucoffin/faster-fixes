"use client";

import { Button } from "@workspace/ui/components/button";
import { useState } from "react";
import { LabelFormDialog } from "./label-form-dialog.client";

type EditLabelButtonProps = {
  label: { id: string; name: string; color: string };
};

export function EditLabelButton({ label }: EditLabelButtonProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        Edit
      </Button>
      <LabelFormDialog
        target={{ kind: "edit", label }}
        open={open}
        onOpenChange={setOpen}
      />
    </>
  );
}
