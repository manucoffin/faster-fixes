import { describe, expect, it } from "vitest";
import {
  findAwaitedFeedback,
  RECORDING_WAIT_TIMEOUT_MS,
  TRANSCRIPT_WAIT_TIMEOUT_MS,
} from "./find-awaited-feedback";

type Feedback = {
  id: string;
  description: string;
  recording: { key: string } | null;
  recordingForm: string | null;
  transcript: { state: string } | null;
};

const FEEDBACK_ID = "feedback_1";
const withoutRecording: Feedback = {
  id: FEEDBACK_ID,
  description: "The button does nothing",
  recording: null,
  recordingForm: null,
  transcript: null,
};
const withRecording: Feedback = {
  ...withoutRecording,
  recording: { key: "feedback-recordings/project_1/r.gz" },
  recordingForm: "automatic",
};
const narratedPending: Feedback = {
  id: FEEDBACK_ID,
  description: "",
  recording: { key: "feedback-recordings/project_1/n.gz" },
  recordingForm: "narrated",
  transcript: { state: "pending" },
};
const narratedReady: Feedback = {
  ...narratedPending,
  transcript: { state: "ready" },
};

const createdEvent = {
  name: "feedback/created",
  data: { feedbackId: FEEDBACK_ID, recordingFollows: true as const },
};
const narratedCreatedEvent = {
  name: "feedback/created",
  data: { feedbackId: FEEDBACK_ID },
};
const requestedEvent = {
  name: "feedback/integration-issue-requested",
  data: { feedbackId: FEEDBACK_ID },
};
const attachedEvent = {
  name: "feedback/recording-attached",
  data: { feedbackId: FEEDBACK_ID },
  id: "event_1",
  ts: 0,
};
const settledEvent = {
  name: "feedback/transcript-settled",
  data: { feedbackId: FEEDBACK_ID },
  id: "event_2",
  ts: 0,
};

type Wait = {
  id: string;
  opts: { event: { name: string }; timeout: number; if: string };
};

/** Answers the wait with `result` and records what it was asked for. */
function fakeStep(result: { name: string } | null) {
  const waits: Wait[] = [];
  return {
    waits,
    waitForEvent: (id: string, opts: Wait["opts"]) => {
      waits.push({ id, opts });
      return Promise.resolve(result);
    },
  };
}

/** Holds the stored Feedback and counts the reads. */
function fakeDatabase(stored: Feedback | null) {
  const db = {
    reads: 0,
    readFeedback: () => {
      db.reads += 1;
      return Promise.resolve(stored);
    },
  };
  return db;
}

describe("findAwaitedFeedback, a late automatic Recording", () => {
  it("does not wait for an Issue created by hand", async () => {
    const step = fakeStep(null);
    const db = fakeDatabase(withRecording);

    const feedback = await findAwaitedFeedback({
      event: requestedEvent,
      step,
      feedback: withoutRecording,
      readFeedback: db.readFeedback,
    });

    expect(feedback).toBe(withoutRecording);
    expect(step.waits).toEqual([]);
    expect(db.reads).toBe(0);
  });

  it("does not wait for a Feedback that declares no Recording", async () => {
    const step = fakeStep(null);
    const db = fakeDatabase(withRecording);

    const feedback = await findAwaitedFeedback({
      event: { name: "feedback/created", data: { feedbackId: FEEDBACK_ID } },
      step,
      feedback: withoutRecording,
      readFeedback: db.readFeedback,
    });

    expect(feedback).toBe(withoutRecording);
    expect(step.waits).toEqual([]);
    expect(db.reads).toBe(0);
  });

  it("does not wait when the Recording is already stored", async () => {
    const step = fakeStep(null);
    const db = fakeDatabase(withRecording);

    const feedback = await findAwaitedFeedback({
      event: createdEvent,
      step,
      feedback: withRecording,
      readFeedback: db.readFeedback,
    });

    expect(feedback).toBe(withRecording);
    expect(step.waits).toEqual([]);
    expect(db.reads).toBe(0);
  });

  it("returns the Feedback read again with its Recording once it is attached", async () => {
    const step = fakeStep(attachedEvent);
    const db = fakeDatabase(withRecording);

    const feedback = await findAwaitedFeedback({
      event: createdEvent,
      step,
      feedback: withoutRecording,
      readFeedback: db.readFeedback,
    });

    expect(feedback).toEqual(withRecording);
    expect(db.reads).toBe(1);
  });

  it("returns the Feedback read again without a Recording past the delay", async () => {
    const step = fakeStep(null);
    const db = fakeDatabase(withoutRecording);

    const feedback = await findAwaitedFeedback({
      event: createdEvent,
      step,
      feedback: withoutRecording,
      readFeedback: db.readFeedback,
    });

    expect(feedback).toEqual(withoutRecording);
    expect(db.reads).toBe(1);
  });

  it("returns the Recording attached before the wait started, past the delay", async () => {
    const step = fakeStep(null);
    const db = fakeDatabase(withRecording);

    const feedback = await findAwaitedFeedback({
      event: createdEvent,
      step,
      feedback: withoutRecording,
      readFeedback: db.readFeedback,
    });

    expect(feedback).toEqual(withRecording);
  });

  it("waits 30 seconds for the attached event of this Feedback", async () => {
    const step = fakeStep(null);

    await findAwaitedFeedback({
      event: createdEvent,
      step,
      feedback: withoutRecording,
      readFeedback: fakeDatabase(withoutRecording).readFeedback,
    });

    expect(RECORDING_WAIT_TIMEOUT_MS).toBe(30_000);
    expect(step.waits).toEqual([
      {
        id: "wait-for-recording",
        opts: expect.objectContaining({
          timeout: RECORDING_WAIT_TIMEOUT_MS,
          if: 'async.data.feedbackId == "feedback_1"',
        }),
      },
    ]);
    expect(step.waits[0]?.opts.event.name).toBe("feedback/recording-attached");
  });
});

