"use client";

import { useActiveOrganization } from "@/lib/auth";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@workspace/ui/components/alert-dialog";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { CircleOff, ShieldOff, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { AgentTokenCoverage } from "../../../_helpers/get-agent-token-coverage";
import type { ListAgentTokensOutput } from "../../../_services/list-agent-tokens";
import { UpdateAgentTokenDialog } from "./update-agent-token-dialog.client";

type AgentTokenItemProps = {
  token: ListAgentTokensOutput[number];
  /** Set once the end of v1 is dated, for a token that still calls it. */
  marksV1Call: boolean;
  /** Whether the viewer may rename, revoke and delete: an `owner` or `admin`. */
  canManage: boolean;
};

const STATE_BADGES = {
  active: { label: "Active", variant: "default" },
  expired: { label: "Expired", variant: "secondary" },
  revoked: { label: "Revoked", variant: "destructive" },
} as const;

function formatDate(date: Date | string | null): string {
  if (!date) return "Never";
  return new Date(date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatCoverage(coverage: AgentTokenCoverage): string {
  if (coverage.kind === "all") return "All projects";
  if (coverage.kind === "none") return "No projects";
  return coverage.projects.map((project) => project.name).join(", ");
}

export function AgentTokenItem({
  token,
  marksV1Call,
  canManage,
}: AgentTokenItemProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: activeOrg } = useActiveOrganization();

  const invalidateTokens = () =>
    queryClient.invalidateQueries({
      queryKey: trpc.authenticated.developers.agentToken.list.queryKey({
        organizationId: activeOrg?.id ?? "",
      }),
    });

  const revokeToken = useMutation(
    trpc.authenticated.developers.agentToken.revoke.mutationOptions({
      onSuccess: async () => {
        await invalidateTokens();
        toast.success("Token revoked.");
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  const deleteToken = useMutation(
    trpc.authenticated.developers.agentToken.delete.mutationOptions({
      onSuccess: async () => {
        await invalidateTokens();
        toast.success("Token deleted.");
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  if (!activeOrg?.id) return null;

  return (
    <div className="flex items-start gap-4 py-3">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate font-medium">{token.name}</span>
        <code className="text-xs text-muted-foreground">
          ••••{token.tokenLastFour}
        </code>
        <div className="font-mono text-xs break-words text-muted-foreground">
          {token.scopes.join(", ")}
        </div>
        <div className="text-xs break-words text-muted-foreground">
          Projects: {formatCoverage(token.coverage)}
        </div>
        {token.coverage.kind === "none" && (
          <div className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-500">
            <CircleOff className="size-3.5 shrink-0" />
            The projects this token covered were deleted. It reaches nothing.
          </div>
        )}
        <div className="text-xs text-muted-foreground">
          Created by {token.creatorName ?? "Unknown"} · Last used{" "}
          {formatDate(token.lastUsedAt)} · Last v1 call{" "}
          {formatDate(token.lastV1CallAt)} ·{" "}
          {token.expiresAt
            ? `${token.state === "expired" ? "Expired" : "Expires"} ${formatDate(token.expiresAt)}`
            : "No expiration"}
        </div>
      </div>

      <div className="flex items-center gap-2">
        {marksV1Call && (
          <Badge
            variant="outline"
            title="Called REST API v1 in the last 90 days."
          >
            Calls v1
          </Badge>
        )}
        <Badge variant={STATE_BADGES[token.state].variant}>
          {STATE_BADGES[token.state].label}
        </Badge>

        {canManage && (
          <div className="flex shrink-0 gap-1">
            <UpdateAgentTokenDialog
              organizationId={activeOrg.id}
              tokenId={token.id}
              name={token.name}
            />
            {token.state !== "revoked" && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="ghost" size="icon" className="size-8">
                    <ShieldOff className="size-3.5" />
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Revoke token?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This will immediately invalidate the token. Any agent
                      using it will lose access.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={() =>
                        revokeToken.mutate({
                          organizationId: activeOrg.id,
                          tokenId: token.id,
                        })
                      }
                      variant="destructive"
                    >
                      Revoke
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}

            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="ghost" size="icon" className="size-8">
                  <Trash2 className="size-3.5" />
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete token?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will permanently delete the token. This action cannot
                    be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() =>
                      deleteToken.mutate({
                        organizationId: activeOrg.id,
                        tokenId: token.id,
                      })
                    }
                    variant="destructive"
                  >
                    Delete
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        )}
      </div>
    </div>
  );
}
