import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { seedReviewerToken } from "./reviewer-token";
import { stubWidgetApi } from "./widget-api-stub";
import type { WidgetApiStub } from "./widget-api-stub";

// A narrated Recording goes on across a full page load: a real navigation
// between pages of one origin, with no interaction on the new page.

const PAGE_SESSION_TAG = "fasterfixes/page-session";

type Event = {
  type: number;
  timestamp: number;
  data?: {
    tag?: string;
    payload?: { navigationType?: string };
    source?: number;
    type?: number;
  };
};

test.describe("a narrated Recording across a full page load", () => {
  test.beforeEach(async ({ page, context, browserName }) => {
    // Firefox grants the fake microphone through its preferences.
    if (browserName === "chromium") {
      await context.grantPermissions(["microphone"]);
    }
    await seedReviewerToken(page);
  });

  test("resumes by itself on the next page and is sent as one Recording", async ({
    page,
  }) => {
    const api = await stubWidgetApi(page);
    await page.goto("/e2e/script-embed");
    const startedOn = page.url();

    await page.getByRole("button", { name: "Start feedback" }).click();
    await page.getByRole("button", { name: "Record with your voice" }).click();
    await page.getByRole("button", { name: "Start recording" }).click();
    const pill = page.getByRole("group", {
      name: "Recording the page and your voice",
    });
    await expect(pill.getByText("0:02")).toBeVisible({ timeout: 5_000 });

    await page.getByRole("link", { name: "Pricing details" }).click();
    await page.waitForURL("**/e2e/script-embed/second");

    // Back by itself, the clock counting from the start on the first page.
    await expect(pill).toBeVisible();
    await expect(page.getByText("Recording resumed.")).toBeVisible();
    await expect(pill.getByText(/^0:0[3-9]$/)).toBeVisible();
    expect(
      await page.evaluate(() => document.activeElement === document.body),
    ).toBe(true);
    await expect(pill.getByText("0:05")).toBeVisible({ timeout: 5_000 });

    await pill.getByRole("button", { name: "Stop recording" }).click();
    const card = page.getByRole("dialog", { name: "Recording ready" });
    await card.getByRole("button", { name: "Send" }).click();
    await expect(
      page.getByRole("dialog", { name: "Recording sent." }),
    ).toBeVisible();

    const uploads = api.narratedRecordings();
    expect(uploads).toHaveLength(1);
    const [upload] = uploads;
    if (!upload) throw new Error("No narrated Recording upload");
    expect(upload.recordingId).not.toBe("");
    expect(upload.data.pageUrl).toBe(startedOn);
    expect(upload.data.durationMs).toBeGreaterThanOrEqual(5_000);

    // Each page opens with a full snapshot followed by its page session marker.
    const events = upload.events as Event[];
    const snapshots = events.flatMap((event, index) =>
      event.type === 2 ? [index] : [],
    );
    expect(snapshots).toHaveLength(2);
    for (const index of snapshots) {
      const marker = events[index + 1];
      expect(marker?.type).toBe(5);
      expect(marker?.data?.tag).toBe(PAGE_SESSION_TAG);
      expect(marker?.data?.payload?.navigationType).toBe("load");
    }

    // The click on the link, the first page's last event, went through the
    // unload's path and is there.
    const [, secondSnapshot] = snapshots;
    const lastOfFirstPage = events
      .slice(0, secondSnapshot)
      .filter(
        ({ type, data }) => type === 3 && data?.source === 2 && data.type === 2,
      )
      .at(-1);
    expect(lastOfFirstPage).toBeDefined();

    // One audio part per page, placed at increasing instants.
    expect(upload.audio).toHaveLength(2);
    const segments = upload.data.audioSegments;
    expect(segments).toHaveLength(2);
    const [first, second] = segments;
    if (!first || !second) throw new Error("Missing audio segments");
    expect(second.startedAt).toBeGreaterThan(
      first.startedAt + first.durationMs,
    );
    for (const part of upload.audio) {
      expect(part.bytes.length).toBeGreaterThan(0);
    }
  });
});

