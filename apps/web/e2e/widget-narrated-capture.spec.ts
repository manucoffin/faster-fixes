import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { RECORDER_FILE_PATTERN } from "./recorder-file";
import {
  NARRATED_RECORDING_PATH,
  RECORDING_PATH,
  readUploadedRecording,
} from "./recording-upload";
import { seedReviewerToken } from "./reviewer-token";
import { WIDGET_API_ORIGIN, stubWidgetApi } from "./widget-api-stub";
import type { WidgetApiStub } from "./widget-api-stub";

// The microphone is the browser's fake device, set up in the Playwright config.

const SCREENSHOT_PATH = /^\/api\/v1\/feedback\/[^/]+\/screenshot$/;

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

type StoredRecording = {
  state: string;
  recordingId: string;
  pageUrl: string;
  maxDurationSeconds: number;
  events: number;
  audioBytes: number;
} | null;

// What the origin's local store holds. Never creates the database: a test
// that opened it first would leave the Widget's upgrade undone.
function readNarratedStore(page: Page) {
  return page.evaluate(async (): Promise<StoredRecording> => {
    const name = "fasterfixes-narrated-recording";
    const databases = await indexedDB.databases();
    if (!databases.some((database) => database.name === name)) return null;
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const transaction = database.transaction(
      ["recording", "events", "audio"],
      "readonly",
    );
    const read = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const [row, eventRows, audioRows] = await Promise.all([
      read(transaction.objectStore("recording").get("current")),
      read(transaction.objectStore("events").getAll()),
      read(transaction.objectStore("audio").getAll()),
    ]);
    database.close();
    if (!row) return null;
    return {
      state: row.state,
      recordingId: row.recordingId,
      pageUrl: row.pageUrl,
      maxDurationSeconds: row.maxDurationSeconds,
      events: eventRows.reduce(
        (sum: number, eventRow: { events: unknown[] }) =>
          sum + eventRow.events.length,
        0,
      ),
      audioBytes: audioRows.reduce(
        (sum: number, audioRow: { bytes: ArrayBuffer }) =>
          sum + audioRow.bytes.byteLength,
        0,
      ),
    };
  });
}

// Keeps the upload's request, so a test can report its progress: Chromium
// reports none for a request the test intercepts until it is answered.
function keepNarratedUploadRequests(page: Page) {
  return page.addInitScript((path) => {
    const kept = window as unknown as { narratedUploads: XMLHttpRequest[] };
    kept.narratedUploads = [];
    const open = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (
      this: XMLHttpRequest,
      ...args: Parameters<XMLHttpRequest["open"]>
    ) {
      if (String(args[1]).includes(path)) kept.narratedUploads.push(this);
      return open.apply(this, args);
    } as XMLHttpRequest["open"];
  }, NARRATED_RECORDING_PATH);
}

function reportUploadProgress(page: Page, fraction: number) {
  return page.evaluate((loaded) => {
    const { narratedUploads } = window as unknown as {
      narratedUploads: XMLHttpRequest[];
    };
    narratedUploads.at(-1)?.upload.dispatchEvent(
      new ProgressEvent("progress", {
        lengthComputable: true,
        loaded,
        total: 100,
      }),
    );
  }, fraction * 100);
}

