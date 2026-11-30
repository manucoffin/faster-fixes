import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { RECORDING_PATH, readUploadedRecording } from "./recording-upload";
import { seedReviewerToken } from "./reviewer-token";
import { stubWidgetApi } from "./widget-api-stub";

// The microphone is the browser's fake device, set up in the Playwright config.

const EMBEDS = [
  { name: "script embed", path: "/e2e/script-embed" },
  { name: "React Embed", path: "/login" },
];

// Keeps every stream the page opens, so a test can read its tracks' state.
function keepMicrophoneStreams(page: Page) {
  return page.addInitScript(() => {
    const kept = window as unknown as { microphoneStreams: MediaStream[] };
    kept.microphoneStreams = [];
    const devices = navigator.mediaDevices as MediaDevices | undefined;
    if (!devices) return;
    const original = devices.getUserMedia.bind(devices);
    devices.getUserMedia = async (constraints) => {
      const stream = await original(constraints);
      kept.microphoneStreams.push(stream);
      return stream;
    };
  });
}

function microphoneTrackStates(page: Page) {
  return page.evaluate(() =>
    (
      window as unknown as { microphoneStreams: MediaStream[] }
    ).microphoneStreams.flatMap((stream) =>
      stream.getAudioTracks().map((track) => track.readyState),
    ),
  );
}

async function startRecording(page: Page) {
  await page.getByRole("button", { name: "Start feedback" }).click();
  await page.getByRole("button", { name: "Record with your voice" }).click();
  await page.getByRole("button", { name: "Start recording" }).click();
  const pill = page.getByRole("group", {
    name: "Recording the page and your voice",
  });
  await expect(pill).toBeVisible();
  return pill;
}

for (const embed of EMBEDS) {
  test.describe(`narrated Recording capture (${embed.name})`, () => {
    test.beforeEach(async ({ page, context, browserName }) => {
      // Firefox grants the fake microphone through its preferences.
      if (browserName === "chromium") {
        await context.grantPermissions(["microphone"]);
      }
      // The app's auth client asks for a session on load.
      await page.route("**/api/auth/get-session", (route) =>
        route.fulfill({ contentType: "application/json", body: "null" }),
      );
      await seedReviewerToken(page);
      await keepMicrophoneStreams(page);
    });

    test("records from start to stop across views, then shows the duration with nothing sent", async ({
      page,
    }) => {
      const api = await stubWidgetApi(page);
      await page.goto(embed.path);

      const pill = await startRecording(page);
      // The pill stands in the toolbar's place, with no annotation.
      await expect(
        page.getByRole("button", { name: "Start feedback" }),
      ).toBeHidden();
      await expect(
        page.getByRole("button", { name: "Exit feedback mode" }),
      ).toBeHidden();
      await expect(pill.getByText("0:00")).toBeVisible();
      await expect(pill.getByText("0:02")).toBeVisible({ timeout: 5_000 });
      expect(await microphoneTrackStates(page)).toEqual(["live"]);

      // A view change of a single-page app keeps the same Recording.
      await page.evaluate(() => {
        history.pushState({}, "", "/e2e-another-view");
        document.body.insertAdjacentHTML(
          "beforeend",
          "<p>Another view of the app</p>",
        );
      });
      // Clicks act on the page while recording: no Selection.
      await page.getByText("Another view of the app").click();
      await expect(page.getByPlaceholder("Describe the issue...")).toHaveCount(
        0,
      );
      await expect(pill).toBeVisible();

      await pill.getByRole("button", { name: "Stop recording" }).click();

      const card = page.getByRole("dialog", { name: "Recording ready" });
      await expect(card).toBeVisible();
      await expect(card.getByText(/^\d+ s$/)).toBeVisible();
      const seconds = Number(
        (await card.getByText(/^\d+ s$/).textContent())?.replace(" s", ""),
      );
      expect(seconds).toBeGreaterThanOrEqual(2);
      await expect(pill).toBeHidden();
      expect(await microphoneTrackStates(page)).toEqual(["ended"]);
      // Nothing leaves the browser before "Send".
      expect(api.narratedRecordings()).toHaveLength(0);
    });

    test("still sends an automatic Recording with a later Selection, starting after the stop", async ({
      page,
    }) => {
      const api = await stubWidgetApi(page);
      await page.goto(embed.path);

      const pill = await startRecording(page);
      await pill.getByRole("button", { name: "Stop recording" }).click();
      const stoppedBy = await page.evaluate(() => Date.now());
      const card = page.getByRole("dialog", { name: "Recording ready" });
      await card.getByRole("button", { name: "Close" }).click();
      await expect(card).toBeHidden();

      await page.getByRole("button", { name: "Start feedback" }).click();
      await page.locator("h1").first().click();
      await page.getByPlaceholder("Describe the issue...").fill("After");
      await page.getByRole("button", { name: "Submit" }).click();

      await expect
        .poll(() => api.requestsTo("PUT", RECORDING_PATH))
        .toHaveLength(1);
      const [upload] = api.requestsTo("PUT", RECORDING_PATH);
      const recording = readUploadedRecording(
        upload ?? { headers: {}, body: null },
      );
      expect(recording.events.slice(0, 2).map(({ type }) => type)).toEqual([
        4, 2,
      ]);
      // The buffer started over at the stop: nothing narrated is in it.
      expect(recording.events[0]?.timestamp).toBeGreaterThanOrEqual(
        stoppedBy - 1_000,
      );
    });

    test("releases the microphone when the card after the stop closes on Escape", async ({
      page,
    }) => {
      await stubWidgetApi(page);
      await page.goto(embed.path);

      const pill = await startRecording(page);
      await expect(
        pill.getByRole("button", { name: "Stop recording" }),
      ).toBeFocused();
      await page.keyboard.press("Enter");
      const card = page.getByRole("dialog", { name: "Recording ready" });
      await expect(card).toBeVisible();
      await page.keyboard.press("Escape");

      await expect(card).toBeHidden();
      await expect(
        page.getByRole("button", { name: "Start feedback" }),
      ).toBeVisible();
      expect(await microphoneTrackStates(page)).toEqual(["ended"]);
    });
  });
}
