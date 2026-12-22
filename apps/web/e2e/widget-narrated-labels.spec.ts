import { expect, test } from "@playwright/test";
import type { BrowserContext, Locator, Page } from "@playwright/test";

import type { LabelledEmbed } from "./labelled-embeds";
import {
  ANGULAR_EMBED,
  REACT_EMBED,
  SCRIPT_EMBED,
  SVELTE_EMBED,
  VUE_EMBED,
} from "./labelled-embeds";
import { answerMicrophone, holdMicrophoneRequest } from "./microphone-prompt";
import { readNarratedStoreNote } from "./narrated-store-note";
import { NARRATED_RECORDING_PATH } from "./recording-upload";
import { seedReviewerToken } from "./reviewer-token";
import { stubWidgetApi } from "./widget-api-stub";
import type { WidgetApiStub } from "./widget-api-stub";
import {
  expectNoDefaultLabel,
  FUNCTION_LABEL_PREFIXES as PREFIX,
  LABEL_OVERRIDES as LABEL,
  seedLabelOverrides,
} from "./widget-labels";

// The microphone is the browser's fake device, set up in the Playwright config.

// Long enough to stop by hand, short enough that the time left shows at once.
const CONFIG = {
  enabled: true,
  branding: true,
  narratedRecordingOffered: true,
  narratedRecordingMaxDurationSeconds: 16,
};

const whole = (prefix: string) => new RegExp(`^${prefix}\\d+$`);

// Holds every microphone request until `openMicrophone`, so the card shown
// while the browser asks can be read.
function gateMicrophone(page: Page) {
  return page.addInitScript(() => {
    const devices = navigator.mediaDevices as MediaDevices | undefined;
    if (!devices) return;
    const gated = window as unknown as { microphoneGate?: Promise<void> };
    const original = devices.getUserMedia.bind(devices);
    devices.getUserMedia = async (constraints) => {
      await gated.microphoneGate;
      return original(constraints);
    };
  });
}

function closeMicrophone(page: Page) {
  return page.evaluate(() => {
    const gated = window as unknown as {
      microphoneGate?: Promise<void>;
      openMicrophone?: () => void;
    };
    gated.microphoneGate = new Promise((resolve) => {
      gated.openMicrophone = resolve;
    });
  });
}

function openMicrophone(page: Page) {
  return page.evaluate(() =>
    (window as unknown as { openMicrophone: () => void }).openMicrophone(),
  );
}

// Holds the next uploads until the returned function is called.
async function holdUploads(page: Page) {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(`**${NARRATED_RECORDING_PATH}*`, async (route) => {
    await held;
    await route.fallback();
  });
  return release;
}

async function openStartCard(page: Page) {
  await page.getByRole("button", { name: LABEL.startFeedback }).click();
  await page.getByRole("button", { name: LABEL.narratedStart }).click();
  return page.getByRole("dialog", { name: LABEL.narratedStart });
}

/**
 * Walks the control, the card before the start, the card while the browser
 * asks, the pill, the send card in each of its states, the list row, and the
 * refused and unavailable cards, failing on any default label.
 */
