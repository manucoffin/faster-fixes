"use client";

import { useTRPC } from "@/lib/trpc/trpc-client";
import { matchQueryStatus } from "@/utils/tanstack-query/match-query-status";
import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@workspace/ui/components/skeleton";
import * as React from "react";
import { JoinOrganizationStep } from "../join-organization/join-organization-step.client";
import { OnboardingWizard } from "./onboarding-wizard.client";

export function OnboardingEntry() {
  const trpc = useTRPC();
  const [isSettingUpOwnProject, setIsSettingUpOwnProject] =
    React.useState(false);
  const invitationsQuery = useQuery(
    trpc.onboarding.listInvitations.queryOptions(),
  );

  if (isSettingUpOwnProject) {
    return <OnboardingWizard />;
  }

  // A failed invitation lookup must not block sign-up, so it falls back to
  // the regular setup, as does a User nobody invited.
  return matchQueryStatus(invitationsQuery, {
    Loading: <Skeleton className="mx-auto h-80 w-full max-w-lg rounded-xl" />,
    Errored: <OnboardingWizard />,
    Empty: <OnboardingWizard />,
    Success: ({ data: invitations }) => (
      <div className="mx-auto max-w-lg rounded-xl border bg-card p-6">
        <JoinOrganizationStep
          invitations={invitations}
          onSetUpOwnProject={() => setIsSettingUpOwnProject(true)}
        />
      </div>
    ),
  });
}
