"use client";

import type { GetProjectOutput } from "@/app/(authenticated)/(project)/settings/_services/get-project";
import type { UpdateProjectInput } from "@/app/(authenticated)/(project)/settings/_services/update-project.schema";
import { UpdateProjectSchema } from "@/app/(authenticated)/(project)/settings/_services/update-project.schema";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { getErrorMessage } from "@/utils/error/get-error-message";
import { matchQueryStatus } from "@/utils/tanstack-query/match-query-status";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@workspace/ui/components/alert-dialog";
import { Button } from "@workspace/ui/components/button";
import { CopyableText } from "@workspace/ui/components/copyable-text";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldTitle,
} from "@workspace/ui/components/field";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@workspace/ui/components/form";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { Separator } from "@workspace/ui/components/separator";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Switch } from "@workspace/ui/components/switch";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { ExtraOriginsField } from "./extra-origins-field.client";
import {
  hasOpenOriginsChanged,
  listNewOpenOrigins,
} from "@/app/(authenticated)/(project)/settings/_helpers/open-origins-change";
import { OpenOriginsField } from "./open-origins-field.client";
import { originRefusalMessage } from "./origin-refusal-message";

type UpdateProjectFormProps = {
  projectId: string;
};

export function UpdateProjectForm({ projectId }: UpdateProjectFormProps) {
  const trpc = useTRPC();

  const projectQuery = useQuery(
    trpc.authenticated.projects.get.queryOptions({ projectId }),
  );

  return matchQueryStatus(projectQuery, {
    Loading: (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    ),
    Errored: (error) => (
      <Alert variant="destructive">
        <AlertTitle>Failed to load the project</AlertTitle>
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
      <UpdateProjectFields projectId={projectId} project={project} />
    ),
  });
}

type UpdateProjectFieldsProps = {
  projectId: string;
  project: GetProjectOutput;
};

function UpdateProjectFields({ projectId, project }: UpdateProjectFieldsProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  // A save that adds an Open origin waits here for its confirmation.
  const [pendingSave, setPendingSave] = useState<{
    input: UpdateProjectInput;
    newOpenOrigins: string[];
  } | null>(null);

  const updateProject = useMutation(
    trpc.authenticated.projects.update.mutationOptions({
      onSuccess: async () => {
        await Promise.all([
          queryClient.invalidateQueries(
            trpc.authenticated.projects.get.queryOptions({ projectId }),
          ),
          queryClient.invalidateQueries({
            queryKey: trpc.authenticated.projects.list.queryKey(),
          }),
          // The Shared review confirmation warns while an Open origin is listed.
          queryClient.invalidateQueries(
            trpc.authenticated.projects.reviewerSettings.get.queryOptions({
              projectId,
            }),
          ),
        ]);
        toast.success("Project updated");
      },
      onError: (error) => {
        const refusals = error.data?.originRefusals;
        // Each index is an input: the Extra origins are always sent, and the
        // Open origins either sent or, when unchanged, read in stored order.
        if (refusals) {
          for (const refusal of refusals) {
            form.setError(`${refusal.field}.${refusal.index}`, {
              message: originRefusalMessage(refusal),
            });
          }
          return;
        }
        form.setError("root", { message: error.message });
      },
    }),
  );

  const form = useForm<UpdateProjectInput>({
    resolver: zodResolver(UpdateProjectSchema),
    values: {
      projectId,
      name: project.name,
      domain: project.domain,
      extraOrigins: project.extraOrigins,
      openOrigins: project.openOrigins,
      widgetEnabled: project.widgetConfig?.enabled ?? true,
    },
  });

  const onSubmit = (data: UpdateProjectInput) => {
    const typed = data.openOrigins ?? [];
    const changed = hasOpenOriginsChanged(project.openOrigins, typed);
    const input = { ...data, openOrigins: changed ? typed : undefined };
    const newOpenOrigins = changed
      ? listNewOpenOrigins(project.openOrigins, typed)
      : [];
    if (newOpenOrigins.length > 0) {
      setPendingSave({ input, newOpenOrigins });
      return;
    }
    updateProject.mutate(input);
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

        <div className="flex flex-col gap-2">
          <Label className="text-sm font-medium">Project ID</Label>
          <CopyableText className="w-fit rounded-md bg-muted px-3 py-1.5 font-mono text-sm">
            {project.publicId}
          </CopyableText>
        </div>

        <Separator />

        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Project name</FormLabel>
              <FormControl>
                <Input disabled={updateProject.isPending} {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="domain"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Domain</FormLabel>
              <FormControl>
                <Input
                  placeholder="client.com"
                  disabled={updateProject.isPending}
                  {...field}
                />
              </FormControl>
              <FormDescription>
                Subdomains, www., and protocol variants are matched
                automatically. Localhost is always allowed for local
                development.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        <ExtraOriginsField disabled={updateProject.isPending} />

        <OpenOriginsField
          disabled={updateProject.isPending}
          project={project}
        />

        <FormField
          control={form.control}
          name="widgetEnabled"
          render={({ field }) => (
            <FormItem>
              <FieldLabel htmlFor="widget-enabled-switch">
                <Field orientation="horizontal">
                  <FieldContent>
                    <FieldTitle>Widget enabled</FieldTitle>
                    <FieldDescription>
                      Show the feedback widget on your site. Disable to hide it
                      without removing the snippet.
                    </FieldDescription>
                  </FieldContent>
                  <FormControl>
                    <Switch
                      id="widget-enabled-switch"
                      checked={field.value}
                      onCheckedChange={field.onChange}
                      disabled={updateProject.isPending}
                    />
                  </FormControl>
                </Field>
              </FieldLabel>
              <FormMessage />
            </FormItem>
          )}
        />

        <Button
          type="submit"
          disabled={updateProject.isPending}
          className="self-end"
        >
          {updateProject.isPending ? "Updating..." : "Update"}
        </Button>
      </form>

      <AlertDialog
        open={pendingSave !== null}
        onOpenChange={(open) => {
          if (!open) setPendingSave(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pendingSave?.newOpenOrigins.length === 1
                ? "Open this origin?"
                : "Open these origins?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {project.sharedReview
                ? "Anyone visiting this origin can leave feedback and read the feedback of others."
                : "Anyone visiting this origin can leave feedback."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ul className="flex flex-col gap-1">
            {pendingSave?.newOpenOrigins.map((origin) => (
              <li key={origin} className="font-mono text-sm break-all">
                {origin}
              </li>
            ))}
          </ul>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (pendingSave) updateProject.mutate(pendingSave.input);
              }}
            >
              Open and update
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Form>
  );
}
