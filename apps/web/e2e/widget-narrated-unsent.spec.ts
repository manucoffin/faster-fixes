import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { NARRATED_RECORDING_PATH } from "./recording-upload";
import { seedReviewerToken } from "./reviewer-token";
import { stubWidgetApi } from "./widget-api-stub";
import type { WidgetApiStub } from "./widget-api-stub";

// A Recording stopped and left unsent is offered again at the next load. Each
// load is a real navigation between pages of one origin.

const SCREENSHOT_PATH = /^\/api\/v1\/feedback\/[^/]+\/screenshot$/;

// Whether the origin's store still holds a Recording. Never creates the
// database: a test that opened it first would leave the Widget's upgrade undone.
function holdsNarratedRecording(page: Page) {
  return page.evaluate(async () => {
    const name = "fasterfixes-narrated-recording";
    const databases = await indexedDB.databases();
    if (!databases.some((database) => database.name === name)) return false;
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const row = await new Promise<unknown>((resolve, reject) => {
      const request = database
        .transaction("recording", "readonly")
        .objectStore("recording")
        .get("current");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    database.close();
    return row !== undefined;
  });
}

// Stops a Recording of about two seconds and leaves its note on the card.
async function stopWithNote(page: Page, note: string) {
  await page.getByRole("button", { name: "Start feedback" }).click();
  await page.getByRole("button", { name: "Record with your voice" }).click();
  await page.getByRole("button", { name: "Start recording" }).click();
  const pill = page.getByRole("group", {
    name: "Recording the page and your voice",
  });
  await expect(pill.getByText("0:02")).toBeVisible({ timeout: 5_000 });
  await pill.getByRole("button", { name: "Stop recording" }).click();
  const card = page.getByRole("dialog", { name: "Recording ready" });
  await card.getByRole("textbox").fill(note);
  // Written as typed: wait until the store has it before the page goes away.
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const database = await new Promise<IDBDatabase>((resolve, reject) => {
          const request = indexedDB.open("fasterfixes-narrated-recording");
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
        const row = await new Promise<{ note?: string } | undefined>(
          (resolve, reject) => {
            const request = database
              .transaction("recording", "readonly")
              .objectStore("recording")
              .get("current");
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
          },
        );
        database.close();
        return row?.note ?? null;
      }),
    )
    .toBe(note);
}

test.describe("an unsent narrated Recording at the next load", () => {
  test.beforeEach(async ({ page, context, browserName }) => {
    // Firefox grants the fake microphone through its preferences.
    if (browserName === "chromium") {
      await context.grantPermissions(["microphone"]);
    }
    await seedReviewerToken(page);
  });

  test("is offered on another page with its duration and note, and sent with no Screenshot", async ({
    page,
  }) => {
    const api = await stubWidgetApi(page);
    await page.goto("/e2e/script-embed");
    const startedOn = page.url();
    await stopWithNote(page, "The total is wrong.");

    await page.goto("/e2e/script-embed/second");

    const card = page.getByRole("dialog", { name: "A recording was not sent" });
    await expect(card).toBeVisible();
    await expect(card.getByText(/^[23] s$/)).toBeVisible();
    await expect(card.getByRole("textbox")).toHaveValue("The total is wrong.");
    await expect(
      card.getByRole("button", { name: "Record again" }),
    ).toHaveCount(0);
    // Opened by itself: the page keeps the focus.
    expect(
      await page.evaluate(() => document.activeElement === document.body),
    ).toBe(true);
    expect(api.requestsTo("POST", NARRATED_RECORDING_PATH)).toHaveLength(0);

    await card.getByRole("button", { name: "Send" }).click();
    await expect(
      page.getByRole("dialog", { name: "Recording sent." }),
    ).toBeVisible();

    const uploads = api.narratedRecordings();
    expect(uploads).toHaveLength(1);
    const [upload] = uploads;
    if (!upload) throw new Error("No narrated Recording upload");
    expect(upload.data.pageUrl).toBe(startedOn);
    expect(upload.data.comment).toBe("The total is wrong.");
    expect(upload.data.durationMs).toBeGreaterThanOrEqual(2_000);
    expect(upload.audio).toHaveLength(1);
    expect(upload.audio[0]?.bytes.length).toBeGreaterThan(0);
    expect(
      api.requests.filter(({ path }) => SCREENSHOT_PATH.test(path)),
    ).toHaveLength(0);
    await expect.poll(() => holdsNarratedRecording(page)).toBe(false);

    // Settled: the next load offers nothing.
    await page.reload();
    await expect(
      page.getByRole("button", { name: "Start feedback" }),
    ).toBeVisible();
    await expect(
      page.getByRole("dialog", { name: "A recording was not sent" }),
    ).toHaveCount(0);
  });

  test("is erased by Discard asked twice, and not offered again", async ({
    page,
  }) => {
    const api = await stubWidgetApi(page);
    await page.goto("/e2e/script-embed");
    await stopWithNote(page, "Never mind.");

    await page.reload();
    const card = page.getByRole("dialog", { name: "A recording was not sent" });
    await card.getByRole("button", { name: "Discard" }).click();
    await card.getByRole("button", { name: "Discard?" }).click();
    await expect(card).toBeHidden();
    await expect.poll(() => holdsNarratedRecording(page)).toBe(false);

    await page.reload();
    await expect(
      page.getByRole("button", { name: "Start feedback" }),
    ).toBeVisible();
    await expect(
      page.getByRole("dialog", { name: "A recording was not sent" }),
    ).toHaveCount(0);
    expect(api.requestsTo("POST", NARRATED_RECORDING_PATH)).toHaveLength(0);
  });
});

const UNSENT_TITLE = "A recording was not sent";
const WAITING_MARKER = "fasterfixes-narrated-recording-waiting";

test.describe("an unsent narrated Recording, settled or kept", () => {
  test.beforeEach(async ({ page, context, browserName }) => {
    if (browserName === "chromium") {
      await context.grantPermissions(["microphone"]);
    }
    await seedReviewerToken(page);
  });

  test("is sent with the page's details and metadata, and the stored page, note and Trail", async ({
    page,
  }) => {
    const api = await stubWidgetApi(page);
    await page.goto("/e2e/script-embed");
    const startedOn = page.url();
    await expect(
      page.getByRole("button", { name: "Start feedback" }),
    ).toBeVisible();
    await page.evaluate(() => console.error("trail of the first page"));
    await stopWithNote(page, "Kept for later.");

    // Another viewport and a page that sets Custom metadata, at the send.
    await page.setViewportSize({ width: 1111, height: 777 });
    await page.goto("/e2e/script-embed/inline-init/second");
    const card = page.getByRole("dialog", { name: UNSENT_TITLE });
    await expect(card).toBeVisible();
    await page.evaluate(() => console.error("trail of the offering page"));
    await card.getByRole("button", { name: "Send" }).click();
    await expect(
      page.getByRole("dialog", { name: "Recording sent." }),
    ).toBeVisible();

    const [upload] = api.narratedRecordings();
    if (!upload) throw new Error("No narrated Recording upload");
    expect(upload.data.pageUrl).toBe(startedOn);
    expect(upload.data.comment).toBe("Kept for later.");
    expect(upload.data.viewportWidth).toBe(1111);
    expect(upload.data.viewportHeight).toBe(777);
    expect(upload.data.browserName).toBeTruthy();
    expect(upload.data.customMetadata).toMatchObject({ app: "script" });
    const messages =
      upload.data.diagnosticTrail?.console.map(({ message }) => message) ?? [];
    expect(messages).toContain("trail of the first page");
    expect(messages).not.toContain("trail of the offering page");
    const [request] = api.requestsTo("POST", NARRATED_RECORDING_PATH);
    expect(request?.headers["x-reviewer-token"]).toBeTruthy();
  });

  test("shows the failed card with Retry and Discard, and keeps the Recording", async ({
    page,
  }) => {
    const api = await stubWidgetApi(page);
    await page.goto("/e2e/script-embed");
    await stopWithNote(page, "Failing.");

    api.answerNarratedRecording("failed");
    await page.reload();
    await page
      .getByRole("dialog", { name: UNSENT_TITLE })
      .getByRole("button", { name: "Send" })
      .click();
    const failed = page.getByRole("dialog", {
      name: "The recording could not be sent",
    });
    await expect(failed.getByRole("button", { name: "Retry" })).toBeVisible();
    await expect(failed.getByRole("button", { name: "Discard" })).toBeVisible();
    expect(await holdsNarratedRecording(page)).toBe(true);
  });

  test("shows Discard only on a Plan refusal, and erases the store", async ({
    page,
  }) => {
    const api = await stubWidgetApi(page);
    await page.goto("/e2e/script-embed");
    await stopWithNote(page, "Refused.");

    api.answerNarratedRecording("plan-refused");
    await page.reload();
    await page
      .getByRole("dialog", { name: UNSENT_TITLE })
      .getByRole("button", { name: "Send" })
      .click();
    const refused = page.getByRole("dialog", {
      name: "The recording could not be sent",
    });
    await expect(
      refused.getByText("This site can no longer receive recordings."),
    ).toBeVisible();
    await expect(refused.getByRole("button")).toHaveCount(1);
    await expect(
      refused.getByRole("button", { name: "Discard" }),
    ).toBeVisible();
    await expect.poll(() => holdsNarratedRecording(page)).toBe(false);
  });

  test("closed with Close or Escape, is kept and offered again at the next load", async ({
    page,
  }) => {
    const api = await stubWidgetApi(page);
    await page.goto("/e2e/script-embed");
    await stopWithNote(page, "Later.");

    await page.reload();
    const card = page.getByRole("dialog", { name: UNSENT_TITLE });
    await card.getByRole("button", { name: "Close" }).click();
    await expect(card).toBeHidden();
    expect(await holdsNarratedRecording(page)).toBe(true);

    await page.reload();
    await expect(card).toBeVisible();
    await expect(card.getByRole("textbox")).toHaveValue("Later.");
    await card.getByRole("textbox").focus();
    await page.keyboard.press("Escape");
    await expect(card).toBeHidden();
    expect(await holdsNarratedRecording(page)).toBe(true);

    await page.reload();
    await expect(card).toBeVisible();
    expect(api.requestsTo("POST", NARRATED_RECORDING_PATH)).toHaveLength(0);
  });

  test("is replaced by a new Recording only at Start recording", async ({
    page,
  }) => {
    const api = await stubWidgetApi(page);
    await page.goto("/e2e/script-embed");
    await stopWithNote(page, "The first one.");

    await page.reload();
    const card = page.getByRole("dialog", { name: UNSENT_TITLE });
    await expect(card).toBeVisible();
    // The microphone control opens the card before the start; Cancel keeps
    // the held Recording.
    await page.getByRole("button", { name: "Start feedback" }).click();
    await page.getByRole("button", { name: "Record with your voice" }).click();
    await page
      .getByRole("dialog", { name: "Record with your voice" })
      .getByRole("button", { name: "Cancel" })
      .click();
    expect(await holdsNarratedRecording(page)).toBe(true);
    await page.reload();
    await expect(card).toBeVisible();

    await card.getByRole("button", { name: "Close" }).click();
    await stopWithNote(page, "The second one.");
    await page
      .getByRole("dialog", { name: "Recording ready" })
      .getByRole("button", { name: "Send" })
      .click();
    await expect(
      page.getByRole("dialog", { name: "Recording sent." }),
    ).toBeVisible();
    const uploads = api.narratedRecordings();
    expect(uploads).toHaveLength(1);
    expect(uploads[0]?.data.comment).toBe("The second one.");

    await page.reload();
    await expect(
      page.getByRole("button", { name: "Start feedback" }),
    ).toBeVisible();
    await expect(page.getByRole("dialog", { name: UNSENT_TITLE })).toHaveCount(
      0,
    );
  });

  test("is offered where the config no longer offers a new Recording", async ({
    page,
  }) => {
    const api = await stubWidgetApi(page);
    await page.goto("/e2e/script-embed");
    await stopWithNote(page, "Still mine.");

    api.answerConfig({
      enabled: true,
      branding: false,
      narratedRecordingOffered: false,
      narratedRecordingMaxDurationSeconds: 300,
    });
    await page.reload();
    await expect(
      page.getByRole("dialog", { name: UNSENT_TITLE }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Record with your voice" }),
    ).toHaveCount(0);
  });

  test("shows nothing and erases nothing where narratedRecording is false", async ({
    page,
  }) => {
    await stubWidgetApi(page);
    await page.goto("/e2e/script-embed");
    await stopWithNote(page, "Skip this page.");

    await page.goto("/e2e/script-embed/second?narratedRecording=false");
    await expect(
      page.getByRole("button", { name: "Start feedback" }),
    ).toBeVisible();
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("dialog", { name: UNSENT_TITLE })).toHaveCount(
      0,
    );
    expect(await holdsNarratedRecording(page)).toBe(true);

    await page.goto("/e2e/script-embed");
    await expect(
      page.getByRole("dialog", { name: UNSENT_TITLE }),
    ).toBeVisible();
  });

  test("is gone 24 hours after its start, store and marker included", async ({
    page,
  }) => {
    await stubWidgetApi(page);
    await page.goto("/e2e/script-embed");
    await stopWithNote(page, "Too old.");

    await page.clock.setFixedTime(Date.now() + 24 * 60 * 60 * 1000 + 60_000);
    await page.reload();
    await expect(
      page.getByRole("button", { name: "Start feedback" }),
    ).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(
          (key) => window.localStorage.getItem(key),
          WAITING_MARKER,
        ),
      )
      .toBeNull();
    await expect(page.getByRole("dialog", { name: UNSENT_TITLE })).toHaveCount(
      0,
    );
    expect(await holdsNarratedRecording(page)).toBe(false);
  });
});

