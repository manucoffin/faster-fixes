import {
  becomesResolved,
  FeedbackStatusEnum,
  type ActorOf,
  type FeedbackStatus,
} from "@/app/_domains/feedback";

// Status convergence (ADR-0025): every change of a Feedback's Status goes
// through this module, so no writer hand-writes the event, its `origin` or its
// Status actor. Plain functions: the store and the event sender are injected.

export type Tracker = ActorOf<"tracker">["tracker"];

/** The Actor of a Status change: a User in the inbox, an API token, or a Tracker sync. */
export type StatusActor = ActorOf<"user" | "api" | "tracker">;

/** The Actor of a Status change with the display name it had at the change. */
export type NamedStatusActor = StatusActor & { name: string };

/** The data of one `feedback/status-changed` event. */
export type StatusChangedEventData = {
  feedbackId: string;
  newStatus: FeedbackStatus;
  previousStatus: FeedbackStatus;
  origin?: Tracker;
  actor: "user" | "agent" | "tracker";
  /** The full Actor, which Payload version 2 publishes. */
  changedBy: NamedStatusActor;
};

/** The Issue state an Issue link records at its last convergence, per Tracker. */
export type IssueStateByTracker = {
  github: { issueState: "open" | "closed" };
  linear: { issueStateId: string; issueStateType: string };
  jira: { issueStatusCategory: string };
  trello: { listId: string; archived: boolean };
};

/** The Issue state a Tracker sync records on its Issue link, per Tracker. */
export type IssueLinkUpdate = {
  [T in Tracker]: {
    tracker: T;
    id: string;
    data: IssueStateByTracker[T] & { mirroredStatus: FeedbackStatus };
  };
}[Tracker];

/** What a delivery names: the Issue, scoped to what identified the delivery. */
export type IssueReference<T extends Tracker = Tracker> = {
  jira: { tracker: "jira"; issueId: string; installationId: string };
  // A signed GitHub delivery names its repository; issue numbers are unique in it.
  github: { tracker: "github"; repoFullName: string; issueNumber: number };
  linear: { tracker: "linear"; issueId: string; installationId: string };
  // Scoped to the Project link whose board webhook delivered it.
  trello: { tracker: "trello"; cardId: string; projectTrelloLinkId: string };
}[T];

/** An Issue link as the inbound decision reads it, with its Feedback's Status. */
export type MirroredIssueLink<T extends Tracker = Tracker> = {
  tracker: T;
  id: string;
  feedbackId: string;
  feedbackStatus: FeedbackStatus;
  /** Null, or a Status other than `feedbackStatus`, means pending. */
  mirroredStatus: FeedbackStatus | null;
  issueState: IssueStateByTracker[T];
};

/** The Issue state a link that is not pending records, per Tracker. */
export type IssueStateRefresh = {
  [T in Tracker]: {
    tracker: T;
    id: string;
    issueState: IssueStateByTracker[T];
  };
}[Tracker];

/** The Issue link of one Tracker that mirrors a Feedback. */
export type FeedbackIssueLinkReference<T extends Tracker = Tracker> = {
  tracker: T;
  feedbackId: string;
};

/** A Feedback a guarded write wrote, with the Status it had before the write. */
export type WrittenStatus = {
  id: string;
  previousStatus: FeedbackStatus;
  reviewerId: string;
  /** The Actor's display name, as the write's Activity entry keeps it. */
  actorName: string;
};

/** Opens or extends the window of a Reviewer notification. */
export type ReviewerNotificationRequest = {
  reviewerId: string;
  feedbackId: string;
};