test.describe("the Diagnostic Trail of a narrated Recording across a full page load", () => {
  test.beforeEach(async ({ page, context, browserName }) => {
    if (browserName === "chromium") {
      await context.grantPermissions(["microphone"]);
    }
    await seedReviewerToken(page);
  });

  test("sends one Trail with the first page, the moment before the navigation and the second page", async ({
    page,
  }) => {
    const api = await stubWidgetApi(page);
    await page.route("**/e2e-trail/**", (route) =>
      route.fulfill({ status: 500, body: "" }),
    );
    await page.goto("/e2e/script-embed");
    await page.evaluate(() => console.warn("trail before the start"));

    await page.getByRole("button", { name: "Start feedback" }).click();
    await page.getByRole("button", { name: "Record with your voice" }).click();
    await page.getByRole("button", { name: "Start recording" }).click();
    const pill = page.getByRole("group", {
      name: "Recording the page and your voice",
    });
    await expect(pill).toBeVisible();
    await page.evaluate(async () => {
      console.error("trail on the first page");
      await fetch("/e2e-trail/first").catch(() => undefined);
    });

    // Emitted in the same task as the navigation: no timed write catches it,
    // only the unload's path.
    await page.evaluate(() => {
      console.error("trail just before the navigation");
      document
        .querySelector<HTMLAnchorElement>(
          "a:not([data-in-app])[href$='/second']",
        )
        ?.click();
    });
    await page.waitForURL("**/e2e/script-embed/second");
    await expect(page.getByText("Recording resumed.")).toBeVisible();
    await page.evaluate(async () => {
      console.error("trail on the second page");
      await fetch("/e2e-trail/second").catch(() => undefined);
    });

    await pill.getByRole("button", { name: "Stop recording" }).click();
    await page
      .getByRole("dialog", { name: "Recording ready" })
      .getByRole("button", { name: "Send" })
      .click();
    await expect(
      page.getByRole("dialog", { name: "Recording sent." }),
    ).toBeVisible();

    const [upload] = api.narratedRecordings();
    const trail = upload?.data.diagnosticTrail;
    if (!trail) throw new Error("No Diagnostic Trail");
    const messages = trail.console.map(({ message }) => message);
    const expected = [
      "trail before the start",
      "trail on the first page",
      "trail just before the navigation",
      "trail on the second page",
    ];
    // Each once, in the order they came.
    expect(messages.filter((message) => expected.includes(message))).toEqual(
      expected,
    );
    const urls = trail.network.map(({ url }) => url);
    expect(urls).toEqual(
      expect.arrayContaining([
        expect.stringContaining("/e2e-trail/first"),
        expect.stringContaining("/e2e-trail/second"),
      ]),
    );
    expect(trail.leftOut).toEqual({ console: 0, network: 0 });
  });
});

// Keeps every stream each page opens, so a test can tell no microphone was
// requested there.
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

function liveMicrophoneTracks(page: Page) {
  return page.evaluate(
    () =>
      (
        window as unknown as { microphoneStreams: MediaStream[] }
      ).microphoneStreams
        .flatMap((stream) => stream.getAudioTracks())
        .filter((track) => track.readyState === "live").length,
  );
}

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

// Records about two seconds on the first page and answers when it started.
async function recordTwoSeconds(page: Page) {
  await page.goto("/e2e/script-embed");
  await page.getByRole("button", { name: "Start feedback" }).click();
  await page.getByRole("button", { name: "Record with your voice" }).click();
  const startedAt = Date.now();
  await page.getByRole("button", { name: "Start recording" }).click();
  const pill = page.getByRole("group", {
    name: "Recording the page and your voice",
  });
  await expect(pill.getByText("0:02")).toBeVisible({ timeout: 5_000 });
  return startedAt;
}

