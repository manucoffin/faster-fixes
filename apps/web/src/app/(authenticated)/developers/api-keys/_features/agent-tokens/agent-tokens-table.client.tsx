"use client";

import { Badge } from "@workspace/ui/components/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table";
import type { AgentTokenCoverage } from "../../../_helpers/get-agent-token-coverage";
import type { ListAgentTokensOutput } from "../../../_services/list-agent-tokens";
import { AgentTokenPermissions } from "./agent-token-permissions.client";
import { AgentTokenRowActions } from "./agent-token-row-actions.client";

type AgentToken = ListAgentTokensOutput[number];

const STATE_BADGES = {
  active: { label: "Active", variant: "default" },
  expired: { label: "Expired", variant: "secondary" },
  revoked: { label: "Revoked", variant: "destructive" },
} as const;

type AgentTokensTableProps = {
  organizationId: string;
  tokens: ListAgentTokensOutput;
  /** Set once the end of v1 is dated: marks the tokens that still call it. */
  marksV1Calls: boolean;
  /** Whether the viewer may rename, revoke and delete: an `owner` or `admin`. */
  canManage: boolean;
};

export function AgentTokensTable({
  organizationId,
  tokens,
  marksV1Calls,
  canManage,
}: AgentTokensTableProps) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          <TableHead>Key</TableHead>
          <TableHead>Permissions</TableHead>
          <TableHead>Projects</TableHead>
          <TableHead>Last used</TableHead>
          <TableHead>Expires</TableHead>
          <TableHead>Status</TableHead>
          {canManage && (
            <TableHead>
              <span className="sr-only">Actions</span>
            </TableHead>
          )}
        </TableRow>
      </TableHeader>
      <TableBody>
        {tokens.map((token) => (
          <TableRow key={token.id}>
            <TableCell>
              <div className="max-w-56 truncate font-medium" title={token.name}>
                {token.name}
              </div>
            </TableCell>
            <TableCell className="font-mono text-xs text-muted-foreground">
              ••••{token.tokenLastFour}
            </TableCell>
            <TableCell className="min-w-48 whitespace-normal text-muted-foreground">
              <AgentTokenPermissions scopes={token.scopes} />
            </TableCell>
            <TableCell className="min-w-36 whitespace-normal text-muted-foreground">
              <Coverage coverage={token.coverage} />
            </TableCell>
            <TableCell className="text-muted-foreground">
              {token.lastUsedAt ? formatDate(token.lastUsedAt) : "Never"}
              {token.lastV1CallAt && (
                <div className="text-xs">
                  API v1: {formatDate(token.lastV1CallAt)}
                </div>
              )}
            </TableCell>
            <TableCell className="text-muted-foreground">
              {token.expiresAt ? formatDate(token.expiresAt) : "Never"}
            </TableCell>
            <TableCell>
              <Status token={token} marksV1Calls={marksV1Calls} />
            </TableCell>
            {canManage && (
              <TableCell>
                <AgentTokenRowActions
                  organizationId={organizationId}
                  token={token}
                />
              </TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

type CoverageProps = {
  coverage: AgentTokenCoverage;
};

function Coverage({ coverage }: CoverageProps) {
  if (coverage.kind === "all") return "All projects";
  if (coverage.kind === "projects") {
    return coverage.projects.map((project) => project.name).join(", ");
  }
  return (
    <>
      None
      <div className="text-xs text-amber-600 dark:text-amber-500">
        The projects this key covered were deleted. It reaches nothing.
      </div>
    </>
  );
}

type StatusProps = {
  token: AgentToken;
  marksV1Calls: boolean;
};

function Status({ token, marksV1Calls }: StatusProps) {
  const badge = STATE_BADGES[token.state];

  return (
    <div className="flex items-center gap-2">
      <Badge variant={badge.variant}>{badge.label}</Badge>
      {marksV1Calls && token.stillCallsV1 && (
        <Badge
          variant="outline"
          title="Called REST API v1 in the last 90 days."
        >
          Calls v1
        </Badge>
      )}
    </div>
  );
}

function formatDate(date: Date) {
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
