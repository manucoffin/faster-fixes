import type { FeedbackItem } from "@fasterfixes/core";
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

/** A Feedback the API already holds, pinned on the page's heading. */
export function stubbedItem(
  pageUrl: string,
  overrides: Partial<FeedbackItem> = {},
): FeedbackItem {
  return {
    id: "fb_stubbed",
    status: "new",
    comment: "The heading is misaligned",
    pageUrl,
    clickX: 10,
    clickY: 10,
    selector: "h1",
    screenshotUrl: null,
    reviewer: { id: "e2e-reviewer", name: "E2E Reviewer" },
    createdAt: new Date().toISOString(),
    metadata: {
      pinAnchor: { x: 0.5, y: 0.5 },
      pinPlacement: { mode: "document", targetKind: "normal" },
    },
    ...overrides,
  };
}

/** Comments on the element `target` matches and waits for its pin. */
export async function createFeedback(
  page: Page,
  comment: string,
  target = "h1",
) {
  await page.getByRole("button", { name: "Start feedback" }).click();
  await page.locator(target).click();
  await page.getByPlaceholder("Describe the issue...").fill(comment);
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(
    page.getByRole("button", { name: `Feedback: ${comment}` }),
  ).toBeVisible();
}
