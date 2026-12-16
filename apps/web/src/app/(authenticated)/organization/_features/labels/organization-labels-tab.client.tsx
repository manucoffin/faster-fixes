"use client";

import { LabelDot } from "@/app/_domains/feedback/_components/label-dot";
import {
  canDeleteLabel,
  LABELS_PER_ORGANIZATION,
} from "@/app/_domains/feedback/_helpers/feedback-label";
import { useActiveMemberRole, useActiveOrganization } from "@/lib/auth";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { matchQueryStatus } from "@/utils/tanstack-query/match-query-status";
import { useQuery } from "@tanstack/react-query";
import { Alert, AlertDescription } from "@workspace/ui/components/alert";
import { Button } from "@workspace/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty";
import { Skeleton } from "@workspace/ui/components/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table";
import { Plus, Tag } from "lucide-react";
import { useState } from "react";
import { DeleteLabelDialog } from "./delete-label-dialog.client";
import { EditLabelButton } from "./edit-label-button.client";
import { LabelFormDialog } from "./label-form-dialog.client";

export function OrganizationLabelsTab() {
  const trpc = useTRPC();
  const { data: activeOrg } = useActiveOrganization();
  const { data: memberRole } = useActiveMemberRole();
  const [creating, setCreating] = useState(false);

  const labelsQuery = useQuery(
    trpc.authenticated.organization.label.list.queryOptions(
      { organizationId: activeOrg?.id ?? "" },
      { enabled: !!activeOrg?.id },
    ),
  );

  const mayDelete = canDeleteLabel(memberRole?.role ?? "");
  const usedColors = labelsQuery.data?.map((label) => label.color);

  const newLabelButton = (disabled: boolean) => (
    <Button size="sm" onClick={() => setCreating(true)} disabled={disabled}>
      <Plus className="size-4" />
      New label
    </Button>
  );

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Labels sort feedback across every project of this organization. Only
        your team sees them.
      </p>

      {matchQueryStatus(labelsQuery, {
        Loading: <Skeleton className="h-40 w-full" />,
        Errored: (
          <Alert variant="destructive">
            <AlertDescription>
              Failed to load the labels. Try refreshing the page.
            </AlertDescription>
          </Alert>
        ),
        Empty: (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Tag />
              </EmptyMedia>
              <EmptyTitle>No labels yet</EmptyTitle>
              <EmptyDescription>
                Create labels such as Bug or Copy to sort feedback the same way
                on every project.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>{newLabelButton(false)}</EmptyContent>
          </Empty>
        ),
        Success: ({ data: labels }) => {
          const atLimit = labels.length >= LABELS_PER_ORGANIZATION;
          return (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-muted-foreground tabular-nums">
                  {labels.length} of {LABELS_PER_ORGANIZATION} labels
                  {atLimit && ". Delete one to create another."}
                </p>
                {newLabelButton(atLimit)}
              </div>

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Label</TableHead>
                    <TableHead className="w-32 text-right">Feedback</TableHead>
                    <TableHead className="w-44 text-right">
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {labels.map((label) => (
                    <TableRow key={label.id}>
                      <TableCell>
                        <span className="flex min-w-0 items-center gap-2">
                          <LabelDot color={label.color} />
                          <span className="truncate font-medium">
                            {label.name}
                          </span>
                        </span>
                      </TableCell>
                      <TableCell className="text-right text-muted-foreground tabular-nums">
                        {label.feedbackCount}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <EditLabelButton label={label} />
                          {mayDelete && <DeleteLabelDialog label={label} />}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </>
          );
        },
      })}

      {activeOrg && (
        <LabelFormDialog
          target={{
            kind: "create",
            organizationId: activeOrg.id,
            usedColors,
          }}
          open={creating}
          onOpenChange={setCreating}
        />
      )}
    </div>
  );
}
