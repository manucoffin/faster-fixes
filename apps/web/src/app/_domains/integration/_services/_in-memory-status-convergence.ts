import {
  type FeedbackStatus,
  readFixedActorName,
  toResolutionNoticeOnStatusChange,
} from "@/app/_domains/feedback";
import type {
  IssueLinkUpdate,
  IssueReference,
  MirroredIssueLink,
  ReviewerNotificationRequest,
  StatusChangedEventData,
  StatusActor,
  StatusConvergence,
} from "./update-status";
import type {
  ObservedIssue,
  TrackerAdapter,
} from "./apply-observed-issue-state";
import {
  feedbackStatusFromJiraStatusCategory,
  isJiraStatusCategoryMirroring,
} from "../_helpers/jira/transition-mapping";
import { toStatusChangedEntries } from "../_helpers/to-status-changed-entries";

/** A stored Issue link: its Feedback's Status is read from the Feedback. */
export type InMemoryIssueLink = Omit<MirroredIssueLink, "feedbackStatus"> & {
  reference: IssueReference;
};

/**
 * Status convergence over a map of Feedback Statuses, for tests: `statuses`
 * holds what was written, `issueLinks` the Issue link updates recorded with
 * it, `links` the stored Issue links, `actors` the Actor each write received,
 * `activityEntries` the Activity entries recorded with each write,
 * `detachedLinks` the Issue links detached, `resolutionNotices` the Feedback
 * whose resolution notice is pending, `events` what was emitted and
 * `notificationRequests` the Reviewer notification windows opened. Every
 * Feedback's Reviewer is `reviewer_1` unless `reviewerIds` names another.
 * A Member or a token is named by `actorNames`, keyed by its id, or by its id.
 * The Plan includes every Tracker unless `trackersInPlan` is `false`.
 */
export function inMemoryStatusConvergence(
  initial: Record<string, FeedbackStatus> = {},
  initialLinks: InMemoryIssueLink[] = [],
  {
    reviewerIds = {},
    actorNames = {},
    trackersInPlan = true,
  }: {
    reviewerIds?: Record<string, string>;
    actorNames?: Record<string, string>;
    trackersInPlan?: boolean;
  } = {},
) {
  const statuses = new Map(Object.entries(initial));
  const resolutionNotices = new Set<string>();
  const notificationRequests: ReviewerNotificationRequest[] = [];
  const links = new Map(initialLinks.map((link) => [link.id, { ...link }]));
  const issueLinks: IssueLinkUpdate[] = [];
  const events: StatusChangedEventData[] = [];
  const actors: StatusActor[] = [];
  const detachedLinks: Pick<MirroredIssueLink, "tracker" | "id">[] = [];
  const activityEntries: (ReturnType<typeof toStatusChangedEntries>[number] & {
    actor: StatusActor;
  })[] = [];

  function recordIssueLink({ tracker, id, data }: IssueLinkUpdate) {
    const stored = links.get(id);
    if (!stored || stored.tracker !== tracker) return;
    const { mirroredStatus, ...issueState } = data;
    stored.mirroredStatus = mirroredStatus;
    stored.issueState = issueState;
  }

  function readActorName(actor: StatusActor) {
    if (actor.kind === "tracker") return readFixedActorName(actor);
    const id = actor.kind === "user" ? actor.userId : actor.apiTokenId;
    return actorNames[id] ?? id;
  }

  function withFeedbackStatus(
    stored: InMemoryIssueLink | undefined,
  ): MirroredIssueLink | null {
    const feedbackStatus = stored && statuses.get(stored.feedbackId);
    if (!stored || !feedbackStatus) return null;
    const { reference: _reference, ...link } = stored;
    return { ...link, feedbackStatus };
  }

  const convergence: StatusConvergence = {
    store: {
      writeStatuses({
        feedbackIds,
        status,
        from,
        issueLink,
        actor,
        announceResolution,
      }) {
        actors.push(actor);
        const written = [...new Set(feedbackIds)].flatMap((id) => {
          const previousStatus = statuses.get(id);
          if (!previousStatus || (from && !from.includes(previousStatus))) {
            return [];
          }
          return [
            {
              id,
              previousStatus,
              reviewerId: reviewerIds[id] ?? "reviewer_1",
              actorName: readActorName(actor),
            },
          ];
        });
        for (const { id, previousStatus } of written) {
          statuses.set(id, status);
          const mark = toResolutionNoticeOnStatusChange(
            previousStatus,
            status,
            announceResolution,
          );
          if (mark.resolutionNoticePending === true) resolutionNotices.add(id);
          if (mark.resolutionNoticePending === false) {
            resolutionNotices.delete(id);
          }
        }
        activityEntries.push(
          ...toStatusChangedEntries(written, status).map((entry) => ({
            ...entry,
            actor,
          })),
        );
        if (issueLink) {
          issueLinks.push(issueLink);
          recordIssueLink(issueLink);
        }
        return Promise.resolve(written);
      },
      findIssueLink(reference) {
        return Promise.resolve(
          withFeedbackStatus(
            [...links.values()].find(
              (link) =>
                JSON.stringify(link.reference) === JSON.stringify(reference),
            ),
          ),
        );
      },
      findFeedbackIssueLink({ tracker, feedbackId }) {
        return Promise.resolve(
          withFeedbackStatus(
            [...links.values()].find(
              (link) =>
                link.tracker === tracker && link.feedbackId === feedbackId,
            ),
          ),
        );
      },
      recordConvergence(update) {
        issueLinks.push(update);
        recordIssueLink(update);
        return Promise.resolve();
      },
      refreshIssueState({ id, issueState }) {
        const stored = links.get(id);
        if (stored) stored.issueState = issueState;
        return Promise.resolve();
      },
      detachIssueLink(link) {
        if (links.delete(link.id)) detachedLinks.push(link);
        return Promise.resolve();
      },
    },
    hasTrackerInPlan: () => Promise.resolve(trackersInPlan),
    sendEvents(sent) {
      events.push(...sent);
    },
    requestReviewerNotifications(requests) {
      notificationRequests.push(...requests);
    },
  };

  return {
    ...convergence,
    statuses,
    issueLinks,
    links,
    events,
    actors,
    activityEntries,
    detachedLinks,
    resolutionNotices,
    notificationRequests,
  };
}

export const jiraReference = {
  tracker: "jira",
  issueId: "10001",
  installationId: "installation_1",
} as const;

/** One Feedback, `feedback_1`, with one Jira Issue link, `link_1`. */
export function seedJiraConvergence({
  status,
  mirroredStatus = status,
  issueStatusCategory,
  trackersInPlan,
}: {
  status: FeedbackStatus;
  mirroredStatus?: FeedbackStatus | null;
  issueStatusCategory: string;
  trackersInPlan?: boolean;
}) {
  const link: InMemoryIssueLink = {
    tracker: "jira",
    id: "link_1",
    feedbackId: "feedback_1",
    mirroredStatus,
    issueState: { issueStatusCategory },
    reference: jiraReference,
  };
  return inMemoryStatusConvergence({ feedback_1: status }, [link], {
    trackersInPlan,
  });
}

/** A Tracker with Jira's two-state mapping and a scripted re-read. */
export function fakeJiraAdapter(
  observed: ObservedIssue<"jira">,
): TrackerAdapter<"jira"> {
  return {
    tracker: "jira",
    readIssue: () => Promise.resolve(observed),
    isMirroring: (state, status) =>
      isJiraStatusCategoryMirroring(state.issueStatusCategory, status),
    getImpliedStatus: (state) =>
      feedbackStatusFromJiraStatusCategory(state.issueStatusCategory),
  };
}