export type StatusConvergenceStore = {
  /**
   * Writes `status` to each Feedback whose Status is in `from` (any Status
   * when omitted), in one guarded write, and returns those it wrote with the
   * Status each had before, read in the same transaction. The same write
   * marks a Feedback that becomes `resolved` as having a resolution notice
   * pending, unless `announceResolution` is `false`, and clears that mark on
   * one that leaves it. In that transaction
   * it records, with the Actor, the Activity entries `toStatusChangedEntries`
   * derives from what it wrote, and updates an `issueLink` whether or not the
   * Feedback was written.
   */
  writeStatuses(input: {
    feedbackIds: string[];
    status: FeedbackStatus;
    from?: FeedbackStatus[];
    issueLink?: IssueLinkUpdate;
    actor: StatusActor;
    announceResolution?: boolean;
  }): Promise<WrittenStatus[]>;
  /** Answers a link of the reference's Tracker. */
  findIssueLink(reference: IssueReference): Promise<MirroredIssueLink | null>;
  /** Answers the Feedback's link of that Tracker, with the Feedback's Status read now. */
  findFeedbackIssueLink(
    reference: FeedbackIssueLinkReference,
  ): Promise<MirroredIssueLink | null>;
  /** Records a convergence: the Mirrored Status and the Issue state it converged on. */
  recordConvergence(update: IssueLinkUpdate): Promise<void>;
  /** Records the Issue state of a link that is not pending, leaving its Mirrored Status. */
  refreshIssueState(refresh: IssueStateRefresh): Promise<void>;
  /**
   * Deletes the Issue link and leaves its Feedback alone, recording its
   * `feedback.issue_link_removed` entry, with the Tracker as Actor, in the
   * same transaction.
   */
  detachIssueLink(
    link: Pick<MirroredIssueLink, "tracker" | "id">,
  ): Promise<void>;
};

export type StatusConvergence = {
  store: StatusConvergenceStore;
  /**
   * Whether the Plan of the Feedback's Organization includes the Tracker of
   * an Issue link. Without it the link is kept and neither direction runs.
   */
  hasTrackerInPlan: (
    link: Pick<MirroredIssueLink, "tracker" | "feedbackId">,
  ) => Promise<boolean>;
  sendEvents: (events: StatusChangedEventData[]) => void | Promise<void>;
  requestReviewerNotifications: (
    requests: ReviewerNotificationRequest[],
  ) => void | Promise<void>;
};

type UpdateStatusInput = {
  feedbackIds: string[];
  status: FeedbackStatus;
  /** Writes only Feedbacks still in this Status, as Restore does from Archived. */
  onlyFrom?: FeedbackStatus;
  actor: StatusActor;
  /** The Issue link of the Tracker that drove the change, recorded atomically with it. */
  issueLink?: IssueLinkUpdate;
  /** `false` announces no resolution to the Reviewer: an API caller's `notify: false`. */
  notify?: boolean;
  /**
   * The change comes through the API, from a token or a User's MCP
   * connection: it writes only a real change, whatever the Actor.
   */
  throughApi?: boolean;
};

/**
 * Change a Status: writes it, emits one event per Feedback written, opens the
 * Reviewer notification window of each Feedback that became `resolved` unless
 * `notify` is `false`, and returns their ids.
 */
export async function updateStatus(
  {
    feedbackIds,
    status,
    onlyFrom,
    actor,
    issueLink,
    notify = true,
    throughApi = false,
  }: UpdateStatusInput,
  { store, sendEvents, requestReviewerNotifications }: StatusConvergence,
) {
  if (feedbackIds.length === 0) return [];

  // ADR-0007: a User re-setting the same Status in the dashboard still
  // converges the Trackers; the API and a Tracker only write a real change.
  const from =
    actor.kind === "user" && !throughApi
      ? onlyFrom && [onlyFrom]
      : FeedbackStatusEnum.options.filter(
          (candidate) =>
            candidate !== status && (!onlyFrom || candidate === onlyFrom),
        );

  const written = await store.writeStatuses({
    feedbackIds,
    status,
    from,
    issueLink,
    actor,
    announceResolution: notify,
  });

  if (written.length > 0) {
    await sendEvents(
      written.map(({ id, previousStatus, actorName }) => ({
        feedbackId: id,
        newStatus: status,
        previousStatus,
        ...toEventActor(actor),
        changedBy: { ...actor, name: actorName },
      })),
    );
  }

  // Whoever the Actor, a Tracker sync included: whether an email leaves is
  // judged when the window closes.
  const resolved = notify
    ? written.filter(({ previousStatus }) =>
        becomesResolved(previousStatus, status),
      )
    : [];
  if (resolved.length > 0) {
    await requestReviewerNotifications(
      resolved.map(({ id, reviewerId }) => ({ reviewerId, feedbackId: id })),
    );
  }

  return written.map(({ id }) => id);
}

function toEventActor(
  actor: StatusActor,
): Pick<StatusChangedEventData, "origin" | "actor"> {
  // The event keeps its own literals: Payload version 1 and the Notification
  // channels read `agent` for an API caller.
  if (actor.kind === "user") return { actor: "user" };
  if (actor.kind === "api") return { actor: "agent" };
  return { origin: actor.tracker, actor: "tracker" };
}
