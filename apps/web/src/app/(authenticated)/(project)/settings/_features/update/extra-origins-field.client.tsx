"use client";

import type { UpdateProjectExtraOriginsInput } from "@/app/(authenticated)/(project)/settings/_services/update-project-extra-origins.schema";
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
import { useFormContext, useWatch } from "react-hook-form";

import { OriginsEmpty } from "./origins-empty.client";

type ExtraOriginsFieldProps = {
  disabled: boolean;
};

export function ExtraOriginsField({ disabled }: ExtraOriginsFieldProps) {
  const { control, setValue, clearErrors } =
    useFormContext<UpdateProjectExtraOriginsInput>();
  const extraOrigins = useWatch({ control, name: "extraOrigins" });

  const replaceList = (next: string[]) => {
    // A refusal names an index, which a removal shifts: drop them all rather
    // than show one under the wrong entry. The next save reports them again.
    clearErrors("extraOrigins");
    setValue("extraOrigins", next, { shouldDirty: true });
  };

  const addButton = (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={disabled || extraOrigins.length >= EXTRA_ORIGINS_CEILING}
      onClick={() => replaceList([...extraOrigins, ""])}
    >
      <PlusIcon />
      Add origin
    </Button>
  );

  return (
    <div
      role="group"
      aria-label="Extra origins"
      className="flex flex-col gap-3"
    >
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

      {extraOrigins.length === 0 ? (
        <OriginsEmpty
          title="No extra origins"
          description="The widget answers on the domain, its subdomains and localhost only."
          action={addButton}
        />
      ) : (
        <div>{addButton}</div>
      )}
    </div>
  );
}
