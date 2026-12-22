"use client";

import {
  hasOriginsChanged,
  listNewOpenOrigins,
} from "@/app/(authenticated)/(project)/settings/_helpers/origins-change";
import type { GetProjectOutput } from "@/app/(authenticated)/(project)/settings/_services/get-project";
import {
  type UpdateProjectOpenOriginsInput,
  UpdateProjectOpenOriginsSchema,
} from "@/app/(authenticated)/(project)/settings/_services/update-project-open-origins.schema";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { getErrorMessage } from "@/utils/error/get-error-message";
import { matchQueryStatus } from "@/utils/tanstack-query/match-query-status";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert";
import { Button } from "@workspace/ui/components/button";
import { Form } from "@workspace/ui/components/form";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { OpenOriginsDialog } from "./open-origins-dialog.client";
import { OpenOriginsField } from "./open-origins-field.client";
import { originRefusalMessage } from "@/app/(authenticated)/(project)/settings/_helpers/origin-refusal-message";
import { useInvalidateProject } from "./use-invalidate-project";

type UpdateOpenOriginsFormProps = {
  projectId: string;
};

export function UpdateOpenOriginsForm({
  projectId,
}: UpdateOpenOriginsFormProps) {
  const trpc = useTRPC();

  const projectQuery = useQuery(
    trpc.authenticated.projects.get.queryOptions({ projectId }),
  );

  return matchQueryStatus(projectQuery, {
    Loading: <Skeleton className="h-10 w-full" />,
    Errored: (error) => (
      <Alert variant="destructive">
        <AlertTitle>Failed to load the open origins</AlertTitle>
        <AlertDescription>{getErrorMessage(error)}</AlertDescription>
      </Alert>
    ),
    // The service throws when the Project is missing, so this branch only
    // narrows the loaded data for the fields below.
    Empty: (
      <p className="text-sm text-muted-foreground">
        This project is unavailable.
      </p>
    ),
    Success: ({ data: project }) => (
      <UpdateOpenOriginsFields projectId={projectId} project={project} />
    ),
  });
}

type UpdateOpenOriginsFieldsProps = {
  projectId: string;
  project: GetProjectOutput;
};

function UpdateOpenOriginsFields({
  projectId,
  project,
}: UpdateOpenOriginsFieldsProps) {
  const trpc = useTRPC();
  const invalidateProject = useInvalidateProject(projectId);
  // A save that adds an Open origin waits here for its confirmation.
  const [pendingSave, setPendingSave] = useState<{
    input: UpdateProjectOpenOriginsInput;
    newOpenOrigins: string[];
  } | null>(null);

  const form = useForm<UpdateProjectOpenOriginsInput>({
    resolver: zodResolver(UpdateProjectOpenOriginsSchema),
    values: { projectId, openOrigins: project.openOrigins },
  });

  // Not `isDirty`, which setting an empty list does not recompute: removing the
  // last entry could not be saved.
  const openOrigins = useWatch({ control: form.control, name: "openOrigins" });
  const hasChanged = hasOriginsChanged(project.openOrigins, openOrigins);

  const updateOpenOrigins = useMutation(
    trpc.authenticated.projects.openOrigins.update.mutationOptions({
      onSuccess: async (updated) => {
        await invalidateProject();
        // The server normalises the list, sometimes to the one already stored.
        form.reset({ projectId, openOrigins: updated.openOrigins });
        toast.success("Open origins updated.");
      },
      onError: (error) => {
        const refusals = error.data?.originRefusals;
        if (refusals) {
          for (const refusal of refusals) {
            form.setError(`openOrigins.${refusal.index}`, {
              message: originRefusalMessage(refusal),
            });
          }
          return;
        }
        form.setError("root", { message: error.message });
      },
    }),
  );

  const onSubmit = (input: UpdateProjectOpenOriginsInput) => {
    const newOpenOrigins = listNewOpenOrigins(
      project.openOrigins,
      input.openOrigins,
    );
    if (newOpenOrigins.length > 0) {
      setPendingSave({ input, newOpenOrigins });
      return;
    }
    updateOpenOrigins.mutate(input);
  };

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="flex flex-col gap-6"
      >
        {form.formState.errors.root && (
          <Alert variant="destructive">
            <AlertDescription>
              {form.formState.errors.root.message}
            </AlertDescription>
          </Alert>
        )}

        <OpenOriginsField
          disabled={updateOpenOrigins.isPending}
          project={project}
        />

        {/* An empty list left as it is has nothing to save. */}
        {(openOrigins.length > 0 || hasChanged) && (
          <Button
            type="submit"
            disabled={!hasChanged || updateOpenOrigins.isPending}
            className="self-end"
          >
            {updateOpenOrigins.isPending ? "Updating..." : "Update"}
          </Button>
        )}
      </form>

      <OpenOriginsDialog
        newOpenOrigins={pendingSave?.newOpenOrigins ?? null}
        sharedReview={project.sharedReview}
        onClose={() => setPendingSave(null)}
        onConfirm={() => {
          if (pendingSave) updateOpenOrigins.mutate(pendingSave.input);
        }}
      />
    </Form>
  );
}
