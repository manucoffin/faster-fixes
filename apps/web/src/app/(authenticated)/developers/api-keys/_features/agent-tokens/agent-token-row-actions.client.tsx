"use client";

import { AlertDialog } from "@workspace/ui/components/alert-dialog";
import { Button } from "@workspace/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { MoreHorizontal, Pencil, ShieldOff, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import type { ListAgentTokensOutput } from "../../../_services/list-agent-tokens";
import { DeleteAgentTokenDialogContent } from "./delete-agent-token-dialog-content.client";
import { RevokeAgentTokenDialogContent } from "./revoke-agent-token-dialog-content.client";
import { UpdateAgentTokenDialog } from "./update-agent-token-dialog.client";

type OpenDialog = "rename" | "revoke" | "delete" | null;

type AgentTokenRowActionsProps = {
  organizationId: string;
  token: ListAgentTokensOutput[number];
};

export function AgentTokenRowActions({
  organizationId,
  token,
}: AgentTokenRowActionsProps) {
  const [openDialog, setOpenDialog] = useState<OpenDialog>(null);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);

  const handleOpenChange = (open: boolean) => {
    if (!open) setOpenDialog(null);
  };

  // The menu item that opened the dialog is gone, so the focus would be lost.
  const focusMenuTrigger = () => menuTriggerRef.current?.focus();

  return (
    <div className="flex justify-end">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            ref={menuTriggerRef}
            variant="ghost"
            size="icon-sm"
            aria-label={`Actions for ${token.name}`}
          >
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setOpenDialog("rename")}>
            <Pencil className="size-4" />
            Rename
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {token.state !== "revoked" && (
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => setOpenDialog("revoke")}
            >
              <ShieldOff className="size-4" />
              Revoke
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => setOpenDialog("delete")}
          >
            <Trash2 className="size-4" />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <UpdateAgentTokenDialog
        open={openDialog === "rename"}
        onOpenChange={handleOpenChange}
        onCloseAutoFocus={focusMenuTrigger}
        organizationId={organizationId}
        tokenId={token.id}
        name={token.name}
      />
      <AlertDialog
        open={openDialog === "revoke"}
        onOpenChange={handleOpenChange}
      >
        <RevokeAgentTokenDialogContent
          organizationId={organizationId}
          tokenId={token.id}
          tokenName={token.name}
          onCloseAutoFocus={focusMenuTrigger}
        />
      </AlertDialog>
      <AlertDialog
        open={openDialog === "delete"}
        onOpenChange={handleOpenChange}
      >
        <DeleteAgentTokenDialogContent
          organizationId={organizationId}
          tokenId={token.id}
          tokenName={token.name}
          onCloseAutoFocus={focusMenuTrigger}
        />
      </AlertDialog>
    </div>
  );
}
