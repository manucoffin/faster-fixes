"use client";

import { readLabelPicker } from "@/app/(authenticated)/(project)/inbox/_helpers/label-picker";
import { LabelDot } from "@/app/_domains/feedback/_components/label-dot";
import {
  LABELS_PER_FEEDBACK,
  LABELS_PER_ORGANIZATION,
} from "@/app/_domains/feedback/_helpers/feedback-label";
import type { ListLabelsOutput } from "@/app/_domains/feedback/_services/list-labels";
import { useActiveOrganization } from "@/lib/auth";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { getErrorMessage } from "@/utils/error/get-error-message";
import { matchQueryStatus } from "@/utils/tanstack-query/match-query-status";
import { Button } from "@workspace/ui/components/button";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@workspace/ui/components/command";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@workspace/ui/components/empty";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/popover";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

type LabelPickerProps = {
  selectedIds: string[];
  /** The whole new list of the Feedback's Labels. */
  onChange: (labelIds: string[]) => void;
};

/** A dashed "+ Label" that opens the find-or-create list of the Organization's Labels. */
export function LabelPicker({ selectedIds, onChange }: LabelPickerProps) {
  const trpc = useTRPC();
  const { data: activeOrg } = useActiveOrganization();
  const organizationId = activeOrg?.id ?? "";
  const [open, setOpen] = useState(false);

  const labelsQuery = useQuery(
    trpc.authenticated.organization.label.list.queryOptions(
      { organizationId },
      { enabled: !!organizationId },
    ),
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="h-6 border-dashed px-2 text-xs font-normal text-muted-foreground"
        >
          <Plus aria-hidden className="size-3" />
          Label
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-0" align="start">
        {matchQueryStatus(labelsQuery, {
          Loading: (
            <div className="flex flex-col gap-2 p-3">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-6 w-full" />
              <Skeleton className="h-6 w-full" />
            </div>
          ),
          Errored: (error) => (
            <Empty className="p-4">
              <EmptyHeader>
                <EmptyTitle>Failed to load the labels</EmptyTitle>
                <EmptyDescription>{getErrorMessage(error)}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ),
          // No Label yet: the list still creates the first one.
          Empty: (
            <LabelPickerList
              organizationId={organizationId}
              labels={[]}
              selectedIds={selectedIds}
              onChange={onChange}
            />
          ),
          Success: ({ data }) => (
            <LabelPickerList
              organizationId={organizationId}
              labels={data}
              selectedIds={selectedIds}
              onChange={onChange}
            />
          ),
        })}
      </PopoverContent>
    </Popover>
  );
}

type LabelPickerListProps = LabelPickerProps & {
  organizationId: string;
  labels: ListLabelsOutput;
};

function LabelPickerList({
  organizationId,
  labels,
  selectedIds,
  onChange,
}: LabelPickerListProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const picker = readLabelPicker({ labels, selectedIds, search });

  const createLabel = useMutation(
    trpc.authenticated.organization.label.create.mutationOptions({
      onSuccess: (label) => {
        // In the list before it goes on the Feedback, so it shows at once.
        queryClient.setQueryData(
          trpc.authenticated.organization.label.list.queryKey({
            organizationId,
          }),
          (old) => old && [...old, { ...label, feedbackCount: 0 }],
        );
        setSearch("");
        onChange([...selectedIds, label.id]);
      },
      onError: (error) =>
        toast.error(error.message || "The label could not be created."),
    }),
  );

  const toggle = (labelId: string) =>
    onChange(
      selectedIds.includes(labelId)
        ? selectedIds.filter((id) => id !== labelId)
        : [...selectedIds, labelId],
    );

  return (
    <Command shouldFilter={false}>
      <CommandInput
        value={search}
        onValueChange={setSearch}
        placeholder="Find or create a label"
        aria-label="Find or create a label"
      />
      <CommandList>
        {picker.matches.length > 0 && (
          <CommandGroup>
            {picker.matches.map((label) => {
              const selected = selectedIds.includes(label.id);
              return (
                <CommandItem
                  key={label.id}
                  value={label.id}
                  disabled={picker.isDisabled(label.id)}
                  onSelect={() => toggle(label.id)}
                >
                  <LabelDot color={label.color} />
                  <span className="truncate">{label.name}</span>
                  <Check
                    aria-hidden
                    className={
                      selected ? "ml-auto size-4" : "ml-auto size-4 opacity-0"
                    }
                  />
                </CommandItem>
              );
            })}
          </CommandGroup>
        )}
        {picker.createName && (
          <CommandGroup>
            <CommandItem
              value="create"
              disabled={createLabel.isPending}
              onSelect={() =>
                picker.createName &&
                createLabel.mutate({ organizationId, name: picker.createName })
              }
            >
              <Plus aria-hidden className="size-4" />
              <span className="truncate">Create “{picker.createName}”</span>
            </CommandItem>
          </CommandGroup>
        )}
        {picker.matches.length === 0 && !picker.createName && (
          <p className="px-3 py-4 text-center text-sm text-muted-foreground">
            {labels.length === 0
              ? "No labels yet. Type a name to create one."
              : "No label has this name."}
          </p>
        )}
      </CommandList>
      {picker.atFeedbackLimit && (
        <p className="border-t px-3 py-2 text-xs text-muted-foreground">
          A Feedback carries {LABELS_PER_FEEDBACK} labels at most. Remove one to
          add another.
        </p>
      )}
      {!picker.atFeedbackLimit && picker.atOrganizationLimit && (
        <p className="border-t px-3 py-2 text-xs text-muted-foreground">
          This organization has {LABELS_PER_ORGANIZATION} labels, the most it
          can have.
        </p>
      )}
    </Command>
  );
}
