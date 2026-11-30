import { createDiagnosticsRecorder, getBrowserInfo } from "@fasterfixes/core";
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
import { createCommentPopover } from "./comment-popover.js";
import { createFeedbackList } from "./feedback-list.js";
import { createNarratedCard } from "./narrated-card.js";
import type { NarratedCardMode } from "./narrated-card.js";
import { readNarratedRecordingOffer } from "./narrated-eligibility.js";
import type { NarratedRecordingOffer } from "./narrated-eligibility.js";
import { createNarratedPill } from "./narrated-pill.js";
import { resolveCustomMetadata } from "./custom-metadata.js";
import { buildFeedbackPayload } from "./feedback-payload.js";
import { WIDGET_ATTRIBUTE } from "./capture-attributes.js";
import { guardHost } from "./host-guard.js";
import type { Widget } from "./instance.js";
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
  NarratedCapture,
  LoadRecorder,
  NarratedTake,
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

type MountInput = {
  options: ResolvedDisplayOptions;
  client: FeedbackClient;
  reviewerToken: string;
  /** Whether the Project's config asks for the product link in the list. */
  branding: boolean;
  /**
   * Fetches the recorder file: at mount for the automatic Recording, else on
   * "Start recording". Without it there is no Recording.
   */
  loadRecorder: LoadRecorder | undefined;
  /** Where a narrated Recording can be made; `null` leaves the control out. */
  narratedRecording: NarratedRecordingOffer | null;
};

// `selected` covers the comment popover in every state: typing, submitting, error.
// The narrated modes take over the Widget: no annotation, no Selection.
type WidgetMode =
  | "idle"
  | "annotating"
  | "selected"
  | NarratedCardMode
  | "narrated-recording";

function isNarratedMode(mode: WidgetMode) {
  return mode.startsWith("narrated-");
}

function isNarratedCardMode(mode: WidgetMode): mode is NarratedCardMode {
  return isNarratedMode(mode) && mode !== "narrated-recording";
}

const sessionStore = () => window.sessionStorage;