describe("findAwaitedFeedback, a title for a narrated Recording", () => {
  it("waits two minutes for the transcript-settled event of this Feedback", async () => {
    const step = fakeStep(null);

    await findAwaitedFeedback({
      event: narratedCreatedEvent,
      step,
      feedback: narratedPending,
      readFeedback: fakeDatabase(narratedPending).readFeedback,
    });

    expect(TRANSCRIPT_WAIT_TIMEOUT_MS).toBe(120_000);
    expect(step.waits).toEqual([
      {
        id: "wait-for-transcript",
        opts: expect.objectContaining({
          timeout: TRANSCRIPT_WAIT_TIMEOUT_MS,
          if: 'async.data.feedbackId == "feedback_1"',
        }),
      },
    ]);
    expect(step.waits[0]?.opts.event.name).toBe("feedback/transcript-settled");
  });

  it("returns the Feedback read again once the transcript settled", async () => {
    const step = fakeStep(settledEvent);
    const db = fakeDatabase(narratedReady);

    const feedback = await findAwaitedFeedback({
      event: narratedCreatedEvent,
      step,
      feedback: narratedPending,
      readFeedback: db.readFeedback,
    });

    expect(feedback).toEqual(narratedReady);
    expect(db.reads).toBe(1);
  });

  it("returns the Feedback read again past the two minutes", async () => {
    const step = fakeStep(null);
    const db = fakeDatabase(narratedPending);

    const feedback = await findAwaitedFeedback({
      event: narratedCreatedEvent,
      step,
      feedback: narratedPending,
      readFeedback: db.readFeedback,
    });

    expect(feedback).toEqual(narratedPending);
    expect(db.reads).toBe(1);
  });

  it("returns a note added during the wait", async () => {
    const step = fakeStep(null);
    const withNote = { ...narratedPending, description: "Checkout fails" };

    const feedback = await findAwaitedFeedback({
      event: narratedCreatedEvent,
      step,
      feedback: narratedPending,
      readFeedback: fakeDatabase(withNote).readFeedback,
    });

    expect(feedback).toEqual(withNote);
  });

  it("returns nothing for a Feedback deleted during the wait", async () => {
    const step = fakeStep(settledEvent);

    const feedback = await findAwaitedFeedback({
      event: narratedCreatedEvent,
      step,
      feedback: narratedPending,
      readFeedback: fakeDatabase(null).readFeedback,
    });

    expect(feedback).toBeNull();
  });

  it.each<[string, typeof narratedCreatedEvent, Feedback]>([
    ["an Issue created by hand", requestedEvent, narratedPending],
    [
      "a Feedback with a note",
      narratedCreatedEvent,
      { ...narratedPending, description: "Checkout fails" },
    ],
    ["a ready transcript", narratedCreatedEvent, narratedReady],
    [
      "an empty transcript",
      narratedCreatedEvent,
      { ...narratedPending, transcript: { state: "empty" } },
    ],
    [
      "an unavailable transcript",
      narratedCreatedEvent,
      { ...narratedPending, transcript: { state: "unavailable" } },
    ],
    [
      "no transcript",
      narratedCreatedEvent,
      { ...narratedPending, transcript: null },
    ],
    [
      "an automatic Recording",
      narratedCreatedEvent,
      { ...narratedPending, recordingForm: "automatic" },
    ],
  ])("does not wait for %s", async (_case, event, found) => {
    const step = fakeStep(null);
    const db = fakeDatabase(narratedReady);

    const feedback = await findAwaitedFeedback({
      event,
      step,
      feedback: found,
      readFeedback: db.readFeedback,
    });

    expect(feedback).toBe(found);
    expect(step.waits).toEqual([]);
    expect(db.reads).toBe(0);
  });
});
