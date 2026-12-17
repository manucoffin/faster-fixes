/**
 * Who or what made a change to a Feedback. Every service that changes a
 * Feedback's state receives one from its caller and never infers it.
 */
export type Actor =
  | {
      kind: "user";
      userId: string;
      /**
       * The MCP client the Member acted through, such as "Claude Code";
       * absent for a change made in the dashboard.
       */
      clientName?: string;
    }
  | { kind: "reviewer"; reviewerId: string }
  | { kind: "api"; apiTokenId: string }
  | { kind: "tracker"; tracker: "github" | "linear" | "jira" | "trello" }
  | { kind: "system" };

export type ActorKind = Actor["kind"];

/** The Actor narrowed to the kinds a caller accepts. */
export type ActorOf<K extends ActorKind> = Extract<Actor, { kind: K }>;