// The note the origin's store holds with the take.
function readNarratedStoreNote(page: Page) {
  return page.evaluate(async () => {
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
  });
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

    test("holds no typed value, no masked or blocked content, no canvas, video or third-party frame, and none of the Widget", async ({
      page,
    }) => {
      const api = await stubWidgetApi(page);
      await page.route("https://third-party.e2e.test/**", (route) =>
        route.fulfill({
          contentType: "text/html",
          body: "<p>Third-party secret</p>",
        }),
      );
      await page.goto(embed.path);
      await expect(
        page.getByRole("button", { name: "Start feedback" }),
      ).toBeVisible();
      await page.evaluate(() => {
        const fixture = document.createElement("div");
        fixture.innerHTML = `
          <input id="e2e-input" />
          <textarea id="e2e-textarea"></textarea>
          <div id="e2e-editable" contenteditable="true"></div>
          <section data-ff-mask>Masked secret <strong>nested secret</strong></section>
          <div data-ff-block style="width: 120px; height: 48px">Blocked secret</div>
          <canvas id="e2e-canvas" width="80" height="40"></canvas>
          <video id="e2e-video" width="80" height="40"></video>
          <iframe src="https://third-party.e2e.test/" width="80" height="40"></iframe>
          <button id="e2e-page-button" type="button">Page button</button>
        `;
        document.body.prepend(fixture);
        const context = document
          .querySelector<HTMLCanvasElement>("#e2e-canvas")
          ?.getContext("2d");
        if (context) {
          context.fillStyle = "#f00";
          context.fillRect(0, 0, 80, 40);
        }
      });

      const pill = await startRecording(page);
      await page.locator("#e2e-input").fill("typed-in-input");
      await page.locator("#e2e-textarea").fill("typed-in-textarea");
      await page.locator("#e2e-editable").click();
      await page.keyboard.type("typed-in-editable");
      await page.locator("#e2e-page-button").click();

      // The discard asked, then left by itself, and the stop: clicks on the Widget.
      await pill.getByRole("button", { name: "Discard recording" }).click();
      await expect(
        pill.getByRole("button", { name: "Discard?" }),
      ).toBeVisible();
      await expect(
        pill.getByRole("button", { name: "Discard recording" }),
      ).toBeVisible({ timeout: 10_000 });
      const pillBox = await pill.boundingBox();
      if (!pillBox) throw new Error("No pill on the page");
      await pill.getByRole("button", { name: "Stop recording" }).click();
      const card = page.getByRole("dialog", { name: "Recording ready" });
      await card.getByRole("button", { name: "Send" }).click();
      await expect(
        page.getByRole("dialog", { name: "Recording sent." }),
      ).toBeVisible();

      const [upload] = api.narratedRecordings();
      if (!upload) throw new Error("No narrated Recording upload");
      const { json } = upload;
      const events = upload.events as {
        type: number;
        data?: {
          source?: number;
          id?: number;
          text?: string;
          x?: number;
          y?: number;
          positions?: { id: number }[];
        };
      }[];

      for (const typed of [
        "typed-in-input",
        "typed-in-textarea",
        "typed-in-editable",
      ]) {
        expect(json).not.toContain(typed);
      }
      // The Reviewer's changes to a field are recorded, with no value.
      const inputs = events.filter(
        ({ type, data }) => type === 3 && data?.source === 5,
      );
      expect(inputs.length).toBeGreaterThan(0);
      for (const { data } of inputs) expect(data?.text).toMatch(/^\**$/);

      expect(json).not.toContain("Masked secret");
      expect(json).not.toContain("nested secret");
      expect(json).toContain("****** ******");
      expect(json).not.toContain("Blocked secret");
      expect(json).toContain('"rr_width":"120px","rr_height":"48px"');

      // No canvas content, no video frame, no third-party frame's content.
      expect(json).not.toContain("rr_dataURL");
      expect(json).not.toContain("Third-party secret");

      // No node of the Widget's interface.
      expect(json).not.toContain("data-ff-widget");
      expect(json).not.toContain("Recording the page and your voice");
      expect(json).not.toContain("Stop recording");
      expect(json).not.toContain("Discard?");

      // The page's own click is recorded; none on the Widget, the stop and
      // discard included, and no event names a node outside the page.
      const interactions = events.filter(
        ({ type, data }) => type === 3 && data?.source === 2,
      );
      expect(interactions.length).toBeGreaterThan(0);
      for (const { data } of interactions) {
        const x = data?.x ?? -1;
        const y = data?.y ?? -1;
        const onPill =
          x >= pillBox.x &&
          x <= pillBox.x + pillBox.width &&
          y >= pillBox.y &&
          y <= pillBox.y + pillBox.height;
        expect(onPill).toBe(false);
      }
      for (const { type, data } of events) {
        if (type !== 3) continue;
        expect(data?.id).not.toBe(-1);
        for (const position of data?.positions ?? []) {
          expect(position.id).not.toBe(-1);
        }
      }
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

    test("sends the Trail from before the start, during the Recording and after the stop", async ({
      page,
    }) => {
      const api = await stubWidgetApi(page);
      await page.route("**/e2e-trail/**", (route) =>
        route.fulfill({ status: 500, body: "" }),
      );
      await page.goto(embed.path);
      // The Ring Buffer starts with the Widget.
      await expect(
        page.getByRole("button", { name: "Start feedback" }),
      ).toBeVisible();
      await page.evaluate(async () => {
        console.warn("trail before the start");
        await fetch("/e2e-trail/before").catch(() => undefined);
      });

      const pill = await startRecording(page);
      await page.evaluate(async () => {
        console.error("trail during the Recording");
        await fetch("/e2e-trail/during").catch(() => undefined);
      });
      await pill.getByRole("button", { name: "Stop recording" }).click();
      const card = page.getByRole("dialog", { name: "Recording ready" });
      await expect(card).toBeVisible();
      await page.evaluate(async () => {
        console.warn("trail after the stop");
        console.warn("trail after the stop");
        await fetch("/e2e-trail/after").catch(() => undefined);
      });
      await card.getByRole("button", { name: "Send" }).click();
      await expect(
        page.getByRole("dialog", { name: "Recording sent." }),
      ).toBeVisible();

      const [upload] = api.narratedRecordings();
      const trail = upload?.data.diagnosticTrail;
      if (!trail) throw new Error("No Diagnostic Trail");
      const messages = trail.console.map(({ message }) => message);
      expect(messages).toEqual(
        expect.arrayContaining([
          "trail before the start",
          "trail during the Recording",
          "trail after the stop",
        ]),
      );
      expect(
        messages.indexOf("trail before the start") <
          messages.indexOf("trail during the Recording") &&
          messages.indexOf("trail during the Recording") <
            messages.indexOf("trail after the stop"),
      ).toBe(true);
      // Two identical messages in a row are one entry with a count.
      expect(
        trail.console.filter(
          ({ message }) => message === "trail after the stop",
        ),
      ).toEqual([expect.objectContaining({ count: 2 })]);
      const urls = trail.network.map(({ url }) => url);
      for (const path of ["before", "during", "after"]) {
        expect(urls).toContainEqual(
          expect.stringContaining(`/e2e-trail/${path}`),
        );
      }
      expect(trail.leftOut).toEqual({ console: 0, network: 0 });
    });

    test("attaches the Screenshot taken at the stop once the Feedback exists", async ({
      page,
    }) => {
      const api = await stubWidgetApi(page);
      await page.goto(embed.path);

      const pill = await startRecording(page);
      await pill.getByRole("button", { name: "Stop recording" }).click();
      const card = page.getByRole("dialog", { name: "Recording ready" });
      await expect(card).toBeVisible();
      // Held in memory until the send: nothing leaves before it.
      await page.waitForTimeout(1_000);
      expect(api.requestsTo("PUT", SCREENSHOT_PATH)).toHaveLength(0);
      await card.getByRole("button", { name: "Send" }).click();

      await expect
        .poll(() => api.requestsTo("PUT", SCREENSHOT_PATH).length, {
          timeout: 20_000,
        })
        .toBe(1);
      const [attach] = api.requestsTo("PUT", SCREENSHOT_PATH);
      expect(attach?.path).toBe(
        `/api/v1/feedback/${api.createdIds()[0]}/screenshot`,
      );
      expect(attach?.body?.length).toBeGreaterThan(0);
      const order = api.requests.map(({ method, path }) => `${method} ${path}`);
      expect(order.indexOf(`PUT ${attach?.path}`)).toBeGreaterThan(
        order.indexOf(`POST ${NARRATED_RECORDING_PATH}`),
      );
    });

    test("still shows Recording sent. when the Screenshot request fails", async ({
      page,
    }) => {
      const api = await stubWidgetApi(page);
      await page.route(
        `${WIDGET_API_ORIGIN}/api/v1/feedback/*/screenshot`,
        (route) => route.abort("failed"),
      );
      await page.goto(embed.path);

      const pill = await startRecording(page);
      await pill.getByRole("button", { name: "Stop recording" }).click();
      await page
        .getByRole("dialog", { name: "Recording ready" })
        .getByRole("button", { name: "Send" })
        .click();

      const sent = page.getByRole("dialog", { name: "Recording sent." });
      await expect(sent).toBeVisible();
      await expect(sent).toBeHidden({ timeout: 5_000 });
      expect(api.narratedRecordings()).toHaveLength(1);
    });

    test("sends the note typed on the card as the Feedback's comment, and keeps it in the origin's store", async ({
      page,
    }) => {
      const api = await stubWidgetApi(page);
      await page.goto(embed.path);

      const pill = await startRecording(page);
      await pill.getByRole("button", { name: "Stop recording" }).click();
      const card = page.getByRole("dialog", { name: "Recording ready" });
      const note = card.getByRole("textbox", { name: "Add a note (optional)" });
      await expect(note).toHaveValue("");
      await note.fill("  The total ignores the discount.  ");
      await expect
        .poll(() => readNarratedStoreNote(page))
        .toBe("The total ignores the discount.");

      await card.getByRole("button", { name: "Send" }).click();
      await expect(
        page.getByRole("dialog", { name: "Recording sent." }),
      ).toBeVisible();
      const [upload] = api.narratedRecordings();
      expect(upload?.data.comment).toBe("The total ignores the discount.");
    });

    test("lists the sent Feedback with its note on the page where it started, with no pin, after a reload too", async ({
      page,
    }) => {
      const api = await stubWidgetApi(page);
      await page.goto(embed.path);
      const startedOn = page.url();

      const pill = await startRecording(page);
      await pill.getByRole("button", { name: "Stop recording" }).click();
      const card = page.getByRole("dialog", { name: "Recording ready" });
      await card
        .getByRole("textbox", { name: "Add a note (optional)" })
        .fill("The total ignores the discount.");
      await card.getByRole("button", { name: "Send" }).click();
      const sent = page.getByRole("dialog", { name: "Recording sent." });
      await expect(sent).toBeVisible();
      await expect(sent).toBeHidden({ timeout: 5_000 });

      const row = page.getByRole("button", {
        name: /^The total ignores the discount\./,
      });
      await page.getByRole("button", { name: "Start feedback" }).click();
      await page.getByRole("button", { name: "Show feedback list" }).click();
      await expect(row).toBeVisible();
      await expect(row).toContainText(new URL(startedOn).pathname);
      // No pin and no Selection frame for a Feedback without a Selection.
      await expect(page.locator("[data-ff-pin-id]")).toHaveCount(0);
      await expect(page.locator(".pin-area:visible")).toHaveCount(0);

      await page.reload();
      await expect(
        page.getByRole("button", { name: "Start feedback" }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Start feedback" }).click();
      await page.getByRole("button", { name: "Show feedback list" }).click();
      await expect(row).toBeVisible();
      await expect(page.locator("[data-ff-pin-id]")).toHaveCount(0);
      expect(api.createdIds()).toHaveLength(1);
    });

    test("lists a sent Feedback without a note under the fallback label with its duration", async ({
      page,
    }) => {
      const api = await stubWidgetApi(page);
      await page.goto(embed.path);

      const pill = await startRecording(page);
      await expect(pill.getByText("0:02")).toBeVisible({ timeout: 5_000 });
      await pill.getByRole("button", { name: "Stop recording" }).click();
      await page
        .getByRole("dialog", { name: "Recording ready" })
        .getByRole("button", { name: "Send" })
        .click();
      const sent = page.getByRole("dialog", { name: "Recording sent." });
      await expect(sent).toBeVisible();
      await expect(sent).toBeHidden({ timeout: 5_000 });

      const [upload] = api.narratedRecordings();
      if (!upload) throw new Error("No narrated Recording upload");
      const seconds = Math.round(upload.data.durationMs / 1_000);
      await page.getByRole("button", { name: "Start feedback" }).click();
      await page.getByRole("button", { name: "Show feedback list" }).click();
      await expect(
        page.getByRole("button", {
          name: new RegExp(`^Recording, ${seconds} s`),
        }),
      ).toBeVisible();
      await expect(page.locator("[data-ff-pin-id]")).toHaveCount(0);
    });

    test("shows the upload's progress while sending, with every control disabled, and starts no second send", async ({
      page,
    }) => {
      const api = await stubWidgetApi(page);
      // Holds the upload's response so the sending card can be read.
      let release = () => {};
      const held = new Promise<void>((resolve) => (release = resolve));
      await page.route(`**${NARRATED_RECORDING_PATH}*`, async (route) => {
        await held;
        await route.fallback();
      });
      await keepNarratedUploadRequests(page);
      await page.goto(embed.path);

      const pill = await startRecording(page);
      await pill.getByRole("button", { name: "Stop recording" }).click();
      const card = page.getByRole("dialog", { name: "Recording ready" });
      await card.getByRole("textbox").fill("A note.");
      await card.getByRole("button", { name: "Send" }).click();

      const progress = card.getByRole("progressbar");
      await expect(progress).toBeVisible();
      await expect(card.getByText(/^Sending recording, \d+%$/)).toBeVisible();
      await expect(
        card.getByText("Keep this page open until it is sent."),
      ).toBeVisible();
      await expect(progress).toHaveAttribute("aria-valuenow", "0");
      // Driven by the request's upload progress.
      await reportUploadProgress(page, 0.4);
      await expect(progress).toHaveAttribute("aria-valuenow", "40");
      await expect(card.getByText("Sending recording, 40%")).toBeVisible();
      await reportUploadProgress(page, 1);
      await expect(card.getByText("Sending recording, 100%")).toBeVisible();
      await expect(card.getByRole("textbox")).toBeDisabled();
      await expect(card.getByRole("textbox")).toHaveValue("A note.");
      for (const name of ["Send", "Discard", "Record again"]) {
        await expect(card.getByRole("button", { name })).toBeDisabled();
      }
      await page.keyboard.press("Enter");

      release();
      await expect(
        page.getByRole("dialog", { name: "Recording sent." }),
      ).toBeVisible();
      expect(api.narratedRecordings()).toHaveLength(1);
    });

    for (const failure of ["failed", "network-error"] as const) {
      test(`keeps the card with Retry after a ${failure} upload, and the retry carries the same identifier and succeeds`, async ({
        page,
      }) => {
        const api = await stubWidgetApi(page, { narratedRecording: failure });
        await page.goto(embed.path);

        const pill = await startRecording(page);
        await pill.getByRole("button", { name: "Stop recording" }).click();
        const ready = page.getByRole("dialog", { name: "Recording ready" });
        await ready.getByRole("textbox").fill("The total is wrong.");
        await ready.getByRole("button", { name: "Send" }).click();

        const failed = page.getByRole("dialog", {
          name: "The recording could not be sent",
        });
        await expect(failed).toBeVisible();
        await expect(
          failed.getByText("It is kept on this device for 24 hours."),
        ).toBeVisible();
        await expect(
          failed.getByRole("button", { name: "Retry" }),
        ).toBeFocused();
        await expect(
          failed.getByRole("button", { name: "Discard" }),
        ).toBeVisible();
        // The take stays on the origin; Escape does not drop it.
        await page.keyboard.press("Escape");
        await expect(failed).toBeVisible();
        await expect
          .poll(() => readNarratedStore(page))
          .toMatchObject({ state: "sendRequested" });
        // No automatic retry: the Reviewer decides.
        await page.waitForTimeout(1_000);
        expect(api.requestsTo("POST", NARRATED_RECORDING_PATH)).toHaveLength(1);

        api.answerNarratedRecording("stored");
        await failed.getByRole("button", { name: "Retry" }).click();
        await expect(
          page.getByRole("dialog", { name: "Recording sent." }),
        ).toBeVisible();
        const requests = api.requestsTo("POST", NARRATED_RECORDING_PATH);
        expect(requests).toHaveLength(2);
        const ids = requests.map(
          ({ url }) => new URL(url).searchParams.get("recordingId") ?? "",
        );
        expect(ids[0]).not.toBe("");
        expect(ids[1]).toBe(ids[0]);
        expect(api.narratedRecordings().at(-1)?.data.comment).toBe(
          "The total is wrong.",
        );
        expect(api.createdIds()).toHaveLength(1);
        await expect.poll(() => readNarratedStore(page)).toBeNull();
      });
    }

    test("discards a failed upload when asked twice, erasing the origin's store", async ({
      page,
    }) => {
      const api = await stubWidgetApi(page, { narratedRecording: "failed" });
      await page.goto(embed.path);

      const pill = await startRecording(page);
      await pill.getByRole("button", { name: "Stop recording" }).click();
      await page
        .getByRole("dialog", { name: "Recording ready" })
        .getByRole("button", { name: "Send" })
        .click();
      const failed = page.getByRole("dialog", {
        name: "The recording could not be sent",
      });
      await expect(failed).toBeVisible();
      await expect.poll(() => readNarratedStore(page)).not.toBeNull();

      await failed.getByRole("button", { name: "Discard" }).click();
      await failed.getByRole("button", { name: "Discard?" }).click();
      await expect(failed).toBeHidden();
      await expect(
        page.getByRole("button", { name: "Start feedback" }),
      ).toBeVisible();
      await expect.poll(() => readNarratedStore(page)).toBeNull();
      expect(api.requestsTo("POST", NARRATED_RECORDING_PATH)).toHaveLength(1);
    });

    test("shows Discard only on a Plan refusal, with the origin's store erased", async ({
      page,
    }) => {
      const api = await stubWidgetApi(page, {
        narratedRecording: "plan-refused",
      });
      await page.goto(embed.path);

      const pill = await startRecording(page);
      await pill.getByRole("button", { name: "Stop recording" }).click();
      await page
        .getByRole("dialog", { name: "Recording ready" })
        .getByRole("button", { name: "Send" })
        .click();

      const refused = page.getByRole("dialog", {
        name: "The recording could not be sent",
      });
      await expect(refused).toBeVisible();
      await expect(
        refused.getByText("This site can no longer receive recordings."),
      ).toBeVisible();
      await expect(refused.getByRole("button")).toHaveCount(1);
      await expect(
        refused.getByRole("button", { name: "Discard" }),
      ).toBeFocused();
      await expect.poll(() => readNarratedStore(page)).toBeNull();

      await refused.getByRole("button", { name: "Discard" }).click();
      await expect(refused).toBeHidden();
      await expect(
        page.getByRole("button", { name: "Start feedback" }),
      ).toBeVisible();
      expect(api.requestsTo("POST", NARRATED_RECORDING_PATH)).toHaveLength(1);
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
      // The first take's Screenshot went with it.
      await expect
        .poll(() => api.requestsTo("PUT", SCREENSHOT_PATH).length, {
          timeout: 20_000,
        })
        .toBe(1);
    });
    test("keeps the Recording in the origin's store while it is made, and erases it once sent", async ({
      page,
    }) => {
      const api = await stubWidgetApi(page);
      await page.goto(embed.path);
      const startedOn = page.url();

      const pill = await startRecording(page);
      // Written as it is produced, not at the stop.
      await expect
        .poll(() => readNarratedStore(page), { timeout: 5_000 })
        .toMatchObject({
          state: "recording",
          pageUrl: startedOn,
          maxDurationSeconds: 300,
          events: expect.any(Number),
          audioBytes: expect.any(Number),
        });
      await expect
        .poll(async () => (await readNarratedStore(page))?.audioBytes ?? 0, {
          timeout: 5_000,
        })
        .toBeGreaterThan(0);
      expect((await readNarratedStore(page))?.events).toBeGreaterThan(0);

      await pill.getByRole("button", { name: "Stop recording" }).click();
      const card = page.getByRole("dialog", { name: "Recording ready" });
      await expect(card).toBeVisible();
      const stopped = await readNarratedStore(page);
      expect(stopped?.state).toBe("stopped");

      await card.getByRole("button", { name: "Send" }).click();
      await expect(
        page.getByRole("dialog", { name: "Recording sent." }),
      ).toBeVisible();
      const [upload] = api.narratedRecordings();
      expect(upload?.recordingId).toBe(stopped?.recordingId);
      await expect.poll(() => readNarratedStore(page)).toBeNull();
    });

    test("erases the origin's store on a discard and on Record again", async ({
      page,
    }) => {
      await stubWidgetApi(page);
      await page.goto(embed.path);

      const pill = await startRecording(page);
      await expect
        .poll(() => readNarratedStore(page))
        .toMatchObject({ state: "recording" });
      await pill.getByRole("button", { name: "Discard recording" }).click();
      await pill.getByRole("button", { name: "Discard?" }).click();
      await expect(pill).toBeHidden();
      await expect.poll(() => readNarratedStore(page)).toBeNull();

      const second = await startRecording(page);
      await expect
        .poll(() => readNarratedStore(page))
        .toMatchObject({ state: "recording" });
      await second.getByRole("button", { name: "Stop recording" }).click();
      const card = page.getByRole("dialog", { name: "Recording ready" });
      await card.getByRole("button", { name: "Record again" }).click();
      await expect(
        page.getByRole("button", { name: "Start recording" }),
      ).toBeVisible();
      await expect.poll(() => readNarratedStore(page)).toBeNull();
    });

    test("shows the unavailable card, with no exception and no microphone, when the store cannot open", async ({
      page,
    }) => {
      const api = await stubWidgetApi(page);
      const pageErrors: string[] = [];
      page.on("pageerror", (error) => pageErrors.push(error.message));
      await page.goto(embed.path);
      await page.evaluate(() => {
        IDBFactory.prototype.open = () => {
          throw new DOMException("Blocked", "SecurityError");
        };
      });

      await page.getByRole("button", { name: "Start feedback" }).click();
      await page
        .getByRole("button", { name: "Record with your voice" })
        .click();
      await page.getByRole("button", { name: "Start recording" }).click();

      await expect(
        page.getByRole("dialog", { name: "Recording is unavailable here" }),
      ).toBeVisible();
      await expect(
        page.getByRole("group", { name: "Recording the page and your voice" }),
      ).toHaveCount(0);
      expect(await microphoneTrackStates(page)).toEqual([]);
      expect(api.requestsTo("POST", NARRATED_RECORDING_PATH)).toHaveLength(0);
      expect(pageErrors).toEqual([]);
    });
  });
}

async function openStartCard(page: Page) {
  await page.getByRole("button", { name: "Start feedback" }).click();
  await page.getByRole("button", { name: "Record with your voice" }).click();
  await page.getByRole("button", { name: "Start recording" }).click();
}

async function expectFeedbackMode(page: Page) {
  await expect(
    page.getByRole("button", { name: "Exit feedback mode" }),
  ).toBeVisible();
  await page.locator("h1").click();
  await expect(page.getByPlaceholder("Describe the issue...")).toBeVisible();
}

for (const embed of EMBEDS) {
  test.describe(`narrated Recording, microphone refused or blocked (${embed.name})`, () => {
    test.beforeEach(async ({ page }) => {
      await page.route("**/api/auth/get-session", (route) =>
        route.fulfill({ contentType: "application/json", body: "null" }),
      );
      await seedReviewerToken(page);
      await keepMicrophoneStreams(page);
    });

    test("shows the refused card, then Retry starts the Recording once the microphone is allowed", async ({
      page,
      context,
      browserName,
    }) => {
      // Firefox grants its fake microphone through its preferences: no refusal.
      test.skip(browserName !== "chromium", "needs a refusable microphone");
      const api = await stubWidgetApi(page);
      await page.goto(embed.path);

      await openStartCard(page);

      const refused = page.getByRole("dialog", {
        name: "The microphone is off",
      });
      await expect(refused).toBeVisible();
      await expect(
        refused.getByText(
          "A recording needs your voice. Allow the microphone for this site in your browser, or leave a written comment.",
        ),
      ).toBeVisible();
      await expect(
        refused.getByRole("button", { name: "Retry" }),
      ).toBeFocused();
      await expect(
        refused.getByRole("button", { name: "Comment on an element" }),
      ).toBeVisible();
      await expect(
        refused.getByRole("button", { name: "Close" }),
      ).toBeVisible();
      await expect(
        page.getByRole("group", { name: "Recording the page and your voice" }),
      ).toHaveCount(0);
      expect(await microphoneTrackStates(page)).toEqual([]);
      await expect.poll(() => readNarratedStore(page)).toBeNull();

      await context.grantPermissions(["microphone"]);
      await refused.getByRole("button", { name: "Retry" }).click();

      const pill = page.getByRole("group", {
        name: "Recording the page and your voice",
      });
      await expect(pill).toBeVisible();
      expect(await microphoneTrackStates(page)).toEqual(["live"]);
      await pill.getByRole("button", { name: "Stop recording" }).click();
      await expect(
        page.getByRole("dialog", { name: "Recording ready" }),
      ).toBeVisible();
      expect(await microphoneTrackStates(page)).toEqual(["ended"]);
      expect(api.requestsTo("POST", NARRATED_RECORDING_PATH)).toHaveLength(0);
    });

    test("leaves the refused card for feedback mode on Comment on an element, and closes it on Close", async ({
      page,
      browserName,
    }) => {
      test.skip(browserName !== "chromium", "needs a refusable microphone");
      await stubWidgetApi(page);
      await page.goto(embed.path);

      await openStartCard(page);
      const refused = page.getByRole("dialog", {
        name: "The microphone is off",
      });
      await refused.getByRole("button", { name: "Close" }).click();
      await expect(refused).toBeHidden();
      await expect(
        page.getByRole("button", { name: "Start feedback" }),
      ).toBeVisible();

      await openStartCard(page);
      await refused
        .getByRole("button", { name: "Comment on an element" })
        .click();
      await expect(refused).toBeHidden();
      await expectFeedbackMode(page);
    });
  });
}

test.describe("narrated Recording, microphone blocked by the site", () => {
  test.beforeEach(async ({ page, context, browserName }) => {
    // Granted, so only the site's policy can stop the microphone.
    if (browserName === "chromium") {
      await context.grantPermissions(["microphone"]);
    }
    await seedReviewerToken(page);
    await keepMicrophoneStreams(page);
  });

  test("shows the unavailable card with no microphone, whose Comment on an element enters feedback mode", async ({
    page,
    browserName,
  }) => {
    // Firefox ignores the `Permissions-Policy` header unless a preference
    // turns it on, so the site cannot block its microphone this way.
    test.skip(
      browserName !== "chromium",
      "enforces no Permissions-Policy header",
    );
    const api = await stubWidgetApi(page);
    await page.goto("/e2e/script-embed?microphoneBlocked");

    await openStartCard(page);

    const unavailable = page.getByRole("dialog", {
      name: "Recording is unavailable here",
    });
    await expect(unavailable).toBeVisible();
    await expect(
      unavailable.getByText(
        "This site does not allow the microphone. You can leave a written comment.",
      ),
    ).toBeVisible();
    expect(await microphoneTrackStates(page)).toEqual([]);
    await expect.poll(() => readNarratedStore(page)).toBeNull();
    expect(api.requestsTo("POST", NARRATED_RECORDING_PATH)).toHaveLength(0);

    await unavailable
      .getByRole("button", { name: "Comment on an element" })
      .click();
    await expect(unavailable).toBeHidden();
    await expectFeedbackMode(page);
  });
});

function configReads(api: WidgetApiStub) {
  return api.requestsTo("GET", "/api/v1/widget/config").length;
}

const OFFERED_CONFIG = {
  enabled: true,
  branding: false,
  narratedRecordingOffered: true,
  narratedRecordingMaxDurationSeconds: 300,
};

for (const embed of EMBEDS) {
  test.describe(`narrated Recording, config read again at the start (${embed.name})`, () => {
    test.beforeEach(async ({ page, context, browserName }) => {
      if (browserName === "chromium") {
        await context.grantPermissions(["microphone"]);
      }
      await page.route("**/api/auth/get-session", (route) =>
        route.fulfill({ contentType: "application/json", body: "null" }),
      );
      await seedReviewerToken(page);
      await keepMicrophoneStreams(page);
    });

    test("shows the unavailable card and records nothing when the config no longer offers it", async ({
      page,
    }) => {
      const api = await stubWidgetApi(page);
      await page.goto(embed.path);
      await expect(
        page.getByRole("button", { name: "Start feedback" }),
      ).toBeVisible();
      api.answerConfig({ ...OFFERED_CONFIG, narratedRecordingOffered: false });
      const readsAtMount = configReads(api);

      await openStartCard(page);

      await expect(
        page.getByRole("dialog", { name: "Recording is unavailable here" }),
      ).toBeVisible();
      expect(configReads(api)).toBe(readsAtMount + 1);
      // Requested beside the config read, then released at once.
      for (const state of await microphoneTrackStates(page)) {
        expect(state).toBe("ended");
      }
      await expect(
        page.getByRole("group", { name: "Recording the page and your voice" }),
      ).toHaveCount(0);
      await expect.poll(() => readNarratedStore(page)).toBeNull();
      expect(api.narratedRecordings()).toHaveLength(0);
    });

    test("records with the maximum duration just read", async ({ page }) => {
      const api = await stubWidgetApi(page);
      await page.goto(embed.path);
      await expect(
        page.getByRole("button", { name: "Start feedback" }),
      ).toBeVisible();
      api.answerConfig({
        ...OFFERED_CONFIG,
        narratedRecordingMaxDurationSeconds: 120,
      });

      await startRecording(page);

      await expect
        .poll(async () => (await readNarratedStore(page))?.maxDurationSeconds)
        .toBe(120);
    });

    test("goes on with the config loaded at mount when the read at the start fails", async ({
      page,
    }) => {
      const api = await stubWidgetApi(page);
      await page.goto(embed.path);
      await expect(
        page.getByRole("button", { name: "Start feedback" }),
      ).toBeVisible();
      api.answerConfig("failed");
      const readsAtMount = configReads(api);

      const pill = await startRecording(page);

      expect(configReads(api)).toBe(readsAtMount + 1);
      await expect
        .poll(async () => (await readNarratedStore(page))?.maxDurationSeconds)
        .toBe(300);
      await pill.getByRole("button", { name: "Stop recording" }).click();
      await expect(
        page.getByRole("dialog", { name: "Recording ready" }),
      ).toBeVisible();
    });
  });
}

test.describe("narrated Recording with captureRecording off", () => {
  test.beforeEach(async ({ page, context, browserName }) => {
    if (browserName === "chromium") {
      await context.grantPermissions(["microphone"]);
    }
    await seedReviewerToken(page);
    await keepMicrophoneStreams(page);
  });

  test("fetches the recorder only on Start recording, then makes and sends the Recording", async ({
    page,
  }) => {
    const api = await stubWidgetApi(page);
    await page.goto("/e2e/script-embed?captureRecording=false");
    await expect(
      page.getByRole("button", { name: "Start feedback" }),
    ).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(api.recorderRequests).toEqual([]);

    const pill = await startRecording(page);
    expect(api.recorderRequests).toHaveLength(1);
    await expect(pill.getByText("0:01")).toBeVisible({ timeout: 5_000 });
    await pill.getByRole("button", { name: "Stop recording" }).click();
    const card = page.getByRole("dialog", { name: "Recording ready" });
    await card.getByRole("button", { name: "Send" }).click();
    await expect(
      page.getByRole("dialog", { name: "Recording sent." }),
    ).toBeVisible();

    const [upload] = api.narratedRecordings();
    if (!upload) throw new Error("No narrated Recording upload");
    // The Meta event, then the full snapshot that opens the Recording.
    expect(upload.events.slice(0, 2).map(({ type }) => type)).toEqual([4, 2]);
    expect(upload.audio).toHaveLength(1);
    expect(await microphoneTrackStates(page)).toEqual(["ended"]);
  });

  test("shows the unavailable card when the recorder cannot be loaded", async ({
    page,
  }) => {
    const api = await stubWidgetApi(page);
    // Registered after the stub's, so it answers first.
    await page.route(RECORDER_FILE_PATTERN, (route) => route.abort("failed"));
    await page.goto("/e2e/script-embed?captureRecording=false");

    await openStartCard(page);

    await expect(
      page.getByRole("dialog", { name: "Recording is unavailable here" }),
    ).toBeVisible();
    expect(await microphoneTrackStates(page)).toEqual([]);
    expect(api.narratedRecordings()).toHaveLength(0);
  });
});

test.describe("narrated Recording with captureDiagnostics off", () => {
  test.beforeEach(async ({ page, context, browserName }) => {
    if (browserName === "chromium") {
      await context.grantPermissions(["microphone"]);
    }
    await seedReviewerToken(page);
    await keepMicrophoneStreams(page);
  });

  test("still offers the narrated Recording, and sends it with no Trail", async ({
    page,
  }) => {
    const api = await stubWidgetApi(page);
    await page.goto("/e2e/script-embed?captureDiagnostics=false");

    const pill = await startRecording(page);
    await page.evaluate(() => console.error("never in a Trail"));
    await pill.getByRole("button", { name: "Stop recording" }).click();
    const card = page.getByRole("dialog", { name: "Recording ready" });
    await card.getByRole("button", { name: "Send" }).click();
    await expect(
      page.getByRole("dialog", { name: "Recording sent." }),
    ).toBeVisible();

    const [upload] = api.narratedRecordings();
    if (!upload) throw new Error("No narrated Recording upload");
    expect(upload.data.diagnosticTrail).toBeUndefined();
  });
});

test.describe("narrated Recording, limits", () => {
  test.beforeEach(async ({ page, context, browserName }) => {
    if (browserName === "chromium") {
      await context.grantPermissions(["microphone"]);
    }
    await seedReviewerToken(page);
    await keepMicrophoneStreams(page);
  });

  test("shows the time left in the last 15 seconds, then stops by itself and says so", async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const api = await stubWidgetApi(page, {
      config: { ...OFFERED_CONFIG, narratedRecordingMaxDurationSeconds: 17 },
    });
    await page.goto("/e2e/script-embed");

    const pill = await startRecording(page);
    // Silent before the last 15 seconds.
    await expect(page.getByText(/^\d+ s left$/)).toBeHidden();
    await expect(page.getByText("15 s left")).toBeVisible({ timeout: 5_000 });
    await expect(page.getByText("10 s left")).toBeVisible({ timeout: 8_000 });

    const card = page.getByRole("dialog", { name: "Recording stopped" });
    await expect(card).toBeVisible({ timeout: 15_000 });
    await expect(card.getByText("It stopped at the limit.")).toBeVisible();
    await expect(card.getByText("17 s")).toBeVisible();
    await expect(pill).toBeHidden();
    await expect(page.getByText(/^\d+ s left$/)).toBeHidden();
    expect(await microphoneTrackStates(page)).toEqual(["ended"]);
    expect(api.narratedRecordings()).toHaveLength(0);

    await card.getByRole("button", { name: "Send" }).click();
    await expect(page.getByText("Recording sent.")).toBeVisible();
    expect(api.narratedRecordings()[0]?.data.durationMs).toBeLessThanOrEqual(
      17_000 + 1_000,
    );
  });
});
