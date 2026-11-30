import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import {
  NARRATED_RECORDING_PATH,
  RECORDING_PATH,
  readUploadedRecording,
} from "./recording-upload";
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

    test("sends the Recording in one request on Send, with no note, then returns to idle", async ({
      page,
    }) => {
      const api = await stubWidgetApi(page);
      await page.goto(embed.path);
      const startedOn = page.url();

      const pill = await startRecording(page);
      await expect(pill.getByText("0:02")).toBeVisible({ timeout: 5_000 });
      // The Feedback belongs to the page where the Recording started.
      await page.evaluate(() => history.pushState({}, "", "/e2e-another-view"));
      await pill.getByRole("button", { name: "Stop recording" }).click();

      const card = page.getByRole("dialog", { name: "Recording ready" });
      await expect(card).toBeVisible();
      expect(api.requestsTo("POST", NARRATED_RECORDING_PATH)).toHaveLength(0);
      await card.getByRole("button", { name: "Send" }).click();

      const sent = page.getByRole("dialog", { name: "Recording sent." });
      await expect(sent).toBeVisible();
      await expect(sent).toBeHidden({ timeout: 5_000 });
      await expect(
        page.getByRole("button", { name: "Start feedback" }),
      ).toBeVisible();

      const uploads = api.narratedRecordings();
      expect(uploads).toHaveLength(1);
      const [upload] = uploads;
      if (!upload) throw new Error("No narrated Recording upload");
      expect(upload.recordingId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
      expect(upload.data.pageUrl).toBe(startedOn);
      expect(upload.data.comment).toBe("");
      expect(upload.data.formatVersion).toBe(2);
      expect(upload.data.durationMs).toBeGreaterThanOrEqual(2_000);
      expect(upload.data.viewportWidth).toBeGreaterThan(0);
      expect(upload.data.browserName).toBeTruthy();
      expect(upload.data.languageHint?.languages.length).toBeGreaterThan(0);
      // The Meta event, then the full snapshot that opens the Recording.
      expect(upload.events.slice(0, 2).map(({ type }) => type)).toEqual([4, 2]);
      expect(upload.audio).toHaveLength(1);
      expect(upload.audio[0]?.contentType).toMatch(/^audio\/(webm|ogg|mp4)\b/);
      expect(upload.audio[0]?.bytes.length).toBeGreaterThan(0);
      expect(upload.data.audioSegments).toEqual([
        {
          contentType: upload.audio[0]?.contentType,
          startedAt: expect.any(Number),
          durationMs: upload.data.durationMs,
        },
      ]);
      // On the events' clock: the segment starts with the Recording.
      expect(upload.data.audioSegments[0]?.startedAt).toBeLessThanOrEqual(
        upload.events[0]?.timestamp ?? 0,
      );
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
      await card.getByRole("button", { name: "Discard" }).click();
      await card.getByRole("button", { name: "Discard?" }).click();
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

    test("keeps the take on Escape after the stop, and discards it from the keyboard when asked twice", async ({
      page,
    }) => {
      const api = await stubWidgetApi(page);
      await page.goto(embed.path);

      const pill = await startRecording(page);
      await expect(
        pill.getByRole("button", { name: "Stop recording" }),
      ).toBeFocused();
      await page.keyboard.press("Enter");
      const card = page.getByRole("dialog", { name: "Recording ready" });
      await expect(card).toBeVisible();
      expect(await microphoneTrackStates(page)).toEqual(["ended"]);
      // A stray key never erases a Recording.
      await page.keyboard.press("Escape");
      await expect(card).toBeVisible();

      const discard = card.getByRole("button", { name: "Discard" });
      await discard.focus();
      await page.keyboard.press("Enter");
      const confirm = card.getByRole("button", { name: "Discard?" });
      await expect(confirm).toBeFocused();
      await page.keyboard.press("Enter");

      await expect(card).toBeHidden();
      await expect(
        page.getByRole("button", { name: "Start feedback" }),
      ).toBeVisible();
      expect(api.requestsTo("POST", NARRATED_RECORDING_PATH)).toHaveLength(0);
    });

    test("discards from the pill when asked twice, releasing the microphone and sending nothing", async ({
      page,
    }) => {
      const api = await stubWidgetApi(page);
      await page.goto(embed.path);

      const pill = await startRecording(page);
      await pill.getByRole("button", { name: "Discard recording" }).click();
      const confirm = pill.getByRole("button", { name: "Discard?" });
      await expect(confirm).toBeVisible();
      // Still recording while it asks.
      expect(await microphoneTrackStates(page)).toEqual(["live"]);
      const discardedBy = await page.evaluate(() => Date.now());
      await confirm.click();

      await expect(pill).toBeHidden();
      // Abandoned without the send step.
      await expect(
        page.getByRole("dialog", { name: "Recording ready" }),
      ).toHaveCount(0);
      await expect(
        page.getByRole("button", { name: "Start feedback" }),
      ).toBeVisible();
      expect(await microphoneTrackStates(page)).toEqual(["ended"]);
      expect(api.requestsTo("POST", NARRATED_RECORDING_PATH)).toHaveLength(0);

      // The automatic buffer started over with a fresh snapshot.
      await page.getByRole("button", { name: "Start feedback" }).click();
      await page.locator("h1").first().click();
      await page.getByPlaceholder("Describe the issue...").fill("After");
      await page.getByRole("button", { name: "Submit" }).click();
      await expect
        .poll(() => api.requestsTo("PUT", RECORDING_PATH))
        .toHaveLength(1);
      const [recordingUpload] = api.requestsTo("PUT", RECORDING_PATH);
      const recording = readUploadedRecording(
        recordingUpload ?? { headers: {}, body: null },
      );
      expect(recording.events.slice(0, 2).map(({ type }) => type)).toEqual([
        4, 2,
      ]);
      expect(recording.events[0]?.timestamp).toBeGreaterThanOrEqual(
        discardedBy - 1_000,
      );
      expect(api.requestsTo("POST", NARRATED_RECORDING_PATH)).toHaveLength(0);
    });

    test("falls back from the pill's question by itself, still recording", async ({
      page,
    }) => {
      await stubWidgetApi(page);
      await page.goto(embed.path);

      const pill = await startRecording(page);
      await pill.getByRole("button", { name: "Discard recording" }).click();
      await expect(
        pill.getByRole("button", { name: "Discard?" }),
      ).toBeVisible();
      await expect(
        pill.getByRole("button", { name: "Discard recording" }),
      ).toBeVisible({ timeout: 5_000 });
      await expect(pill).toBeVisible();
      expect(await microphoneTrackStates(page)).toEqual(["live"]);
    });

    test("records again from the card before the start, sending only the new take", async ({
      page,
    }) => {
      const api = await stubWidgetApi(page);
      await page.goto(embed.path);

      const firstPill = await startRecording(page);
      await firstPill.getByRole("button", { name: "Stop recording" }).click();
      const card = page.getByRole("dialog", { name: "Recording ready" });
      await card.getByRole("button", { name: "Record again" }).click();

      // Back to the card before the start, with nothing sent.
      await expect(
        page.getByRole("button", { name: "Start recording" }),
      ).toBeVisible();
      expect(api.requestsTo("POST", NARRATED_RECORDING_PATH)).toHaveLength(0);
      expect(await microphoneTrackStates(page)).toEqual(["ended"]);

      const restartedBy = await page.evaluate(() => Date.now());
      await page.getByRole("button", { name: "Start recording" }).click();
      const pill = page.getByRole("group", {
        name: "Recording the page and your voice",
      });
      await pill.getByRole("button", { name: "Stop recording" }).click();
      await card.getByRole("button", { name: "Send" }).click();

      await expect.poll(() => api.narratedRecordings()).toHaveLength(1);
      const [upload] = api.narratedRecordings();
      // The new take only: it opens with a fresh snapshot after the restart.
      expect(upload?.events[0]?.timestamp).toBeGreaterThanOrEqual(
        restartedBy - 1_000,
      );
    });
  });
}
