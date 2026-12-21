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
import { ReviewerRowActions } from "./reviewer-row-actions.client";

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
          <TableHead>
            <span className="sr-only">Actions</span>
          </TableHead>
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
              <ReviewerRowActions
                projectId={projectId}
                reviewer={reviewer}
                onTokenRegenerated={onTokenRegenerated}
              />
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
