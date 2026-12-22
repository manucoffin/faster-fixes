"use client";

import { useTRPC } from "@/lib/trpc/trpc-client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@workspace/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@workspace/ui/components/form";
import { Input } from "@workspace/ui/components/input";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import {
  UpdateAgentTokenSchema,
  type UpdateAgentTokenInput,
} from "../../../_services/update-agent-token.schema";
import { useInvalidateAgentTokens } from "./use-invalidate-agent-tokens";

type UpdateAgentTokenDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus: () => void;
  organizationId: string;
  tokenId: string;
  name: string;
};

/** Renames a token: its name is the only thing that changes after creation. */
export function UpdateAgentTokenDialog({
  open,
  onOpenChange,
  onCloseAutoFocus,
  organizationId,
  tokenId,
  name,
}: UpdateAgentTokenDialogProps) {
  const trpc = useTRPC();
  const invalidateTokens = useInvalidateAgentTokens(organizationId);

  const form = useForm<UpdateAgentTokenInput>({
    resolver: zodResolver(UpdateAgentTokenSchema),
    values: { organizationId, tokenId, name },
  });

  const updateToken = useMutation(
    trpc.authenticated.developers.agentToken.update.mutationOptions({
      onSuccess: async () => {
        await invalidateTokens();
        toast.success("API key renamed.");
        onOpenChange(false);
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  const handleOpenChange = (next: boolean) => {
    if (!next) form.reset();
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>Rename API key</DialogTitle>
          <DialogDescription>
            The name helps you recognize the key. Its permissions do not change.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit((values) => updateToken.mutate(values))}
            className="flex flex-col gap-6"
          >
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name</FormLabel>
                  <FormControl>
                    <Input
                      autoComplete="off"
                      disabled={updateToken.isPending}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => handleOpenChange(false)}
                disabled={updateToken.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={updateToken.isPending}>
                {updateToken.isPending ? "Saving..." : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
