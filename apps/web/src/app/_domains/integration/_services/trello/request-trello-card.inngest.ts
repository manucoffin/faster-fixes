import { findAwaitedFeedback } from "../../_helpers/find-awaited-feedback";
import { hasIntegrationInPlan } from "../has-integration-in-plan";
import { prisma } from "@workspace/db";
import { inngest } from "@/server/inngest";
import {
  buildEvent,
  feedbackCreatedEvent,
  feedbackIntegrationIssueRequestedEvent,
  trelloCardCreateRequestedEvent,
} from "@/server/inngest/events";

/**
 * Decides whether a Feedback gets a Trello card and holds it back for its
 * Recording or its title, then hands it to `create-trello-card`, which is throttled per
 * Installation. The split exists because the triggering events carry only the
 * Feedback, and a throttle key can only read the event.
 */
export const requestTrelloCard = inngest.createFunction(
  {
    id: "request-trello-card",
    retries: 3,
    triggers: [
      { event: feedbackCreatedEvent },
      {
        event: feedbackIntegrationIssueRequestedEvent,
        if: "event.data.target == 'trello'",
      },
    ],
  },
  async ({ event, step }) => {
    const { feedbackId } = event.data;

    const found = await readFeedback(feedbackId);

    if (!found) return { skipped: "feedback_not_found" };
    if (found.trelloIssueLink) return { skipped: "trello_card_already_exists" };

    const link = found.project.trelloLink;
    if (!link) return { skipped: "no_trello_link" };

    // On a Plan without the Integration the link is kept and nothing goes
    // through it. Read once: a run past this point goes to its end.
    if (!(await hasIntegrationInPlan(found.project.organizationId, "trello"))) {
      return { skipped: "trello_not_in_plan" };
    }

    // Auto-create only gates `feedback/created`. Manual creation
    // (`feedback/integration-issue-requested`) bypasses the switch.
    const isManualTrigger =
      event.name === "feedback/integration-issue-requested";
    if (!isManualTrigger && !link.autoCreateIssues) {
      return { skipped: "auto_create_disabled" };
    }

    const feedback = await findAwaitedFeedback({
      event,
      step,
      feedback: found,
      readFeedback: () => readFeedback(feedbackId),
    });
    if (!feedback) return { skipped: "feedback_not_found" };
    if (feedback.trelloIssueLink) {
      return { skipped: "trello_card_already_exists" };
    }

    await step.sendEvent(
      "request-card-creation",
      buildEvent(trelloCardCreateRequestedEvent, {
        feedbackId,
        installationId: link.trelloInstallationId,
        userId:
          event.name === "feedback/integration-issue-requested"
            ? event.data.userId
            : undefined,
      }),
    );

    return { requested: feedbackId };
  },
);

function readFeedback(feedbackId: string) {
  return prisma.feedback.findUnique({
    where: { id: feedbackId },
    select: {
      // What the wait reads: a declared Recording, and a title to wait for.
      description: true,
      recording: { select: { key: true } },
      recordingForm: true,
      transcript: { select: { state: true } },
      trelloIssueLink: { select: { id: true } },
      project: {
        select: {
          organizationId: true,
          trelloLink: {
            select: { autoCreateIssues: true, trelloInstallationId: true },
          },
        },
      },
    },
  });
}
