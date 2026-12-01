import { expect, test } from "@playwright/test";

import { seedReviewerToken } from "./reviewer-token";
import { stubWidgetApi } from "./widget-api-stub";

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
