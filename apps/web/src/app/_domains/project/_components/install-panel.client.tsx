"use client";

import { CopyButton } from "@workspace/ui/components/copy-button";
import { AngularIcon } from "@workspace/ui/components/icons/angular-icon";
import { JavascriptIcon } from "@workspace/ui/components/icons/javascript-icon";
import { ReactIcon } from "@workspace/ui/components/icons/react-icon";
import { SvelteIcon } from "@workspace/ui/components/icons/svelte-icon";
import { VueIcon } from "@workspace/ui/components/icons/vue-icon";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/tabs";
import { cn } from "@workspace/ui/lib/utils";
import { ArrowRightIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { type ComponentType, useState } from "react";
import {
  buildInstallSteps,
  type InstallEmbed,
} from "../_helpers/install-snippets";

const PROJECT_ID_PLACEHOLDER = "proj_your_project_id";
const CLOUD_ORIGIN = "https://www.faster-fixes.com";

type InstallOption = {
  value: InstallEmbed;
  label: string;
  stacks: string;
  Icon: ComponentType<{ className?: string }>;
  // Each framework's brand color, so the logos read at a glance.
  iconClassName: string;
  guidePath: string;
};

const reactOption: InstallOption = {
  value: "react",
  label: "React",
  stacks: "React, Next.js and Remix",
  Icon: ReactIcon,
  iconClassName: "text-[#087EA4] dark:text-[#58C4DC]",
  guidePath: "/docs/widget/install/react",
};

const installOptions: InstallOption[] = [
  reactOption,
  {
    value: "vue",
    label: "Vue",
    stacks: "Vue and Nuxt",
    Icon: VueIcon,
    iconClassName: "text-[#42B883]",
    guidePath: "/docs/widget/install/vue",
  },
  {
    value: "angular",
    label: "Angular",
    stacks: "Angular and Analog",
    Icon: AngularIcon,
    iconClassName: "text-[#DD0031]",
    guidePath: "/docs/widget/install/angular",
  },
  {
    value: "svelte",
    label: "Svelte",
    stacks: "Svelte and SvelteKit",
    Icon: SvelteIcon,
    iconClassName: "text-[#FF3E00]",
    guidePath: "/docs/widget/install/svelte",
  },
  {
    value: "script",
    label: "Script tag",
    stacks: "WordPress, Webflow, Astro and static HTML",
    Icon: JavascriptIcon,
    // The letters are cut out of the yellow square: the black backdrop draws them.
    iconClassName: "bg-black text-[#F7DF1E]",
    guidePath: "/docs/widget/install/script-embed",
  },
];

type InstallPanelProps = {
  /** The Project to install. Without one, the panel is a preview of the setup. */
  projectId?: string;
  /** Set on a self-hosted instance only. */
  apiOrigin?: string;
};

export function InstallPanel({ projectId, apiOrigin }: InstallPanelProps) {
  const [selected, setSelected] = useState<string>(reactOption.value);
  const option =
    installOptions.find(({ value }) => value === selected) ?? reactOption;
  const isSetup = projectId !== undefined;
  // A self-hosted instance does not serve the docs.
  const guideHref = `${apiOrigin ? CLOUD_ORIGIN : ""}${option.guidePath}`;

  return (
    <Tabs
      value={selected}
      onValueChange={setSelected}
      className="gap-0 overflow-hidden rounded-2xl border bg-background"
    >
      <div className="overflow-x-auto border-b p-2">
        <TabsList className="h-auto w-full min-w-max bg-transparent p-0">
          {installOptions.map(({ value, label, Icon, iconClassName }) => (
            <TabsTrigger
              key={value}
              value={value}
              className="group h-9 px-3 text-muted-foreground data-[state=active]:bg-muted data-[state=active]:text-foreground max-sm:flex-none max-sm:data-[state=active]:flex-1 dark:data-[state=active]:bg-muted"
            >
              <Icon className={cn("size-4", iconClassName)} />
              {/* Five labels overflow a phone: only the active tab shows its name there. */}
              <span className="max-sm:sr-only max-sm:group-data-[state=active]:not-sr-only">
                {label}
              </span>
            </TabsTrigger>
          ))}
        </TabsList>
      </div>

      {/* Sized for the tallest tab, so switching tabs does not shift the section. */}
      {installOptions.map(({ value }) => (
        <TabsContent
          key={value}
          value={value}
          className={cn(
            "flex flex-col gap-5 p-4 md:p-6",
            isSetup ? "min-h-78" : "min-h-64",
          )}
        >
          {buildInstallSteps({
            embed: value,
            projectId: projectId ?? PROJECT_ID_PLACEHOLDER,
            apiOrigin,
            withImports: isSetup,
          }).map(({ label, code, isCommand }) => (
            <div key={label} className="flex flex-col gap-2">
              <p className="text-sm text-muted-foreground">{label}</p>
              <div className="flex items-start rounded-lg bg-muted">
                <pre className="min-w-0 flex-1 overflow-x-auto py-3 pr-2 pl-4 font-mono text-xs leading-relaxed sm:text-sm">
                  <code>
                    {isCommand && (
                      <span className="text-muted-foreground select-none">
                        ${" "}
                      </span>
                    )}
                    {code}
                  </code>
                </pre>
                <CopyButton
                  content={code}
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Copy: ${label}`}
                  className="m-1.5 shrink-0 text-muted-foreground"
                />
              </div>
            </div>
          ))}
        </TabsContent>
      ))}

      <div className="flex flex-col gap-3 border-t bg-muted/50 px-4 py-4 text-sm sm:flex-row sm:items-center sm:justify-between md:px-6">
        <p className="text-muted-foreground">For {option.stacks}.</p>
        <Link
          href={guideHref as Route}
          // Leaving the page would lose the progress of the setup.
          target={isSetup ? "_blank" : undefined}
          className="inline-flex shrink-0 items-center gap-1.5 font-medium underline-offset-4 hover:underline"
        >
          Read the install guide
          <ArrowRightIcon className="size-4" />
        </Link>
      </div>
    </Tabs>
  );
}
