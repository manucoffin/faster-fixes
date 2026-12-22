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
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@workspace/ui/components/form";
import { Input } from "@workspace/ui/components/input";
import { useForm } from "react-hook-form";

type EditReviewerEmailDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  reviewerId: string;
  reviewerName: string;
  email: string | null;
  onCloseAutoFocus: () => void;
};

export function EditReviewerEmailDialog({
  open,
  onOpenChange,
  projectId,
  reviewerId,
  reviewerName,
  email,
  onCloseAutoFocus,
}: EditReviewerEmailDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>Edit email address</DialogTitle>
          <DialogDescription>
            The address of <span className="font-medium">{reviewerName}</span>.
            Clear the field to remove it. Nothing is sent when it changes, and
            it replaces any address the reviewer set themself.
          </DialogDescription>
        </DialogHeader>
        <EditReviewerEmailForm
          projectId={projectId}
          reviewerId={reviewerId}
          email={email}
          onSaved={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

type EditReviewerEmailFormProps = {
  projectId: string;
  reviewerId: string;
  email: string | null;
  onSaved: () => void;
};

// Mounted with the dialog content, so each opening starts from the saved value.
function EditReviewerEmailForm({
  projectId,
  reviewerId,
  email,
  onSaved,
}: EditReviewerEmailFormProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  const form = useForm<UpdateReviewerInput>({
    resolver: zodResolver(UpdateReviewerSchema),
    defaultValues: { reviewerId, email: email ?? "" },
  });

  const updateEmail = useMutation(
    trpc.authenticated.projects.reviewer.update.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries(
          trpc.authenticated.projects.reviewer.list.queryOptions({ projectId }),
        );
        onSaved();
      },
      onError: (error) => {
        // An address already in use belongs under the field; anything else
        // is about the Reviewer as a whole.
        form.setError(error.data?.code === "CONFLICT" ? "email" : "root", {
          message: error.message,
        });
      },
    }),
  );

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit((data) => updateEmail.mutate(data))}
        className="flex flex-col gap-4"
      >
        {form.formState.errors.root && (
          <p className="text-sm text-destructive">
            {form.formState.errors.root.message}
          </p>
        )}
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Email address</FormLabel>
              <FormControl>
                <Input
                  type="email"
                  placeholder="marie@example.com"
                  disabled={updateEmail.isPending}
                  {...field}
                  value={field.value ?? ""}
                />
              </FormControl>
              <FormDescription>
                If the previous address belonged to someone else, use New link
                too, so they cannot keep using the link they were sent.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button
          type="submit"
          disabled={updateEmail.isPending}
          className="self-end"
        >
          {updateEmail.isPending ? "Saving..." : "Save"}
        </Button>
      </form>
    </Form>
  );
}