// Long enough to read "Recording sent." before the card closes by itself.
const NARRATED_SENT_CLOSE_DELAY_MS = 2_000;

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
  reviewerToken,
  branding,
  loadRecorder,
  narratedRecording,
}: MountInput): Widget {
  const host = document.createElement("div");
  host.setAttribute(WIDGET_ATTRIBUTE, "");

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
    screenshot: Promise<Blob | null>;
    recording: Promise<RecordingFile | null> | null;
  } | null = null;

  // The narrated Recording in progress, then its take once stopped, held
  // until it is sent or dropped.
  let narration: NarratedCapture | null = null;
  // With the automatic Recording off, the page is recorded for the narrated
  // Recording alone, from its start to its end.
  let narratedPage: PageRecording | null = null;
  let narratedTake: NarratedTake | null = null;
  // The viewport at the stop, held in memory beside the take and attached
  // once the Feedback exists. Never written to the origin's store.
  let narratedScreenshot: Promise<Blob | null> | null = null;
  // Whether the take stopped by itself at a limit, for the card after it.
  let narratedAtLimit = false;
  // Tells a start still waiting on the microphone that it was abandoned.
  let narratedAttempt = 0;
  let narratedSentTimer: ReturnType<typeof setTimeout> | undefined;

  // Whether the focus is on the narrated flow's card or pill.
  function narratedFlowHasFocus() {
    const active = shadow.activeElement;
    if (!active) return false;
    return (
      narratedPill.element.contains(active) ||
      Boolean(narratedCard?.element.contains(active))
    );
  }

  function setMode(next: WidgetMode) {
    // Read before the card or pill hides, which drops the focus to the page.
    const returnFocus = !isNarratedMode(next) && narratedFlowHasFocus();
    mode = next;
    // Leaving the Recording by any way but the stop releases the microphone.
    if (next !== "narrated-recording" && narration) {
      narration.discard();
      narration = null;
    }
    if (next !== "narrated-recording" && narratedPage) {
      narratedPage.stop();
      narratedPage = null;
    }
    // Dropping the take erases it from the origin: after a send, a discard
    // or a refusal for the Plan. A failed send keeps it for a retry.
    if (
      next !== "narrated-ready" &&
      next !== "narrated-sending" &&
      next !== "narrated-send-failed"
    ) {
      void narratedTake?.kept.erase();
      narratedTake = null;
      narratedScreenshot = null;
      narratedAtLimit = false;
    }
    clearTimeout(narratedSentTimer);
    // Annotating and commenting take over the page; a pin popover would sit in the way.
    if (next !== "idle") closePinPopover();
    // The card stands beside the collapsed button, in the list's place.
    toolbar.setActive(next === "annotating" || next === "selected");
    if (next === "idle" || isNarratedMode(next)) setListOpen(false);
    if (next === "annotating") annotation.start();
    else annotation.stop();
    if (next !== "selected") {
      selection = null;
      popover.close();
      areaFrame.hide();
      recording?.resume();
    }
    // The pill stands in the toolbar's place while recording.
    toolbar.element.hidden = next === "narrated-recording";
    if (next === "narrated-recording" && narration) {
      narratedPill.show(narration.startedAt, narration.timeLeftSeconds);
    } else {
      narratedPill.hide();
    }
    // After the toolbar, so the card takes the focus the toolbar just moved.
    if (isNarratedCardMode(next)) {
      narratedCard?.show(
        next,
        narratedTake
          ? {
              durationMs: narratedTake.durationMs,
              stoppedAtLimit: narratedAtLimit,
            }
          : undefined,
      );
    } else {
      narratedCard?.close();
    }
    // Keyboard users land back on the toolbar, never on the page's top.
    if (returnFocus) toolbar.focus();
  }

  async function startNarration() {
    setMode("narrated-prompt");
    narratedAttempt += 1;
    const attempt = narratedAttempt;
    const isCurrent = () =>
      !destroyed && attempt === narratedAttempt && mode === "narrated-prompt";
    const loaded = narratedRecording;
    // Read again at once, so it runs beside the microphone request. A failed
    // read goes on with the config loaded at mount.
    const offer = client
      .getConfig()
      .then(readNarratedRecordingOffer, () => loaded);
    const module = await (loadRecorder?.() ?? null);
    if (!isCurrent()) return;
    if (!module || !loaded) {
      setMode("narrated-unavailable");
      return;
    }
    // The automatic Recording's rrweb instance when it runs, else one of the
    // narrated Recording's own.
    const page = recording ?? module.startRecording();
    const onDemand = page === recording ? null : page;
    let capture: NarratedCapture | null = null;
    const started = await module.startNarratedRecording(page, {
      offer,
      diagnostics: recorder,
      onFailure() {
        if (capture && narration === capture) {
          narration = null;
          setMode("narrated-unavailable");
        }
      },
      onLimit() {
        if (capture && narration === capture) void stopNarration(true);
      },
    });
    if (started.outcome !== "started") {
      onDemand?.stop();
      if (!isCurrent()) return;
      setMode(
        started.outcome === "refused"
          ? "narrated-microphone-refused"
          : "narrated-unavailable",
      );
      return;
    }
    // Granted after "Cancel": the microphone is released at once.
    if (!isCurrent()) {
      started.capture.discard();
      onDemand?.stop();
      return;
    }
    capture = started.capture;
    narration = capture;
    narratedPage = onDemand;
    setMode("narrated-recording");
  }

  async function stopNarration(atLimit = false) {
    const capture = narration;
    if (!capture) return;
    narration = null;
    const take = await capture.stop();
    if (destroyed || mode !== "narrated-recording") return;
    if (!take) {
      setMode("narrated-unavailable");
      return;
    }
    // Once the events have stopped, so the capture's own sandbox frame is
    // not in them, and before the card shows.
    narratedScreenshot = captureViewportScreenshot();
    narratedTake = take;
    narratedAtLimit = atLimit;
    setMode("narrated-ready");
  }

  // Read after an await: the Widget may have moved on during the send.
  function isSending(take: NarratedTake) {
    return !destroyed && mode === "narrated-sending" && narratedTake === take;
  }

  async function sendNarration(note: string) {
    const take = narratedTake;
    const screenshot = narratedScreenshot;
    if (
      !take ||
      (mode !== "narrated-ready" && mode !== "narrated-send-failed")
    ) {
      return;
    }
    setMode("narrated-sending");
    const module = await (loadRecorder?.() ?? null);
    const result = module
      ? await module.sendNarratedRecording(
          take,
          {
            comment: note,
            ...getBrowserInfo(),
            ...withCustomMetadata(),
          },
          {
            client,
            reviewerToken,
            onProgress: (fraction) => {
              if (isSending(take)) narratedCard?.setProgress(fraction);
            },
          },
        )
      : ({ outcome: "failed", status: 0 } as const);
    if (!isSending(take)) return;
    if (result.outcome === "plan-refused") {
      setMode("narrated-plan-refused");
      return;
    }
    if (result.outcome === "failed") {
      setMode("narrated-send-failed");
      return;
    }
    setMode("narrated-sent");
    const sent = result.feedback;
    if (screenshot) void attachScreenshot(sent.id, screenshot);
    // A retry answered with the Feedback already created must not list it twice.
    setFeedbackItems([
      ...state.current.feedbackItems.filter(({ id }) => id !== sent.id),
      sent,
    ]);
    void loadFeedback();
    narratedSentTimer = setTimeout(() => {
      if (mode === "narrated-sent") setMode("idle");
    }, NARRATED_SENT_CLOSE_DELAY_MS);
  }

  function withCustomMetadata() {
    const customMetadata = resolveCustomMetadata(options.customMetadata);
    return customMetadata ? { customMetadata } : {};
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
      // Leaves the comment popover but stays in feedback mode, like the React Embed.
      if (mode === "selected") setMode("annotating");
      openPinPopover(item, pin);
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
    list.render(next);
    state.set({ feedbackItems: next });
  }

  const pinPopover = createPinPopover(document, shadow, options.labels, {
    async onSave(item, comment) {
      await client.updateFeedback(item.id, { comment }, reviewerToken);
      if (destroyed) return;
      setFeedbackItems(
        state.current.feedbackItems.map((current) =>
          current.id === item.id ? { ...current, comment } : current,
        ),
      );
      void loadFeedback();
    },
    async onDelete(item) {
      await client.deleteFeedback(item.id, reviewerToken);
      if (destroyed) return;
      setFeedbackItems(
        state.current.feedbackItems.filter(({ id }) => id !== item.id),
      );
      void loadFeedback();
    },
    onClose() {
      popoverOnList = false;
      pinLayer.setActive(null);
    },
  });
  let popoverOnList = false;

  function openPinPopover(item: FeedbackItem, pin: HTMLElement) {
    pinPopover.open(item, {
      follow: (floating) => anchorBelow(pin, floating),
      returnFocus: () => pin.focus(),
    });
    popoverOnList = false;
    pinLayer.setActive(item);
  }

  // Beside the list, on the side away from the screen edge the list slides from.
  function openListPopover(item: FeedbackItem) {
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

  let pendingChecked = false;
  const pendingTimers: ReturnType<typeof setTimeout>[] = [];

  async function loadFeedback() {
    try {
      const { feedback } = await client.getFeedback(reviewerToken);
      if (destroyed) return;
      setFeedbackItems(feedback);
      if (!pendingChecked) {
        pendingChecked = true;
        restorePendingFeedback();
      }
    } catch {
      // The Widget works without pins when the list cannot be loaded
    }
  }

  // Set by a list row for another page, just before navigating there.
  function restorePendingFeedback() {
    const pendingId = takePendingFeedback(sessionStore);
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

  function scrollToTarget(item: FeedbackItem) {
    resolveTarget(item)?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  }

  // Opens the item's pin popover, or only outlines its element when it has no pin.
  function activate(item: FeedbackItem) {
    const pin = state.current.showPins ? pinLayer.pinOf(item.id) : null;
    if (pin) {
      openPinPopover(item, pin);
      return;
    }
    pinPopover.close();
    pinLayer.setActive(item);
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
      await client.attachScreenshot(feedbackId, screenshot, reviewerToken);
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
        reviewerToken,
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
      screenshot: captureViewportScreenshot(),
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
        // Escape from inside the Feedback popover closes the popover only.
        if (!pinPopover.hasFocus) setMode("idle");
      },
    },
  );

  const popover = createCommentPopover(document, shadow, options.labels, {
    async onSubmit(comment) {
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
      const created = await client.createFeedback(
        recordingFile ? { ...payload, recordingFollows: true } : payload,
        reviewerToken,
      );
      void attachScreenshot(created.id, screenshot);
      if (recordingFile) attachRecording(created.id, recordingFile);
      if (destroyed) return;
      setFeedbackItems([...state.current.feedbackItems, created]);
      void loadFeedback();
    },
    onClose() {
      if (mode === "selected") setMode("idle");
    },
  });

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
          if (mode === "selected") setMode("annotating");
          openListPopover(item);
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
    list.setOpen(open);
    toolbar.setListShown(open);
  }

  const narratedCard = narratedRecording
    ? createNarratedCard(
        document,
        options.labels,
        narratedRecording.maxDurationSeconds,
        {
          onClose: () => setMode("idle"),
          onStart: () => void startNarration(),
          onSend: (note) => void sendNarration(note),
          onNoteChange: (note) => void narratedTake?.kept.writeNote(note),
          // Leaving the ready mode drops the take: nothing is sent.
          onDiscard: () => setMode("idle"),
          onRecordAgain: () => setMode("narrated-intro"),
          onCommentInstead: () => setMode("annotating"),
          onRetryMicrophone: () => void startNarration(),
        },
      )
    : null;

  const narratedPill = createNarratedPill(document, options.labels, {
    onStop: () => void stopNarration(),
    // Leaving the recording mode discards the capture and its microphone.
    onDiscard: () => setMode("idle"),
  });

  const toolbar = createToolbar(document, options, {
    onStart: () => setMode("annotating"),
    onExit: () => setMode("idle"),
    onTogglePins: togglePins,
    onToggleList: () => setListOpen(!list.isOpen),
    ...(narratedCard && { onNarrate: () => setMode("narrated-intro") }),
  });
  toolbar.setListShown(false);

  const stack = document.createElement("div");
  stack.className = "stack";
  applyStackLayout(stack, options.position);
  // First, so it sits nearest the screen edge in the toolbar's place.
  stack.append(
    narratedPill.element,
    narratedPill.timeLeft,
    narratedPill.status,
    toolbar.element,
    list.element,
  );
  if (narratedCard) stack.append(narratedCard.element);
  shadow.append(overlay, hint, stack);

  // A client-side route change shows the new page's pins and drops the active item.
  const stopWatchingLocation = watchLocation(() => {
    closePinPopover();
    setFeedbackItems(state.current.feedbackItems);
  });

  let destroyed = false;
  document.body.appendChild(host);
  void loadFeedback();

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
      setMode("idle");
      closePinPopover();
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