async function expectNarratedLabelsEverywhere(
  page: Page,
  context: BrowserContext,
  api: WidgetApiStub,
) {
  await page.getByRole("button", { name: LABEL.startFeedback }).click();
  await expect(
    page.getByRole("button", { name: LABEL.narratedStart }),
  ).toBeVisible();
  await expectNoDefaultLabel(page);

  await page.getByRole("button", { name: LABEL.narratedStart }).click();
  const intro = page.getByRole("dialog", { name: LABEL.narratedStart });
  await expect(intro.getByText(LABEL.narratedConsent)).toBeVisible();
  await expect(intro.getByText(`${PREFIX.narratedLimits}1`)).toBeVisible();
  await expectNoDefaultLabel(page);

  // Not granted yet: a refusal.
  await intro.getByRole("button", { name: LABEL.narratedStartButton }).click();
  const refused = page.getByRole("dialog", {
    name: LABEL.narratedMicrophoneRefusedTitle,
  });
  await expect(
    refused.getByText(LABEL.narratedMicrophoneRefused),
  ).toBeVisible();
  await expect(
    refused.getByRole("button", { name: LABEL.narratedCommentInstead }),
  ).toBeVisible();
  await expectNoDefaultLabel(page);

  await context.grantPermissions(["microphone"]);
  await closeMicrophone(page);
  await refused.getByRole("button", { name: LABEL.retryButton }).click();
  const prompt = page.getByRole("dialog", {
    name: LABEL.narratedMicrophonePromptTitle,
  });
  await expect(prompt.getByText(LABEL.narratedMicrophonePrompt)).toBeVisible();
  await expectNoDefaultLabel(page);
  await openMicrophone(page);

  const pill = page.getByRole("group", { name: LABEL.narratedStatus });
  await expect(pill).toBeVisible();
  await expect(page.getByText(whole(PREFIX.narratedTimeLeft))).toBeVisible();
  await pill.getByRole("button", { name: LABEL.narratedDiscard }).click();
  await expect(
    pill.getByRole("button", { name: LABEL.narratedDiscardConfirm }),
  ).toBeVisible();
  await expectNoDefaultLabel(page);
  await pill.getByRole("button", { name: LABEL.narratedStop }).click();

  const ready = page.getByRole("dialog", { name: LABEL.narratedReadyTitle });
  await expect(ready.getByText(whole(PREFIX.narratedDuration))).toBeVisible();
  await expect(
    ready.getByPlaceholder(LABEL.narratedNotePlaceholder),
  ).toBeVisible();
  await expect(
    ready.getByRole("button", { name: LABEL.narratedRecordAgain }),
  ).toBeVisible();
  await ready
    .getByRole("button", { name: LABEL.narratedDiscardButton })
    .click();
  await expect(
    ready.getByRole("button", { name: LABEL.narratedDiscardConfirm }),
  ).toBeVisible();
  await expectNoDefaultLabel(page);

  api.answerNarratedRecording("failed");
  const release = await holdUploads(page);
  await ready.getByRole("button", { name: LABEL.narratedSendButton }).click();
  await expect(ready.getByText(`${PREFIX.narratedSending}0`)).toBeVisible();
  await expect(ready.getByText(LABEL.narratedKeepPageOpen)).toBeVisible();
  await expectNoDefaultLabel(page);
  release();

  const failed = page.getByRole("dialog", {
    name: LABEL.narratedSendFailedTitle,
  });
  await expect(failed.getByText(LABEL.narratedKeptLocally)).toBeVisible();
  await failed
    .getByRole("button", { name: LABEL.narratedDiscardButton })
    .click();
  await expect(
    failed.getByRole("button", { name: LABEL.narratedDiscardConfirm }),
  ).toBeVisible();
  await expectNoDefaultLabel(page);

  api.answerNarratedRecording("stored");
  await failed.getByRole("button", { name: LABEL.retryButton }).click();
  const sent = page.getByRole("dialog", { name: LABEL.narratedSent });
  await expect(sent).toBeVisible();
  await expectNoDefaultLabel(page);
  await expect(sent).toBeHidden();

  // The row of a Feedback with no note.
  await page.getByRole("button", { name: LABEL.startFeedback }).click();
  await page.getByRole("button", { name: LABEL.showFeedbackList }).click();
  const row = page.getByRole("button", {
    name: new RegExp(
      `^${PREFIX.narratedFallbackTitle}${PREFIX.narratedDuration}\\d+`,
    ),
  });
  await expect(row).toBeVisible();
  await row.click();
  await expect(
    page.getByRole("button", { name: LABEL.editButton }),
  ).toBeVisible();
  await expectNoDefaultLabel(page);
  await page.getByRole("button", { name: LABEL.editButton }).click();
  await expect(
    page.getByRole("textbox", { name: LABEL.narratedNotePlaceholder }),
  ).toBeVisible();
  await expectNoDefaultLabel(page);
  await page.getByRole("button", { name: LABEL.cancelButton }).click();
  await page.getByRole("button", { name: LABEL.exitFeedbackMode }).click();

  // Stopped at the limit, then refused for the Plan.
  api.answerConfig({ ...CONFIG, narratedRecordingMaxDurationSeconds: 2 });
  api.answerNarratedRecording("plan-refused");
  const again = await openStartCard(page);
  await again.getByRole("button", { name: LABEL.narratedStartButton }).click();
  const stopped = page.getByRole("dialog", {
    name: LABEL.narratedStoppedTitle,
  });
  await expect(stopped.getByText(LABEL.narratedStoppedAtLimit)).toBeVisible({
    timeout: 10_000,
  });
  await expectNoDefaultLabel(page);
  await stopped.getByRole("button", { name: LABEL.narratedSendButton }).click();
  const planRefused = page.getByRole("dialog", {
    name: LABEL.narratedSendFailedTitle,
  });
  await expect(planRefused.getByText(LABEL.narratedPlanRefused)).toBeVisible();
  await expectNoDefaultLabel(page);
  await planRefused
    .getByRole("button", { name: LABEL.narratedDiscardButton })
    .click();
  await expect(planRefused).toBeHidden();

  // No longer offered at the start.
  api.answerConfig({ ...CONFIG, narratedRecordingOffered: false });
  const last = await openStartCard(page);
  await last.getByRole("button", { name: LABEL.narratedStartButton }).click();
  const unavailable = page.getByRole("dialog", {
    name: LABEL.narratedUnavailableTitle,
  });
  await expect(unavailable.getByText(LABEL.narratedUnavailable)).toBeVisible();
  await expectNoDefaultLabel(page);
  await unavailable
    .getByRole("button", { name: LABEL.narratedCommentInstead })
    .click();
  await expect(
    page.getByRole("button", { name: LABEL.exitFeedbackMode }),
  ).toBeVisible();
}

