import {
  RequestReviewerEmailConfirmationSchema,
  type RequestReviewerEmailConfirmationInput,
  type RequestReviewerEmailConfirmationValues,
} from "@/app/_domains/feedback/_services/request-reviewer-email-confirmation.schema";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { FeedbackPageRequestError } from "./use-feedback-page-query";

async function postEmailConfirmationRequest(
  feedbackId: string,
  secret: string,
  input: RequestReviewerEmailConfirmationInput,
): Promise<void> {
  const response = await fetch(
    `/api/v1/feedback-link/${encodeURIComponent(feedbackId)}/${encodeURIComponent(secret)}/email`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      cache: "no-store",
    },
  );
  if (response.ok) return;

  const error = (await response.json().catch(() => null)) as {
    error?: string;
    code?: string;
  } | null;
  throw new FeedbackPageRequestError(
    error?.error ?? "Something went wrong. Please try again.",
    error?.code ?? null,
  );
}

/**
 * The address field of the "Replies by email" card, for a first address, for
 * another one while waiting, or for a change: asks for a confirmation link,
 * then reads the page again so the card shows what is awaiting.
 */
export function useRequestReviewerEmailConfirmation({
  feedbackId,
  secret,
  onRequested,
}: {
  feedbackId: string;
  secret: string;
  onRequested?: () => void;
}) {
  const queryClient = useQueryClient();
  const form = useForm<
    RequestReviewerEmailConfirmationValues,
    unknown,
    RequestReviewerEmailConfirmationInput
  >({
    resolver: zodResolver(RequestReviewerEmailConfirmationSchema),
    defaultValues: { email: "" },
  });

  const mutation = useMutation({
    mutationFn: (input: RequestReviewerEmailConfirmationInput) =>
      postEmailConfirmationRequest(feedbackId, secret, input),
    onSuccess: async () => {
      form.reset({ email: "" });
      onRequested?.();
      await queryClient.invalidateQueries({
        queryKey: ["feedback-page", feedbackId, secret],
      });
    },
    onError: (error) => {
      if (error instanceof FeedbackPageRequestError) {
        if (error.code === "invalid_request") {
          form.setError("email", { message: error.message });
          return;
        }
        if (error.code === "rate_limited") {
          form.setError("root", {
            message: "Too many attempts. Try again later.",
          });
          return;
        }
        if (error.code === "link_not_found") {
          form.setError("root", { message: "This link no longer works." });
          return;
        }
      }
      form.setError("root", { message: error.message });
    },
  });

  return {
    form,
    onSubmit: form.handleSubmit((input) => mutation.mutate(input)),
    isPending: mutation.isPending,
  };
}
