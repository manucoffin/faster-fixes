import { record } from "@rrweb/record";
import type { eventWithTime } from "@rrweb/types";

import {
  BLOCK_ATTRIBUTE,
  MASK_ATTRIBUTE,
  WIDGET_ATTRIBUTE,
} from "../capture-attributes.js";
import type { PageRecording } from "./contract.js";
import {
  countMutations,
  markPageSessions,
  readPageSessionMarker,
  withPageSessionMarker,
} from "./page-session.js";
import type { PageSessionMarker } from "./page-session.js";
import { createRecordingBuffer } from "./recording-buffer.js";
import { toRecordingFile } from "./recording-file.js";
import { withoutWidgetTargets } from "./widget-interactions.js";

// How often the buffer checks whether a new slice is due. Well under a slice,
// so a slice lasts 30 seconds give or take this.
const TICK_MS = 1_000;

// Bounds the recorder's cost on the page. Milliseconds between two recorded
// pointer positions, and between two recorded scroll positions of one element.
const MOUSEMOVE_SAMPLE_MS = 100;
const SCROLL_SAMPLE_MS = 150;

// Matched with `closest`, so no descendant can be exempted. A `contenteditable`
// element's text is what the Reviewer typed, masked like a field's value.
const MASK_TEXT_SELECTOR = `[${MASK_ATTRIBUTE}], [contenteditable]:not([contenteditable="false"])`;
// The Widget's host renders as `display: contents`, so its placeholder is empty
// and sizeless, and its shadow root is never serialized.
const BLOCK_SELECTOR = `[${BLOCK_ATTRIBUTE}], [${WIDGET_ATTRIBUTE}]`;

function sessionMarker(navigationType: string | undefined) {
  return readPageSessionMarker({
    navigationType,
    referrer: document.referrer,
    origin: window.location.origin,
  });
}

const WIDGET_SELECTOR = `[${WIDGET_ATTRIBUTE}]`;

function isPageNode(id: number) {
  const node = record.mirror.getNode(id);
  return !(node instanceof Element && node.closest(WIDGET_SELECTOR));
}

function loadNavigationType() {
  const [entry] = performance.getEntriesByType("navigation");
  return entry instanceof PerformanceNavigationTiming ? entry.type : undefined;
}

const idle: PageRecording = {
  take: () => Promise.resolve(null),
  resume() {},
  narrate: () => null,
  stop() {},
};

export { startNarratedRecording } from "./narrated-capture.js";
export { readHeldNarratedRecording } from "./narrated-held.js";
export { sendNarratedRecording } from "./narrated-upload.js";

/**
 * Records the page into the buffer from now until `stop`. Silent on failure:
 * a recorder that cannot start leaves the page as it was.
 */
export function startRecording(): PageRecording {
  try {
    // From the Selection to the end of comment mode: the events of that time
    // are dropped, and a full snapshot on resume makes up for them.
    let suspended = false;
    // While a narrated Recording runs, every event goes to it and none to the
    // buffer: no slicing and no timed checkpoint.
    let narratedSink: ((event: eventWithTime) => void) | null = null;
    // How this page session started, for the narrated Recording's markers.
    let marker = sessionMarker(loadNavigationType());
    const buffer = createRecordingBuffer<eventWithTime, PageSessionMarker>({
      takeFullSnapshot: () => record.takeFullSnapshot(),
      marker,
      mutationsOf: countMutations,
    });
    const stopRecord = record({
      emit: (emitted) => {
        // rrweb emits from inside the page's own calls, `insertRule` among
        // them, before it runs them: an error here would cancel the call.
        try {
          // The stop and discard clicks, among others, name the Widget.
          const event = withoutWidgetTargets(emitted, isPageNode);
          if (!event) return;
          if (narratedSink) narratedSink(event);
          else if (!suspended) buffer.add(event);
        } catch {
          // The Recording misses one event.
        }
      },
      sampling: {
        mousemove: MOUSEMOVE_SAMPLE_MS,
        scroll: SCROLL_SAMPLE_MS,
        input: "last",
      },
      // Every field's value, whatever its type; there is no unmasking option.
      maskAllInputs: true,
      maskTextSelector: MASK_TEXT_SELECTOR,
      blockSelector: BLOCK_SELECTOR,
      // Off so rrweb creates no worker and the page needs no `worker-src`.
      recordCanvas: false,
      // Images and fonts keep their address; nothing the page references is copied.
      inlineImages: false,
      collectFonts: false,
      // Returning true swallows the error, so the host's console stays clean.
      // A DOMException is the browser refusing the page's own call, such as an
      // invalid rule given to `insertRule`: the page must still catch it.
      errorHandler: (error) => !(error instanceof DOMException),
    });
    if (!stopRecord) return idle;
    // A hidden tab takes no periodic snapshot; the next tick once visible does.
    const timer = setInterval(() => {
      if (!suspended && !narratedSink && !document.hidden) buffer.tick();
    }, TICK_MS);
    // A return through the back/forward cache starts a new page session.
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      marker = sessionMarker("back_forward");
      buffer.reset(marker);
    };
    window.addEventListener("pageshow", onPageShow);
    return {
      take() {
        buffer.tick();
        const candidates = buffer.copy().map((recording) => ({
          ...recording,
          events: withPageSessionMarker(recording.events, recording.marker),
        }));
        suspended = true;
        return toRecordingFile(candidates);
      },
      resume() {
        if (!suspended) return;
        suspended = false;
        record.takeFullSnapshot();
      },
      narrate(sink) {
        if (narratedSink) return null;
        // Each page session of a narrated Recording opens with a full
        // snapshot and its marker, which the inbox reads as a page load.
        const marked = markPageSessions(sink, () => marker);
        narratedSink = marked;
        suspended = false;
        // The snapshot the restart asks for goes to the sink, opening the
        // narrated Recording, while the buffer is left empty.
        buffer.restart();
        return () => {
          if (narratedSink !== marked) return;
          narratedSink = null;
          buffer.restart();
        };
      },
      stop() {
        narratedSink = null;
        clearInterval(timer);
        window.removeEventListener("pageshow", onPageShow);
        stopRecord();
      },
    };
  } catch {
    return idle;
  }
}
