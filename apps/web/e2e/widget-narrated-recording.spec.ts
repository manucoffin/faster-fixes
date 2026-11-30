import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { seedReviewerToken } from "./reviewer-token";
import {
  stubWidgetApi,
  WIDGET_API_ORIGIN,
  WIDGET_PROJECT_ID,
} from "./widget-api-stub";

const SCRIPT_EMBED_PATH = "/e2e/script-embed";
const REACT_EMBED_PATH = "/login";

// Not localhost, so a page served from it is not a secure context.
const INSECURE_ORIGIN = "http://insecure.e2e.test";

const PHONE_USER_AGENT =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const IPAD_USER_AGENT =
  "Mozilla/5.0 (iPad; CPU OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1";

// Counts microphone requests, so a scenario can assert the browser never prompted.
function countMicrophoneRequests(page: Page) {
  return page.addInitScript(() => {
    const counted = window as unknown as { microphoneRequests: number };
    counted.microphoneRequests = 0;
    const devices = navigator.mediaDevices as MediaDevices | undefined;
    if (!devices) return;
    const original = devices.getUserMedia.bind(devices);
    devices.getUserMedia = (constraints) => {
      counted.microphoneRequests += 1;
      return original(constraints);
    };
  });
}

function microphoneRequests(page: Page) {
  return page.evaluate(
    () =>
      (window as unknown as { microphoneRequests: number }).microphoneRequests,
  );
}

async function expandToolbar(page: Page) {
  await page.getByRole("button", { name: "Start feedback" }).click();
  await expect(
    page.getByRole("button", { name: "Exit feedback mode" }),
  ).toBeVisible();
}

async function expectNoControl(page: Page) {
  await expandToolbar(page);
  await expect(
    page.getByRole("button", { name: "Record with your voice" }),
  ).toHaveCount(0);
}

for (const fixture of [
  { name: "script embed", path: SCRIPT_EMBED_PATH },
  { name: "React Embed", path: REACT_EMBED_PATH },
]) {
  test.describe(`narrated Recording control (${fixture.name})`, () => {
    test.beforeEach(async ({ page }) => {
      await stubWidgetApi(page);
      await seedReviewerToken(page);
      await countMicrophoneRequests(page);
      await page.goto(fixture.path);
    });

    test("is in the expanded toolbar, while the floating button still enters feedback mode", async ({
      page,
    }) => {
      await expandToolbar(page);

      await expect(
        page.getByRole("button", { name: "Record with your voice" }),
      ).toBeVisible();
      await expect(
        page.getByText("Click an element, or drag to select an area."),
      ).toBeAttached();
    });

    test("opens the card before the start, and Cancel closes it with no microphone prompt", async ({
      page,
    }) => {
      await expandToolbar(page);
      await page
        .getByRole("button", { name: "Record with your voice" })
        .click();

      const card = page.getByRole("dialog", { name: "Record with your voice" });
      await expect(card).toBeVisible();
      await expect(
        card.getByText(
          "The page as displayed and your voice are recorded and sent to the team. What you type in fields is never captured.",
        ),
      ).toBeVisible();
      await expect(
        card.getByText("Up to 5 minutes. You can discard it before sending."),
      ).toBeVisible();
      await expect(
        card.getByRole("button", { name: "Start recording" }),
      ).toBeFocused();
      // Feedback mode is left while the card is open: no annotation.
      await expect(
        page.getByRole("button", { name: "Exit feedback mode" }),
      ).toBeHidden();

      await card.getByRole("button", { name: "Cancel" }).click();

      await expect(card).toBeHidden();
      expect(await microphoneRequests(page)).toBe(0);
    });

    test("closes the card on Escape", async ({ page }) => {
      await expandToolbar(page);
      await page
        .getByRole("button", { name: "Record with your voice" })
        .click();
      const card = page.getByRole("dialog", { name: "Record with your voice" });
      await expect(card).toBeVisible();

      await page.keyboard.press("Escape");

      await expect(card).toBeHidden();
      expect(await microphoneRequests(page)).toBe(0);
    });

    // The headless shell opens no microphone, so the start fails here and
    // ends on the unavailable card. A refusal has its own card, covered with
    // a real microphone in the capture spec.
    test("shows the unavailable card when no microphone can be opened, whose Comment on an element enters feedback mode", async ({
      page,
    }) => {
      await expandToolbar(page);
      await page
        .getByRole("button", { name: "Record with your voice" })
        .click();
      await page.getByRole("button", { name: "Start recording" }).click();

      const card = page.getByRole("dialog", {
        name: "Recording is unavailable here",
      });
      await expect(card).toBeVisible();
      await card.getByRole("button", { name: "Comment on an element" }).click();

      await expect(card).toBeHidden();
      await expect(
        page.getByRole("button", { name: "Exit feedback mode" }),
      ).toBeVisible();
      await page.locator("h1").click();
      await expect(
        page.getByPlaceholder("Describe the issue..."),
      ).toBeVisible();
    });
  });
}

test.describe("narrated Recording control, absent", () => {
  test.beforeEach(async ({ page }) => {
    await seedReviewerToken(page);
  });

  test("with the narratedRecording option set to false", async ({ page }) => {
    await stubWidgetApi(page);
    await page.goto(`${SCRIPT_EMBED_PATH}?manual`);
    await page.evaluate(
      ([projectId, apiOrigin]) => {
        window.FasterFixes?.init({
          projectId,
          apiOrigin,
          narratedRecording: false,
        });
      },
      [WIDGET_PROJECT_ID, WIDGET_API_ORIGIN] as const,
    );

    await expectNoControl(page);
  });

  test('with data-narrated-recording="false"', async ({ page }) => {
    await stubWidgetApi(page);
    await page.goto(`${SCRIPT_EMBED_PATH}?narratedRecording=false`);

    await expectNoControl(page);
  });

  test("with a config from a server that predates the narrated Recording", async ({
    page,
  }) => {
    await stubWidgetApi(page, { config: { enabled: true, branding: false } });
    await page.goto(SCRIPT_EMBED_PATH);

    await expectNoControl(page);
  });

  test("with a config saying it is not offered", async ({ page }) => {
    await stubWidgetApi(page, {
      config: {
        enabled: true,
        branding: false,
        narratedRecordingOffered: false,
        narratedRecordingMaxDurationSeconds: 300,
      },
    });
    await page.goto(SCRIPT_EMBED_PATH);

    await expectNoControl(page);
  });

  test("in an insecure context", async ({ page, baseURL }) => {
    await stubWidgetApi(page);
    // The fixture page and its script, served from a plain http origin.
    await page.route(`${INSECURE_ORIGIN}/**`, async (route) => {
      const url = route
        .request()
        .url()
        .replace(INSECURE_ORIGIN, baseURL ?? "");
      await route.fulfill({ response: await route.fetch({ url }) });
    });
    await page.goto(`${INSECURE_ORIGIN}${SCRIPT_EMBED_PATH}`);
    expect(await page.evaluate(() => window.isSecureContext)).toBe(false);

    await expectNoControl(page);
  });

  for (const device of [
    { name: "on a phone", userAgent: PHONE_USER_AGENT },
    { name: "on an iPad", userAgent: IPAD_USER_AGENT },
  ]) {
    test.describe(device.name, () => {
      test.use({ userAgent: device.userAgent });

      test("with no message", async ({ page }) => {
        await stubWidgetApi(page);
        await page.goto(SCRIPT_EMBED_PATH);

        await expectNoControl(page);
      });
    });
  }
});
