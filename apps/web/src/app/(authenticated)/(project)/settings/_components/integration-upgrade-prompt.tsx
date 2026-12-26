import { Button } from "@workspace/ui/components/button";

type IntegrationUpgradePromptProps = {
  /** The Integration as the settings name it: "GitHub", "Slack". */
  integration: string;
};

export function IntegrationUpgradePrompt({
  integration,
}: IntegrationUpgradePromptProps) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted-foreground">
        {integration} integration is available on paid plans.
      </p>
      <Button className="w-fit" asChild>
        <a href="/organization/billing">Upgrade your plan</a>
      </Button>
    </div>
  );
}
