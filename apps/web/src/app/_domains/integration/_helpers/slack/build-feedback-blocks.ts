import {
  type FeedbackStatus,
  formatNarratedRecordingDuration,
  readFeedbackTitle,
} from "@/app/_domains/feedback";
import { describeVideoLocation } from "../github/format-issue-body";

// Block Kit blocks are loosely typed; we model only the shapes we emit rather
// than depending on the full Block Kit type surface.
type SlackBlock = Record<string, unknown>;

/**
 * Identifies who moved a feedback to its current status. The "agent" actor lets
 * us distinguish automated resolutions from human ones in the badge.
 */
export type FeedbackActor = "agent" | "human";

/**
 * The badge's actor from a Status change event: an API token is an agent,
 * and so is a Member acting through an MCP client, the client's name being
 * what tells it from a change made in the dashboard. A Tracker is human.
 */
export function readFeedbackActor({
  actor,
  changedBy,
}: {
  actor: "user" | "agent" | "tracker";
  changedBy?: { kind: string; clientName?: string };
}): FeedbackActor {
  if (actor === "agent") return "agent";
  return changedBy?.kind === "user" && changedBy.clientName ? "agent" : "human";
}

/**
 * Renders a short status badge with an emoji prefix. The resolved state varies
 * by actor so the workspace can tell automated fixes from manual ones.
 */
export function statusBadge(
  status: FeedbackStatus,
  actor: FeedbackActor,
): string {
  switch (status) {
    case "new":
      return "🆕 New";
    case "in_progress":
      return "⏳ In progress";
    case "resolved":
      return actor === "agent" ? "🤖 Resolved by agent" : "✅ Resolved";
    case "archived":
      return "🗄️ Archived";
    default: {
      // Exhaustiveness guard: a new FeedbackStatus must update this badge.
      const exhaustiveCheck: never = status;
      return exhaustiveCheck;
    }
  }
}

type BuildFeedbackBlocksFeedback = {
  reviewerName: string | null;
  description: string;
  recordingDurationMs?: number | null;
  // "narrated" or "automatic"; null when the Feedback never had a Recording.
  recordingForm?: string | null;
  // The stored first sentence of a ready transcript only, never the sentences
  // (ADR-0028).
  firstSentence?: string | null;
  pageUrl: string | null;
  browserName: string | null;
  os: string | null;
  // Optional: absent or null on a page Feedback (ADR-0020).
  videoId?: string | null;
  videoTitle?: string | null;
  startMs?: number | null;
  endMs?: number | null;
  frameX?: number | null;
  frameY?: number | null;
  frameWidth?: number | null;
  frameHeight?: number | null;
};

type BuildFeedbackBlocksParams = {
  feedback: BuildFeedbackBlocksFeedback;
  status: FeedbackStatus;
  actor: FeedbackActor;
  dashboardUrl: string;
  // The player link, only for a Feedback that has a Recording at build time.
  playerUrl?: string | null;
  screenshotUrl: string | null;
};

type BuildFeedbackBlocksResult = {
  blocks: SlackBlock[];
  text: string;
};

/**
 * Builds the Slack Block Kit payload for a feedback notification. Pure: callers
 * pass a freshly minted screenshot URL since signed asset URLs are short-lived.
 */
export function buildFeedbackBlocks({
  feedback,
  status,
  actor,
  dashboardUrl,
  playerUrl = null,
  screenshotUrl,
}: BuildFeedbackBlocksParams): BuildFeedbackBlocksResult {
  const reviewerName = feedback.reviewerName ?? "Anonymous";
  const description = formatSlackTitle(feedback);
  const narrated = feedback.recordingForm === "narrated";

  const blocks: SlackBlock[] = [
    {
      type: "section",
      text: {
        type: "mrkdwn",
        text: `*${reviewerName}*\n${description}`,
      },
    },
  ];

  const contextElements: SlackBlock[] = [];

  // A video Feedback names the Video, the time and the position on the frame
  // where a page Feedback links its page.
  if (feedback.videoId) {
    contextElements.push({
      type: "mrkdwn",
      text: describeVideoLocation(feedback).join(" · "),
    });
  } else if (feedback.pageUrl) {
    contextElements.push({
      type: "mrkdwn",
      text: `<${feedback.pageUrl}|${feedback.pageUrl}>`,
    });
  }

  const environment = [feedback.browserName, feedback.os]
    .filter((part): part is string => Boolean(part))
    .join(" · ");

  if (environment) {
    contextElements.push({ type: "mrkdwn", text: environment });
  }

  // The duration is cleared with a removed Recording, so it goes with it.
  if (narrated && feedback.recordingDurationMs) {
    contextElements.push({
      type: "mrkdwn",
      text: formatNarratedRecordingDuration(feedback.recordingDurationMs),
    });
  }

  // Slack rejects a context block without elements.
  if (contextElements.length > 0) {
    blocks.push({ type: "context", elements: contextElements });
  }

  if (screenshotUrl) {
    blocks.push({
      type: "image",
      image_url: screenshotUrl,
      alt_text: feedback.videoId ? "Video frame" : "Feedback screenshot",
    });
  }

  blocks.push({
    type: "section",
    text: {
      type: "mrkdwn",
      text: `*Status:* ${statusBadge(status, actor)}`,
    },
  });

  const openButton = {
    type: "button",
    text: { type: "plain_text", text: "Open in Faster Fixes" },
    url: dashboardUrl,
  };

  // A section holds a single accessory, so two buttons need an actions block.
  if (playerUrl) {
    blocks.push({
      type: "actions",
      elements: [
        openButton,
        {
          type: "button",
          text: {
            type: "plain_text",
            text: narrated ? "Play narrated recording" : "Play recording",
          },
          url: playerUrl,
        },
      ],
    });
  } else {
    blocks.push({
      type: "section",
      text: {
        type: "mrkdwn",
        text: `<${dashboardUrl}|Open in Faster Fixes>`,
      },
      accessory: openButton,
    });
  }

  const text = `New feedback from ${reviewerName}: ${description}`;

  return { blocks, text };
}

/**
 * The title rule styled by source: the note as written, the first sentence in
 * quotes so the channel can tell it was spoken, the label as is.
 */
function formatSlackTitle(feedback: BuildFeedbackBlocksFeedback): string {
  const title = readFeedbackTitle(feedback);
  return title.source === "firstSentence" ? `"${title.text}"` : title.text;
}