for (const embed of [
  SCRIPT_EMBED,
  REACT_EMBED,
  VUE_EMBED,
  ANGULAR_EMBED,
  SVELTE_EMBED,
]) {
  test(`narrated Recording labels replace every rendered and announced string (${embed.name})`, async ({
    page,
    context,
  }) => {
    test.setTimeout(60_000);
    const api = await stubWidgetApi(page, { config: CONFIG });
    await seedReviewerToken(page);
    await seedLabelOverrides(page);
    await gateMicrophone(page);
    await embed.open(page);

    await expectNarratedLabelsEverywhere(page, context, api);
  });
}

const PILL_NAME = "Recording the page and your voice";
const PAUSED_LINE = "Microphone paused. Answer your browser to continue.";

// Long enough that the time left never hides the line beside the pill.
const RESUME_CONFIG = { ...CONFIG, narratedRecordingMaxDurationSeconds: 120 };

// The line beside the pill, not the live region that announces it.
function lineBeside(page: Page, text: string) {
  return page.getByText(text).and(page.locator(":not([role=status])"));
}

// The focus stays where the page had it: a card or line that came by itself
// never takes it into the Widget.
async function expectFocusOnPage(page: Page) {
  expect(
    await page.evaluate(
      (host) => document.activeElement?.closest(host) ?? null,
      "[data-ff-widget]",
    ),
  ).toBeNull();
}

// Records, then stays long enough for the recorder to hand over its first
// timeslice before the page is left.
async function startRecording(page: Page) {
  const card = await openStartCard(page);
  await card.getByRole("button", { name: LABEL.narratedStartButton }).click();
  const pill = page.getByRole("group", { name: LABEL.narratedStatus });
  await expect(pill).toBeVisible();
  await page.waitForTimeout(1_500);
  return pill;
}

/**
 * Walks what a full page load can bring back: the unsent card, the resumed
 * pill, the line while the browser asks again and the card of a Recording
 * that could not go on, failing on any default label. Each opens by itself
 * and leaves the focus on the page.
 */
