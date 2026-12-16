"use client";

import { getLabelColorAppearance } from "@/app/_domains/feedback/_components/label-color-appearance";
import {
  LABEL_COLORS,
  LABEL_NAME_MAX_LENGTH,
} from "@/app/_domains/feedback/_helpers/feedback-label";
import { Button } from "@workspace/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@workspace/ui/components/form";
import { Input } from "@workspace/ui/components/input";
import { cn } from "@workspace/ui/lib/utils";
import { Check } from "lucide-react";
import { type LabelFormTarget, useLabelForm } from "./use-label-form";

type LabelFormDialogProps = {
  target: LabelFormTarget;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function LabelFormDialog({
  target,
  open,
  onOpenChange,
}: LabelFormDialogProps) {
  const isCreate = target.kind === "create";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isCreate ? "New label" : "Edit label"}</DialogTitle>
          <DialogDescription>
            {isCreate
              ? "Labels are shared by every project of this organization."
              : "Every feedback that carries this label shows the change."}
          </DialogDescription>
        </DialogHeader>
        {/* Mounted only while open, so each opening starts from the label. */}
        {open && (
          <LabelForm target={target} onDone={() => onOpenChange(false)} />
        )}
      </DialogContent>
    </Dialog>
  );
}

type LabelFormProps = {
  target: LabelFormTarget;
  onDone: () => void;
};

function LabelForm({ target, onDone }: LabelFormProps) {
  const { form, onSubmit, isPending } = useLabelForm(target, onDone);

  return (
    <Form {...form}>
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        {form.formState.errors.root && (
          <p className="text-sm text-destructive">
            {form.formState.errors.root.message}
          </p>
        )}

        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Name</FormLabel>
              <FormControl>
                <Input
                  placeholder="Bug"
                  maxLength={LABEL_NAME_MAX_LENGTH}
                  autoComplete="off"
                  disabled={isPending}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="color"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Color</FormLabel>
              <FormControl>
                <div
                  role="radiogroup"
                  aria-label="Color"
                  className="flex flex-wrap gap-2"
                >
                  {LABEL_COLORS.map((color) => {
                    const appearance = getLabelColorAppearance(color);
                    const checked = field.value === color;
                    return (
                      <button
                        key={color}
                        type="button"
                        role="radio"
                        aria-checked={checked}
                        aria-label={appearance.name}
                        title={appearance.name}
                        disabled={isPending}
                        onClick={() => field.onChange(color)}
                        className={cn(
                          "flex size-7 items-center justify-center rounded-full ring-offset-2 ring-offset-background transition-shadow focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                          appearance.dotClassName,
                          checked && "ring-2 ring-foreground",
                        )}
                      >
                        {checked && (
                          <Check className="size-4 text-background" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={onDone}
            disabled={isPending}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={isPending}>
            {target.kind === "create" ? "Create label" : "Save"}
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
}
