import { getBrowserInfo } from "@fasterfixes/core";
import type {
  DiagnosticsRecorder,
  FeedbackClient,
  FeedbackItem,
} from "@fasterfixes/core";

import type { VisitorNamePrompt } from "./comment-popover.js";
import { resolveCustomMetadata } from "./custom-metadata.js";
import { createNarratedCard, isHeld } from "./narrated-card.js";
import type { NarratedCardMode, NarratedCardTake } from "./narrated-card.js";
import { readNarratedRecordingOffer } from "./narrated-eligibility.js";
import type { NarratedRecordingOffer } from "./narrated-eligibility.js";
import { isNarratedRecordingWaiting } from "./narrated-marker.js";
import { createNarratedPill } from "./narrated-pill.js";
import {
  isOpenNarratedRefusal,
  sendNarratedAsReviewer,
} from "./narrated-submission.js";
import type { ResolvedDisplayOptions } from "./options.js";
import type {
  LoadRecorder,
  NarratedCapture,
  NarratedHeld,
  NarratedResumeOptions,
  NarratedTake,
  PageRecording,
  RecorderModule,
} from "./recorder/contract.js";
import { captureViewportScreenshot } from "./screenshot.js";
import type { ReviewerIdentity } from "./visitor-identity.js";

type NarratedMode = NarratedCardMode | "narrated-recording";

/** What the narrated flow needs from the Widget that composes it. */
type NarratedFlowHost = {
  /** The narrated flow takes over the Widget: no annotation, no Selection, no list. */
  enter: () => void;
  /** Hands the Widget back, in annotation mode or idle. */
  exit: (next: "idle" | "annotating") => void;
  setToolbarHidden: (hidden: boolean) => void;
  /** The automatic Recording's rrweb instance, when it runs. */
  pageRecording: () => PageRecording | null;
  diagnostics: () => DiagnosticsRecorder | null;
  /** The Feedback exists: list it and attach the Screenshot taken at the stop. */
  onSent: (
    feedback: FeedbackItem,
    screenshot: Promise<Blob | null> | null,
  ) => void;
};

type NarratedFlowInput = {
  document: Document;
  shadow: ShadowRoot;
  options: ResolvedDisplayOptions;
  client: FeedbackClient;
  /** The identity the Recording is sent under; a visitor gains it at "Send". */
  reviewer: ReviewerIdentity;
  /** Asks a visitor of an Open origin their name on the card before "Send". */
  visitor: VisitorNamePrompt | null;
  /** On an Open origin, a limit or a closing is told with a neutral sentence. */
  openOrigin: boolean;
  loadRecorder: LoadRecorder | undefined;
  /** Where a new narrated Recording can be made; `null` leaves the control out. */
  offer: NarratedRecordingOffer | null;
  /** Whether a Recording already made is resumed or offered here. */
  takesPart: boolean;
  host: NarratedFlowHost;
};

export type NarratedFlow = {
  /** The pill, its time left and its status, in the toolbar's place. */
  pill: HTMLElement[];
  /** Beside the collapsed button, in the list's place. */
  card: HTMLElement | null;
  /** Opens the card before the start; `null` when no Recording can be made here. */
  open: (() => void) | null;
  /**
   * At mount: offers the Recording the origin holds, when it waits. Fetches
   * the recorder file only then.
   */
  offerHeld: () => void;
  /** Whether the focus is on the card or the pill. */
  hasFocus: () => boolean;
  /** Releases the microphone and drops the take: the Widget left the flow. */
  leave: () => void;
  destroy: () => void;
};

// Long enough to read "Recording sent." before the card closes by itself.
const SENT_CLOSE_DELAY_MS = 2_000;

/**
 * The narrated Recording's flow beside the toolbar: its modes, the capture in
 * progress, the take, the Screenshot at the stop, the card and the pill. It
 * talks to the recorder's contract only, never to the origin's store.
 */
