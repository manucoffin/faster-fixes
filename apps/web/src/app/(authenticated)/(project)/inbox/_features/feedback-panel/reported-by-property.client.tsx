"use client";

import { DeactivateReviewerButton } from "@/app/(authenticated)/(project)/_features/reviewer-actions/deactivate-reviewer-button.client";
import { DeleteReviewerButton } from "@/app/(authenticated)/(project)/_features/reviewer-actions/delete-reviewer-button.client";
import { canWriteReviewers } from "@/app/_domains/project/_helpers/can-write-reviewers";
import { useActiveMemberRole } from "@/lib/auth";
import { Badge } from "@workspace/ui/components/badge";
import { format, formatDistanceToNow } from "date-fns";
import type { ListFeedbackOutput } from "../../_services/list-feedback";

type FeedbackItem = ListFeedbackOutput[number];

type ReportedByPropertyProps = {
  feedback: FeedbackItem;
  projectId: string;
  onReviewerDeleted: () => void;
};

/**
 * Who sent the Feedback. Names are not unique on an Open origin, so a
 * Reviewer from one is marked, and acted on from here rather than from the
 * Reviewers list.
 */
export function ReportedByProperty({
  feedback,
  projectId,
  onReviewerDeleted,
}: ReportedByPropertyProps) {
  const { data: memberRole } = useActiveMemberRole();
  const { reviewer } = feedback;
  const fromOpenOrigin = reviewer.createdVia === "open_origin";
  const mayAct = fromOpenOrigin && canWriteReviewers(memberRole?.role);

  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-sm">{reviewer.name}</span>
        {fromOpenOrigin && <Badge variant="outline">Open origin</Badge>}
        {fromOpenOrigin && !reviewer.isActive && (
          <Badge variant="secondary">Deactivated</Badge>
        )}
      </div>
      <span className="text-xs text-muted-foreground">
        {format(new Date(feedback.createdAt), "MMM d, yyyy")}, updated{" "}
        {formatDistanceToNow(new Date(feedback.updatedAt), {
          addSuffix: true,
        })}
      </span>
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
