import {
  feedbackRecordingAttachedEvent,
  feedbackTranscriptSettledEvent,
} from "@/server/inngest/events";

/**
 * How long an automatic Issue or announcement is held back for a Recording the
 * Widget declared. Past it, the Issue goes out without the Recording.
 */
export const RECORDING_WAIT_TIMEOUT_MS = 30_000;

/**
 * How long an automatic Issue or announcement with no note is held back for
 * its narrated Recording's transcript, so the first sentence can title it.
 * Past it, the Issue goes out titled by the label and is never retitled.
 */
export const TRANSCRIPT_WAIT_TIMEOUT_MS = 120_000;

type WaitStep = {
  waitForEvent: (
    id: string,
    opts: {
      event:
        | typeof feedbackRecordingAttachedEvent
        | typeof feedbackTranscriptSettledEvent;
      timeout: number;
      if: string;
    },
  ) => Promise<unknown>;
};

/** What the wait reads of a Feedback to decide whether to hold it back. */
type AwaitableFeedback = {
  comment: string;
  recording: unknown;
  recordingForm: string | null;
  transcript: { state: string } | null;
};

type FindAwaitedFeedbackInput<TFeedback> = {
  /** The event that started the run. */
  event: {
    name: string;
    data: { feedbackId: string; recordingFollows?: true };
  };
  step: WaitStep;
  /** The Feedback as the run first read it. */
  feedback: TFeedback;
  readFeedback: () => Promise<TFeedback | null>;
};

/**
 * The Feedback an automatic Issue or announcement is written from, the one
 * place that says what an automatic creation waits for:
 * - a Recording the Widget declared and that is not stored yet, up to
 *   `RECORDING_WAIT_TIMEOUT_MS`;
 * - the transcript of a narrated Recording with no note, while it is pending,
 *   up to `TRANSCRIPT_WAIT_TIMEOUT_MS`, so the first sentence titles it.
 * Then reads the Feedback again whether the event came or not: the second read
 * also catches a Recording attached between the first read and the start of
 * the wait. `null` when the Feedback is gone by then. The two reasons never
 * combine: a narrated Recording is stored with its Feedback.
 */
export async function findAwaitedFeedback<TFeedback extends AwaitableFeedback>({
  event,
  step,
  feedback,
  readFeedback,
}: FindAwaitedFeedbackInput<TFeedback>): Promise<TFeedback | null> {
  // An Issue created by hand is answered at once with what exists then.
  if (event.name === "feedback/integration-issue-requested") return feedback;

  const ifThisFeedback = `async.data.feedbackId == ${JSON.stringify(event.data.feedbackId)}`;

  if (event.data.recordingFollows && !feedback.recording) {
    await step.waitForEvent("wait-for-recording", {
      event: feedbackRecordingAttachedEvent,
      timeout: RECORDING_WAIT_TIMEOUT_MS,
      if: ifThisFeedback,
    });
    return readFeedback();
  }

  if (awaitsTitle(feedback)) {
    await step.waitForEvent("wait-for-transcript", {
      event: feedbackTranscriptSettledEvent,
      timeout: TRANSCRIPT_WAIT_TIMEOUT_MS,
      if: ifThisFeedback,
    });
    return readFeedback();
  }

  return feedback;
}

// No transcript means one is not coming: an instance that does not transcribe,
// or a Recording removed meanwhile.
function awaitsTitle(feedback: AwaitableFeedback): boolean {
  return (
    feedback.recordingForm === "narrated" &&
    feedback.comment.trim() === "" &&
    feedback.transcript?.state === "pending"
  );
}

export type FindAwaitedFeedbackOutput = Awaited<
  ReturnType<typeof findAwaitedFeedback>
>;
