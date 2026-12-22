"use client";

import { DashboardSection } from "@/app/(authenticated)/_features/dashboard/dashboard-section";
import { EXTRA_ORIGINS_CEILING } from "@/app/_domains/project";
import { Alert, AlertDescription } from "@workspace/ui/components/alert";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/tabs";
import { AlertTriangleIcon } from "lucide-react";
import { parseAsStringLiteral, useQueryState } from "nuqs";

import { DeleteProjectButton } from "./delete/delete-project-button.client";
import { GitHubSection } from "./github/github-section.client";
import { JiraSection } from "./jira/jira-section.client";
import { LinearSection } from "./linear/linear-section.client";
import { SlackSection } from "./slack/slack-section.client";
import { TrelloSection } from "./trello/trello-section.client";
import { UpdateExtraOriginsForm } from "./update/update-extra-origins-form.client";
import { UpdateOpenOriginsForm } from "./update/update-open-origins-form.client";
import { UpdateProjectForm } from "./update/update-project-form.client";

const PROJECT_SETTINGS_TABS = ["general", "integrations"] as const;

type ProjectSettingsTabsProps = {
  projectId: string;
};

export function ProjectSettingsTabs({ projectId }: ProjectSettingsTabsProps) {
  const [tab, setTab] = useQueryState(
    "tab",
    parseAsStringLiteral(PROJECT_SETTINGS_TABS).withDefault("general"),
  );

  return (
    <Tabs
      value={tab}
      onValueChange={(value) =>
        setTab(PROJECT_SETTINGS_TABS.find((name) => name === value) ?? null)
      }
    >
      <TabsList>
        <TabsTrigger value="general">General</TabsTrigger>
        <TabsTrigger value="integrations">Integrations</TabsTrigger>
      </TabsList>

      <TabsContent value="general" className="mt-6">
        <div className="flex flex-col gap-12">
          <DashboardSection
            title="Project information"
            description="Edit the name and the domain, and turn the widget on or off."
            cardTitle="General settings"
            cardClassName="lg:max-w-lg"
          >
            <UpdateProjectForm projectId={projectId} />
          </DashboardSection>

          <DashboardSection
            title="Extra origins"
            description={`Other environments of this website, such as staging-agency.com or mysite-*.vercel.app. Up to ${EXTRA_ORIGINS_CEILING}.`}
            cardTitle="Extra origins"
            cardClassName="lg:max-w-lg"
          >
            <UpdateExtraOriginsForm projectId={projectId} />
          </DashboardSection>

          <DashboardSection
            title="Open origins"
            description="Allowed origins where anyone can give feedback without a link, such as staging.acme.com or mysite-*.vercel.app."
            cardTitle="Open origins"
            cardClassName="lg:max-w-lg"
          >
            <UpdateOpenOriginsForm projectId={projectId} />
          </DashboardSection>

          <DashboardSection
            title="Danger zone"
            description="Deletion is permanent and irreversible."
            cardTitle="Delete project"
            cardClassName="lg:max-w-lg"
          >
            <div className="flex flex-col gap-4">
              <Alert variant="destructive">
                <AlertTriangleIcon />
                <AlertDescription>
                  Warning: deleting this project is irreversible. All reviewers,
                  feedback, and associated files will be permanently deleted.
                </AlertDescription>
              </Alert>
              <DeleteProjectButton projectId={projectId} />
            </div>
          </DashboardSection>
        </div>
      </TabsContent>

      <TabsContent value="integrations" className="mt-6">
        <div className="flex flex-col gap-12">
          <DashboardSection
            title="GitHub"
            description="Link a GitHub repository to automatically create issues from feedback."
            cardTitle="GitHub integration"
            cardClassName="lg:max-w-lg"
          >
            <GitHubSection projectId={projectId} />
          </DashboardSection>

          <DashboardSection
            title="Linear"
            description="Link a Linear team to mirror feedback into Linear as issues."
            cardTitle="Linear integration"
            cardClassName="lg:max-w-lg"
          >
            <LinearSection projectId={projectId} />
          </DashboardSection>

          <DashboardSection
            title="Jira"
            description="Link a Jira project to mirror feedback into Jira as issues."
            cardTitle="Jira integration"
            cardClassName="lg:max-w-lg"
          >
            <JiraSection projectId={projectId} />
          </DashboardSection>

          <DashboardSection
            title="Trello"
            description="Link a Trello board to mirror feedback into Trello as cards."
            cardTitle="Trello integration"
            cardClassName="lg:max-w-lg"
          >
            <TrelloSection projectId={projectId} />
          </DashboardSection>

          <DashboardSection
            title="Slack"
            description="Post a message to a channel when new feedback arrives."
            cardTitle="Slack integration"
            cardClassName="lg:max-w-lg"
          >
            <SlackSection projectId={projectId} />
          </DashboardSection>
        </div>
      </TabsContent>
    </Tabs>
  );
}
