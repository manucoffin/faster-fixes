import { ApiError, createDiagnosticsRecorder } from "@fasterfixes/core";
import type {
  DiagnosticsRecorder,
  FeedbackClient,
  FeedbackItem,
  SelectionGeometry,
  WidgetPosition,
} from "@fasterfixes/core";

import { createAnnotationMode } from "./annotation.js";
import { resolveAreaContainer } from "./area-container.js";
import { createAreaFrame } from "./area-frame.js";
import { renderAttachmentChips } from "./attachment-chips.js";
import type { AttachmentsOffer } from "./attachment-offer.js";
import { createCommentPopover } from "./comment-popover.js";
import { submitComment } from "./comment-submission.js";
import type {
  ConversationPanel,
  LoadConversation,
} from "./conversation/contract.js";
import { opensPanel } from "./feedback-ownership.js";
import { createFeedbackList } from "./feedback-list.js";
import type { NarratedRecordingOffer } from "./narrated-eligibility.js";
import { createNarratedFlow } from "./narrated-flow.js";
import { buildFeedbackPayload } from "./feedback-payload.js";
import { WIDGET_ATTRIBUTE } from "./capture-attributes.js";
import { guardHost } from "./host-guard.js";
import { createIcon } from "./icons.js";
import type { Widget } from "./instance.js";
import { decideLinkedSurface, takeLinkedFeedback } from "./linked-feedback.js";
import {
  isNavigableUrl,
  storePendingFeedback,
  takePendingFeedback,
  watchLocation,
} from "./navigation.js";
import type { ResolvedDisplayOptions } from "./options.js";
import type { PinPoint } from "./pin-placement.js";
import { createPinPopover } from "./pin-popover.js";
import { anchorBeside, anchorBelow } from "./popover-shell.js";
import { createPinLayer, hasSelection, resolveTarget } from "./pins.js";
import type {
  LoadRecorder,
  PageRecording,
  RecordingFile,
} from "./recorder/contract.js";
import { uploadRecording } from "./recording-upload.js";
import { getPositionStyle } from "./position.js";
import { captureViewportScreenshot } from "./screenshot.js";
import { settleScreenshot } from "./screenshot-fallback.js";
import {
  measureAreaGeometry,
  measureSelectionGeometry,
} from "./selection-geometry.js";
import { createWidgetState } from "./state.js";
import { accentRule, WIDGET_CSS } from "./styles.js";
import { createToolbar } from "./toolbar.js";
import { createUnavailableNotice } from "./unavailable-notice.js";
import { isOpenFeedbackRefusal } from "./visitor-identity.js";
import type { ReviewerIdentity } from "./visitor-identity.js";

type MountInput = {
  options: ResolvedDisplayOptions;
  client: FeedbackClient;
  /**
   * The identity every write sends. A visitor of an Open origin starts
   * without a token: they read the list only with Shared review on, and own
   * no Feedback until their first Submit creates the Reviewer.
   */
  reviewer: ReviewerIdentity;
  /** Whether a visitor reads every Feedback of the Project. */
  sharedReview: boolean;
  /** Whether the page is on an Open origin, where limits give a neutral refusal. */
  openOrigin: boolean;
  /** Whether the Project's config asks for the product link in the list. */
  branding: boolean;
  /**
   * Fetches the recorder file: at mount for the automatic Recording, else on
   * "Start recording". Without it there is no Recording.
   */
  loadRecorder: LoadRecorder | undefined;
  /** Where a narrated Recording can be made; `null` leaves the control out. */
  narratedRecording: NarratedRecordingOffer | null;
  /** Whether a narrated Recording already made is resumed or offered here. */
  narratedTakesPart: boolean;
  /** How the comment form takes files; `null` leaves the paperclip out. */
  attachments: AttachmentsOffer | null;
  /**
   * Fetches the conversation panel of the Reviewer's own Feedback; `null`
   * when it is not offered, so every Feedback opens the popover.
   */
  loadConversation: LoadConversation | null;
};

