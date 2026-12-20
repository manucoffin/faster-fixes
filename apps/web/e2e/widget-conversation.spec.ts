import type { FeedbackItem, Reply, WidgetPosition } from "@fasterfixes/core";
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

import { seedReviewerToken } from "./reviewer-token";
import { stubWidgetApi } from "./widget-api-stub";
import type { ConversationAnswer } from "./widget-api-stub";

// The panel where a Reviewer reads and answers the Replies under their own
// Feedback, in the script embed.

const FEEDBACK_ID = "fb_own";
const COMMENT = "The heading is misaligned";
const REPLIES_FAILED = "The replies could not be loaded.";
const REPLY_FAILED = "Your reply was not sent. Try again.";
const UNAVAILABLE = "This feedback is no longer available.";

const TEAM_REPLY: Reply = {
  id: "reply_team",
  body: "Which browser is it?",
  author: { kind: "team", name: "Ana" },
  createdAt: "2026-01-05T09:00:00.000Z",
};

const POSITIONS: WidgetPosition[] = [
  "bottom-right",
  "bottom-left",
  "top-right",
  "top-left",
  "middle-right",
  "middle-left",
];

// Opens the fixture with the Reviewer's own Feedback pinned on its heading.
async function visit(
  page: Page,
  {
    position = "bottom-right",
    replies = [],
  }: { position?: WidgetPosition; replies?: Reply[] } = {},
) {
  const { baseURL } = test.info().project.use;
  const url = new URL(`/e2e/script-embed?position=${position}`, baseURL).href;
  const feedback: FeedbackItem = {
    id: FEEDBACK_ID,
    status: "new",
    comment: COMMENT,
    pageUrl: url,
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
    own: true,
  };
  const api = await stubWidgetApi(page, {
    config: {
      enabled: true,
      branding: false,
      conversationOffered: true,
      attachmentsOffered: true,
    },
    feedback: [feedback],
    replies: { [FEEDBACK_ID]: replies },
  });
  await seedReviewerToken(page);
  await page.goto(url);
  return api;
}

async function openPanel(page: Page) {
  await page.getByRole("button", { name: `Feedback: ${COMMENT}` }).click();
  const panel = page.getByRole("dialog", { name: "Your feedback" });
  await expect(panel).toBeVisible();
  return {
    panel,
    field: panel.getByRole("textbox", { name: "Write a reply" }),
    send: panel.getByRole("button", { name: "Send reply" }),
    retry: panel.getByRole("button", { name: "Retry" }),
    removeFile: panel.getByRole("button", { name: /^Remove / }),
    replies: panel.getByRole("list", { name: "Replies" }).getByRole("listitem"),
  };
}

// Picks one text file per name and waits until the accepted ones are stored.
async function attachFiles(page: Page, panel: Locator, names: string[]) {
  const picking = page.waitForEvent("filechooser");
  await panel.getByRole("button", { name: "Attach files" }).click();
  const chooser = await picking;
  await chooser.setFiles(
    names.map((name) => ({
      name,
      mimeType: "text/plain",
      buffer: Buffer.from(name),
    })),
  );
  // It waits for every upload.
  await expect(panel.getByRole("button", { name: "Send reply" })).toBeEnabled();
}

// An answer the stub keeps a request waiting for, until `release` gives it.
function holdAnswer() {
  let release: (answer: ConversationAnswer) => void = () => undefined;
  const held = new Promise<ConversationAnswer>((resolve) => {
    release = resolve;
  });
  return { held, release };
}

test.describe("a Reply that cannot be sent", () => {
  test("closes the panel and says so when the Feedback is gone", async ({
    page,
  }) => {
    const api = await visit(page);
    const { panel, field, send } = await openPanel(page);
    api.answerConversation({ createReply: 404 });

    await field.fill("It still happens.");
    await send.click();

    await expect(panel).toBeHidden();
    // The visible line, then the live region that announces it.
    await expect(
      page.getByText(UNAVAILABLE).and(page.locator(":not([role=status])")),
    ).toBeVisible();
    await expect(
      page.getByRole("status").filter({ hasText: UNAVAILABLE }),
    ).toHaveCount(1);
  });

  test("keeps the text and the file for another try when the server fails", async ({
    page,
  }) => {
    const api = await visit(page);
    const { panel, field, send, removeFile } = await openPanel(page);
    api.answerConversation({ createReply: 500 });

    await field.fill("It still happens.");
    await attachFiles(page, panel, ["trace.txt"]);
    await send.click();

    await expect(panel.getByText(REPLY_FAILED)).toBeVisible();
    await expect(field).toHaveValue("It still happens.");
    await expect(removeFile).toHaveAccessibleName("Remove trace.txt");
    await expect(send).toBeEnabled();
  });

  test("locks its files while it sends, then sends only those left", async ({
    page,
  }) => {
    const api = await visit(page);
    const { panel, field, send, removeFile } = await openPanel(page);
    const { held, release } = holdAnswer();
    api.answerConversation({ createReply: held });

    await field.fill("Two traces.");
    await attachFiles(page, panel, ["first.txt", "second.txt"]);
    await send.click();

    await expect.poll(() => api.postedReplies()).toHaveLength(1);
    await expect(removeFile).toHaveCount(2);
    await expect(removeFile.first()).toBeDisabled();
    await expect(removeFile.last()).toBeDisabled();

    release(500);
    await expect(panel.getByText(REPLY_FAILED)).toBeVisible();
    await expect(removeFile.first()).toBeEnabled();
    await expect(removeFile.last()).toBeEnabled();

    api.answerConversation({ createReply: "ok" });
    await panel.getByRole("button", { name: "Remove first.txt" }).click();
    await expect(removeFile).toHaveCount(1);
    await send.click();

    await expect.poll(() => api.postedReplies()).toHaveLength(2);
    expect(api.postedReplies()[1]).toEqual({
      body: "Two traces.",
      attachments: ["second.txt"],
    });
  });
});

