import { describe, expect, it } from "vitest";

import {
  buildInstallSteps,
  buildProviderSnippet,
  type InstallEmbed,
  SCRIPT_EMBED_URL,
} from "./install-snippets";

const PROJECT_ID = "proj_abc123";
const API_ORIGIN = "https://feedback.example.com";

const FRAMEWORK_EMBEDS = [
  ["react", "FeedbackProvider"],
  ["vue", "createFasterFixes"],
  ["angular", "provideFasterFixes"],
  ["svelte", "initFasterFixes"],
] as const;

function getSetupCode(
  embed: InstallEmbed,
  options: { apiOrigin?: string; withImports?: boolean } = {},
) {
  return buildInstallSteps({ embed, projectId: PROJECT_ID, ...options }).at(-1)
    ?.code;
}

describe("buildInstallSteps", () => {
  it.each(FRAMEWORK_EMBEDS)(
    "installs the %s package, then sets it up with the Project ID",
    (embed, exportName) => {
      const [install, setup] = buildInstallSteps({
        embed,
        projectId: PROJECT_ID,
        withImports: true,
      });

      expect(install).toMatchObject({
        code: `npm install @fasterfixes/${embed}`,
        isCommand: true,
      });
      expect(setup?.code).toContain(
        `import { ${exportName} } from "@fasterfixes/${embed}";`,
      );
      expect(setup?.code).toContain(`"${PROJECT_ID}"`);
    },
  );

  it.each(FRAMEWORK_EMBEDS)(
    "leaves the import out of the %s preview",
    (embed) => {
      expect(getSetupCode(embed)).not.toContain("import");
    },
  );

  it("keeps the import inside the Svelte script", () => {
    expect(getSetupCode("svelte", { withImports: true })).toBe(`<script>
  import { initFasterFixes } from "@fasterfixes/svelte";

  initFasterFixes({ projectId: "${PROJECT_ID}" });
</script>`);
  });

  it("renders one script tag on the @1 channel, with nothing to install", () => {
    const steps = buildInstallSteps({ embed: "script", projectId: PROJECT_ID });

    expect(steps).toHaveLength(1);
    expect(steps[0]?.code).toBe(`<script
  src="https://cdn.jsdelivr.net/npm/@fasterfixes/widget@1/dist/widget.iife.js"
  data-project-id="${PROJECT_ID}"
  defer
></script>`);
  });
});

describe("snippets for a self-hosted instance", () => {
  it("adds apiOrigin to the React provider", () => {
    expect(getSetupCode("react", { apiOrigin: API_ORIGIN })).toContain(
      `<FeedbackProvider projectId="${PROJECT_ID}" apiOrigin="${API_ORIGIN}">`,
    );
  });

  it.each(["vue", "angular", "svelte"] as const)(
    "adds apiOrigin to the %s options",
    (embed) => {
      expect(getSetupCode(embed, { apiOrigin: API_ORIGIN })).toContain(
        `apiOrigin: "${API_ORIGIN}"`,
      );
    },
  );

  it("indents the options of a nested call", () => {
    expect(getSetupCode("vue", { apiOrigin: API_ORIGIN })).toBe(`app.use(
  createFasterFixes({
    projectId: "${PROJECT_ID}",
    apiOrigin: "${API_ORIGIN}",
  }),
);`);
  });

  it("adds data-api-origin to the script tag", () => {
    expect(getSetupCode("script", { apiOrigin: API_ORIGIN })).toBe(`<script
  src="${SCRIPT_EMBED_URL}"
  data-project-id="${PROJECT_ID}"
  data-api-origin="${API_ORIGIN}"
  defer
></script>`);
  });

  it("renders the bare provider used by the API key migration notice", () => {
    expect(buildProviderSnippet(PROJECT_ID, API_ORIGIN)).toBe(
      `<FeedbackProvider projectId="${PROJECT_ID}" apiOrigin="${API_ORIGIN}">
  {children}
</FeedbackProvider>`,
    );
    expect(buildProviderSnippet(PROJECT_ID)).toBe(
      `<FeedbackProvider projectId="${PROJECT_ID}">
  {children}
</FeedbackProvider>`,
    );
  });
});
