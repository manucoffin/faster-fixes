"use client";

import { useActiveOrganization } from "@/lib/auth";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { matchQueryStatus } from "@/utils/tanstack-query/match-query-status";
import { useQuery } from "@tanstack/react-query";
import { Checkbox } from "@workspace/ui/components/checkbox";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@workspace/ui/components/form";
import { Label } from "@workspace/ui/components/label";
import {
  RadioGroup,
  RadioGroupItem,
} from "@workspace/ui/components/radio-group";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { useFormContext, useWatch } from "react-hook-form";

/** The form fields a Project coverage is made of, whatever owns it. */
type ProjectCoverageFieldValues = {
  coversAllProjects: boolean;
  projectIds: string[];
};

type ProjectCoverageFieldsProps = {
  /** Keeps the element ids unique when two forms share a page. */
  idPrefix: string;
  disabled?: boolean;
  onCoversAllProjectsChange?: (coversAllProjects: boolean) => void;
};

/**
 * The Project coverage of a Webhook endpoint or an API token: every Project of
 * the Organization, future ones included, or a list picked among its Projects.
 */
export function ProjectCoverageFields({
  idPrefix,
  disabled,
  onCoversAllProjectsChange,
}: ProjectCoverageFieldsProps) {
  const { control } = useFormContext<ProjectCoverageFieldValues>();
  const coversAllProjects = useWatch({ control, name: "coversAllProjects" });

  return (
    <>
      <FormField
        control={control}
        name="coversAllProjects"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Projects</FormLabel>
            <FormControl>
              <RadioGroup
                value={field.value ? "all" : "chosen"}
                onValueChange={(value) => {
                  field.onChange(value === "all");
                  onCoversAllProjectsChange?.(value === "all");
                }}
                disabled={disabled}
              >
                <div className="flex items-start gap-2">
                  <RadioGroupItem
                    value="all"
                    id={`${idPrefix}-projects-all`}
                    className="mt-0.5"
                  />
                  <Label
                    htmlFor={`${idPrefix}-projects-all`}
                    className="flex flex-col items-start gap-0.5 font-normal"
                  >
                    All projects
                    <span className="text-xs text-muted-foreground">
                      Includes projects created later.
                    </span>
                  </Label>
                </div>
                <div className="flex items-center gap-2">
                  <RadioGroupItem
                    value="chosen"
                    id={`${idPrefix}-projects-chosen`}
                  />
                  <Label
                    htmlFor={`${idPrefix}-projects-chosen`}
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

      {!coversAllProjects && (
        <ProjectChoices idPrefix={idPrefix} disabled={disabled} />
      )}
    </>
  );
}

function ProjectChoices({
  idPrefix,
  disabled,
}: Pick<ProjectCoverageFieldsProps, "idPrefix" | "disabled">) {
  const trpc = useTRPC();
  const { data: activeOrg } = useActiveOrganization();
  const { control } = useFormContext<ProjectCoverageFieldValues>();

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
                      id={`${idPrefix}-project-${project.id}`}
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
                      htmlFor={`${idPrefix}-project-${project.id}`}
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
