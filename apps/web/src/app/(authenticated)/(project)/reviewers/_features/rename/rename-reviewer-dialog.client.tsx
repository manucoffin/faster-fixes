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
  DialogTrigger,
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
import { Pencil } from "lucide-react";
import * as React from "react";
import { useForm } from "react-hook-form";

type RenameReviewerDialogProps = {
  projectId: string;
  reviewerId: string;
  reviewerName: string;
};

export function RenameReviewerDialog({
  projectId,
  reviewerId,
  reviewerName,
}: RenameReviewerDialogProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [open, setOpen] = React.useState(false);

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
        setOpen(false);
      },
      onError: (error) => {
        form.setError("root", { message: error.message });
      },
    }),
  );

  const onOpenChange = (next: boolean) => {
    if (next) form.reset({ reviewerId, name: reviewerName });
    setOpen(next);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm">
          <Pencil className="size-4" />
          Rename
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Rename reviewer</DialogTitle>
          <DialogDescription>
            The new name shows on all of their feedback. Nothing is sent, and
            their link stays the same.
          </DialogDescription>
        </DialogHeader>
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
      </DialogContent>
    </Dialog>
  );
}
