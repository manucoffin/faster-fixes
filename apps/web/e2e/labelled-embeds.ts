import type { Page } from "@playwright/test";

import { WIDGET_API_ORIGIN, WIDGET_PROJECT_ID } from "./widget-api-stub";
import {
  ANGULAR_EXAMPLE_ORIGIN,
  SVELTE_EXAMPLE_ORIGIN,
  VUE_EXAMPLE_ORIGIN,
} from "./widget-fixtures";

/**
 * Serves `url` with each `from` replaced by `to`, so a page free of test hooks
 * merges `window.__ffE2eOptions` into its Embed's options.
 */
function patchSource(page: Page, url: string, from: string, to: string) {
  return page.route(url, async (route) => {
    const response = await route.fetch();
    const source = await response.text();
    await route.fulfill({ response, body: source.replaceAll(from, to) });
  });
}

export type LabelledEmbed = {
  name: string;
  /**
   * Opens the Embed's page with `window.__ffE2eOptions` merged into its
   * options. `seedLabelOverrides` sets them first.
   */
  open: (page: Page) => Promise<void>;
  /** Reloads the page `open` opened: a full page load, the Embed's options kept. */
  reload: (page: Page) => Promise<void>;
};

async function reloadPage(page: Page) {
  await page.reload();
}

// The page waits for a manual `init`, so the options are passed at each load.
function initScriptEmbed(page: Page) {
  return page.evaluate(
    ([projectId, apiOrigin]) => {
      const { __ffE2eOptions } = window as unknown as {
        __ffE2eOptions: object;
      };
      window.FasterFixes?.init({ projectId, apiOrigin, ...__ffE2eOptions });
    },
    [WIDGET_PROJECT_ID, WIDGET_API_ORIGIN] as const,
  );
}

export const SCRIPT_EMBED: LabelledEmbed = {
  name: "script embed",
  async open(page) {
    await page.goto("/e2e/script-embed?manual");
    await initScriptEmbed(page);
  },
  async reload(page) {
    await page.reload();
    await initScriptEmbed(page);
  },
};

export const REACT_EMBED: LabelledEmbed = {
  name: "React Embed",
  async open(page) {
    // The app's auth client asks for a session on load.
    await page.route("**/api/auth/get-session", (route) =>
      route.fulfill({ contentType: "application/json", body: "null" }),
    );
    // The root layout's provider, as the dev server bundles it into a chunk.
    await page.route("**/_next/static/chunks/**/*.js", async (route) => {
      const response = await route.fetch();
      const source = await response.text();
      await route.fulfill({
        response,
        body: source.replace(
          /customMetadata: readCustomMetadata/g,
          "customMetadata: readCustomMetadata, ...window.__ffE2eOptions",
        ),
      });
    });
    await page.goto("/login");
  },
  reload: reloadPage,
};

export const VUE_EMBED: LabelledEmbed = {
  name: "Vue Embed",
  async open(page) {
    // Vite serves the Vue entry as its own module.
    await patchSource(
      page,
      `${VUE_EXAMPLE_ORIGIN}/src/main.ts*`,
      "createFasterFixes({",
      "createFasterFixes({ ...window.__ffE2eOptions,",
    );
    await page.goto(`${VUE_EXAMPLE_ORIGIN}/`);
  },
  reload: reloadPage,
};

export const ANGULAR_EMBED: LabelledEmbed = {
  name: "Angular Embed",
  async open(page) {
    // The Angular dev server bundles the app into `main.js`. Every match is
    // replaced: without the dev server's cache (as in CI) the Embed is inlined
    // into `main.js`, and its `injectFeedback` error message comes before the
    // app's call.
    await patchSource(
      page,
      `${ANGULAR_EXAMPLE_ORIGIN}/main.js*`,
      "provideFasterFixes({",
      "provideFasterFixes({ ...window.__ffE2eOptions,",
    );
    await page.goto(`${ANGULAR_EXAMPLE_ORIGIN}/`);
  },
  reload: reloadPage,
};

export const SVELTE_EMBED: LabelledEmbed = {
  name: "Svelte Embed",
  async open(page) {
    // Vite serves each `.svelte` file as its own compiled module; the server
    // render keeps the unpatched call, which never reaches the Widget there.
    await patchSource(
      page,
      `${SVELTE_EXAMPLE_ORIGIN}/src/routes/+layout.svelte*`,
      "initFasterFixes({",
      "initFasterFixes({ ...window.__ffE2eOptions,",
    );
    await page.goto(`${SVELTE_EXAMPLE_ORIGIN}/`);
  },
  reload: reloadPage,
};