// The card of a Recording that could not go on, opened by itself.
async function expectStoppedCard(page: Page) {
  const card = page.getByRole("dialog", { name: "Recording stopped" });
  await expect(card).toBeVisible();
  await expect(
    card.getByText("It stopped when the page changed and could not continue."),
  ).toBeVisible();
  await expect(card.getByRole("button", { name: "Record again" })).toHaveCount(
    0,
  );
  await expect(
    page.getByRole("group", { name: "Recording the page and your voice" }),
  ).toBeHidden();
  // Opened by itself: the focus stays on the page.
  expect(
    await page.evaluate(() => document.activeElement === document.body),
  ).toBe(true);
  return card;
}

// Sends what was captured and answers with the one upload.
async function sendWhatWasCaptured(page: Page, api: WidgetApiStub) {
  const card = page.getByRole("dialog", { name: "Recording stopped" });
  await card.getByRole("button", { name: "Send what was captured" }).click();
  await expect(
    page.getByRole("dialog", { name: "Recording sent." }),
  ).toBeVisible();
  const uploads = api.narratedRecordings();
  expect(uploads).toHaveLength(1);
  const [upload] = uploads;
  if (!upload) throw new Error("No narrated Recording upload");
  await expect.poll(() => holdsNarratedRecording(page)).toBe(false);
  return upload;
}

test.describe("a narrated Recording that cannot go on after a page load", () => {
  test.beforeEach(async ({ page, context, browserName }) => {
    if (browserName === "chromium") {
      await context.grantPermissions(["microphone"]);
    }
    await seedReviewerToken(page);
    await keepMicrophoneStreams(page);
  });

  test("stops on a page that blocks the microphone, which is never requested, and sends the first page's audio only", async ({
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
    const startedAt = await recordTwoSeconds(page);
    const startedOn = page.url();

    await page.goto("/e2e/script-embed/second?microphoneBlocked");

    const card = await expectStoppedCard(page);
    await expect(card.getByText(/^[2-4] s$/)).toBeVisible();
    expect(
      await page.evaluate(
        () =>
          (window as unknown as { microphoneStreams: MediaStream[] })
            .microphoneStreams.length,
      ),
    ).toBe(0);

    // Time spent on this page is not in the Recording.
    await page.waitForTimeout(2_000);
    const upload = await sendWhatWasCaptured(page, api);
    expect(upload.data.pageUrl).toBe(startedOn);
    expect(upload.data.durationMs).toBeGreaterThanOrEqual(2_000);
    expect(upload.data.durationMs).toBeLessThan(Date.now() - startedAt - 2_000);
    expect(upload.audio).toHaveLength(1);
    expect(upload.events.filter(({ type }) => type === 2)).toHaveLength(1);
  });

  test("stops at the last instant captured on a return after the maximum", async ({
    page,
  }) => {
    const api = await stubWidgetApi(page, {
      config: {
        enabled: true,
        branding: false,
        narratedRecordingOffered: true,
        narratedRecordingMaxDurationSeconds: 5,
      },
    });
    const startedAt = await recordTwoSeconds(page);

    // A detour away from the site, long enough for the maximum to pass.
    await page.goto("about:blank");
    await page.waitForTimeout(Math.max(0, startedAt + 5_500 - Date.now()));
    await page.goto("/e2e/script-embed/second");

    await expectStoppedCard(page);
    expect(await liveMicrophoneTracks(page)).toBe(0);
    expect(
      await page.evaluate(
        () =>
          (window as unknown as { microphoneStreams: MediaStream[] })
            .microphoneStreams.length,
      ),
    ).toBe(0);

    const upload = await sendWhatWasCaptured(page, api);
    expect(upload.data.durationMs).toBeGreaterThanOrEqual(2_000);
    expect(upload.data.durationMs).toBeLessThan(5_000);
    expect(upload.audio).toHaveLength(1);
  });

  test("stops when the microphone is refused at the resume, keeps the card at the next load, and discards when asked twice", async ({
    page,
  }) => {
    await stubWidgetApi(page);
    await recordTwoSeconds(page);
    // From the next page on, the browser answers with a refusal. Revoking the
    // permission instead would end the first page's track while visible.
    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = () =>
        Promise.reject(new DOMException("Refused.", "NotAllowedError"));
    });

    await page.getByRole("link", { name: "Pricing details" }).click();
    await page.waitForURL("**/e2e/script-embed/second");

    await expectStoppedCard(page);
    expect(await liveMicrophoneTracks(page)).toBe(0);

    // Not settled: offered again, still as stopped, at the next load.
    await page.reload();
    const card = await expectStoppedCard(page);

    const discard = card.getByRole("button", { name: "Discard" });
    await discard.click();
    await card.getByRole("button", { name: "Discard?" }).click();
    await expect(card).toBeHidden();
    await expect.poll(() => holdsNarratedRecording(page)).toBe(false);
  });
});