// `selected` covers the comment popover in every state: typing, submitting, error.
// `narrated` hands the Widget to the narrated flow, which keeps its own steps.
type WidgetMode = "idle" | "annotating" | "selected" | "narrated";

const sessionStore = () => window.sessionStorage;

// Lets the host page lay out before the pending item is activated, then scrolled to.
const PENDING_ACTIVATE_DELAY_MS = 100;
const PENDING_SCROLL_DELAY_MS = 200;

// Resolved and closed Feedback stay in the list but get no pin, nor does a
// Feedback without a Selection.
function isOpenOnPage(item: FeedbackItem, url: string) {
  return (
    item.pageUrl === url &&
    hasSelection(item) &&
    item.status !== "resolved" &&
    item.status !== "closed"
  );
}

function stackAlignment(position: WidgetPosition) {
  if (position.includes("bottom")) return "flex-end";
  if (position.includes("top")) return "flex-start";
  return "center";
}

// The stack hugs the screen edge it is anchored to, and grows away from it.
function applyStackLayout(stack: HTMLElement, position: WidgetPosition) {
  Object.assign(stack.style, getPositionStyle(position));
  stack.style.flexDirection = position.includes("right")
    ? "row-reverse"
    : "row";
  stack.style.alignItems = stackAlignment(position);
}

/**
 * Renders the Widget into an open shadow root on a light-DOM host appended to
 * `document.body`. The caller has already decided the Widget should mount.
 */
