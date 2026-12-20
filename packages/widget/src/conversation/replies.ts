import type { Labels, Reply } from "@fasterfixes/core";

import { drawAttachmentTiles } from "./attachment-tiles.js";
import type { TilesInput } from "./attachment-tiles.js";
import { buildMarkdownNodes, describeReplyMarkdown } from "./reply-markdown.js";

type RepliesLabels = Pick<
  Labels,
  | "repliesTitle"
  | "noReplies"
  | "repliesLoading"
  | "repliesFailed"
  | "replyTime"
  | "retryButton"
  | "openAttachmentImage"
>;

function drawReply(
  document: Document,
  reply: Reply,
  labels: RepliesLabels,
  openImage: TilesInput["openImage"],
) {
  const entry = document.createElement("li");
  entry.className = "reply";
  entry.dataset.author = reply.author.kind;
  const meta = document.createElement("p");
  meta.className = "reply-meta";
  const author = document.createElement("span");
  author.textContent = reply.author.name;
  const date = new Date(reply.createdAt);
  const time = document.createElement("time");
  time.dateTime = reply.createdAt;
  time.title = date.toLocaleString();
  time.textContent = labels.replyTime(date);
  meta.append(author, ", ", time);
  entry.append(meta);
  // A Reply made of files alone has no text, only its tiles.
  if (reply.body) {
    const body = document.createElement("div");
    body.className = "reply-body";
    body.append(
      ...buildMarkdownNodes(document, describeReplyMarkdown(reply.body)),
    );
    entry.append(body);
  }
  const tiles = drawAttachmentTiles(document, reply.attachments, {
    labels,
    openImage,
  });
  if (tiles) entry.append(tiles);
  return entry;
}

/**
 * The Replies under the Feedback's card, as a chat: the team on the left, the
 * Reviewer on the right. A status line stands in while they load, when there
 * are none, and when they could not be read, with Retry. A Reply just sent
 * shows under any of these lines.
 */
export function createRepliesSection(
  document: Document,
  labels: RepliesLabels,
  onRetry: () => void,
  openImage: TilesInput["openImage"],
) {
  const section = document.createElement("section");
  section.className = "replies";
  const line = document.createElement("p");
  line.className = "replies-line";
  line.setAttribute("role", "status");
  const retry = document.createElement("button");
  retry.type = "button";
  retry.className = "action action-secondary";
  retry.textContent = labels.retryButton;
  retry.addEventListener("click", onRetry);
  const list = document.createElement("ol");
  list.className = "replies-list";
  list.setAttribute("aria-live", "polite");
  list.setAttribute("aria-label", labels.repliesTitle);
  section.append(line, list);

  function showLine(text: string, withRetry: boolean) {
    line.textContent = text;
    if (!withRetry) retry.remove();
    // Inserting it again would drop the focus it may hold.
    else if (!retry.isConnected) section.insertBefore(retry, list);
  }

  // Until a load succeeds, the list holds only the Replies just sent.
  let loaded = false;

  return {
    element: section,
    /** Forgets the Feedback's Replies, so the next one opened starts empty. */
    clear() {
      loaded = false;
      list.replaceChildren();
    },
    showLoading() {
      showLine(labels.repliesLoading, false);
    },
    /** Silent once the Replies were read: those shown are still good. */
    showFailed() {
      if (!loaded) showLine(labels.repliesFailed, true);
    },
    show(replies: readonly Reply[]) {
      loaded = true;
      showLine(
        replies.length === 0 ? labels.noReplies : labels.repliesTitle,
        false,
      );
      list.replaceChildren(
        ...replies.map((reply) =>
          drawReply(document, reply, labels, openImage),
        ),
      );
    },
    /** Adds the Reply just sent, before the Replies are read again. */
    append(reply: Reply) {
      if (loaded) showLine(labels.repliesTitle, false);
      list.append(drawReply(document, reply, labels, openImage));
    },
  };
}
