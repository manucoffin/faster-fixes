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
import {
  AtSign,
  Link2,
  MoreHorizontal,
  Pencil,
  RefreshCw,
  Send,
  Trash2,
  UserX,
} from "lucide-react";
import { useRef, useState } from "react";

import { DeactivateReviewerDialogContent } from "../../_features/reviewer-actions/deactivate-reviewer-dialog-content.client";
import { DeleteReviewerDialogContent } from "../../_features/reviewer-actions/delete-reviewer-dialog-content.client";
import type { ListReviewersOutput } from "../_services/list-reviewers";
import { CopyReviewerLinkButton } from "./copy-link/copy-reviewer-link-button.client";
import { CopyReviewerLinkForUrlDialog } from "./copy-link/copy-reviewer-link-for-url-dialog.client";
import { UnavailableReviewerLinkButton } from "./copy-link/unavailable-reviewer-link-button.client";
import { EditReviewerEmailDialog } from "./edit-email/edit-reviewer-email-dialog.client";
import { RegenerateReviewerTokenDialog } from "./regenerate/regenerate-reviewer-token-dialog.client";
import { RenameReviewerDialog } from "./rename/rename-reviewer-dialog.client";
import { RestoreReviewerButton } from "./restore/restore-reviewer-button.client";
import { useSendReviewerInvite } from "./send-invite/use-send-reviewer-invite";

type Reviewer = ListReviewersOutput[number];

type OpenDialog =
  | "copyForUrl"
  | "newLink"
  | "rename"
  | "editEmail"
  | "deactivate"
  | "delete"
  | null;

type ReviewerRowActionsProps = {
  projectId: string;
  reviewer: Reviewer;
  onTokenRegenerated: (shareUrl: string) => void;
};

/** The action a Member comes for stays in the row, the others in its menu. */
export function ReviewerRowActions({
  projectId,
  reviewer,
  onTokenRegenerated,
}: ReviewerRowActionsProps) {
  const [openDialog, setOpenDialog] = useState<OpenDialog>(null);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const sendInvite = useSendReviewerInvite({
    projectId,
    email: reviewer.email,
  });

  const handleOpenChange = (open: boolean) => {
    if (!open) setOpenDialog(null);
  };

  // The menu item that opened the dialog is gone, so the focus would be lost.
  const focusMenuTrigger = () => menuTriggerRef.current?.focus();

  return (
    <div className="flex items-center justify-end gap-1">
      <PrimaryAction projectId={projectId} reviewer={reviewer} />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            ref={menuTriggerRef}
            variant="ghost"
            size="icon-sm"
            aria-label={`More actions for ${reviewer.name}`}
          >
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {reviewer.isActive && (
            <>
              {reviewer.email && (
                <DropdownMenuItem
                  disabled={sendInvite.isPending}
                  onSelect={() =>
                    sendInvite.mutate({ reviewerId: reviewer.id })
                  }
                >
                  <Send className="size-4" />
                  {reviewer.invitedAt ? "Resend invite" : "Send invite"}
                </DropdownMenuItem>
              )}
              {reviewer.hasLink && (
                <DropdownMenuItem onSelect={() => setOpenDialog("copyForUrl")}>
                  <Link2 className="size-4" />
                  Copy link for another URL
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onSelect={() => setOpenDialog("newLink")}>
                <RefreshCw className="size-4" />
                New link
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          )}
          <DropdownMenuItem onSelect={() => setOpenDialog("rename")}>
            <Pencil className="size-4" />
            Rename
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setOpenDialog("editEmail")}>
            <AtSign className="size-4" />
            Edit email
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {reviewer.isActive ? (
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => setOpenDialog("deactivate")}
            >
              <UserX className="size-4" />
              Deactivate
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => setOpenDialog("delete")}
            >
              <Trash2 className="size-4" />
              Delete
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <CopyReviewerLinkForUrlDialog
        reviewerId={reviewer.id}
        open={openDialog === "copyForUrl"}
        onOpenChange={handleOpenChange}
        onCloseAutoFocus={focusMenuTrigger}
      />
      <RegenerateReviewerTokenDialog
        open={openDialog === "newLink"}
        onOpenChange={handleOpenChange}
        onCloseAutoFocus={focusMenuTrigger}
        projectId={projectId}
        reviewerId={reviewer.id}
        reviewerName={reviewer.name}
        email={reviewer.email}
        emailsStopped={reviewer.emailsStopped}
        browserHeldToken={
          reviewer.createdVia === "open_origin" && !reviewer.hasLink
        }
        onRegenerated={onTokenRegenerated}
      />
      <RenameReviewerDialog
        open={openDialog === "rename"}
        onOpenChange={handleOpenChange}
        onCloseAutoFocus={focusMenuTrigger}
        projectId={projectId}
        reviewerId={reviewer.id}
        reviewerName={reviewer.name}
      />
      <EditReviewerEmailDialog
        open={openDialog === "editEmail"}
        onOpenChange={handleOpenChange}
        onCloseAutoFocus={focusMenuTrigger}
        projectId={projectId}
        reviewerId={reviewer.id}
        reviewerName={reviewer.name}
        email={reviewer.email}
      />
      <AlertDialog
        open={openDialog === "deactivate"}
        onOpenChange={handleOpenChange}
      >
        <DeactivateReviewerDialogContent
          projectId={projectId}
          onCloseAutoFocus={focusMenuTrigger}
          reviewerId={reviewer.id}
          reviewerName={reviewer.name}
        />
      </AlertDialog>
      <AlertDialog
        open={openDialog === "delete"}
        onOpenChange={handleOpenChange}
      >
        <DeleteReviewerDialogContent
          projectId={projectId}
          onCloseAutoFocus={focusMenuTrigger}
          reviewerId={reviewer.id}
          reviewerName={reviewer.name}
          feedbackCount={reviewer.feedbackCount}
        />
      </AlertDialog>
    </div>
  );
}

type PrimaryActionProps = {
  projectId: string;
  reviewer: Reviewer;
};

function PrimaryAction({ projectId, reviewer }: PrimaryActionProps) {
  if (!reviewer.isActive) {
    return (
      <RestoreReviewerButton projectId={projectId} reviewerId={reviewer.id} />
    );
  }
  if (!reviewer.hasLink) {
    return (
      <UnavailableReviewerLinkButton
        fromOpenOrigin={reviewer.createdVia === "open_origin"}
      />
    );
  }
  return <CopyReviewerLinkButton reviewerId={reviewer.id} />;
}
