"use client";

import { useSession } from "@/lib/auth";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { useMutation } from "@tanstack/react-query";
import { ActionButton } from "@workspace/ui/components/action-button";
import { toast } from "sonner";

/** The reset link adds a password to an account that has none. */
export function SetPasswordPrompt() {
  const trpc = useTRPC();
  const { data: session } = useSession();
  const email = session?.user.email;

  const sendLinkMutation = useMutation(
    trpc.auth.requestPasswordReset.mutationOptions({
      onSuccess: () => {
        toast.success("Password link sent. Check your inbox.");
      },
      onError: (error) => {
        toast.error(
          error.message || "Unable to send the link. Please try again.",
        );
      },
    }),
  );

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-muted-foreground">
        You sign in with GitHub and have no password. To also sign in with your
        email address, set one from a link sent to your inbox.
      </p>
      <ActionButton
        type="button"
        className="self-end"
        disabled={email === undefined}
        pending={sendLinkMutation.isPending}
        onClick={() => {
          if (email !== undefined) sendLinkMutation.mutate({ email });
        }}
      >
        Email me a link
      </ActionButton>
    </div>
  );
}
