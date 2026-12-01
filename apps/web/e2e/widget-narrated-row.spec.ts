import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import type { FeedbackItem } from "@fasterfixes/core";

import { seedReviewerToken } from "./reviewer-token";
import { stubWidgetApi } from "./widget-api-stub";

const NARRATED_ID = "e2e-narrated";
const FEEDBACK_PATH = `/api/v1/feedback/${NARRATED_ID}`;

// The page a Recording started on; the row behaves the same on any page.
const STARTED_ON = "http://localhost:3100/";

const EMBEDS = [
  { name: "script embed", path: "/e2e/script-embed" },
  { name: "React Embed", path: "/login" },
];

// A sent narrated Recording, as the list route answers it: no Selection, no pin.
function narratedItem(pageUrl: string, comment: string): FeedbackItem {
  return {
    id: NARRATED_ID,
    status: "new",
    comment,
    pageUrl,
    clickX: null,
    clickY: null,
    selector: null,
    screenshotUrl: null,
    reviewer: { id: "e2e-reviewer", name: "E2E Reviewer" },
    createdAt: new Date().toISOString(),
    metadata: null,
    narratedRecording: { durationMs: 102_000 },
  };
}

async function openList(page: Page) {
  await page.getByRole("button", { name: "Start feedback" }).click();
  await page.getByRole("button", { name: "Show feedback list" }).click();
}

function sentComments(requests: { body: Buffer | null }[]) {
  return requests.map(
    (request) =>
      (JSON.parse(request.body?.toString() ?? "{}") as { comment: string })
        .comment,
  );
}

for (const embed of EMBEDS) {
  test.describe(`narrated Recording list row (${embed.name})`, () => {
    test.beforeEach(async ({ page }) => {
      // The app's auth client asks for a session on load.
      await page.route("**/api/auth/get-session", (route) =>
        route.fulfill({ contentType: "application/json", body: "null" }),
      );
      await seedReviewerToken(page);
    });

    test("opens the popover from the row of another page's Feedback, and edits the note", async ({
      page,
    }) => {
      // Started on another page: the row opens the popover here, with no navigation.
      const api = await stubWidgetApi(page, {
        feedback: [
          narratedItem(`${STARTED_ON}elsewhere`, "The total is wrong."),
        ],
      });
      await page.goto(embed.path);
      const startedOn = page.url();
      await openList(page);

      await page.getByRole("button", { name: /^The total is wrong\./ }).click();
      await expect(page.getByText("E2E Reviewer")).toBeVisible();
      expect(page.url()).toBe(startedOn);
      await expect(page.locator("[data-ff-pin-id]")).toHaveCount(0);

      await page.getByRole("button", { name: "Edit" }).click();
      const note = page.getByRole("textbox", { name: "Add a note (optional)" });
      await expect(note).toHaveValue("The total is wrong.");
      await note.fill("The total ignores the discount.");
      await page.getByRole("button", { name: "Save" }).click();

      await expect(
        page.getByRole("button", { name: /^The total ignores the discount\./ }),
      ).toBeVisible();
      expect(sentComments(api.requestsTo("PUT", FEEDBACK_PATH))).toEqual([
        "The total ignores the discount.",
      ]);
    });

    test("clears the note, then the row reads the fallback label, and adds one again", async ({
      page,
    }) => {
      const api = await stubWidgetApi(page, {
        feedback: [narratedItem(STARTED_ON, "The total is wrong.")],
      });
      await page.goto(embed.path);
      await openList(page);

      await page.getByRole("button", { name: /^The total is wrong\./ }).click();
      await page.getByRole("button", { name: "Edit" }).click();
      await page
        .getByRole("textbox", { name: "Add a note (optional)" })
        .fill("");
      const save = page.getByRole("button", { name: "Save" });
      await expect(save).toBeEnabled();
      await save.click();

      const fallback = page.getByRole("button", {
        name: /^Recording, 1 min 42 s/,
      });
      await expect(fallback).toBeVisible();

      await fallback.click();
      await page.getByRole("button", { name: "Edit" }).click();
      await page
        .getByRole("textbox", { name: "Add a note (optional)" })
        .fill("Checkout, second step.");
      await page.getByRole("button", { name: "Save" }).click();
      await expect(
        page.getByRole("button", { name: /^Checkout, second step\./ }),
      ).toBeVisible();

      expect(sentComments(api.requestsTo("PUT", FEEDBACK_PATH))).toEqual([
        "",
        "Checkout, second step.",
      ]);
    });

    test("deletes the Feedback from the popover, and it leaves the list", async ({
      page,
    }) => {
      const api = await stubWidgetApi(page, {
        feedback: [narratedItem(STARTED_ON, "")],
      });
      await page.goto(embed.path);
      await openList(page);

      await page
        .getByRole("button", { name: /^Recording, 1 min 42 s/ })
        .click();
      await page.getByRole("button", { name: "Delete" }).click();
      await expect(page.getByText("Delete this feedback?")).toBeVisible();
      await page.getByRole("button", { name: "Delete" }).click();

      await expect(
        page.getByRole("button", { name: /^Recording, 1 min 42 s/ }),
      ).toHaveCount(0);
      await expect(page.getByText("No feedback on this page")).toBeVisible();
      expect(api.requestsTo("DELETE", FEEDBACK_PATH)).toHaveLength(1);
    });

    test("is operable keyboard-only, with focus back on the row", async ({
      page,
    }) => {
      const api = await stubWidgetApi(page, {
        feedback: [narratedItem(STARTED_ON, "The total is wrong.")],
      });
      await page.goto(embed.path);
      await openList(page);

      const row = page.getByRole("button", { name: /^The total is wrong\./ });
      await row.focus();
      await page.keyboard.press("Enter");
      const edit = page.getByRole("button", { name: "Edit" });
      await expect(edit).toBeFocused();

      await page.keyboard.press("Escape");
      await expect(edit).toBeHidden();
      await expect(row).toBeFocused();

      await page.keyboard.press("Enter");
      await expect(edit).toBeFocused();
      await page.keyboard.press("Enter");
      const note = page.getByRole("textbox", { name: "Add a note (optional)" });
      await expect(note).toBeFocused();
      await page.keyboard.press("ControlOrMeta+a");
      await page.keyboard.type("Typed from the keyboard.");
      // Cancel, then Save.
      await page.keyboard.press("Tab");
      await page.keyboard.press("Tab");
      await expect(page.getByRole("button", { name: "Save" })).toBeFocused();
      await page.keyboard.press("Enter");

      const edited = page.getByRole("button", {
        name: /^Typed from the keyboard\./,
      });
      await expect(edited).toBeFocused();
      expect(sentComments(api.requestsTo("PUT", FEEDBACK_PATH))).toEqual([
        "Typed from the keyboard.",
      ]);
    });

    test("closes with the list", async ({ page }) => {
      await stubWidgetApi(page, {
        feedback: [narratedItem(STARTED_ON, "The total is wrong.")],
      });
      await page.goto(embed.path);
      await openList(page);

      await page.getByRole("button", { name: /^The total is wrong\./ }).click();
      const edit = page.getByRole("button", { name: "Edit" });
      await expect(edit).toBeVisible();
      await page.getByRole("button", { name: "Hide feedback list" }).click();
      await expect(edit).toHaveCount(0);
    });
  });
}
