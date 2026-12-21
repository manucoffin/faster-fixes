"use client";

import { useTRPC } from "@/lib/trpc/trpc-client";
import type { AppRouter } from "@/server/trpc/routers/_app";
import { writeToClipboard } from "@/utils/clipboard/write-to-clipboard";
import { getErrorMessage } from "@/utils/error/get-error-message";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { TRPCClientError } from "@trpc/client";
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
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import {
  type ReviewerLinkUrlInput,
  ReviewerLinkUrlSchema,
} from "../../_services/get-reviewer-link.schema";

type CopyReviewerLinkForUrlDialogProps = {
  reviewerId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus: () => void;
};

/** Thrown when the server refuses the URL, so the dialog keeps the reason. */
class LinkRefusedError extends Error {
  constructor(
    message: string,
    readonly outsideAllowedOrigins: boolean,
  ) {
    super(message);
  }
}

export function CopyReviewerLinkForUrlDialog({
  reviewerId,
  open,
  onOpenChange,
  onCloseAutoFocus,
}: CopyReviewerLinkForUrlDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>Copy link for another URL</DialogTitle>
          <DialogDescription>
            Paste the page to open, such as a preview or a staging site. The
            link carries the same token, so the links you already sent keep
            working.
          </DialogDescription>
        </DialogHeader>
        <CopyReviewerLinkForUrlForm
          reviewerId={reviewerId}
          onCopied={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

type CopyReviewerLinkForUrlFormProps = {
  reviewerId: string;
  onCopied: () => void;
};

// Mounted with the dialog content, so each opening starts from an empty field.
function CopyReviewerLinkForUrlForm({
  reviewerId,
  onCopied,
}: CopyReviewerLinkForUrlFormProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  // The refusal that names the Settings, shown with a link there.
  const [originRefusal, setOriginRefusal] = useState<string | null>(null);

  const form = useForm<ReviewerLinkUrlInput>({
    resolver: zodResolver(ReviewerLinkUrlSchema),
    defaultValues: { url: "" },
  });

  const copyMutation = useMutation({
    mutationFn: async ({ url }: ReviewerLinkUrlInput) => {
      const link = queryClient
        .fetchQuery({
          ...trpc.authenticated.projects.reviewer.getLink.queryOptions({
            reviewerId,
            url,
          }),
          staleTime: 0,
        })
        .then((result) => result.shareUrl);
      const [fetched, copied] = await Promise.allSettled([
        link,
        writeToClipboard(link),
      ]);
      if (fetched.status === "rejected") {
        const error: unknown = fetched.reason;
        throw new LinkRefusedError(
          getErrorMessage(error),
          // The service reserves this code for a URL outside the Allowed
          // origins.
          error instanceof TRPCClientError &&
            (error as TRPCClientError<AppRouter>).data?.code ===
              "PRECONDITION_FAILED",
        );
      }
      if (copied.status === "rejected") {
        throw new Error("Could not copy the link to the clipboard.");
      }
    },
    onSuccess: () => {
      toast.success("Link copied.");
      onCopied();
    },
    onError: (error) => {
      if (error instanceof LinkRefusedError && error.outsideAllowedOrigins) {
        setOriginRefusal(error.message);
        return;
      }
      form.setError("url", { message: error.message });
    },
  });

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit((data) => {
          setOriginRefusal(null);
          copyMutation.mutate(data);
        })}
        className="flex flex-col gap-4"
      >
        <FormField
          control={form.control}
          name="url"
          render={({ field }) => (
            <FormItem>
              <FormLabel>URL</FormLabel>
              <FormControl>
                <Input
                  placeholder="https://mysite-git-main.vercel.app/pricing"
                  autoComplete="off"
                  disabled={copyMutation.isPending}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        {originRefusal && (
          <p className="text-sm text-destructive">
            {originRefusal}{" "}
            <Link href="/settings" className="underline underline-offset-4">
              Open Settings
            </Link>
          </p>
        )}
        <Button
          type="submit"
          disabled={copyMutation.isPending}
          className="self-end"
        >
          Copy link
        </Button>
      </form>
    </Form>
  );
}
