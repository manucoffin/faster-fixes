import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { NARRATED_RECORDING_PATH } from "./recording-upload";
import type { WidgetApiStub } from "./widget-api-stub";

export const PILL_NAME = "Recording the page and your voice";

// Stops the Recording, sends it and answers with its upload.
export async function stopAndSend(page: Page, api: WidgetApiStub) {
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

// Holds the next uploads until the returned function is called.
export async function holdUploads(page: Page) {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(`**${NARRATED_RECORDING_PATH}*`, async (route) => {
    await held;
    await route.fallback();
  });
  return release;
}

// The focus stays where the page had it: a card or line that came by itself
// never takes it into the Widget.
export async function expectFocusOnPage(page: Page) {
  expect(
    await page.evaluate(
      (host) => document.activeElement?.closest(host) ?? null,
      "[data-ff-widget]",
    ),
  ).toBeNull();
}
