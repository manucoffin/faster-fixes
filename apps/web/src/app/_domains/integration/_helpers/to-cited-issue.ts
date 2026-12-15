import type { ActivityCitedIssue } from "@/app/_domains/feedback";

/** The columns of an Issue link that say which Issue it points to, per Tracker. */
export type IssueLinkIdentity =
  | { tracker: "github"; data: { issueNumber: number; issueUrl: string } }
  | { tracker: "linear"; data: { issueIdentifier: string; issueUrl: string } }
  | { tracker: "jira"; data: { issueKey: string; issueUrl: string } }
  | { tracker: "trello"; data: { cardShortLink: string; cardUrl: string } };

/** The Issue an Activity entry cites, keyed as its Tracker shows it. */
export function toCitedIssue(link: IssueLinkIdentity): ActivityCitedIssue {
  switch (link.tracker) {
    case "github":
      return {
        tracker: "github",
        issue: { key: `#${link.data.issueNumber}`, url: link.data.issueUrl },
      };
    case "linear":
      return {
        tracker: "linear",
        issue: { key: link.data.issueIdentifier, url: link.data.issueUrl },
      };
    case "jira":
      return {
        tracker: "jira",
        issue: { key: link.data.issueKey, url: link.data.issueUrl },
      };
    case "trello":
      return {
        tracker: "trello",
        issue: { key: link.data.cardShortLink, url: link.data.cardUrl },
      };
  }
}