test.describe("a narrated Recording in another tab", () => {
  test.beforeEach(async ({ page, context, browserName }) => {
    if (browserName === "chromium") {
      await context.grantPermissions(["microphone"]);
    }
    await seedReviewerToken(page);
    await keepMicrophoneStreams(page);
  });

  // A second page of the same browser, the origin's storage shared.
  async function openAnotherTab(page: Page) {
    const other = await page.context().newPage();
    await seedReviewerToken(other);
    await keepMicrophoneStreams(other);
    const api = await stubWidgetApi(other);
    await other.goto("/e2e/script-embed");
    await expect(
      other.getByRole("button", { name: "Start feedback" }),
    ).toBeVisible();
    return { other, api };
  }

  function microphoneRequests(page: Page) {
    return page.evaluate(
      () =>
        (window as unknown as { microphoneStreams: MediaStream[] })
          .microphoneStreams.length,
    );
  }

  test("shows nothing and requests no microphone while the tab that records is open", async ({
    page,
  }) => {
    await stubWidgetApi(page);
    await recordTwoSeconds(page);

    const { other } = await openAnotherTab(page);

    // Long enough for the Widget to have read what the origin holds.
    await other.waitForTimeout(1_500);
    await expect(
      other.getByRole("group", { name: "Recording the page and your voice" }),
    ).toBeHidden();
    await expect(other.getByRole("dialog")).toHaveCount(0);
    expect(await microphoneRequests(other)).toBe(0);
    // The tab that records goes on.
    await expect(
      page
        .getByRole("group", { name: "Recording the page and your voice" })
        .getByText("0:04"),
    ).toBeVisible({ timeout: 5_000 });
    expect(await holdsNarratedRecording(other)).toBe(true);
  });

  test("offers the Recording as stopped, never resumed, once the tab that recorded is closed", async ({
    page,
  }) => {
    await stubWidgetApi(page);
    const startedAt = await recordTwoSeconds(page);
    const context = page.context();
    const keeper = await context.newPage();
    await page.close();

    const { other, api } = await openAnotherTab(keeper);

    const card = await expectStoppedCard(other);
    await expect(card.getByText(/^[2-4] s$/)).toBeVisible();
    expect(await microphoneRequests(other)).toBe(0);

    const upload = await sendWhatWasCaptured(other, api);
    expect(upload.data.durationMs).toBeGreaterThanOrEqual(2_000);
    expect(upload.data.durationMs).toBeLessThan(Date.now() - startedAt);
    expect(upload.audio).toHaveLength(1);
  });
});

const PILL_NAME = "Recording the page and your voice";

// Waits for the Recording to be back on the page just loaded, then stays
// there long enough for the recorder to hand over its first timeslice: a
// page left within a second keeps no voice (#548).
async function expectResumed(page: Page) {
  await expect(page.getByRole("group", { name: PILL_NAME })).toBeVisible();
  await expect(page.getByText("Recording resumed.")).toBeVisible();
  await page.waitForTimeout(1_500);
}

async function stopAndSend(page: Page, api: WidgetApiStub) {
  await page
    .getByRole("group", { name: PILL_NAME })
    .getByRole("button", { name: "Stop recording" })
    .click();
  const card = page.getByRole("dialog", { name: "Recording ready" });
  await card.getByRole("button", { name: "Send" }).click();
  await expect(
    page.getByRole("dialog", { name: "Recording sent." }),
  ).toBeVisible();
  const [upload] = api.narratedRecordings();
  if (!upload) throw new Error("No narrated Recording upload");
  return upload;
}