test.describe("the recorder file at mount with captureRecording off", () => {
  test.beforeEach(async ({ page, context, browserName }) => {
    if (browserName === "chromium") {
      await context.grantPermissions(["microphone"]);
    }
    await seedReviewerToken(page);
  });

  test("is not fetched on a clean origin, and fetched when a Recording waits", async ({
    page,
  }) => {
    const api = await stubWidgetApi(page);
    await page.goto("/e2e/script-embed?captureRecording=false");
    await expect(
      page.getByRole("button", { name: "Start feedback" }),
    ).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(api.recorderRequests).toEqual([]);

    await stopWithNote(page, "Left for later.");
    await page.reload();

    await expect(
      page.getByRole("dialog", { name: "A recording was not sent" }),
    ).toBeVisible();
    expect(api.recorderRequests.length).toBeGreaterThanOrEqual(2);
  });
});

const SEND_RESUMED_TITLE = "Recording ready";
const SENT_TITLE = "Recording sent.";
const FAILED_TITLE = "The recording could not be sent";

test.describe("a narrated Recording whose upload was cut by a page load", () => {
  test.beforeEach(async ({ page, context, browserName }) => {
    if (browserName === "chromium") {
      await context.grantPermissions(["microphone"]);
    }
    await seedReviewerToken(page);
  });

  // Presses "Send" with the upload held, and waits until it has left.
  async function sendHeld(page: Page, api: WidgetApiStub, note: string) {
    await stopWithNote(page, note);
    api.answerNarratedRecording("hang");
    await page
      .getByRole("dialog", { name: "Recording ready" })
      .getByRole("button", { name: "Send" })
      .click();
    await expect
      .poll(() => api.requestsTo("POST", NARRATED_RECORDING_PATH).length)
      .toBe(1);
  }

  function recordingIds(api: WidgetApiStub) {
    return api.narratedRecordings().map(({ recordingId }) => recordingId);
  }

  test("starts again by itself at the next load, with its progress, leaving the focus on the page", async ({
    page,
  }) => {
    const api = await stubWidgetApi(page);
    await page.goto("/e2e/script-embed");
    await sendHeld(page, api, "Cut by the reload.");

    await page.reload();

    const card = page.getByRole("dialog", { name: SEND_RESUMED_TITLE });
    await expect(card).toBeVisible();
    await expect(card.getByRole("progressbar")).toBeVisible();
    await expect(
      card.getByText("Keep this page open until it is sent."),
    ).toBeVisible();
    await expect(card.getByRole("textbox")).toHaveValue("Cut by the reload.");
    await expect
      .poll(() => api.requestsTo("POST", NARRATED_RECORDING_PATH).length)
      .toBe(2);
    const [first, second] = recordingIds(api);
    expect(second).toBe(first);
    expect(api.narratedRecordings()[1]?.data.comment).toBe(
      "Cut by the reload.",
    );
    expect(
      await page.evaluate(() => document.activeElement === document.body),
    ).toBe(true);
    // Announced as a status, since the focus stays on the page.
    await expect(
      page.getByRole("status").filter({ hasText: SEND_RESUMED_TITLE }),
    ).toHaveCount(1);
  });

  test("ends in Recording sent. with no second Feedback when the first upload had arrived", async ({
    page,
  }) => {
    const api = await stubWidgetApi(page);
    await page.goto("/e2e/script-embed");
    await stopWithNote(page, "Arrived already.");
    api.answerNarratedRecording("answer-lost");
    await page
      .getByRole("dialog", { name: "Recording ready" })
      .getByRole("button", { name: "Send" })
      .click();
    await expect
      .poll(() => api.requestsTo("POST", NARRATED_RECORDING_PATH).length)
      .toBe(1);

    api.answerNarratedRecording("stored");
    await page.reload();

    await expect(page.getByRole("dialog", { name: SENT_TITLE })).toBeVisible();
    const [first, second] = recordingIds(api);
    expect(second).toBe(first);
    expect(api.createdIds()).toHaveLength(1);
    await expect.poll(() => holdsNarratedRecording(page)).toBe(false);

    await page.reload();
    await expect(
      page.getByRole("button", { name: "Start feedback" }),
    ).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(api.requestsTo("POST", NARRATED_RECORDING_PATH)).toHaveLength(2);
  });

  test("falls back to Retry and Discard on a failure, tries once per load, and keeps the Recording", async ({
    page,
  }) => {
    const api = await stubWidgetApi(page);
    await page.goto("/e2e/script-embed");
    await sendHeld(page, api, "Failing again.");

    api.answerNarratedRecording("failed");
    await page.reload();
    const failed = page.getByRole("dialog", { name: FAILED_TITLE });
    await expect(failed.getByRole("button", { name: "Retry" })).toBeVisible();
    await expect(failed.getByRole("button", { name: "Discard" })).toBeVisible();
    expect(
      await page.evaluate(() => document.activeElement === document.body),
    ).toBe(true);
    await page.waitForLoadState("networkidle");
    expect(api.requestsTo("POST", NARRATED_RECORDING_PATH)).toHaveLength(2);
    expect(await holdsNarratedRecording(page)).toBe(true);

    // The next load tries once more.
    api.answerNarratedRecording("stored");
    await page.reload();
    await expect(page.getByRole("dialog", { name: SENT_TITLE })).toBeVisible();
    expect(new Set(recordingIds(api)).size).toBe(1);
    expect(api.narratedRecordings().at(-1)?.data.comment).toBe(
      "Failing again.",
    );
    await expect.poll(() => holdsNarratedRecording(page)).toBe(false);
  });

  test("shows Discard only on a Plan refusal, and erases the store", async ({
    page,
  }) => {
    const api = await stubWidgetApi(page);
    await page.goto("/e2e/script-embed");
    await sendHeld(page, api, "Refused later.");

    api.answerNarratedRecording("plan-refused");
    await page.reload();
    const refused = page.getByRole("dialog", { name: FAILED_TITLE });
    await expect(
      refused.getByText("This site can no longer receive recordings."),
    ).toBeVisible();
    await expect(refused.getByRole("button")).toHaveCount(1);
    await expect(
      refused.getByRole("button", { name: "Discard" }),
    ).toBeVisible();
    await expect.poll(() => holdsNarratedRecording(page)).toBe(false);
  });
});
