"use client";

import { Button } from "@workspace/ui/components/button";
import { InstallPanel } from "@/app/_domains/project/_components/install-panel.client";
import { useWidgetApiOrigin } from "@/app/_hooks/use-widget-api-origin";
import { ArrowRight } from "lucide-react";

type InstallSnippetStepProps = {
  projectId: string;
  onNext: () => void;
};

export function InstallSnippetStep({
  projectId,
  onNext,
}: InstallSnippetStepProps) {
  const apiOrigin = useWidgetApiOrigin();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold">Install the widget</h1>
        <p className="text-sm text-muted-foreground">
          Pick your framework, or use the script tag on any other site. Your
          Project ID is already included.
        </p>
      </div>

      <InstallPanel projectId={projectId} apiOrigin={apiOrigin} />

      <Button onClick={onNext} className="self-end">
        Done
        <ArrowRight className="size-4" />
      </Button>
    </div>
  );
}