// How each page session was reached, in order, read from the marker that
// follows each full snapshot.
function pageSessions(events: Event[]) {
  return events.flatMap((event, index) => {
    if (event.type !== 2) return [];
    const marker = events[index + 1];
    expect(marker?.data?.tag).toBe(PAGE_SESSION_TAG);
    return [marker?.data?.payload?.navigationType];
  });
}

function expectSegmentsInOrder(
  segments: { startedAt: number; durationMs: number }[],
) {
  segments.forEach((current, index) => {
    const previous = segments[index - 1];
    if (previous) {
      expect(current.startedAt).toBeGreaterThan(
        previous.startedAt + previous.durationMs,
      );
    }
  });
}

test.describe("a narrated Recording across several page loads", () => {
  test.beforeEach(async ({ page, context, browserName }) => {
    if (browserName === "chromium") {
      await context.grantPermissions(["microphone"]);
    }
    await seedReviewerToken(page);
    await keepMicrophoneStreams(page);
  });

  test("resumes after a link, a reload and a back navigation, one audio segment per page", async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const api = await stubWidgetApi(page);
    const startedAt = await recordTwoSeconds(page);
    const startedOn = page.url();

    await page.getByRole("link", { name: "Pricing details" }).click();
    await page.waitForURL("**/e2e/script-embed/second");
    await expectResumed(page);

    await page.reload();
    await expectResumed(page);

    await page.goBack();
    await page.waitForURL(startedOn);
    await expectResumed(page);
    // The clock still counts from the start on the first page.
    await expect(
      page
        .getByRole("group", { name: PILL_NAME })
        .getByText(/^0:(0[3-9]|[1-5]\d)$/),
    ).toBeVisible();

    const upload = await stopAndSend(page, api);
    expect(upload.data.pageUrl).toBe(startedOn);
    expect(pageSessions(upload.events as Event[])).toEqual([
      "load",
      "load",
      "reload",
      "back_forward",
    ]);
    expect(upload.audio).toHaveLength(4);
    expectSegmentsInOrder(upload.data.audioSegments);
    expect(upload.data.durationMs).toBeLessThanOrEqual(Date.now() - startedAt);
  });

  test("counts the maximum from the start: the time left shows on the next page, which stops at it", async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const api = await stubWidgetApi(page, {
      config: {
        enabled: true,
        branding: false,
        narratedRecordingOffered: true,
        narratedRecordingMaxDurationSeconds: 17,
      },
    });
    await recordTwoSeconds(page);

    await page.getByRole("link", { name: "Pricing details" }).click();
    await page.waitForURL("**/e2e/script-embed/second");
    await expect(page.getByRole("group", { name: PILL_NAME })).toBeVisible();
    // About two seconds in at the load: already in the last 15.
    await expect(page.getByText(/^1[0-4] s left$/)).toBeVisible();

    const card = page.getByRole("dialog", { name: "Recording stopped" });
    await expect(card).toBeVisible({ timeout: 20_000 });
    await expect(card.getByText("It stopped at the limit.")).toBeVisible();
    await expect(card.getByText("17 s")).toBeVisible();
    expect(await liveMicrophoneTracks(page)).toBe(0);

    await card.getByRole("button", { name: "Send" }).click();
    await expect(page.getByText("Recording sent.")).toBeVisible();
    const [upload] = api.narratedRecordings();
    if (!upload) throw new Error("No narrated Recording upload");
    expect(upload.data.durationMs).toBeGreaterThanOrEqual(16_000);
    expect(upload.data.durationMs).toBeLessThanOrEqual(18_000);
    expect(upload.audio).toHaveLength(2);
  });

  test("keeps typed values, masked and blocked content and the Widget out of the next page's events", async ({
    page,
  }) => {
    const api = await stubWidgetApi(page);
    await recordTwoSeconds(page);
    await page.getByRole("link", { name: "Pricing details" }).click();
    await page.waitForURL("**/e2e/script-embed/second");
    await expectResumed(page);

    await page.evaluate(() => {
      const fixture = document.createElement("div");
      fixture.innerHTML = `
        <input id="e2e-input" />
        <section data-ff-mask>Masked secret</section>
        <div data-ff-block style="width: 120px; height: 48px">Blocked secret</div>
        <button id="e2e-page-button" type="button">Page button</button>
      `;
      document.body.prepend(fixture);
    });
    await page.locator("#e2e-input").fill("typed-on-second-page");
    await page.locator("#e2e-page-button").click();

    const upload = await stopAndSend(page, api);
    const { json } = upload;
    expect(json).not.toContain("typed-on-second-page");
    expect(json).not.toContain("Masked secret");
    expect(json).not.toContain("Blocked secret");
    expect(json).toContain('"rr_width":"120px","rr_height":"48px"');
    expect(json).not.toContain("data-ff-widget");
    expect(json).not.toContain(PILL_NAME);
    expect(json).not.toContain("Recording resumed.");
    expect(json).not.toContain("Stop recording");
  });

  test("shows nothing and erases nothing on a page where narratedRecording is false, and resumes on the next", async ({
    page,
  }) => {
    const api = await stubWidgetApi(page);
    await recordTwoSeconds(page);

    await page.goto("/e2e/script-embed/second?narratedRecording=false");
    await expect(
      page.getByRole("button", { name: "Start feedback" }),
    ).toBeVisible();
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("group", { name: PILL_NAME })).toBeHidden();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(
      await page.evaluate(
        () =>
          (window as unknown as { microphoneStreams: MediaStream[] })
            .microphoneStreams.length,
      ),
    ).toBe(0);
    expect(await holdsNarratedRecording(page)).toBe(true);

    await page.getByRole("link", { name: "Pricing details" }).click();
    await page.waitForURL("**/e2e/script-embed/second");
    await expectResumed(page);

    const upload = await stopAndSend(page, api);
    expect(pageSessions(upload.events as Event[])).toEqual(["load", "load"]);
    expect(upload.audio).toHaveLength(2);
  });

  test("resumes after a detour through a page with no Widget, with a gap equal to the time away", async ({
    page,
  }) => {
    const api = await stubWidgetApi(page);
    await page.route("**/e2e/no-widget", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: "<!doctype html><title>No Widget</title><p>No Widget here.</p>",
      }),
    );
    const startedAt = await recordTwoSeconds(page);

    await page.goto("/e2e/no-widget");
    await page.waitForTimeout(2_000);
    await page.goto("/e2e/script-embed/second");
    await expect(page.getByRole("group", { name: PILL_NAME })).toBeVisible();
    const returnedAt = Date.now();
    await expectResumed(page);

    const upload = await stopAndSend(page, api);
    const events = upload.events as Event[];
    const [, second] = events.flatMap((event, index) =>
      event.type === 2 ? [index] : [],
    );
    if (second === undefined) throw new Error("No second page session");
    // The meta event that opens the page session shares the snapshot's instant.
    const before = events
      .slice(0, second)
      .filter(({ type }) => type !== 4)
      .at(-1);
    const snapshot = events[second];
    if (!before || !snapshot) throw new Error("No gap to measure");
    const gap = snapshot.timestamp - before.timestamp;
    expect(gap).toBeGreaterThanOrEqual(2_000);
    // Never more than the whole time from the start to the return.
    expect(gap).toBeLessThan(returnedAt - startedAt);

    const [first, resumed] = upload.data.audioSegments;
    if (!first || !resumed) throw new Error("Missing audio segments");
    expect(
      resumed.startedAt - (first.startedAt + first.durationMs),
    ).toBeGreaterThanOrEqual(2_000);
  });
});

