import {
  RequestReviewerEmailConfirmationSchema,
  type RequestReviewerEmailConfirmationInput,
  type RequestReviewerEmailConfirmationValues,
} from "../_services/request-reviewer-email-confirmation.schema";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import {
  ReviewerEmailCardRequestError,
  sendReviewerEmailCardRequest,
  type ReviewerEmailCardEndpoint,
} from "./send-reviewer-email-card-request";

/**
 * The address field of the "Replies by email" card, for a first address, for
 * another one while waiting, or for a change: asks for a confirmation link,
 * then lets the page show what is awaiting.
 */
export function useRequestReviewerEmailConfirmation({
  endpoint,
  onRequested,
}: {
  endpoint: ReviewerEmailCardEndpoint;
  onRequested?: () => void;
}) {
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
      sendReviewerEmailCardRequest(endpoint, "email", input),
    onSuccess: async (answer) => {
      form.reset({ email: "" });
      onRequested?.();
      await endpoint.onActed(answer);
    },
    onError: (error) => {
      if (error instanceof ReviewerEmailCardRequestError) {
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
