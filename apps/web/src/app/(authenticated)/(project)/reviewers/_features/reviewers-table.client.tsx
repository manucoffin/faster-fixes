"use client";

import { Badge } from "@workspace/ui/components/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table";

import type { ListReviewersOutput } from "../_services/list-reviewers";
import { CopyReviewerLinkButton } from "./copy-link/copy-reviewer-link-button.client";
import { ReviewerLinkUnavailableNote } from "./copy-link/reviewer-link-unavailable-note.client";
import { EditReviewerEmailDialog } from "./edit-email/edit-reviewer-email-dialog.client";
import { DeactivateReviewerButton } from "../../_features/reviewer-actions/deactivate-reviewer-button.client";
import { DeleteReviewerButton } from "../../_features/reviewer-actions/delete-reviewer-button.client";
import { RegenerateReviewerTokenButton } from "./regenerate/regenerate-reviewer-token-button.client";
import { RenameReviewerDialog } from "./rename/rename-reviewer-dialog.client";
import { RestoreReviewerButton } from "./restore/restore-reviewer-button.client";
import { SendReviewerInviteButton } from "./send-invite/send-reviewer-invite-button.client";

const SOURCE_LABELS: Record<ListReviewersOutput[number]["createdVia"], string> =
  {
    member: "Dashboard",
    api: "API",
    open_origin: "Open origin",
  };

type ReviewersTableProps = {
  projectId: string;
  reviewers: ListReviewersOutput;
  onTokenRegenerated: (shareUrl: string) => void;
};

export function ReviewersTable({
  projectId,
  reviewers,
  onTokenRegenerated,
}: ReviewersTableProps) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          <TableHead>Email</TableHead>
          <TableHead>Source</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Feedback</TableHead>
          <TableHead />
        </TableRow>
      </TableHeader>
      <TableBody>
        {reviewers.map((reviewer) => (
          <TableRow key={reviewer.id}>
            <TableCell className="font-medium">{reviewer.name}</TableCell>
            <TableCell className="text-muted-foreground">
              <div className="flex items-center gap-2">
                <span>{reviewer.email ?? "None"}</span>
                {reviewer.emailsStopped && (
                  <Badge variant="outline">Emails stopped</Badge>
                )}
              </div>
              {reviewer.invitedAt && (
                <div className="text-xs">
                  Invited {formatInvitedAt(reviewer.invitedAt)}
                </div>
              )}
            </TableCell>
            <TableCell className="text-muted-foreground">
              {SOURCE_LABELS[reviewer.createdVia]}
            </TableCell>
            <TableCell>
              {reviewer.isActive ? (
                <Badge variant="default">Active</Badge>
              ) : (
                <Badge variant="secondary">Deactivated</Badge>
              )}
            </TableCell>
            <TableCell>{reviewer.feedbackCount}</TableCell>
            <TableCell>
              <div className="flex items-center gap-1">
                <RenameReviewerDialog
                  projectId={projectId}
                  reviewerId={reviewer.id}
                  reviewerName={reviewer.name}
                />
                <EditReviewerEmailDialog
                  projectId={projectId}
                  reviewerId={reviewer.id}
                  reviewerName={reviewer.name}
                  email={reviewer.email}
                />
                {reviewer.isActive ? (
                  <>
                    {reviewer.hasLink ? (
                      <CopyReviewerLinkButton reviewerId={reviewer.id} />
                    ) : (
                      <ReviewerLinkUnavailableNote
                        fromOpenOrigin={reviewer.createdVia === "open_origin"}
                      />
                    )}
                    {reviewer.email && (
                      <SendReviewerInviteButton
                        projectId={projectId}
                        reviewerId={reviewer.id}
                        email={reviewer.email}
                        invited={reviewer.invitedAt !== null}
                      />
                    )}
                    <RegenerateReviewerTokenButton
                      projectId={projectId}
                      reviewerId={reviewer.id}
                      email={reviewer.email}
                      emailsStopped={reviewer.emailsStopped}
                      reviewerName={reviewer.name}
                      browserHeldToken={
                        reviewer.createdVia === "open_origin" &&
                        !reviewer.hasLink
                      }
                      onRegenerated={onTokenRegenerated}
                    />
                    <DeactivateReviewerButton
                      projectId={projectId}
                      reviewerId={reviewer.id}
                      reviewerName={reviewer.name}
                    />
                  </>
                ) : (
                  <>
                    <RestoreReviewerButton
                      projectId={projectId}
                      reviewerId={reviewer.id}
                    />
                    <DeleteReviewerButton
                      projectId={projectId}
                      reviewerId={reviewer.id}
                      reviewerName={reviewer.name}
                      feedbackCount={reviewer.feedbackCount}
                    />
                  </>
                )}
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function formatInvitedAt(date: Date) {
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
