import type { FeedbackAttachment, FeedbackItem } from "@fasterfixes/core";

import { pagePath } from "../feedback-list.js";
import type { ConversationPanel, ConversationPanelInput } from "./contract.js";
import { CONVERSATION_CSS } from "./panel-styles.js";
import { placePanel } from "./placement.js";
import { createReplyComposer } from "./composer.js";
import { createFeedbackCard } from "./feedback-card.js";
import { createImageViewer } from "./image-viewer.js";
import { createRepliesSection } from "./replies.js";
import { describeStatus } from "./status.js";

const styled = new WeakSet<ShadowRoot>();

function adoptStyles(container: ShadowRoot) {
  if (styled.has(container)) return;
  styled.add(container);
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(CONVERSATION_CSS);
  container.adoptedStyleSheets = [...container.adoptedStyleSheets, sheet];
}

/**
 * The panel a Pin of the Reviewer's own Feedback, or its row, opens: the
 * Status, the page, and the Feedback's card with Edit and Delete. It docks
 * on the Widget's side and leaves the page usable, so a click on the page
 * never closes it; its close control and Escape do. Escape first leaves an
 * edit or a confirmation.
 */
export function createConversationPanel({
  document,
  container,
  labels,
  position,
  toolbar,
  createCloseIcon,
  loadReplies,
  sendReply,
  uploadAttachment,
  createRemoveIcon,
  saveFeedback,
  deleteFeedback,
  renderAttachmentChips,
  onClose,
  onGone,
}: ConversationPanelInput): ConversationPanel {
  adoptStyles(container);

  const panel = document.createElement("div");
  panel.className = "conversation";
  panel.setAttribute("part", "conversation");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "false");
  panel.setAttribute("aria-label", labels.conversationTitle);
  // The focus lands on the panel, not on a field, so a phone keeps its keyboard closed.
  panel.tabIndex = -1;

  const header = document.createElement("header");
  header.className = "conversation-header";
  const dot = document.createElement("span");
  dot.className = "status-dot";
  const status = document.createElement("span");
  status.className = "conversation-status";
  const path = document.createElement("span");
  path.className = "conversation-path";
  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.className = "icon-action";
  closeButton.setAttribute("aria-label", labels.closeButton);
  closeButton.appendChild(createCloseIcon());
  header.append(dot, status, path, closeButton);

  const viewer = createImageViewer(document, { labels, createCloseIcon });
  const openImage = (attachment: FeedbackAttachment, tile: HTMLElement) =>
    viewer.open(panel, attachment, tile);

  const scroll = document.createElement("div");
  scroll.className = "conversation-scroll";
  const card = createFeedbackCard(document, {
    labels,
    saveFeedback,
    deleteFeedback,
    renderAttachmentChips,
    // Its Pin went with the Feedback, so the focus falls back to the toolbar.
    onDeleted: () => dismiss(),
    openImage,
  });
  const replies = createRepliesSection(
    document,
    labels,
    () => {
      // The Retry control leaves the page; the focus stays in the panel.
      panel.focus();
      readReplies();
    },
    openImage,
  );
  scroll.append(card.element, replies.element);
  const composer = createReplyComposer({
    document,
    container,
    labels,
    sendReply,
    uploadAttachment,
    createRemoveIcon,
    onSent(feedbackId, reply) {
      if (item?.id !== feedbackId) return;
      replies.append(reply);
      scroll.scrollTop = scroll.scrollHeight;
      // Picks up what the team wrote meanwhile, without the loading line.
      readReplies(true);
    },
  });
  panel.append(header, scroll, composer.element);

  // A file dropped anywhere on the panel joins the Reply, even during an
  // edit of the Feedback; the browser never opens it in place of the page.
  panel.addEventListener("dragover", (event) => {
    const transfer = event.dataTransfer;
    if (!transfer?.types.includes("Files")) return;
    event.preventDefault();
    transfer.dropEffect = composer.takesFiles ? "copy" : "none";
  });
  panel.addEventListener("drop", (event) => {
    const transfer = event.dataTransfer;
    if (!transfer?.types.includes("Files")) return;
    event.preventDefault();
    composer.addFiles(Array.from(transfer.files));
  });

  let item: FeedbackItem | null = null;
  let returnFocus: (() => void) | null = null;
  let listening: AbortController | null = null;
  let observer: ResizeObserver | null = null;
  // Counts the reads, the openings and the closings: an answer for a read
  // since superseded, or for a panel closed or moved on, is dropped.
  let repliesRequest = 0;

  function readReplies(quiet = false) {
    if (!item) return;
    const request = ++repliesRequest;
    if (!quiet) replies.showLoading();
    loadReplies(item.id).then(
      (list) => {
        if (request !== repliesRequest) return;
        replies.show(list);
        // Opens on the latest Reply, or on the Feedback when there is none.
        scroll.scrollTop = list.length > 0 ? scroll.scrollHeight : 0;
      },
      () => {
        // A quiet read keeps the Replies shown, the one just sent included.
        if (request !== repliesRequest || quiet) return;
        replies.showFailed();
      },
    );
  }

  function render() {
    if (!item) return;
    const { color, word } = describeStatus(item.status, labels);
    dot.style.backgroundColor = color;
    status.textContent = word;
    path.textContent = pagePath(item.pageUrl);
    path.title = item.pageUrl;
  }

  function place() {
    const view = document.defaultView;
    if (!view) return;
    const visible = view.visualViewport;
    const { side, inset, width, top, height } = placePanel(
      position,
      toolbar.getBoundingClientRect(),
      {
        width: view.innerWidth,
        visibleTop: visible?.offsetTop ?? 0,
        visibleHeight: visible?.height ?? view.innerHeight,
      },
    );
    panel.dataset.side = side;
    panel.style.left = side === "left" ? `${inset}px` : "";
    panel.style.right = side === "right" ? `${inset}px` : "";
    panel.style.width = `${width}px`;
    panel.style.top = `${top}px`;
    panel.style.height = `${height}px`;
  }

  function close() {
    repliesRequest++;
    listening?.abort();
    listening = null;
    viewer.close();
    observer?.disconnect();
    observer = null;
    panel.remove();
    composer.hide();
    card.clear();
    item = null;
    returnFocus = null;
  }

  function dismiss() {
    if (!item) return;
    const returnTo = returnFocus;
    close();
    returnTo?.();
    onClose();
  }

  closeButton.addEventListener("click", dismiss);
  panel.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !card.escape()) dismiss();
  });

  return {
    open(nextItem, nextReturnFocus) {
      close();
      item = nextItem;
      returnFocus = nextReturnFocus;
      render();
      card.show(nextItem);
      composer.show(nextItem.id);
      container.appendChild(panel);
      place();
      listening = new AbortController();
      const view = document.defaultView;
      const { signal } = listening;
      // A resize covers turning the device; the visual viewport moves with
      // the on-screen keyboard and with the page scrolled under it.
      view?.addEventListener("resize", place, { signal });
      view?.visualViewport?.addEventListener("resize", place, { signal });
      view?.visualViewport?.addEventListener("scroll", place, { signal });
      // The toolbar grows and shrinks with feedback mode; the panel stays clear of it.
      observer = new ResizeObserver(place);
      observer.observe(toolbar);
      scroll.scrollTop = 0;
      readReplies();
      panel.focus();
    },
    dismiss,
    sync(items) {
      if (!item) return;
      const current = item;
      const next = items.find((candidate) => candidate.id === current.id);
      // A save or a deletion under way settles the card itself.
      if (card.busy) return;
      if (!next) {
        // Focus goes back only when it was in the panel, never taken from the page.
        const returnTo = panel.contains(container.activeElement)
          ? returnFocus
          : null;
        close();
        returnTo?.();
        onGone();
        return;
      }
      item = next;
      render();
      card.refresh(next);
    },
    close,
    get itemId() {
      return item?.id ?? null;
    },
    get hasFocus() {
      return panel.contains(container.activeElement);
    },
  };
}