const PAUSED_LINE = "Microphone paused. Answer your browser to continue.";

// The line beside the pill, not the live region that announces it.
function pausedLine(page: Page) {
  return page.getByText(PAUSED_LINE).and(page.locator(":not([role=status])"));
}

// From the next page on, the microphone request stays unanswered until the
// test answers it, as Firefox's prompt does when its first answer was not
// remembered.
function holdMicrophoneRequest(page: Page) {
  return page.addInitScript(() => {
    const devices = navigator.mediaDevices;
    const original = devices.getUserMedia.bind(devices);
    const held = window as unknown as {
      answerMicrophone: (allow: boolean) => void;
    };
    devices.getUserMedia = (constraints) =>
      new Promise((resolve, reject) => {
        held.answerMicrophone = (allow) => {
          if (allow) resolve(original(constraints));
          else reject(new DOMException("Blocked.", "NotAllowedError"));
        };
      });
  });
}

function answerMicrophone(page: Page, allow: boolean) {
  return page.evaluate(
    (answer) =>
      (
        window as unknown as { answerMicrophone: (allow: boolean) => void }
      ).answerMicrophone(answer),
    allow,
  );
}

// Arrives on the second page with the browser still asking: the pill and the
// paused line show, and the page is still recorded.
async function arriveWhileAsked(page: Page) {
  await holdMicrophoneRequest(page);
  await page.getByRole("link", { name: "Pricing details" }).click();
  await page.waitForURL("**/e2e/script-embed/second");
  const pill = page.getByRole("group", { name: PILL_NAME });
  await expect(pill).toBeVisible();
  await expect(pausedLine(page)).toBeVisible();
  // The clock runs on.
  await expect(pill.getByText(/^0:0[5-9]$/)).toBeVisible({ timeout: 5_000 });
  expect(
    await page.evaluate(() => document.activeElement === document.body),
  ).toBe(true);
  // Recorded while the browser asks.
  await page.locator("#page-title").click();
}

