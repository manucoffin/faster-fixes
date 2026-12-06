"use client";

import { organization } from "@/lib/auth";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { getErrorMessage } from "@/utils/error/get-error-message";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@workspace/ui/components/button";
import { ArrowRight, Users } from "lucide-react";
import { toast } from "sonner";
import type { ListOnboardingInvitationsOutput } from "../../_services/list-onboarding-invitations";

type JoinOrganizationStepProps = {
  invitations: ListOnboardingInvitationsOutput;
  onSetUpOwnProject: () => void;
};

export function JoinOrganizationStep({
  invitations,
  onSetUpOwnProject,
}: JoinOrganizationStepProps) {
  const trpc = useTRPC();

  const acceptMutation = useMutation(
    trpc.onboarding.acceptInvitation.mutationOptions({
      onSuccess: async ({ organizationId }) => {
        await organization.setActive({ organizationId });
        window.location.assign("/inbox");
      },
      onError: (error) => {
        toast.error(getErrorMessage(error));
      },
    }),
  );

  return (
    <div className="flex flex-col items-center gap-6 text-center">
      <div className="flex size-16 items-center justify-center rounded-full bg-primary/10">
        <Users className="size-8 text-primary" />
      </div>

      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold">You have been invited</h1>
        <p className="text-sm text-muted-foreground">
          Join your team to see its projects and feedback. You can skip the
          project setup.
        </p>
      </div>

      <ul className="flex w-full flex-col gap-3">
        {invitations.map((invitation) => (
          <li
            key={invitation.id}
            className="flex items-center justify-between gap-4 rounded-lg border p-4 text-left"
          >
            <div className="flex min-w-0 flex-col">
              <span className="truncate font-medium">
                {invitation.organization.name}
              </span>
              <span className="truncate text-sm text-muted-foreground">
                Invited by {invitation.user.name}
                {invitation.role ? `, as ${invitation.role}` : ""}
              </span>
            </div>
            <Button
              size="sm"
              disabled={acceptMutation.isPending}
              onClick={() =>
                acceptMutation.mutate({ invitationId: invitation.id })
              }
            >
              Join
              <ArrowRight className="size-4" />
            </Button>
          </li>
        ))}
      </ul>

      <Button
        variant="ghost"
        size="sm"
        disabled={acceptMutation.isPending}
        onClick={onSetUpOwnProject}
      >
        Set up my own project instead
      </Button>
    </div>
  );
}