async function expectResumeLabelsEverywhere(page: Page, embed: LabelledEmbed) {
  const pill = await startRecording(page);
  await pill.getByRole("button", { name: LABEL.narratedStop }).click();
  const ready = page.getByRole("dialog", { name: LABEL.narratedReadyTitle });
  await ready
    .getByPlaceholder(LABEL.narratedNotePlaceholder)
    .fill("Une note gardée");

  await embed.reload(page);
  const unsent = page.getByRole("dialog", { name: LABEL.narratedUnsentTitle });
  await expect(unsent.getByText(whole(PREFIX.narratedDuration))).toBeVisible();
  await expect(
    unsent.getByPlaceholder(LABEL.narratedNotePlaceholder),
  ).toHaveValue("Une note gardée");
  await expect(
    unsent.getByRole("button", { name: LABEL.narratedSendButton }),
  ).toBeVisible();
  await expect(
    unsent.getByRole("button", { name: LABEL.closeButton }),
  ).toBeVisible();
  await expect(
    unsent.getByRole("button", { name: LABEL.narratedRecordAgain }),
  ).toHaveCount(0);
  await expectFocusOnPage(page);
  await expectNoDefaultLabel(page);
  await unsent
    .getByRole("button", { name: LABEL.narratedDiscardButton })
    .click();
  const confirmUnsent = unsent.getByRole("button", {
    name: LABEL.narratedDiscardConfirm,
  });
  await expect(confirmUnsent).toBeVisible();
  await expectNoDefaultLabel(page);
  await confirmUnsent.click();
  await expect(unsent).toBeHidden();

  await startRecording(page);
  await embed.reload(page);
  await expect(pill).toBeVisible();
  await expect(lineBeside(page, LABEL.narratedResumed)).toBeVisible();
  await expectFocusOnPage(page);
  await expectNoDefaultLabel(page);
  await pill.getByRole("button", { name: LABEL.narratedDiscard }).click();
  await expect(
    pill.getByRole("button", { name: LABEL.narratedDiscardConfirm }),
  ).toBeVisible();
  await expectNoDefaultLabel(page);

  await holdMicrophoneRequest(page);
  await embed.reload(page);
  await expect(pill).toBeVisible();
  await expect(lineBeside(page, LABEL.narratedMicrophonePaused)).toBeVisible();
  await expectFocusOnPage(page);
  await expectNoDefaultLabel(page);

  await answerMicrophone(page, false);
  const stopped = page.getByRole("dialog", {
    name: LABEL.narratedStoppedTitle,
  });
  await expect(
    stopped.getByText(LABEL.narratedStoppedOnPageLoad),
  ).toBeVisible();
  await expect(stopped.getByText(whole(PREFIX.narratedDuration))).toBeVisible();
  await expect(
    stopped.getByPlaceholder(LABEL.narratedNotePlaceholder),
  ).toBeVisible();
  await expect(
    stopped.getByRole("button", { name: LABEL.narratedSendCapturedButton }),
  ).toBeVisible();
  await expect(
    stopped.getByRole("button", { name: LABEL.narratedRecordAgain }),
  ).toHaveCount(0);
  await expectFocusOnPage(page);
  await expectNoDefaultLabel(page);
  await stopped
    .getByRole("button", { name: LABEL.narratedDiscardButton })
    .click();
  const confirmStopped = stopped.getByRole("button", {
    name: LABEL.narratedDiscardConfirm,
  });
  await expect(confirmStopped).toBeVisible();
  await expectNoDefaultLabel(page);
  await confirmStopped.click();
  await expect(stopped).toBeHidden();
}

for (const embed of [
  SCRIPT_EMBED,
  REACT_EMBED,
  VUE_EMBED,
  ANGULAR_EMBED,
  SVELTE_EMBED,
]) {
  test(`narrated Recording labels replace every string of the resume and the unsent Recording (${embed.name})`, async ({
    page,
    context,
  }) => {
    test.setTimeout(60_000);
    await context.grantPermissions(["microphone"]);
    await stubWidgetApi(page, { config: RESUME_CONFIG });
    await seedReviewerToken(page);
    await seedLabelOverrides(page);
    await embed.open(page);

    await expectResumeLabelsEverywhere(page, embed);
  });
}

// Moves the focus with `key` until `target` has it, as a keyboard user would.
// `steps` is larger from the top of a page, whose own controls come first.
async function pressUntilFocused(
  page: Page,
  key: string,
  target: Locator,
  steps = 6,
) {
  for (let step = 0; step < steps; step += 1) {
    if (await target.evaluate((element) => element.matches(":focus"))) return;
    await page.keyboard.press(key);
  }
  await expect(target).toBeFocused();
}

