import { defineConfig, devices } from "@playwright/test";

import { WIDGET_API_ORIGIN, WIDGET_PROJECT_ID } from "./e2e/widget-api-stub";
import {
  ANGULAR_EXAMPLE_ORIGIN,
  SVELTE_EXAMPLE_ORIGIN,
  VUE_EXAMPLE_ORIGIN,
} from "./e2e/widget-fixtures";

const PORT = 3100;

// The specs that open a microphone.
const NARRATED_CAPTURE_SPECS = [
  "widget-narrated-capture.spec.ts",
  "widget-narrated-labels.spec.ts",
  "widget-narrated-unsent.spec.ts",
  "widget-narrated-resume.spec.ts",
];

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.spec.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      testIgnore: NARRATED_CAPTURE_SPECS,
      use: { ...devices["Desktop Chrome"] },
    },
    // The narrated Recording needs a microphone, which the headless shell
    // Playwright runs by default cannot open: full Chromium in its new
    // headless mode, with a fake device. The permission is granted per test,
    // so a context without it is a refusal.
    {
      name: "chromium-microphone",
      testMatch: NARRATED_CAPTURE_SPECS,
      use: {
        ...devices["Desktop Chrome"],
        channel: "chromium",
        launchOptions: { args: ["--use-fake-device-for-media-stream"] },
      },
    },
    // Guards Firefox-only regressions such as screenshot capture and the player
    // document's isolation. The framework embed specs check parity between
    // Embeds, which Chromium alone covers.
    {
      name: "firefox",
      testMatch: [
        "widget.spec.ts",
        "widget-screenshot.spec.ts",
        "recording-player*.spec.ts",
        "widget-narrated-capture.spec.ts",
        "widget-narrated-unsent.spec.ts",
        "widget-narrated-resume.spec.ts",
      ],
      use: {
        ...devices["Desktop Firefox"],
        // A fake microphone, granted with no prompt: Firefox takes no
        // microphone permission from Playwright.
        launchOptions: {
          firefoxUserPrefs: {
            "media.navigator.streams.fake": true,
            "media.navigator.permission.disabled": true,
          },
        },
      },
    },
  ],
  webServer: [
    {
      // The player document loads its bundle from `public/`, which is not tracked.
      command: `pnpm build:recording-player && next dev --turbopack --port ${PORT}`,
      url: `http://localhost:${PORT}/login`,
      // A developer's own dev server carries their env, not the stubbed API origin below.
      reuseExistingServer: false,
      timeout: 180_000,
      env: {
        NEXT_PUBLIC_FF_API_KEY: WIDGET_PROJECT_ID,
        // Unresolvable on purpose: every widget request is answered by the route stub,
        // and one the stub misses fails instead of reaching a real backend.
        NEXT_PUBLIC_FF_API_ORIGIN: WIDGET_API_ORIGIN,
        // The homepage demo is a cloud-only route; self-hosted redirects it to /login.
        NEXT_PUBLIC_IS_CLOUD: "true",
        // Placeholders for the modules the auth pages evaluate at import. No database
        // is reached: the specs answer the session request in the browser.
        RESEND_API_KEY: "re_e2e",
        BETTER_AUTH_SECRET: "e2e-only-secret-not-used-outside-the-suite",
        BETTER_AUTH_URL: `http://localhost:${PORT}`,
      },
    },
    {
      // Resolves `@fasterfixes/vue` from its build, like the web app resolves the
      // other Embeds, so `pnpm build:packages` runs before the suite.
      command: "pnpm --filter @workspace/example-vue exec vite",
      url: VUE_EXAMPLE_ORIGIN,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        NEXT_PUBLIC_FF_API_KEY: WIDGET_PROJECT_ID,
        NEXT_PUBLIC_FF_API_ORIGIN: WIDGET_API_ORIGIN,
      },
    },
    {
      // `serve.mjs` passes the env below to `ng serve` as `define` values. It is
      // run without the example's `.env.local`, so only the stubbed values apply.
      command: "pnpm --filter @workspace/example-angular exec node serve.mjs",
      url: ANGULAR_EXAMPLE_ORIGIN,
      reuseExistingServer: false,
      // The first `ng serve` builds the app and prebundles Angular.
      timeout: 120_000,
      env: {
        NEXT_PUBLIC_FF_API_KEY: WIDGET_PROJECT_ID,
        NEXT_PUBLIC_FF_API_ORIGIN: WIDGET_API_ORIGIN,
      },
    },
    {
      // Server rendering stays on, so the suite covers the Embed's server path.
      // `$env/dynamic/public` reads the process env, which wins over any
      // `.env.local` in the example.
      command: "pnpm --filter @workspace/example-svelte exec vite dev",
      url: SVELTE_EXAMPLE_ORIGIN,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        NEXT_PUBLIC_FF_API_KEY: WIDGET_PROJECT_ID,
        NEXT_PUBLIC_FF_API_ORIGIN: WIDGET_API_ORIGIN,
      },
    },
  ],
});
