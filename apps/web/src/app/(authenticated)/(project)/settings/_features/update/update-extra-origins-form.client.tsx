"use client";

import { hasOriginsChanged } from "@/app/(authenticated)/(project)/settings/_helpers/origins-change";
import type { GetProjectOutput } from "@/app/(authenticated)/(project)/settings/_services/get-project";
import {
  type UpdateProjectExtraOriginsInput,
  UpdateProjectExtraOriginsSchema,
} from "@/app/(authenticated)/(project)/settings/_services/update-project-extra-origins.schema";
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
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { ExtraOriginsField } from "./extra-origins-field.client";
import { originRefusalMessage } from "@/app/(authenticated)/(project)/settings/_helpers/origin-refusal-message";
import { useInvalidateProject } from "./use-invalidate-project";

type UpdateExtraOriginsFormProps = {
  projectId: string;
};

export function UpdateExtraOriginsForm({
  projectId,
}: UpdateExtraOriginsFormProps) {
  const trpc = useTRPC();

  const projectQuery = useQuery(
    trpc.authenticated.projects.get.queryOptions({ projectId }),
  );

  return matchQueryStatus(projectQuery, {
    Loading: <Skeleton className="h-10 w-full" />,
    Errored: (error) => (
      <Alert variant="destructive">
        <AlertTitle>Failed to load the extra origins</AlertTitle>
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
      <UpdateExtraOriginsFields projectId={projectId} project={project} />
    ),
  });
}

type UpdateExtraOriginsFieldsProps = {
  projectId: string;
  project: GetProjectOutput;
};

function UpdateExtraOriginsFields({
  projectId,
  project,
}: UpdateExtraOriginsFieldsProps) {
  const trpc = useTRPC();
  const invalidateProject = useInvalidateProject(projectId);

  const form = useForm<UpdateProjectExtraOriginsInput>({
    resolver: zodResolver(UpdateProjectExtraOriginsSchema),
    values: { projectId, extraOrigins: project.extraOrigins },
  });

  // Not `isDirty`, which setting an empty list does not recompute: removing the
  // last entry could not be saved.
  const extraOrigins = useWatch({
    control: form.control,
    name: "extraOrigins",
  });
  const hasChanged = hasOriginsChanged(project.extraOrigins, extraOrigins);

  const updateExtraOrigins = useMutation(
    trpc.authenticated.projects.extraOrigins.update.mutationOptions({
      onSuccess: async (updated) => {
        await invalidateProject();
        // The server normalises the list, sometimes to the one already stored.
        form.reset({ projectId, extraOrigins: updated.extraOrigins });
        toast.success("Extra origins updated.");
      },
      onError: (error) => {
        const refusals = error.data?.originRefusals;
        if (refusals) {
          for (const refusal of refusals) {
            form.setError(`extraOrigins.${refusal.index}`, {
              message: originRefusalMessage(refusal),
            });
          }
          return;
        }
        form.setError("root", { message: error.message });
      },
    }),
  );

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit((input) =>
          updateExtraOrigins.mutate(input),
        )}
        className="flex flex-col gap-6"
      >
        {form.formState.errors.root && (
          <Alert variant="destructive">
            <AlertDescription>
              {form.formState.errors.root.message}
            </AlertDescription>
          </Alert>
        )}

        <ExtraOriginsField disabled={updateExtraOrigins.isPending} />

        {/* An empty list left as it is has nothing to save. */}
        {(extraOrigins.length > 0 || hasChanged) && (
          <Button
            type="submit"
            disabled={!hasChanged || updateExtraOrigins.isPending}
            className="self-end"
          >
            {updateExtraOrigins.isPending ? "Updating..." : "Update"}
          </Button>
        )}
      </form>
    </Form>
  );
}
