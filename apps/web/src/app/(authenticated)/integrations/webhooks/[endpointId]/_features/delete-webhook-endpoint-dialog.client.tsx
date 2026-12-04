"use client";

import { useTRPC } from "@/lib/trpc/trpc-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@workspace/ui/components/alert-dialog";
import { Button } from "@workspace/ui/components/button";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

type DeleteWebhookEndpointDialogProps = {
  endpointId: string;
  url: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/** Confirms the deletion, then returns to the Integrations page. */
export function DeleteWebhookEndpointDialog({
  endpointId,
  url,
  open,
  onOpenChange,
}: DeleteWebhookEndpointDialogProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const router = useRouter();

  const deleteEndpoint = useMutation(
    trpc.authenticated.integrations.webhookEndpoint.delete.mutationOptions({
      onSuccess: async () => {
        router.push("/integrations");
        await queryClient.invalidateQueries(
          trpc.authenticated.integrations.webhookEndpoint.list.queryFilter(),
        );
        toast.success("Endpoint deleted.");
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete endpoint?</AlertDialogTitle>
          <AlertDialogDescription>
            Faster Fixes stops sending requests to{" "}
            <span className="font-mono break-all">{url}</span>. Its Signing
            secret and delivery history are removed. This cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleteEndpoint.isPending}>
            Cancel
          </AlertDialogCancel>
          {/* A plain Button: AlertDialogAction would close before the mutation settles. */}
          <Button
            variant="destructive"
            disabled={deleteEndpoint.isPending}
            onClick={() => deleteEndpoint.mutate({ endpointId })}
          >
            {deleteEndpoint.isPending ? "Deleting..." : "Delete endpoint"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
