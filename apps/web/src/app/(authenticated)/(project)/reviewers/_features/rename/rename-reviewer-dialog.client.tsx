"use client";

import type { UpdateReviewerInput } from "@/app/_domains/project/_services/update-reviewer.schema";
import { UpdateReviewerSchema } from "@/app/_domains/project/_services/update-reviewer.schema";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@workspace/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { useForm } from "react-hook-form";

type RenameReviewerDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  reviewerId: string;
  reviewerName: string;
  onCloseAutoFocus: () => void;
};

export function RenameReviewerDialog({
  open,
  onOpenChange,
  projectId,
  reviewerId,
  reviewerName,
  onCloseAutoFocus,
}: RenameReviewerDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>Rename reviewer</DialogTitle>
          <DialogDescription>
            The new name shows on all of their feedback. Nothing is sent, and
            their link stays the same.
          </DialogDescription>
        </DialogHeader>
        <RenameReviewerForm
          projectId={projectId}
          reviewerId={reviewerId}
          reviewerName={reviewerName}
          onSaved={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

type RenameReviewerFormProps = {
  projectId: string;
  reviewerId: string;
  reviewerName: string;
  onSaved: () => void;
};

// Mounted with the dialog content, so each opening starts from the saved value.
function RenameReviewerForm({
  projectId,
  reviewerId,
  reviewerName,
  onSaved,
}: RenameReviewerFormProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  const form = useForm<UpdateReviewerInput>({
    resolver: zodResolver(UpdateReviewerSchema),
    defaultValues: { reviewerId, name: reviewerName },
  });

  const renameReviewer = useMutation(
    trpc.authenticated.projects.reviewer.update.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries(
          trpc.authenticated.projects.reviewer.list.queryOptions({ projectId }),
        );
        onSaved();
      },
      onError: (error) => {
        form.setError("root", { message: error.message });
      },
    }),
  );

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit((data) => renameReviewer.mutate(data))}
        className="flex flex-col gap-4"
      >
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
                  placeholder="Marie Dupont"
                  disabled={renameReviewer.isPending}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button
          type="submit"
          disabled={renameReviewer.isPending}
          className="self-end"
        >
          {renameReviewer.isPending ? "Saving..." : "Save"}
        </Button>
      </form>
    </Form>
  );
}