export function mountWidget({
  options,
  client,
  reviewer,
  sharedReview,
  openOrigin,
  branding,
  loadRecorder,
  narratedRecording,
  narratedTakesPart,
  attachments,
  loadConversation,
}: MountInput): Widget {
  const host = document.createElement("div");
  host.setAttribute(WIDGET_ATTRIBUTE, "");

  // Read at mount: a visitor is asked their name until their first Feedback.
  const visitor =
    reviewer.token === null ? { identity: reviewer, sharedReview } : null;

  // The token every write sends. A visitor's Feedback are never their own, so
  // only submitting the comment form reaches this without one.
  function identity() {
    const { token } = reviewer;
    if (!token) throw new Error("No reviewer identity yet");
    return token;
  }

  const shadow = host.attachShadow({ mode: "open" });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(WIDGET_CSS);
  const accent = new CSSStyleSheet();
  accent.replaceSync(accentRule(options.color));
  shadow.adoptedStyleSheets = [sheet, accent];
  const unguardHost = guardHost(host, shadow);

  // Starts at mount, stops on destroy: an opted-out site never patches globals.
  let recorder: DiagnosticsRecorder | null = null;
  if (options.captureDiagnostics) {
    recorder = createDiagnosticsRecorder({ apiOrigin: options.apiOrigin });
    recorder.start();
  }
  // A return through the back/forward cache starts a new page session, as the
  // Recording's buffer does on its own.
  const onPageShow = (event: PageTransitionEvent) => {
    if (event.persisted) recorder?.reset();
  };
  window.addEventListener("pageshow", onPageShow);

  // The recorder file may still be on its way; it starts when it arrives.
  let recording: PageRecording | null = null;
  if (options.captureRecording) {
    void loadRecorder?.().then((module) => {
      if (module && !destroyed) recording = module.startRecording();
    });
  }

  let mode: WidgetMode = "idle";
  let selection: {
    /** The clicked element, or the container of an area. */
    element: Element;
    pinPoint: PinPoint;
    geometry: SelectionGeometry;
    /** Null when the site turned Screenshots off. */
    screenshot: Promise<Blob | null> | null;
    recording: Promise<RecordingFile | null> | null;
  } | null = null;

  function setMode(next: WidgetMode) {
    // Read before the card or pill hides, which drops the focus to the page.
    const returnFocus = next !== "narrated" && narrated.hasFocus();
    mode = next;
    if (next !== "narrated") narrated.leave();
    // Annotating and commenting take over the page; a pin popover would sit in the way.
    if (next !== "idle") {
      closePinPopover();
      closePanel();
      notice.hide();
    }
    // The card stands beside the collapsed button, in the list's place.
    toolbar.setActive(next === "annotating" || next === "selected");
    if (next === "idle" || next === "narrated") setListOpen(false);
    if (next === "annotating") annotation.start();
    else annotation.stop();
    if (next !== "selected") {
      selection = null;
      popover.close();
      areaFrame.hide();
      recording?.resume();
    }
    // Keyboard users land back on the toolbar, never on the page's top.
    if (returnFocus) toolbar.focus();
  }

  const overlay = document.createElement("div");
  overlay.className = "overlay";
  overlay.setAttribute("part", "overlay");
  overlay.hidden = true;

  const areaFrame = createAreaFrame(document, shadow);

  const hint = document.createElement("div");
  hint.className = "hint";
  hint.setAttribute("part", "hint");
  hint.setAttribute("aria-hidden", "true");
  hint.textContent = options.labels.annotationHint;
  hint.hidden = true;

  const highlight = document.createElement("div");
  highlight.className = "highlight";
  highlight.hidden = true;
  shadow.appendChild(highlight);

  const pinLayer = createPinLayer(
    document,
    shadow,
    options.labels,
    highlight,
    createAreaFrame(document, shadow, "area pin-area"),
    (item, pin) => {
      if (pinPopover.itemId === item.id) {
        pinPopover.dismiss();
        return;
      }
      if (panel?.itemId === item.id) {
        panel.dismiss();
        return;
      }
      // Leaves the comment popover but stays in feedback mode, like the React Embed.
      if (mode === "selected") setMode("annotating");
      openFeedback(item, () => openPinPopover(item, pin));
    },
  );
  const state = createWidgetState({
    isVisible: true,
    feedbackItems: [],
    showPins: true,
  });

  function setFeedbackItems(next: readonly FeedbackItem[]) {
    const pinned = next.filter((item) =>
      isOpenOnPage(item, window.location.href),
    );
    pinLayer.render(pinned);
    // A narrated Recording's Feedback has no pin: its popover opens from the list.
    pinPopover.sync([
      ...pinned,
      ...next.filter((item) => item.narratedRecording),
    ]);
    panel?.sync(next);
    list.render(next);
    state.set({ feedbackItems: next });
  }

  // Edit and Delete of the Reviewer's own Feedback, from the popover or the panel.
  async function saveFeedback(
    item: FeedbackItem,
    comment: string,
    removedAttachmentIds: string[],
  ) {
    await client.updateFeedback(
      item.id,
      removedAttachmentIds.length > 0
        ? { comment, removeAttachments: removedAttachmentIds }
        : { comment },
      identity(),
    );
    if (destroyed) return;
    setFeedbackItems(
      state.current.feedbackItems.map((current) =>
        current.id === item.id
          ? {
              ...current,
              comment,
              attachments: current.attachments?.filter(
                ({ id }) => !removedAttachmentIds.includes(id),
              ),
            }
          : current,
      ),
    );
    void loadFeedback();
  }

  async function deleteFeedback(item: FeedbackItem) {
    await client.deleteFeedback(item.id, identity());
    if (destroyed) return;
    setFeedbackItems(
      state.current.feedbackItems.filter(({ id }) => id !== item.id),
    );
    void loadFeedback();
  }

  const pinPopover = createPinPopover(document, shadow, options.labels, {
    onSave: saveFeedback,
    onDelete: deleteFeedback,
    onClose() {
      popoverOnList = false;
      pinLayer.setActive(null);
    },
  });
  let popoverOnList = false;

  function openPinPopover(item: FeedbackItem, pin: HTMLElement) {
    closePanel();
    notice.hide();
    pinPopover.open(item, {
      follow: (floating) => anchorBelow(pin, floating),
      returnFocus: () => pin.focus(),
    });
    popoverOnList = false;
    pinLayer.setActive(item);
  }

  // Beside the list, on the side away from the screen edge the list slides from.
  function openListPopover(item: FeedbackItem) {
    closePanel();
    notice.hide();
    const side = options.position.includes("right") ? "left" : "right";
    pinPopover.open(item, {
      follow: (floating) => anchorBeside(list.element, floating, side),
      returnFocus: () => {
        if (list.isOpen) list.focusRow(item.id);
      },
    });
    popoverOnList = true;
    pinLayer.setActive(null);
  }

  function closePinPopover() {
    pinPopover.close();
    popoverOnList = false;
    pinLayer.setActive(null);
  }

  let panel: ConversationPanel | null = null;
  // Counts the panel's openings and closings: a file still loading for an
  // opening that was since superseded opens nothing.
  let panelRequest = 0;

  async function closeWhenGone<T>(feedbackId: string, request: Promise<T>) {
    try {
      return await request;
    } catch (error) {
      // Deleted, or hidden since: the same as gone from the list.
      if (
        error instanceof ApiError &&
        error.status === 404 &&
        panel?.itemId === feedbackId
      ) {
        panel.dismiss();
        notice.show();
      }
      throw error;
    }
  }

  /**
   * Opens the Reviewer's own Feedback in the panel when it is offered, else
   * the popover `openPopover` draws, which also stands in when the panel's
   * file cannot load.
   */
  function openFeedback(item: FeedbackItem, openPopover: () => void) {
    const load = opensPanel(item, loadConversation !== null)
      ? loadConversation
      : null;
    if (!load) {
      openPopover();
      return;
    }
    const request = ++panelRequest;
    void load().then((module) => {
      if (destroyed || request !== panelRequest) return;
      if (!module) {
        openPopover();
        return;
      }
      panel ??= module.createConversationPanel({
        document,
        container: shadow,
        labels: options.labels,
        position: options.position,
        toolbar: toolbar.element,
        createCloseIcon: () => createIcon(document, "close", 14),
        loadReplies: async (feedbackId) => {
          const { getReplies } = client;
          if (!getReplies) return [];
          const { replies } = await closeWhenGone(
            feedbackId,
            getReplies.call(client, feedbackId, identity()),
          );
          return replies;
        },
        sendReply: async (feedbackId, reply) => {
          const { createReply } = client;
          // The panel is offered only with both Reply methods.
          if (!createReply) throw new Error("Replies are not offered");
          return closeWhenGone(
            feedbackId,
            createReply.call(client, feedbackId, reply, identity()),
          );
        },
        uploadAttachment: attachments?.upload ?? null,
        createRemoveIcon: () => createIcon(document, "close", 12),
        saveFeedback,
        deleteFeedback,
        renderAttachmentChips,
        onClose: () => pinLayer.setActive(null),
        onGone() {
          pinLayer.setActive(null);
          notice.show();
        },
      });
      closePinPopover();
      setListOpen(false);
      notice.hide();
      panel.open(item, () => {
        const pin = state.current.showPins ? pinLayer.pinOf(item.id) : null;
        (pin ?? toolbar).focus();
      });
      // Marks its Pin, or outlines its element when it has none; on another
      // page, the same selector may match an unrelated element.
      pinLayer.setActive(item.pageUrl === window.location.href ? item : null);
    });
  }

  function closePanel() {
    panelRequest++;
    if (!panel?.itemId) return;
    panel.close();
    pinLayer.setActive(null);
  }

  let pendingChecked = false;
  const pendingTimers: ReturnType<typeof setTimeout>[] = [];

  async function loadFeedback() {
    try {
      // A visitor with Shared review off reads nobody's Feedback: the list
      // stays empty, unasked.
      const { feedback } =
        reviewer.token || sharedReview
          ? await client.getFeedback(reviewer.token)
          : { feedback: [] };
      if (destroyed) return;
      setFeedbackItems(feedback);
      if (!pendingChecked) {
        pendingChecked = true;
        // Taken either way, so the link wins over a row's pending item.
        const pendingId = takePendingFeedback(sessionStore);
        const linkedId = takeLinkedFeedback();
        if (linkedId) openLinkedFeedback(linkedId);
        else restorePendingFeedback(pendingId);
      }
    } catch {
      // The Widget works without pins when the list cannot be loaded. Not
      // knowing whether the linked Feedback exists, it shows nothing for it.
      if (!destroyed) takeLinkedFeedback();
    }
  }

  // Set by a list row for another page, just before navigating there.
  function restorePendingFeedback(pendingId: string | null) {
    const pending = state.current.feedbackItems.find(
      ({ id }) => id === pendingId,
    );
    if (!pending) return;
    pendingTimers.push(
      setTimeout(() => {
        activate(pending);
        pendingTimers.push(
          setTimeout(() => scrollToTarget(pending), PENDING_SCROLL_DELAY_MS),
        );
      }, PENDING_ACTIVATE_DELAY_MS),
    );
  }

  // Named by the "Open on the site" link. Never navigates: a site that
  // redirects would loop.
  function openLinkedFeedback(id: string) {
    const item = state.current.feedbackItems.find(
      (candidate) => candidate.id === id,
    );
    const pinOf = () => (state.current.showPins ? pinLayer.pinOf(id) : null);
    const surface = decideLinkedSurface(item, {
      panelOffered: loadConversation !== null,
      // Whether the item is pinned on this page, its Pin possibly still hidden
      // while its element renders: the Pin on screen is read after the delay.
      hasPin:
        state.current.showPins &&
        item !== undefined &&
        isOpenOnPage(item, window.location.href),
    });
    if (!item || surface === "unavailable") {
      notice.show();
      return;
    }
    const openBesideList = () => {
      setListOpen(true);
      openListPopover(item);
    };
    if (surface === "list-popover") {
      openBesideList();
      return;
    }
    if (item.pageUrl === window.location.href) scrollToTarget(item);
    pendingTimers.push(
      setTimeout(() => {
        const pin = pinOf();
        const openPopover = () =>
          pin ? openPinPopover(item, pin) : openBesideList();
        if (surface === "panel") openFeedback(item, openPopover);
        else openPopover();
      }, PENDING_ACTIVATE_DELAY_MS),
    );
  }

  function scrollToTarget(item: FeedbackItem) {
    resolveTarget(item)?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  }

  // Opens the item's panel or pin popover, or only outlines its element when it has neither.
  function activate(item: FeedbackItem) {
    const pin = state.current.showPins ? pinLayer.pinOf(item.id) : null;
    openFeedback(item, () => {
      if (pin) {
        openPinPopover(item, pin);
        return;
      }
      // A row of an open item whose element is gone: its Pin is hidden.
      if (
        state.current.showPins &&
        list.isOpen &&
        isOpenOnPage(item, window.location.href)
      ) {
        openListPopover(item);
        return;
      }
      closePanel();
      pinPopover.close();
      notice.hide();
      pinLayer.setActive(item);
    });
  }

  // Best-effort and never awaited by the submit: a missing screenshot is not an error.
  async function attachScreenshot(
    feedbackId: string,
    pending: Promise<Blob | null>,
  ) {
    const screenshot = await settleScreenshot(
      pending,
      captureViewportScreenshot,
    );
    if (!screenshot) return;
    try {
      await client.attachScreenshot(feedbackId, screenshot, identity());
      if (!destroyed) void loadFeedback();
    } catch (err) {
      console.warn("[faster-fixes] screenshot upload failed:", err);
    }
  }

  function attachRecording(feedbackId: string, file: RecordingFile) {
    const { attachRecording } = client;
    if (!attachRecording) return;
    void uploadRecording(() =>
      attachRecording.call(
        client,
        feedbackId,
        file.file,
        { durationMs: file.durationMs, formatVersion: file.formatVersion },
        identity(),
      ),
    );
  }

  // Geometry, Recording and Screenshot are all read in the tick of the Selection.
  function select(
    element: Element,
    pinPoint: PinPoint,
    geometry: SelectionGeometry,
    reference: Element,
  ) {
    // Taken first, so it ends at the Selection, before the Widget reacts to it.
    // Recording stays suspended until the comment form closes.
    const pendingRecording = client.attachRecording
      ? (recording?.take() ?? null)
      : null;
    setMode("selected");
    // Started before the popover opens; the host is excluded from the capture either way.
    selection = {
      element,
      pinPoint,
      geometry,
      screenshot: options.captureScreenshot
        ? captureViewportScreenshot()
        : null,
      recording: pendingRecording,
    };
    popover.open(reference);
    // Compression settles while the Reviewer types; a later Selection owns the form.
    void pendingRecording?.then((file) => {
      if (file && selection?.recording === pendingRecording) {
        popover.showRecordingIncluded(file.durationMs);
      }
    });
  }

  const annotation = createAnnotationMode(
    document,
    { overlay, areaFrame, hint },
    {
      onSelect(element, click) {
        select(
          element,
          click,
          measureSelectionGeometry(element, click),
          element,
        );
      },
      onSelectArea(area) {
        const container = resolveAreaContainer(document, area);
        const geometry = measureAreaGeometry(area);
        select(
          container,
          { x: area.left, y: area.top },
          geometry,
          areaFrame.element,
        );
        areaFrame.follow(container, area);
      },
      onCancel() {
        // Escape from inside the Feedback popover or the panel closes it only.
        if (!pinPopover.hasFocus && !panel?.hasFocus) setMode("idle");
      },
    },
  );

  const popover = createCommentPopover(
    document,
    shadow,
    options.labels,
    {
      async onSubmit(comment, uploadAttachments) {
        if (!selection) return;
        const { screenshot } = selection;
        const payload = buildFeedbackPayload({
          comment,
          element: selection.element,
          pinPoint: selection.pinPoint,
          selection: selection.geometry,
          diagnosticTrail: recorder?.snapshot(),
          customMetadata: options.customMetadata,
        });
        // Compressed while the Reviewer typed, so this is settled in practice.
        const recordingFile = await selection.recording;
        let created: FeedbackItem;
        try {
          created = await submitComment({
            identity: reviewer,
            uploadAttachments,
            createFeedback: (token, attachmentIds) =>
              client.createFeedback(
                {
                  ...payload,
                  ...(recordingFile && { recordingFollows: true }),
                  ...(attachmentIds.length > 0 && {
                    attachments: attachmentIds,
                  }),
                },
                token,
              ),
          });
        } catch (error) {
          if (openOrigin && isOpenFeedbackRefusal(error)) {
            throw new Error(options.labels.openFeedbackRefused);
          }
          throw error;
        }
        // Without a capture, the fallback must not run either: it would take one.
        if (screenshot) void attachScreenshot(created.id, screenshot);
        if (recordingFile) attachRecording(created.id, recordingFile);
        if (destroyed) return;
        setFeedbackItems([...state.current.feedbackItems, created]);
        void loadFeedback();
      },
      onClose() {
        if (mode === "selected") setMode("idle");
      },
    },
    attachments,
    visitor,
  );

  const list = createFeedbackList(
    document,
    { labels: options.labels, position: options.position, branding },
    {
      onSelect(item) {
        // No pin to reach on its page: the popover opens from the list, wherever it started.
        if (item.narratedRecording) {
          if (pinPopover.itemId === item.id) {
            pinPopover.dismiss();
            return;
          }
          if (panel?.itemId === item.id) {
            panel.dismiss();
            return;
          }
          if (mode === "selected") setMode("annotating");
          openFeedback(item, () => openListPopover(item));
          return;
        }
        if (item.pageUrl !== window.location.href) {
          if (!isNavigableUrl(item.pageUrl)) return;
          storePendingFeedback(sessionStore, item.id);
          window.location.href = item.pageUrl;
          return;
        }
        if (mode === "selected") setMode("annotating");
        scrollToTarget(item);
        activate(item);
      },
    },
  );

  function setListOpen(open: boolean) {
    if (!open && popoverOnList) closePinPopover();
    if (open) {
      closePanel();
      notice.hide();
    }
    list.setOpen(open);
    toolbar.setListShown(open);
  }

  const narrated = createNarratedFlow({
    document,
    shadow,
    options,
    client,
    reviewer,
    visitor,
    openOrigin,
    loadRecorder,
    offer: narratedRecording,
    takesPart: narratedTakesPart,
    host: {
      enter: () => setMode("narrated"),
      exit: setMode,
      setToolbarHidden(hidden) {
        toolbar.element.hidden = hidden;
      },
      pageRecording: () => recording,
      diagnostics: () => recorder,
      onSent(sent, screenshot) {
        if (screenshot) void attachScreenshot(sent.id, screenshot);
        // A retry answered with the Feedback already created must not list it twice.
        setFeedbackItems([
          ...state.current.feedbackItems.filter(({ id }) => id !== sent.id),
          sent,
        ]);
        void loadFeedback();
      },
    },
  });

  const toolbar = createToolbar(document, options, {
    onStart: () => setMode("annotating"),
    onExit: () => setMode("idle"),
    onTogglePins: togglePins,
    onToggleList: () => setListOpen(!list.isOpen),
    ...(narrated.open && { onNarrate: narrated.open }),
  });
  toolbar.setListShown(false);

  const notice = createUnavailableNotice(document, options.labels, () =>
    toolbar.focus(),
  );

  const stack = document.createElement("div");
  stack.className = "stack";
  applyStackLayout(stack, options.position);
  // First, so it sits nearest the screen edge in the toolbar's place.
  stack.append(...narrated.pill, toolbar.element, notice.element, list.element);
  if (narrated.card) stack.append(narrated.card);
  shadow.append(overlay, hint, stack, notice.status);

  // A client-side route change shows the new page's pins and drops the active item.
  const stopWatchingLocation = watchLocation(() => {
    closePinPopover();
    setFeedbackItems(state.current.feedbackItems);
  });

  let destroyed = false;
  document.body.appendChild(host);
  void loadFeedback();
  narrated.offerHeld();

  function togglePins() {
    const showPins = !state.current.showPins;
    if (!showPins) closePinPopover();
    pinLayer.setShown(showPins);
    toolbar.setPinsShown(showPins);
    state.set({ showPins });
  }

  function show() {
    if (destroyed || state.current.isVisible) return;
    document.body.appendChild(host);
    state.set({ isVisible: true });
  }

  return {
    show,
    hide() {
      if (destroyed || !state.current.isVisible) return;
      setMode("idle");
      closePinPopover();
      closePanel();
      notice.hide();
      list.close();
      host.remove();
      state.set({ isVisible: false });
    },
    get isVisible() {
      return state.current.isVisible;
    },
    startAnnotation() {
      if (destroyed) return;
      show();
      setMode("annotating");
    },
    get feedbackItems() {
      return state.current.feedbackItems;
    },
    togglePins() {
      if (!destroyed) togglePins();
    },
    get showPins() {
      return state.current.showPins;
    },
    subscribe: state.subscribe,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      // Dropped first: the teardown below is not a state change to report.
      state.clear();
      state.set({ isVisible: false });
      narrated.destroy();
      setMode("idle");
      closePinPopover();
      closePanel();
      list.close();
      recorder?.stop();
      recording?.stop();
      window.removeEventListener("pageshow", onPageShow);
      recorder = null;
      stopWatchingLocation();
      pendingTimers.forEach(clearTimeout);
      pinLayer.destroy();
      unguardHost();
      host.remove();
    },
  };
}
