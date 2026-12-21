// The `@1` channel serves every 1.x release, so the snippet never needs editing for a fix.
export const SCRIPT_EMBED_URL =
  "https://cdn.jsdelivr.net/npm/@fasterfixes/widget@1/dist/widget.iife.js";

export type InstallEmbed = "react" | "vue" | "angular" | "svelte" | "script";

export type InstallStep = {
  label: string;
  code: string;
  isCommand?: boolean;
};

type InstallTarget = {
  projectId: string;
  // A self-hosted instance passes its own origin: without it the widget talks to
  // the cloud default and the Project ID is unknown there.
  apiOrigin?: string;
};

type BuildInstallStepsInput = InstallTarget & {
  embed: InstallEmbed;
  /** Adds the import line, for code pasted as is rather than read as a preview. */
  withImports?: boolean;
};

function indent(code: string) {
  return code.replace(/^(?=.)/gm, "  ");
}

function buildProvider(
  children: string,
  { projectId, apiOrigin }: InstallTarget,
) {
  const origin = apiOrigin ? ` apiOrigin="${apiOrigin}"` : "";
  return `<FeedbackProvider projectId="${projectId}"${origin}>
  ${children}
</FeedbackProvider>`;
}

function buildCall(name: string, { projectId, apiOrigin }: InstallTarget) {
  if (!apiOrigin) return `${name}({ projectId: "${projectId}" })`;

  return `${name}({
  projectId: "${projectId}",
  apiOrigin: "${apiOrigin}",
})`;
}

function buildInstallStep(packageName: string): InstallStep {
  return {
    label: "Install",
    code: `npm install ${packageName}`,
    isCommand: true,
  };
}

export function buildProviderSnippet(projectId: string, apiOrigin?: string) {
  return buildProvider("{children}", { projectId, apiOrigin });
}

export function buildInstallSteps({
  embed,
  withImports = false,
  ...target
}: BuildInstallStepsInput): InstallStep[] {
  const importLine = (name: string, packageName: string) =>
    withImports ? `import { ${name} } from "${packageName}";\n\n` : "";

  switch (embed) {
    case "react":
      return [
        buildInstallStep("@fasterfixes/react"),
        {
          label: "Wrap your app",
          code: `${importLine("FeedbackProvider", "@fasterfixes/react")}${buildProvider("<App />", target)}`,
        },
      ];
    case "vue":
      return [
        buildInstallStep("@fasterfixes/vue"),
        {
          label: "Register the plugin",
          code: `${importLine("createFasterFixes", "@fasterfixes/vue")}app.use(
${indent(buildCall("createFasterFixes", target))},
);`,
        },
      ];
    case "angular":
      return [
        buildInstallStep("@fasterfixes/angular"),
        {
          label: "Add the provider",
          code: `${importLine("provideFasterFixes", "@fasterfixes/angular")}providers: [
${indent(buildCall("provideFasterFixes", target))},
],`,
        },
      ];
    case "svelte":
      return [
        buildInstallStep("@fasterfixes/svelte"),
        {
          label: "Call it in your root layout",
          code: `<script>
${indent(`${importLine("initFasterFixes", "@fasterfixes/svelte")}${buildCall("initFasterFixes", target)};`)}
</script>`,
        },
      ];
    case "script": {
      const origin = target.apiOrigin
        ? `\n  data-api-origin="${target.apiOrigin}"`
        : "";
      return [
        {
          label: "Paste into the template shared by every page",
          code: `<script
  src="${SCRIPT_EMBED_URL}"
  data-project-id="${target.projectId}"${origin}
  defer
></script>`,
        },
      ];
    }
  }
}