// A click recorded on the last page, after its full snapshot.
function clicksAfterLastSnapshot(events: Event[]) {
  const last = events.map(({ type }) => type).lastIndexOf(2);
  return events
    .slice(last)
    .filter(
      ({ type, data }) => type === 3 && data?.source === 2 && data.type === 2,
    ).length;
}

test.describe("a narrated Recording when the browser asks for the microphone again", () => {
  test.beforeEach(async ({ page, context, browserName }) => {
    if (browserName === "chromium") {
      await context.grantPermissions(["microphone"]);
    }
    await seedReviewerToken(page);
    await keepMicrophoneStreams(page);
  });

  test("records the page while asked, then resumes the voice as a second segment once allowed", async ({
    page,
  }) => {
    const api = await stubWidgetApi(page);
    await recordTwoSeconds(page);
    await arriveWhileAsked(page);

    await answerMicrophone(page, true);
    await expect(page.getByText("Recording resumed.")).toBeVisible();
    await expect(pausedLine(page)).toBeHidden();
    await page.waitForTimeout(1_500);

    const upload = await stopAndSend(page, api);
    expect(pageSessions(upload.events as Event[])).toEqual(["load", "load"]);
    expect(upload.audio).toHaveLength(2);
    expectSegmentsInOrder(upload.data.audioSegments);
    // The second segment starts at the answer, after the wait.
    const [first, second] = upload.data.audioSegments;
    if (!first || !second) throw new Error("Missing audio segments");
    expect(
      second.startedAt - (first.startedAt + first.durationMs),
    ).toBeGreaterThan(1_500);
  });

  test("stops when blocked at the prompt and sends the first page's audio only", async ({
    page,
  }) => {
    const api = await stubWidgetApi(page);
    await recordTwoSeconds(page);
    await arriveWhileAsked(page);

    await answerMicrophone(page, false);
    await expectStoppedCard(page);
    expect(await liveMicrophoneTracks(page)).toBe(0);

    const upload = await sendWhatWasCaptured(page, api);
    expect(upload.audio).toHaveLength(1);
    expect(pageSessions(upload.events as Event[])).toEqual(["load", "load"]);
  });

  test("gives an ordinary take when stopped while asked, its last page with no voice", async ({
    page,
  }) => {
    const api = await stubWidgetApi(page);
    await recordTwoSeconds(page);
    await arriveWhileAsked(page);

    const upload = await stopAndSend(page, api);
    expect(upload.audio).toHaveLength(1);
    expect(upload.data.audioSegments).toHaveLength(1);
    expect(pageSessions(upload.events as Event[])).toEqual(["load", "load"]);
    expect(clicksAfterLastSnapshot(upload.events as Event[])).toBeGreaterThan(
      0,
    );
    expect(upload.data.durationMs).toBeGreaterThanOrEqual(5_000);

    // Answered after the stop: the microphone is released at once.
    await answerMicrophone(page, true);
    await expect.poll(() => liveMicrophoneTracks(page)).toBe(0);
  });
});

