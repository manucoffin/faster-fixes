import { describe, expect, it } from "vitest";

import {
  buildProviderSnippet,
  buildReactLayoutSnippet,
  buildScriptEmbedSnippet,
  SCRIPT_EMBED_URL,
} from "./install-snippets";

const PROJECT_ID = "proj_abc123";

describe("buildReactLayoutSnippet", () => {
  it("wraps the layout in a FeedbackProvider carrying the Project public ID", () => {
    const snippet = buildReactLayoutSnippet(PROJECT_ID);

    expect(snippet).toContain(
      'import { FeedbackProvider } from "@fasterfixes/react";',
    );
    expect(snippet).toContain(`<FeedbackProvider projectId="${PROJECT_ID}">`);
  });
});

describe("buildScriptEmbedSnippet", () => {
  it("renders one script tag on the @1 channel with the Project public ID", () => {
    expect(buildScriptEmbedSnippet(PROJECT_ID)).toBe(
      `<script src="https://cdn.jsdelivr.net/npm/@fasterfixes/widget@1/dist/widget.iife.js" data-project-id="${PROJECT_ID}" defer></script>`,
    );
  });

  it("fits on a single line", () => {
    expect(buildScriptEmbedSnippet(PROJECT_ID)).not.toContain("\n");
  });
});

describe("snippets for a self-hosted instance", () => {
  const API_ORIGIN = "https://feedback.example.com";

  it("adds apiOrigin to the React provider", () => {
    expect(buildReactLayoutSnippet(PROJECT_ID, API_ORIGIN)).toContain(
      `<FeedbackProvider projectId="${PROJECT_ID}" apiOrigin="${API_ORIGIN}">`,
    );
  });

  it("adds data-api-origin to the script tag", () => {
    expect(buildScriptEmbedSnippet(PROJECT_ID, API_ORIGIN)).toBe(
      `<script src="${SCRIPT_EMBED_URL}" data-project-id="${PROJECT_ID}" data-api-origin="${API_ORIGIN}" defer></script>`,
    );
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
