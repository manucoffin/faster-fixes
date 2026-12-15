"use client";

import { useTRPC } from "@/lib/trpc/trpc-client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@workspace/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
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
import { Pencil } from "lucide-react";
import * as React from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import {
  UpdateAgentTokenSchema,
  type UpdateAgentTokenInput,
} from "../../_services/update-agent-token.schema";

type UpdateAgentTokenDialogProps = {
  organizationId: string;
  tokenId: string;
  name: string;
};

/** Renames a token: its name is the only thing that changes after creation. */
export function UpdateAgentTokenDialog({
  organizationId,
  tokenId,
  name,
}: UpdateAgentTokenDialogProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [open, setOpen] = React.useState(false);

  const form = useForm<UpdateAgentTokenInput>({
    resolver: zodResolver(UpdateAgentTokenSchema),
    values: { organizationId, tokenId, name },
  });

  const updateToken = useMutation(
    trpc.authenticated.integrations.agentToken.update.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: trpc.authenticated.integrations.agentToken.list.queryKey({
            organizationId,
          }),
        });
        toast.success("Token renamed.");
        setOpen(false);
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  const handleOpenChange = (next: boolean) => {
    if (!next) form.reset();
    setOpen(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          aria-label="Rename token"
        >
          <Pencil className="size-3.5" />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Rename token</DialogTitle>
          <DialogDescription>
            The name helps you recognize the token. Its permissions do not
            change.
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