export function createNarratedFlow({
  document,
  shadow,
  options,
  client,
  reviewer,
  visitor,
  openOrigin,
  loadRecorder,
  offer,
  takesPart,
  host,
}: NarratedFlowInput): NarratedFlow {
  let mode: NarratedMode | null = null;
  let destroyed = false;
  // The narrated Recording in progress, then its take once stopped, held
  // until it is sent or dropped.
  let narration: NarratedCapture | null = null;
  // With the automatic Recording off, the page is recorded for the narrated
  // Recording alone, from its start to its end.
  let onDemandPage: PageRecording | null = null;
  let take: NarratedTake | null = null;
  // The viewport at the stop, held in memory beside the take and attached
  // once the Feedback exists. Never written to the origin's store.
  let screenshot: Promise<Blob | null> | null = null;
  // How the take came to be, for the card after it.
  let how: NarratedCardTake["how"] = "stopped";
  // The note a take offered at a later load was kept with, put in the field
  // once, when its card first opens; and that card leaves the focus alone.
  let heldNote: string | undefined;
  // A send the flow began by itself: its cards leave the focus on the page
  // until the Reviewer acts.
  let sendingByItself = false;
  // The last send was refused by the Open origin, for the failed card.
  let refused = false;
  // Tells a start still waiting on the microphone that it was abandoned.
  let attempt = 0;
  // A Recording resumed after a page load shows its pill without taking the
  // focus: the Reviewer is using the page.
  let resumed = false;
  let sentTimer: ReturnType<typeof setTimeout> | undefined;

  function setMode(next: NarratedMode | null) {
    mode = next;
    // Leaving the Recording by any way but the stop releases the microphone.
    if (next === null) sendingByItself = false;
    if (next !== "narrated-recording") {
      resumed = false;
      narration?.discard();
      narration = null;
      onDemandPage?.stop();
      onDemandPage = null;
    }
    // Dropping the take erases it from the origin: after a send, a discard
    // or a refusal for the Plan. A failed send keeps it for a retry. A take
    // offered at a later load stays on the origin until it is settled, so
    // closing its card offers it again at the next load.
    if (
      next !== "narrated-ready" &&
      next !== "narrated-sending" &&
      next !== "narrated-send-failed"
    ) {
      if (
        !isHeld(how) ||
        next === "narrated-sent" ||
        next === "narrated-plan-refused"
      ) {
        void take?.kept.erase();
      }
      take = null;
      screenshot = null;
      how = "stopped";
    }
    clearTimeout(sentTimer);
    if (next) host.enter();
    // The pill stands in the toolbar's place while recording.
    host.setToolbarHidden(next === "narrated-recording");
    if (next === "narrated-recording" && narration) {
      pill.show(narration.startedAt, narration.timeLeftSeconds, !resumed);
    } else {
      pill.hide();
    }
    // After the toolbar, so the card takes the focus the toolbar just moved.
    if (next && next !== "narrated-recording") {
      const opensByItself = heldNote !== undefined || sendingByItself;
      const shown = card?.show(
        next,
        take
          ? { durationMs: take.durationMs, how, note: heldNote, refused }
          : undefined,
        !opensByItself,
      );
      // With the focus left on the page, the card is heard as a status.
      if (shown && opensByItself) pill.announce(shown);
      heldNote = undefined;
    } else {
      card?.close();
    }
  }

  async function start() {
    setMode("narrated-prompt");
    attempt += 1;
    const current = attempt;
    const isCurrent = () =>
      !destroyed && current === attempt && mode === "narrated-prompt";
    const loaded = offer;
    // Read again at once, so it runs beside the microphone request. A failed
    // read goes on with the config loaded at mount.
    const freshOffer = client
      .getConfig()
      .then(readNarratedRecordingOffer, () => loaded);
    const module = await (loadRecorder?.() ?? null);
    if (!isCurrent()) return;
    if (!module || !loaded) {
      setMode("narrated-unavailable");
      return;
    }
    const { page, onDemand } = pageFor(module);
    let capture: NarratedCapture | null = null;
    const started = await module.startNarratedRecording(page, {
      offer: freshOffer,
      diagnostics: host.diagnostics(),
      ...captureCallbacks(() => capture),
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
    onDemandPage = onDemand;
    setMode("narrated-recording");
  }

  // What a capture tells the flow, once it is the one in progress. A started
  // Recording takes the resume's too: Safari restores its page from the
  // back/forward cache.
  function captureCallbacks(
    current: () => NarratedCapture | null,
  ): Omit<NarratedResumeOptions, "diagnostics"> {
    const isCurrent = () => {
      const capture = current();
      return capture !== null && narration === capture;
    };
    return {
      onFailure() {
        if (!isCurrent()) return;
        narration = null;
        setMode("narrated-unavailable");
      },
      onLimit() {
        if (isCurrent()) void stop(true);
      },
      onVoiceResumed() {
        if (isCurrent()) pill.notify(options.labels.narratedResumed);
      },
      onVoicePaused() {
        if (isCurrent()) {
          pill.notify(options.labels.narratedMicrophonePaused, true);
        }
      },
      onStoppedByItself(stopped) {
        if (!isCurrent()) return;
        narration = null;
        offerKept(stopped, "stoppedOnPageLoad", "");
      },
    };
  }

  // The page recording a narrated Recording goes through: the automatic
  // Recording's rrweb instance when it runs, else one of its own.
  function pageFor(module: RecorderModule) {
    const automatic = host.pageRecording();
    const page = automatic ?? module.startRecording();
    return { page, onDemand: page === automatic ? null : page };
  }

  function resume(
    module: RecorderModule,
    held: Extract<NarratedHeld, { outcome: "resume" }>,
  ) {
    const { page, onDemand } = pageFor(module);
    let capture: NarratedCapture | null = null;
    capture = held.resume(page, {
      diagnostics: host.diagnostics(),
      ...captureCallbacks(() => capture),
    });
    if (!capture) {
      onDemand?.stop();
      return;
    }
    narration = capture;
    onDemandPage = onDemand;
    resumed = true;
    setMode("narrated-recording");
  }

  async function stop(stoppedAtLimit = false) {
    const capture = narration;
    if (!capture) return;
    narration = null;
    const stopped = await capture.stop();
    if (destroyed || mode !== "narrated-recording") return;
    if (!stopped) {
      setMode("narrated-unavailable");
      return;
    }
    // Once the events have stopped, so the capture's own sandbox frame is
    // not in them, and before the card shows.
    screenshot = options.captureScreenshot ? captureViewportScreenshot() : null;
    take = stopped;
    how = stoppedAtLimit ? "atLimit" : "stopped";
    setMode("narrated-ready");
  }

  async function offerHeld() {
    if (!card || !isNarratedRecordingWaiting(window)) return;
    // A call, so the check after each await is not narrowed away. The
    // Reviewer may have moved first: a Recording they start replaces this one.
    const isUntouched = () => !destroyed && mode === null;
    const module = await (loadRecorder?.() ?? null);
    if (!module || !isUntouched()) return;
    const held = await module.readHeldNarratedRecording();
    if (held.outcome === "nothing" || !isUntouched()) return;
    if (held.outcome === "resume") {
      resume(module, held);
      return;
    }
    // Sent at an earlier load before any identity was kept: the name is
    // asked again, so it waits for "Send".
    if (held.outcome === "resumeUpload" && reviewer.token !== null) {
      // "Send" was pressed at an earlier load: it means it will be sent.
      sendingByItself = true;
      offerKept(held.take, "sendResumed", held.note);
      void send(held.note);
      return;
    }
    offerKept(
      held.take,
      held.outcome === "unsent" && held.stoppedByItself
        ? "stoppedOnPageLoad"
        : "unsent",
      held.note,
    );
  }

  // A take kept from a page load: its card opens by itself, with no
  // Screenshot, which does not survive a load.
  function offerKept(
    kept: NarratedTake,
    keptHow: NarratedCardTake["how"],
    note: string,
  ) {
    take = kept;
    how = keptHow;
    heldNote = note;
    setMode("narrated-ready");
  }

  // Read after an await: the flow may have moved on during the send.
  function isSending(sending: NarratedTake) {
    return !destroyed && mode === "narrated-sending" && take === sending;
  }

  async function send(note: string) {
    const sending = take;
    const pending = screenshot;
    if (
      !sending ||
      (mode !== "narrated-ready" && mode !== "narrated-send-failed")
    ) {
      return;
    }
    refused = false;
    setMode("narrated-sending");
    const module = await (loadRecorder?.() ?? null);
    const customMetadata = resolveCustomMetadata(options.customMetadata);
    const result = module
      ? await sendNarratedAsReviewer({
          identity: reviewer,
          send: (reviewerToken) =>
            module.sendNarratedRecording(
              sending,
              {
                comment: note,
                ...getBrowserInfo(),
                ...(customMetadata && { customMetadata }),
              },
              {
                client,
                reviewerToken,
                onProgress: (fraction) => {
                  if (isSending(sending)) card?.setProgress(fraction);
                },
              },
            ),
        })
      : ({ outcome: "failed", status: 0 } as const);
    if (!isSending(sending)) return;
    if (result.outcome === "plan-refused") {
      setMode("narrated-plan-refused");
      return;
    }
    if (result.outcome === "failed") {
      refused = openOrigin && isOpenNarratedRefusal(result);
      setMode("narrated-send-failed");
      return;
    }
    setMode("narrated-sent");
    host.onSent(result.feedback, pending);
    sentTimer = setTimeout(() => {
      if (mode === "narrated-sent") host.exit("idle");
    }, SENT_CLOSE_DELAY_MS);
  }

  // Without an offer, the card only settles a Recording already made: the
  // card before the start, which shows the maximum, is never opened.
  const card = takesPart
    ? createNarratedCard(
        document,
        options.labels,
        offer?.maxDurationSeconds ?? 0,
        {
          onClose: () => host.exit("idle"),
          onStart: () => void start(),
          onSend(note) {
            sendingByItself = false;
            void send(note);
          },
          onNoteChange: (note) => void take?.kept.writeNote(note),
          // Leaving the ready mode drops the take: nothing is sent.
          onDiscard() {
            void take?.kept.erase();
            host.exit("idle");
          },
          onRecordAgain: () => setMode("narrated-intro"),
          onCommentInstead: () => host.exit("annotating"),
          onRetryMicrophone: () => void start(),
        },
        visitor,
      )
    : null;

  const pill = createNarratedPill(document, options.labels, {
    onStop: () => void stop(),
    // Leaving the recording mode discards the capture and its microphone.
    onDiscard: () => host.exit("idle"),
  });

  return {
    pill: [pill.element, pill.timeLeft, pill.status],
    card: card?.element ?? null,
    // A held take shown here is replaced only by "Start recording".
    open: card && offer ? () => setMode("narrated-intro") : null,
    offerHeld: () => void offerHeld(),
    hasFocus() {
      const active = shadow.activeElement;
      if (!active) return false;
      return (
        pill.element.contains(active) || Boolean(card?.element.contains(active))
      );
    },
    leave: () => setMode(null),
    destroy() {
      destroyed = true;
      setMode(null);
    },
  };
}