test.describe("Replies that cannot be loaded", () => {
  // The read that follows a Reply, once the server failed it.
  function waitForFailedRead(page: Page) {
    return page.waitForResponse(
      (response) =>
        response.url().endsWith(`/${FEEDBACK_ID}/replies`) &&
        response.request().method() === "GET" &&
        response.status() === 500,
    );
  }

  test("keep their line and Retry above a Reply just sent, until Retry reads them all", async ({
    page,
  }) => {
    const api = await visit(page, { replies: [TEAM_REPLY] });
    api.answerConversation({ getReplies: 500 });
    const { panel, field, send, retry, replies } = await openPanel(page);
    const failedLine = panel.getByText(REPLIES_FAILED);
    await expect(failedLine).toBeVisible();

    const reread = waitForFailedRead(page);
    await field.fill("Firefox, on Linux.");
    await send.click();
    await reread;

    await expect(replies).toHaveText([/Firefox, on Linux\./]);
    await expect(failedLine).toBeVisible();
    await expect(retry).toBeVisible();

    api.answerConversation({ getReplies: "ok" });
    await retry.click();

    await expect(replies).toHaveText([
      /Which browser is it\?/,
      /Firefox, on Linux\./,
    ]);
    await expect(failedLine).toBeHidden();
    await expect(retry).toBeHidden();
  });

  test("say so under a Reply sent before the first read answered", async ({
    page,
  }) => {
    const api = await visit(page, { replies: [TEAM_REPLY] });
    api.answerConversation({ getReplies: holdAnswer().held });
    const { panel, field, send, retry, replies } = await openPanel(page);
    await expect(panel.getByText("Loading replies…")).toBeVisible();
    await expect.poll(() => api.requestsTo("GET", /\/replies$/).length).toBe(1);

    // Only the read after the Reply fails; the first is still unanswered.
    api.answerConversation({ getReplies: 500 });
    const reread = waitForFailedRead(page);
    await field.fill("Firefox, on Linux.");
    await send.click();
    await reread;

    await expect(panel.getByText(REPLIES_FAILED)).toBeVisible();
    await expect(retry).toBeVisible();
    await expect(replies).toHaveText([/Firefox, on Linux\./]);
  });
});

test.describe("the reply field above an on-screen keyboard", () => {
  const SCREEN = { width: 375, height: 667 };
  // What the keyboard leaves of the screen.
  const VISIBLE_HEIGHT = 340;
  const FIVE_FILES = ["1.txt", "2.txt", "3.txt", "4.txt", "5.txt"];

  test.use({ viewport: SCREEN });

  // The keyboard shrinks the visual viewport and leaves the layout one alone.
  function openKeyboard(page: Page) {
    return page.evaluate((height) => {
      const { visualViewport } = window;
      if (!visualViewport) throw new Error("No visual viewport");
      Object.defineProperty(visualViewport, "height", {
        configurable: true,
        get: () => height,
      });
      visualViewport.dispatchEvent(new Event("resize"));
    }, VISIBLE_HEIGHT);
  }

  // The sides on which `inner` leaves `panel` or the visible part of the page.
  async function findSidesCut(inner: Locator, panel: Locator) {
    const box = await inner.boundingBox();
    const panelBox = await panel.boundingBox();
    if (!box || !panelBox) return ["not rendered"];
    const right = Math.min(panelBox.x + panelBox.width, SCREEN.width);
    const bottom = Math.min(panelBox.y + panelBox.height, VISIBLE_HEIGHT);
    return [
      ...(box.x < Math.max(panelBox.x, 0) ? ["left"] : []),
      ...(box.y < Math.max(panelBox.y, 0) ? ["top"] : []),
      ...(box.x + box.width > right ? ["right"] : []),
      ...(box.y + box.height > bottom ? ["bottom"] : []),
    ];
  }

  async function expectComposerInSight({
    panel,
    field,
    send,
  }: Record<"panel" | "field" | "send", Locator>) {
    await expect
      .poll(async () => ({
        field: await findSidesCut(field, panel),
        send: await findSidesCut(send, panel),
      }))
      .toEqual({ field: [], send: [] });
    await expect(field).toBeVisible();
    await expect(send).toBeVisible();
  }

  for (const position of POSITIONS) {
    test(`stays in sight with five files (${position})`, async ({ page }) => {
      await visit(page, { position });
      const conversation = await openPanel(page);
      await attachFiles(page, conversation.panel, FIVE_FILES);
      await expect(conversation.removeFile).toHaveCount(5);

      await openKeyboard(page);

      await expectComposerInSight(conversation);
    });
  }

  // The least room: the panel starts under the toolbar.
  test("stays in sight with five files and a refused one (top-right)", async ({
    page,
  }) => {
    await visit(page, { position: "top-right" });
    const conversation = await openPanel(page);
    await attachFiles(page, conversation.panel, [...FIVE_FILES, "6.txt"]);
    await expect(conversation.removeFile).toHaveCount(5);
    await expect(
      conversation.panel.getByText("You can attach up to 5 files."),
    ).toBeVisible();

    await openKeyboard(page);

    await expectComposerInSight(conversation);
  });
});
