"use client";

import type { CreateWebhookEndpointInput } from "@/app/_domains/webhooks/_services/create-webhook-endpoint.schema";
import type { WebhookEventType } from "@/app/_domains/webhooks/_types/webhook-event-type";
import { useActiveOrganization } from "@/lib/auth";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { matchQueryStatus } from "@/utils/tanstack-query/match-query-status";
import { useQuery } from "@tanstack/react-query";
import { Checkbox } from "@workspace/ui/components/checkbox";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@workspace/ui/components/form";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import {
  RadioGroup,
  RadioGroupItem,
} from "@workspace/ui/components/radio-group";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { useFormContext, useWatch } from "react-hook-form";

// The catalogue as the form offers it. None is preselected (ADR-0030).
const EVENT_TYPE_OPTIONS: { value: WebhookEventType; label: string }[] = [
  { value: "feedback.created", label: "Feedback submitted" },
  { value: "feedback.status_changed", label: "Feedback status changed" },
];

type WebhookEndpointFieldsProps = {
  disabled?: boolean;
};

/**
 * The fields of a Webhook endpoint, shared by registration and edit: URL,
 * description, Webhook event types and Project coverage.
 */
export function WebhookEndpointFields({
  disabled,
}: WebhookEndpointFieldsProps) {
  const { control } = useFormContext<CreateWebhookEndpointInput>();
  const coversAllProjects = useWatch({ control, name: "coversAllProjects" });

  return (
    <div className="flex flex-col gap-5">
      <FormField
        control={control}
        name="url"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Endpoint URL</FormLabel>
            <FormControl>
              <Input
                placeholder="https://example.com/webhooks/faster-fixes"
                autoComplete="off"
                spellCheck={false}
                disabled={disabled}
                {...field}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={control}
        name="description"
        render={({ field }) => (
          <FormItem>
            <FormLabel>
              Description{" "}
              <span className="font-normal text-muted-foreground">
                (optional)
              </span>
            </FormLabel>
            <FormControl>
              <Input
                placeholder="e.g. Support desk"
                disabled={disabled}
                {...field}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={control}
        name="eventTypes"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Events</FormLabel>
            <FormDescription>
              Only the events you choose are sent to this endpoint.
            </FormDescription>
            <div className="flex flex-col gap-2">
              {EVENT_TYPE_OPTIONS.map((option) => (
                <div key={option.value} className="flex items-center gap-2">
                  <Checkbox
                    id={`webhook-event-${option.value}`}
                    checked={field.value.includes(option.value)}
                    disabled={disabled}
                    onCheckedChange={(checked) =>
                      field.onChange(
                        checked
                          ? [...field.value, option.value]
                          : field.value.filter((type) => type !== option.value),
                      )
                    }
                  />
                  <Label
                    htmlFor={`webhook-event-${option.value}`}
                    className="font-normal"
                  >
                    {option.label}
                    <code className="text-xs text-muted-foreground">
                      {option.value}
                    </code>
                  </Label>
                </div>
              ))}
            </div>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={control}
        name="coversAllProjects"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Projects</FormLabel>
            <FormControl>
              <RadioGroup
                value={field.value ? "all" : "chosen"}
                onValueChange={(value) => field.onChange(value === "all")}
                disabled={disabled}
              >
                <div className="flex items-start gap-2">
                  <RadioGroupItem
                    value="all"
                    id="webhook-projects-all"
                    className="mt-0.5"
                  />
                  <Label
                    htmlFor="webhook-projects-all"
                    className="flex flex-col items-start gap-0.5 font-normal"
                  >
                    All projects
                    <span className="text-xs text-muted-foreground">
                      Includes projects created later.
                    </span>
                  </Label>
                </div>
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="chosen" id="webhook-projects-chosen" />
                  <Label
                    htmlFor="webhook-projects-chosen"
                    className="font-normal"
                  >
                    Selected projects
                  </Label>
                </div>
              </RadioGroup>
            </FormControl>
          </FormItem>
        )}
      />

      {!coversAllProjects && <ProjectChoices disabled={disabled} />}
    </div>
  );
}

function ProjectChoices({ disabled }: WebhookEndpointFieldsProps) {
  const trpc = useTRPC();
  const { data: activeOrg } = useActiveOrganization();
  const { control } = useFormContext<CreateWebhookEndpointInput>();

  const projectsQuery = useQuery(
    trpc.authenticated.projects.list.queryOptions(
      { organizationId: activeOrg?.id ?? "" },
      { enabled: !!activeOrg?.id },
    ),
  );

  return (
    <FormField
      control={control}
      name="projectIds"
      render={({ field }) => (
        <FormItem className="ml-6">
          {matchQueryStatus(projectsQuery, {
            Loading: (
              <div className="flex flex-col gap-2">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-5 w-32" />
              </div>
            ),
            Errored: (
              <p className="text-sm text-muted-foreground">
                Projects could not be loaded. Try again later.
              </p>
            ),
            Empty: (
              <p className="text-sm text-muted-foreground">
                This organization has no projects yet.
              </p>
            ),
            Success: ({ data }) => (
              <div className="flex max-h-48 flex-col gap-2 overflow-y-auto">
                {data.map((project) => (
                  <div key={project.id} className="flex items-center gap-2">
                    <Checkbox
                      id={`webhook-project-${project.id}`}
                      checked={field.value.includes(project.id)}
                      disabled={disabled}
                      onCheckedChange={(checked) =>
                        field.onChange(
                          checked
                            ? [...field.value, project.id]
                            : field.value.filter((id) => id !== project.id),
                        )
                      }
                    />
                    <Label
                      htmlFor={`webhook-project-${project.id}`}
                      className="truncate font-normal"
                    >
                      {project.name}
                    </Label>
                  </div>
                ))}
              </div>
            ),
          })}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