for (const embed of [
  { name: "script embed", path: "/e2e/script-embed", consentBanner: false },
  { name: "React Embed", path: "/login", consentBanner: true },
]) {
  test.describe(`narrated Recording from the keyboard (${embed.name})`, () => {
    // The app's cookie banner holds the focus until it is answered, as a
    // keyboard user would first.
    async function open(page: Page) {
      await page.goto(embed.path);
      if (embed.consentBanner) {
        await page.getByRole("button", { name: "Reject all" }).click();
      }
    }

    test.beforeEach(async ({ page }) => {
      // The app's auth client asks for a session on load.
      await page.route("**/api/auth/get-session", (route) =>
        route.fulfill({ contentType: "application/json", body: "null" }),
      );
      await seedReviewerToken(page);
    });

    // The floating button is focused directly: the page's own tab order
    // before it is not the Widget's.
    async function openStartCardByKeyboard(page: Page) {
      const trigger = page.getByRole("button", { name: "Start feedback" });
      await trigger.focus();
      await page.keyboard.press("Enter");
      await expect(
        page.getByRole("button", { name: "Exit feedback mode" }),
      ).toBeFocused();
      await pressUntilFocused(
        page,
        "Shift+Tab",
        page.getByRole("button", { name: "Record with your voice" }),
      );
      await page.keyboard.press("Enter");
      const card = page.getByRole("dialog", { name: "Record with your voice" });
      await expect(
        card.getByRole("button", { name: "Start recording" }),
      ).toBeFocused();
      return { trigger, card };
    }

    test("records, discards and sends with the keyboard only, the focus back on the button as each card closes", async ({
      page,
      context,
    }) => {
      await context.grantPermissions(["microphone"]);
      const api = await stubWidgetApi(page);
      await open(page);
      // The Widget keeps several live regions, empty until they speak.
      const announced = page
        .locator("[data-ff-widget]")
        .getByRole("status")
        .filter({ hasText: /\S/ });

      // Escape closes the card before the start.
      const { trigger, card } = await openStartCardByKeyboard(page);
      await page.keyboard.press("Escape");
      await expect(card).toBeHidden();
      await expect(trigger).toBeFocused();

      // The pill is announced and takes the focus; discard is asked twice.
      await openStartCardByKeyboard(page);
      await page.keyboard.press("Enter");
      const pill = page.getByRole("group", {
        name: "Recording the page and your voice",
      });
      await expect(
        pill.getByRole("button", { name: "Stop recording" }),
      ).toBeFocused();
      await expect(announced).toHaveText("Recording the page and your voice");
      await page.keyboard.press("Tab");
      await expect(
        pill.getByRole("button", { name: "Discard recording" }),
      ).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(
        pill.getByRole("button", { name: "Discard?" }),
      ).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(pill).toBeHidden();
      await expect(announced).toHaveCount(0);
      await expect(trigger).toBeFocused();

      // Stop, type a note, send.
      await openStartCardByKeyboard(page);
      await page.keyboard.press("Enter");
      await expect(
        pill.getByRole("button", { name: "Stop recording" }),
      ).toBeFocused();
      await page.keyboard.press("Enter");
      const ready = page.getByRole("dialog", { name: "Recording ready" });
      const send = ready.getByRole("button", { name: "Send" });
      await expect(send).toBeFocused();
      // Escape keeps the take.
      await page.keyboard.press("Escape");
      await expect(ready).toBeVisible();
      await pressUntilFocused(
        page,
        "Shift+Tab",
        ready.getByRole("textbox", { name: "Add a note (optional)" }),
      );
      await page.keyboard.type("Typed from the keyboard.");
      await pressUntilFocused(page, "Tab", send);
      await page.keyboard.press("Enter");

      const sent = page.getByRole("dialog", { name: "Recording sent." });
      await expect(sent.getByRole("button", { name: "Close" })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(sent).toBeHidden();
      await expect(trigger).toBeFocused();
      expect(api.narratedRecordings()).toHaveLength(1);
      expect(api.narratedRecordings()[0]?.data.comment).toBe(
        "Typed from the keyboard.",
      );
    });

    // Started from the keyboard, left long enough for the recorder to hand
    // over its first timeslice.
    async function recordByKeyboard(page: Page) {
      await openStartCardByKeyboard(page);
      await page.keyboard.press("Enter");
      const pill = page.getByRole("group", { name: PILL_NAME });
      await expect(
        pill.getByRole("button", { name: "Stop recording" }),
      ).toBeFocused();
      await page.waitForTimeout(1_500);
      return pill;
    }

    // From wherever the page left the focus, through the page's own
    // controls, as a keyboard user reaches the Widget after a load.
    function tabTo(page: Page, target: Locator) {
      return pressUntilFocused(page, "Tab", target, 40);
    }

    test("reaches the resumed pill and the unsent card from the keyboard, neither taking the focus from the page", async ({
      page,
      context,
    }) => {
      await context.grantPermissions(["microphone"]);
      await stubWidgetApi(page);
      await open(page);
      const pill = await recordByKeyboard(page);

      await page.reload();
      await expect(pill).toBeVisible();
      await expect(lineBeside(page, "Recording resumed.")).toBeVisible();
      await expectFocusOnPage(page);
      const stop = pill.getByRole("button", { name: "Stop recording" });
      await tabTo(page, stop);
      await page.keyboard.press("Tab");
      await expect(
        pill.getByRole("button", { name: "Discard recording" }),
      ).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(
        pill.getByRole("button", { name: "Discard?" }),
      ).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(stop).toBeFocused();
      await page.keyboard.press("Enter");

      const ready = page.getByRole("dialog", { name: "Recording ready" });
      await expect(ready.getByRole("button", { name: "Send" })).toBeFocused();
      await pressUntilFocused(
        page,
        "Shift+Tab",
        ready.getByRole("textbox", { name: "Add a note (optional)" }),
      );
      await page.keyboard.type("Typed before the reload.");
      // Each keystroke is written in turn: a reload at once would drop the last.
      await expect
        .poll(() => readNarratedStoreNote(page))
        .toBe("Typed before the reload.");

      // Offered by itself: the focus stays on the page; Close keeps it.
      await page.reload();
      const unsent = page.getByRole("dialog", {
        name: "A recording was not sent",
      });
      await expect(unsent).toBeVisible();
      await expectFocusOnPage(page);
      await expect(
        unsent.getByRole("textbox", { name: "Add a note (optional)" }),
      ).toHaveValue("Typed before the reload.");
      await tabTo(page, unsent.getByRole("button", { name: "Close" }));
      await page.keyboard.press("Enter");
      await expect(unsent).toBeHidden();

      // Offered again, then discarded, asked twice.
      await page.reload();
      await expect(unsent).toBeVisible();
      await expectFocusOnPage(page);
      await tabTo(page, unsent.getByRole("button", { name: "Discard" }));
      await page.keyboard.press("Enter");
      await expect(
        unsent.getByRole("button", { name: "Discard?" }),
      ).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(unsent).toBeHidden();
    });

    test("stops from the keyboard while the browser asks again, and sends the take", async ({
      page,
      context,
    }) => {
      await context.grantPermissions(["microphone"]);
      const api = await stubWidgetApi(page);
      await open(page);
      const pill = await recordByKeyboard(page);

      await holdMicrophoneRequest(page);
      await page.reload();
      await expect(lineBeside(page, PAUSED_LINE)).toBeVisible();
      await expectFocusOnPage(page);
      await tabTo(page, pill.getByRole("button", { name: "Stop recording" }));
      await page.keyboard.press("Enter");

      const ready = page.getByRole("dialog", { name: "Recording ready" });
      await expect(ready.getByRole("button", { name: "Send" })).toBeFocused();
      await page.keyboard.press("Enter");
      const sent = page.getByRole("dialog", { name: "Recording sent." });
      await expect(sent.getByRole("button", { name: "Close" })).toBeFocused();
      expect(api.narratedRecordings()).toHaveLength(1);
    });

    test("discards or sends what was captured from the keyboard once the prompt is blocked, the card leaving the focus on the page", async ({
      page,
      context,
    }) => {
      await context.grantPermissions(["microphone"]);
      const api = await stubWidgetApi(page);
      await open(page);
      await recordByKeyboard(page);

      await holdMicrophoneRequest(page);
      await page.reload();
      await expect(lineBeside(page, PAUSED_LINE)).toBeVisible();
      await answerMicrophone(page, false);
      const stopped = page.getByRole("dialog", { name: "Recording stopped" });
      await expect(
        stopped.getByText(
          "It stopped when the page changed and could not continue.",
        ),
      ).toBeVisible();
      await expectFocusOnPage(page);

      await tabTo(page, stopped.getByRole("button", { name: "Discard" }));
      await page.keyboard.press("Enter");
      await expect(
        stopped.getByRole("button", { name: "Discard?" }),
      ).toBeFocused();
      await pressUntilFocused(
        page,
        "Tab",
        stopped.getByRole("button", { name: "Send what was captured" }),
      );
      await page.keyboard.press("Enter");

      const sent = page.getByRole("dialog", { name: "Recording sent." });
      await expect(sent.getByRole("button", { name: "Close" })).toBeFocused();
      expect(api.narratedRecordings()).toHaveLength(1);
    });

    test("leaves the refused card for feedback mode from the keyboard, the focus on the toolbar", async ({
      page,
    }) => {
      await stubWidgetApi(page);
      await open(page);

      await openStartCardByKeyboard(page);
      await page.keyboard.press("Enter");
      const refused = page.getByRole("dialog", {
        name: "The microphone is off",
      });
      await expect(
        refused.getByRole("button", { name: "Retry" }),
      ).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(
        refused.getByRole("button", { name: "Comment on an element" }),
      ).toBeFocused();
      await page.keyboard.press("Enter");

      await expect(refused).toBeHidden();
      await expect(
        page.getByRole("button", { name: "Exit feedback mode" }),
      ).toBeFocused();
    });
  });
}