// Safari keeps the page in its back/forward cache even while recording, and
// restores it with an ended microphone track. No browser under test does, so
// the page is hidden and shown again as restored by hand, its microphone
// ended in between.
function leaveAndRestoreFromCache(page: Page) {
  return page.evaluate(() => {
    window.dispatchEvent(
      new PageTransitionEvent("pagehide", { persisted: true }),
    );
    const { microphoneStreams } = window as unknown as {
      microphoneStreams: MediaStream[];
    };
    microphoneStreams
      .flatMap((stream) => stream.getAudioTracks())
      .forEach((track) => {
        track.stop();
        track.dispatchEvent(new Event("ended"));
      });
    return new Promise<void>((resolve) => {
      setTimeout(() => {
        window.dispatchEvent(
          new PageTransitionEvent("pageshow", { persisted: true }),
        );
        resolve();
      }, 500);
    });
  });
}

test.describe("a narrated Recording on a page restored from the back/forward cache", () => {
  test.beforeEach(async ({ page, context, browserName }) => {
    if (browserName === "chromium") {
      await context.grantPermissions(["microphone"]);
    }
    await seedReviewerToken(page);
    await keepMicrophoneStreams(page);
  });

  test("drops nothing while hidden, and goes on with a new segment, snapshot and back/forward marker", async ({
    page,
  }) => {
    const api = await stubWidgetApi(page);
    await recordTwoSeconds(page);
    // Recorded before the page is hidden.
    await page.locator("#page-title").click();

    await leaveAndRestoreFromCache(page);
    await expect(page.getByRole("group", { name: PILL_NAME })).toBeVisible();
    await expect(page.getByText("Recording resumed.")).toBeVisible();
    expect(
      await page.evaluate(() => document.activeElement === document.body),
    ).toBe(true);
    // The microphone was asked for again, with no gesture.
    expect(
      await page.evaluate(
        () =>
          (window as unknown as { microphoneStreams: MediaStream[] })
            .microphoneStreams.length,
      ),
    ).toBe(2);
    expect(await liveMicrophoneTracks(page)).toBe(1);
    await page.waitForTimeout(1_500);

    const upload = await stopAndSend(page, api);
    const events = upload.events as Event[];
    expect(pageSessions(events)).toEqual(["load", "back_forward"]);
    const restoredAt = events.map(({ type }) => type).lastIndexOf(2);
    expect(
      events
        .slice(0, restoredAt)
        .filter(
          ({ type, data }) =>
            type === 3 && data?.source === 2 && data.type === 2,
        ),
    ).not.toHaveLength(0);
    expect(upload.audio).toHaveLength(2);
    expectSegmentsInOrder(upload.data.audioSegments);
    expect(upload.data.durationMs).toBeGreaterThanOrEqual(4_000);
    await expect.poll(() => liveMicrophoneTracks(page)).toBe(0);
  });

  test("stops by itself when the microphone is refused at the restore, and sends what was captured", async ({
    page,
  }) => {
    const api = await stubWidgetApi(page);
    await recordTwoSeconds(page);
    await page.evaluate(() => {
      navigator.mediaDevices.getUserMedia = () =>
        Promise.reject(new DOMException("Refused.", "NotAllowedError"));
    });

    await leaveAndRestoreFromCache(page);
    await expectStoppedCard(page);
    expect(await liveMicrophoneTracks(page)).toBe(0);

    const upload = await sendWhatWasCaptured(page, api);
    expect(upload.audio).toHaveLength(1);
    expect(pageSessions(upload.events as Event[])).toEqual([
      "load",
      "back_forward",
    ]);
  });
});
