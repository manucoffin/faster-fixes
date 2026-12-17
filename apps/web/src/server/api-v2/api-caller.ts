import type { AuthenticatedApiToken } from "../api-tokens/find-api-token";

/**
 * Who acts for a caller: an API token, which acts for the Organization, or a
 * Member through an MCP connection, which acts as that Member.
 */
export type ApiCallerActor =
  | { kind: "api"; apiTokenId: string; name: string }
  | {
      kind: "user";
      userId: string;
      /** The MCP client the Member connected, such as "Claude Code". */
      clientName: string;
    };

/**
 * Who calls a v2 operation or an MCP tool: its Organization, the scopes it
 * holds, the Projects it reaches and who acts. REST builds it from an API
 * token; an MCP connection builds it from the Member who authorized it.
 */
export type ApiCaller = {
  organizationId: string;
  scopes: string[];
  /** The Projects the caller reaches, which every read and write filters by. */
  projects: { id: string; publicId: string }[];
  /** The chosen list, `null` when the caller reaches every Project. */
  coveredProjectIds: string[] | null;
  actor: ApiCallerActor;
};

/** What a read needs of its caller: the Organization, scopes and Projects. */
export type ApiCallerReach = Pick<
  ApiCaller,
  "organizationId" | "scopes" | "projects"
>;

/** The caller an API token makes. */
export function apiCallerOf(apiToken: AuthenticatedApiToken): ApiCaller {
  return {
    organizationId: apiToken.organizationId,
    scopes: apiToken.scopes,
    projects: apiToken.projects,
    coveredProjectIds: apiToken.coveredProjectIds,
    actor: { kind: "api", apiTokenId: apiToken.id, name: apiToken.name },
  };
}

/**
 * The Actor the domain services receive: an `api` one for a token, a `user`
 * one for a Member with the client's name, which the change keeps, whose
 * membership and Role they then check as they do for the dashboard.
 */
export function domainActorOf({ actor }: ApiCaller) {
  return actor.kind === "api"
    ? { kind: "api" as const, apiTokenId: actor.apiTokenId }
    : {
        kind: "user" as const,
        userId: actor.userId,
        clientName: actor.clientName,
      };
}

/**
 * The writer the domain services receive: the Actor, bounded to the Projects
 * the caller reaches. A Member is bounded too, so that an MCP connection
 * never reaches another Organization the Member belongs to.
 */
export function writerOf(caller: ApiCaller) {
  const projectIds = reachedProjectIds(caller);
  const { actor } = caller;
  return actor.kind === "api"
    ? {
        actor: { kind: "api" as const, apiTokenId: actor.apiTokenId },
        projectIds,
      }
    : {
        actor: {
          kind: "user" as const,
          userId: actor.userId,
          clientName: actor.clientName,
        },
        projectIds,
      };
}

/** The ids of the Projects the caller reaches. */
export function reachedProjectIds({ projects }: ApiCallerReach) {
  return projects.map(({ id }) => id);
}
