"use client";

import { canDeleteLabel } from "@/app/_domains/feedback/_helpers/feedback-label";
import { useActiveMemberRole } from "@/lib/auth";
import { Button } from "@workspace/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { DeleteLabelDialog } from "./delete-label-dialog.client";
import { LabelFormDialog } from "./label-form-dialog.client";

type LabelActionsDropdownProps = {
  label: { id: string; name: string; color: string; feedbackCount: number };
};

/** The menu of a Label: any Member edits it, only some Roles delete it. */
export function LabelActionsDropdown({ label }: LabelActionsDropdownProps) {
  const { data: memberRole } = useActiveMemberRole();
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="size-6 text-muted-foreground hover:text-foreground"
            aria-label={`Actions for the label ${label.name}`}
          >
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setIsEditOpen(true)}>
            <Pencil className="size-4" />
            Edit
          </DropdownMenuItem>
          {canDeleteLabel(memberRole?.role ?? "") && (
            <DropdownMenuItem
              onSelect={() => setIsDeleteOpen(true)}
              variant="destructive"
            >
              <Trash2 className="size-4" />
              Delete
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <LabelFormDialog
        target={{ kind: "edit", label }}
        open={isEditOpen}
        onOpenChange={setIsEditOpen}
      />
      <DeleteLabelDialog
        label={label}
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
      />
    </>
  );
}
