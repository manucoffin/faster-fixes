"use client";

import { useTRPC } from "@/lib/trpc/trpc-client";
import { useMutation } from "@tanstack/react-query";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";
import { NextStepsStep } from "../complete-onboarding/next-steps-step.client";
import { ProjectNameStep } from "../create-project/project-name-step.client";
import { WebsiteUrlStep } from "../create-project/website-url-step.client";
import { InstallSnippetStep } from "./install-snippet-step.client";
import { Stepper } from "./step-indicator.client";

export function OnboardingWizard() {
  const trpc = useTRPC();

  const [currentStep, setCurrentStep] = React.useState(0);
  const [name, setName] = React.useState("");
  const [domain, setDomain] = React.useState("");
  const [projectId, setProjectId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const createProject = useMutation(
    trpc.onboarding.createProject.mutationOptions({
      onSuccess: (result) => {
        // publicId is always available (even on a refresh where the project
        // already exists), so the install step is always reachable.
        setProjectId(result.publicId);
        setCurrentStep(2);
      },
      onError: (err) => {
        setError(err.message || "Something went wrong. Please try again.");
      },
    }),
  );

  const completeOnboarding = useMutation(
    trpc.onboarding.complete.mutationOptions({
      onSuccess: () => {
        window.location.assign("/inbox");
      },
    }),
  );

  const handleCreateProject = () => {
    setError(null);
    createProject.mutate({ name: name.trim(), domain: domain.trim() });
  };

  const handleFinish = () => {
    completeOnboarding.mutate();
  };

  return (
    <div className="flex flex-col gap-8">
      {currentStep < 3 && (
        <div className="mx-auto w-full max-w-lg">
          <Stepper currentStep={currentStep} />
        </div>
      )}

      <div
        className={cn(
          "mx-auto w-full rounded-xl border bg-card p-6",
          // The install snippets need the extra width to show the Project ID.
          currentStep === 2 ? "max-w-3xl" : "max-w-lg",
        )}
      >
        {currentStep === 0 && (
          <ProjectNameStep
            name={name}
            onNameChange={setName}
            onNext={() => setCurrentStep(1)}
          />
        )}

        {currentStep === 1 && (
          <WebsiteUrlStep
            domain={domain}
            onDomainChange={setDomain}
            onBack={() => setCurrentStep(0)}
            onNext={handleCreateProject}
            isPending={createProject.isPending}
            error={error}
          />
        )}

        {currentStep === 2 && projectId && (
          <InstallSnippetStep
            projectId={projectId}
            onNext={() => setCurrentStep(3)}
          />
        )}

        {currentStep === 3 && <NextStepsStep onFinish={handleFinish} />}
      </div>
    </div>
  );
}
