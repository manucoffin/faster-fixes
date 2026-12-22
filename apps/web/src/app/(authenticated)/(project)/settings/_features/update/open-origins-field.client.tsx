"use client";

import type { GetProjectOutput } from "@/app/(authenticated)/(project)/settings/_services/get-project";
import type { UpdateProjectOpenOriginsInput } from "@/app/(authenticated)/(project)/settings/_services/update-project-open-origins.schema";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@workspace/ui/components/form";
import { Input } from "@workspace/ui/components/input";
import { PlusIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef } from "react";
import { useFormContext, useWatch } from "react-hook-form";

import { OriginsEmpty } from "./origins-empty.client";

// The target of "Manage open origins" in the saturation notice.
const ANCHOR_ID = "open-origins";

type OpenOriginsFieldProps = {
  disabled: boolean;
  project: Pick<GetProjectOutput, "openOriginsCeiling" | "outsideOpenOrigins">;
};

export function OpenOriginsField({ disabled, project }: OpenOriginsFieldProps) {
  const { control, setValue, clearErrors } =
    useFormContext<UpdateProjectOpenOriginsInput>();
  const openOrigins = useWatch({ control, name: "openOrigins" });
  const descriptionId = useId();
  const groupRef = useRef<HTMLDivElement>(null);
  const ceiling = project.openOriginsCeiling;
  // On Free the stored list is kept but opens nothing until the Plan returns.
  const isSuspended = ceiling === 0;
  const isEmpty = openOrigins.length === 0;
  const showsCeiling = Boolean(ceiling) && !isEmpty;

  // The list renders once the Project is read, after the browser and the router
  // looked for the anchor and did not find it. Its scroll margin leaves the
  // section heading in view, above the card or beside it on a wide screen.
  useEffect(() => {
    if (window.location.hash !== `#${ANCHOR_ID}`) return;
    groupRef.current?.scrollIntoView();
  }, []);

  const replaceList = (next: string[]) => {
    // A refusal names an index, which a removal shifts: drop them all rather
    // than show one under the wrong entry. The next save reports them again.
    clearErrors("openOrigins");
    setValue("openOrigins", next, { shouldDirty: true });
  };

  const addButton = (
    <Button
      type="button"
      variant="outline"
      size="sm"
      // A self-hosted instance has no ceiling.
      disabled={disabled || (ceiling !== null && openOrigins.length >= ceiling)}
      onClick={() => replaceList([...openOrigins, ""])}
    >
      <PlusIcon />
      Add origin
    </Button>
  );

  return (
    <div
      ref={groupRef}
      id={ANCHOR_ID}
      role="group"
      aria-label="Open origins"
      aria-describedby={showsCeiling ? descriptionId : undefined}
      className="flex scroll-mt-48 flex-col gap-3 lg:scroll-mt-28"
    >
      {showsCeiling ? (
        <p id={descriptionId} className="text-sm text-muted-foreground">
          Up to {ceiling} per project on your plan.
        </p>
      ) : null}

      {openOrigins.map((value, index) => (
        <FormField
          // Inputs are controlled, so an index key keeps each value in place.
          key={index}
          control={control}
          name={`openOrigins.${index}`}
          render={({ field }) => (
            <FormItem>
              <FormLabel className="sr-only">Open origin {index + 1}</FormLabel>
              <div className="flex items-center gap-2">
                <FormControl>
                  <Input
                    placeholder="mysite-*.vercel.app"
                    disabled={disabled}
                    // Editing would add an entry, which Free refuses.
                    readOnly={isSuspended}
                    {...field}
                  />
                </FormControl>
                {isSuspended ? (
                  <Badge variant="secondary">Suspended</Badge>
                ) : null}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove open origin ${index + 1}`}
                  disabled={disabled}
                  onClick={() =>
                    replaceList(openOrigins.filter((__, i) => i !== index))
                  }
                >
                  <XIcon />
                </Button>
              </div>
              {project.outsideOpenOrigins.includes(value) ? (
                <p className="text-sm text-muted-foreground">
                  Not an allowed origin. Nothing is open here.
                </p>
              ) : null}
              <FormMessage />
            </FormItem>
          )}
        />
      ))}

      {isEmpty ? (
        <OriginsEmpty
          title="No open origins"
          description={
            isSuspended
              ? "Open origins are available on Pro and Agency."
              : "Only reviewers with a link can give feedback."
          }
          action={
            isSuspended ? (
              <Button variant="outline" size="sm" asChild>
                <Link href="/organization/billing">View plans</Link>
              </Button>
            ) : (
              addButton
            )
          }
        />
      ) : null}

      {!isEmpty && isSuspended ? (
        <p className="text-sm text-muted-foreground">
          Open origins are available on Pro and Agency.{" "}
          <Link
            href="/organization/billing"
            className="font-medium text-foreground underline underline-offset-4"
          >
            View plans
          </Link>
        </p>
      ) : null}

      {!isEmpty && !isSuspended ? <div>{addButton}</div> : null}
    </div>
  );
}
