"use client";

import type { UpdateProjectInput } from "@/app/(authenticated)/(project)/settings/_services/update-project.schema";
import { EXTRA_ORIGINS_CEILING } from "@/app/_domains/project";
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
import { useId } from "react";
import { useFormContext, useWatch } from "react-hook-form";

type ExtraOriginsFieldProps = {
  disabled: boolean;
};

export function ExtraOriginsField({ disabled }: ExtraOriginsFieldProps) {
  const { control, setValue, clearErrors } =
    useFormContext<UpdateProjectInput>();
  const extraOrigins = useWatch({ control, name: "extraOrigins" });
  const labelId = useId();
  const descriptionId = useId();

  const replaceList = (next: string[]) => {
    // A refusal names an index, which a removal shifts: drop them all rather
    // than show one under the wrong entry. The next save reports them again.
    clearErrors("extraOrigins");
    setValue("extraOrigins", next, { shouldDirty: true });
  };

  return (
    <div
      role="group"
      aria-labelledby={labelId}
      aria-describedby={descriptionId}
      className="flex flex-col gap-3"
    >
      <div className="flex flex-col gap-1">
        <span id={labelId} className="text-sm leading-none font-medium">
          Extra origins
        </span>
        {/* A plain paragraph: FormDescription needs a FormField, and this one
            describes the whole list. */}
        <p id={descriptionId} className="text-sm text-muted-foreground">
          Other environments of this website, such as staging-agency.com or
          mysite-*.vercel.app. Up to {EXTRA_ORIGINS_CEILING}.
        </p>
      </div>

      {extraOrigins.map((_, index) => (
        <FormField
          // Inputs are controlled, so an index key keeps each value in place.
          key={index}
          control={control}
          name={`extraOrigins.${index}`}
          render={({ field }) => (
            <FormItem>
              <FormLabel className="sr-only">
                Extra origin {index + 1}
              </FormLabel>
              <div className="flex items-center gap-2">
                <FormControl>
                  <Input
                    placeholder="mysite-*.vercel.app"
                    disabled={disabled}
                    {...field}
                  />
                </FormControl>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove extra origin ${index + 1}`}
                  disabled={disabled}
                  onClick={() =>
                    replaceList(extraOrigins.filter((__, i) => i !== index))
                  }
                >
                  <XIcon />
                </Button>
              </div>
              <FormMessage />
            </FormItem>
          )}
        />
      ))}

      <Button
        type="button"
        variant="outline"
        size="sm"
        className="self-start"
        disabled={disabled || extraOrigins.length >= EXTRA_ORIGINS_CEILING}
        onClick={() => replaceList([...extraOrigins, ""])}
      >
        <PlusIcon />
        Add origin
      </Button>
    </div>
  );
}
