"use client";

import { DeactivateReviewerButton } from "@/app/(authenticated)/(project)/_features/reviewer-actions/deactivate-reviewer-button.client";
import { DeleteReviewerButton } from "@/app/(authenticated)/(project)/_features/reviewer-actions/delete-reviewer-button.client";
import { RemoveReviewerEmailButton } from "@/app/(authenticated)/(project)/_features/reviewer-actions/remove-reviewer-email-button.client";
import { canWriteReviewers } from "@/app/_domains/project/_helpers/can-write-reviewers";
import { useActiveMemberRole } from "@/lib/auth";
import { Badge } from "@workspace/ui/components/badge";
import { format, formatDistanceToNow } from "date-fns";
import type { GetFeedbackDetailOutput } from "../../_services/get-feedback-detail";

type FeedbackItem = GetFeedbackDetailOutput;

type ReportedByPropertyProps = {
  feedback: FeedbackItem;
  projectId: string;
  onReviewerDeleted: () => void;
};

/**
 * Who sent the Feedback. Names are not unique on an Open origin, so a
 * Reviewer from one is marked, and acted on from here rather than from the
 * Reviewers list. A Reviewer of a Video is on no list either: the address
 * they set themself is shown, and removed, from here.
 */
export function ReportedByProperty({
  feedback,
  projectId,
  onReviewerDeleted,
}: ReportedByPropertyProps) {
  const { data: memberRole } = useActiveMemberRole();
  const { reviewer } = feedback;
  const fromOpenOrigin = reviewer.createdVia === "open_origin";
  const mayWrite = canWriteReviewers(memberRole?.role);
  const mayAct = fromOpenOrigin && mayWrite;
  const videoEmail = reviewer.createdVia === "video" ? reviewer.email : null;

  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-sm">{reviewer.name}</span>
        {fromOpenOrigin && <Badge variant="outline">Open origin</Badge>}
        {fromOpenOrigin && !reviewer.isActive && (
          <Badge variant="secondary">Deactivated</Badge>
        )}
      </div>
      {videoEmail && (
        <span className="text-xs break-all text-muted-foreground">
          {videoEmail}
        </span>
      )}
      <span className="text-xs text-muted-foreground">
        {format(new Date(feedback.createdAt), "MMM d, yyyy")}, updated{" "}
        {formatDistanceToNow(new Date(feedback.updatedAt), {
          addSuffix: true,
        })}
      </span>
      {videoEmail && mayWrite && (
        <div className="-ml-3 flex flex-wrap items-center">
          <RemoveReviewerEmailButton
            projectId={projectId}
            reviewerId={reviewer.id}
            reviewerName={reviewer.name}
            email={videoEmail}
          />
        </div>
      )}
      {mayAct && (
        <div className="-ml-3 flex flex-wrap items-center">
          {reviewer.isActive && (
            <DeactivateReviewerButton
              projectId={projectId}
              reviewerId={reviewer.id}
              reviewerName={reviewer.name}
            />
          )}
          <DeleteReviewerButton
            projectId={projectId}
            reviewerId={reviewer.id}
            reviewerName={reviewer.name}
            onDeleted={onReviewerDeleted}
          />
        </div>
      )}
    </>
  );
}
