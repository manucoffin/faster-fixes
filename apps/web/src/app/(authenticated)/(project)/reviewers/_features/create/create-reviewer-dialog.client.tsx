"use client";

import type { CreateReviewerInput } from "@/app/(authenticated)/(project)/reviewers/_services/create-reviewer.schema";
import { CreateReviewerSchema } from "@/app/(authenticated)/(project)/reviewers/_services/create-reviewer.schema";
import { describeUnsentInvite } from "@/app/(authenticated)/(project)/reviewers/_helpers/describe-unsent-invite";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@workspace/ui/components/button";
import { Checkbox } from "@workspace/ui/components/checkbox";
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
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@workspace/ui/components/form";
import { Input } from "@workspace/ui/components/input";
import { Plus } from "lucide-react";
import * as React from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

type CreateReviewerDialogProps = {
  projectId: string;
  onCreated: (shareUrl: string) => void;
};

export function CreateReviewerDialog({
  projectId,
  onCreated,
}: CreateReviewerDialogProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [open, setOpen] = React.useState(false);

  const form = useForm<CreateReviewerInput>({
    resolver: zodResolver(CreateReviewerSchema),
    defaultValues: { projectId, name: "", email: "", sendInvite: false },
  });
  const email = useWatch({ control: form.control, name: "email" });
  const hasEmail = Boolean(email?.trim());

  const createReviewer = useMutation(
    trpc.authenticated.projects.reviewer.create.mutationOptions({
      onSuccess: async (result) => {
        await queryClient.invalidateQueries(
          trpc.authenticated.projects.reviewer.list.queryOptions({ projectId }),
        );
        onCreated(result.shareUrl);
        setOpen(false);
        form.reset();
        if (result.invite?.sent) {
          toast.success(`Invite sent to ${result.email}.`);
        } else if (result.invite) {
          // The reviewer exists either way: only the email did not leave.
          toast.warning(describeUnsentInvite(result.invite));
        }
      },
      onError: (error) => {
        // The only conflict creation raises is an address already in use.
        if (error.data?.code === "CONFLICT") {
          form.setError("email", { message: error.message });
          return;
        }
        form.setError("root", { message: error.message });
      },
    }),
  );

  const onSubmit = (data: CreateReviewerInput) => {
    createReviewer.mutate({
      ...data,
      sendInvite: hasEmail && data.sendInvite,
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus className="size-4" />
          Add reviewer
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New reviewer</DialogTitle>
          <DialogDescription>
            Enter your client&apos;s name. A unique share link will be
            generated.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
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
                      placeholder="Marie - CEO"
                      disabled={createReviewer.isPending}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email address (optional)</FormLabel>
                  <FormControl>
                    <Input
                      type="email"
                      placeholder="marie@example.com"
                      disabled={createReviewer.isPending}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="sendInvite"
              render={({ field }) => (
                <FormItem className="flex flex-row items-start space-y-0 space-x-3">
                  <FormControl>
                    <Checkbox
                      checked={hasEmail && field.value === true}
                      onCheckedChange={(checked) =>
                        field.onChange(checked === true)
                      }
                      disabled={!hasEmail || createReviewer.isPending}
                    />
                  </FormControl>
                  <div className="space-y-1 leading-none">
                    <FormLabel>Send the link by email</FormLabel>
                    <FormDescription>
                      {hasEmail
                        ? "Nothing is sent unless this is checked."
                        : "Add an email address to send the link."}
                    </FormDescription>
                  </div>
                </FormItem>
              )}
            />
            <Button
              type="submit"
              disabled={createReviewer.isPending}
              className="self-end"
            >
              {createReviewer.isPending ? "Creating..." : "Create"}
            </Button>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
