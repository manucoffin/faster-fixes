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
import { Button } from "@workspace/ui/components/button";
import { Unplug } from "lucide-react";
import { toast } from "sonner";
import type { ListMcpConnectionsOutput } from "../../_services/list-mcp-connections";

type McpConnectionItemProps = {
  connection: ListMcpConnectionsOutput[number];
};

function formatDate(date: Date | string | null): string {
  if (!date) return "Never";
  return new Date(date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function McpConnectionItem({ connection }: McpConnectionItemProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: activeOrg } = useActiveOrganization();

  const endConnection = useMutation(
    trpc.authenticated.integrations.mcpConnection.end.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: trpc.authenticated.integrations.mcpConnection.list.queryKey(
            { organizationId: activeOrg?.id ?? "" },
          ),
        });
        toast.success("Connection ended.");
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  if (!activeOrg?.id) return null;

  return (
    <div className="flex items-start gap-4 py-3">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate font-medium">{connection.clientName}</span>
        {!connection.isOwn && (
          <span className="truncate text-xs text-muted-foreground">
            Connected by {connection.memberName ?? "Unknown"}
          </span>
        )}
        <ul className="text-xs text-muted-foreground">
          {connection.groups.length > 0 ? (
            connection.groups.map((group) => (
              <li key={group.id}>{group.label}</li>
            ))
          ) : (
            <li>No permissions under the current Role.</li>
          )}
        </ul>
        <div className="text-xs text-muted-foreground">
          Last used {formatDate(connection.lastUsedAt)} · Connected{" "}
          {formatDate(connection.connectedAt)}
        </div>
      </div>

      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="size-8 shrink-0"
            aria-label="End connection"
            title="End connection"
          >
            <Unplug className="size-3.5" />
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>End connection?</AlertDialogTitle>
            <AlertDialogDescription>
              This signs {connection.clientName} out of {activeOrg.name} on
              every machine where it is connected. Using it again takes a new
              sign-in from the client.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                endConnection.mutate({
                  organizationId: activeOrg.id,
                  connectionId: connection.id,
                })
              }
              variant="destructive"
            >
              End connection
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
