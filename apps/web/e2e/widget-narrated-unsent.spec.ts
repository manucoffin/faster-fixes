import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { NARRATED_RECORDING_PATH } from "./recording-upload";
import { seedReviewerToken } from "./reviewer-token";
import { stubWidgetApi } from "./widget-api-stub";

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
