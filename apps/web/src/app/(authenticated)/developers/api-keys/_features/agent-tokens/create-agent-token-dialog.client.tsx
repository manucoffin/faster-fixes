"use client";

import { useActiveOrganization } from "@/lib/auth";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@workspace/ui/components/button";
import { CopyButton } from "@workspace/ui/components/copy-button";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import { Plus } from "lucide-react";
import * as React from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { isFullCoverageScope } from "../../../_helpers/is-full-coverage-scope";
import {
  CreateAgentTokenSchema,
  type CreateAgentTokenInput,
} from "../../../_services/create-agent-token.schema";
import { ProjectCoverageFields } from "../../../_features/project-coverage/project-coverage-fields.client";
import { AGENT_TOKEN_EXPIRY_OPTIONS } from "./agent-token-scope-options";
import { AgentTokenScopeFields } from "./agent-token-scope-fields.client";

const EMPTY_VALUES: CreateAgentTokenInput = {
  organizationId: "",
  name: "",
  scopes: ["feedbacks:read"],
  expiry: "never",
  coversAllProjects: true,
  projectIds: [],
};

export function CreateAgentTokenDialog() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: activeOrg } = useActiveOrganization();

  const [open, setOpen] = React.useState(false);
  const [rawToken, setRawToken] = React.useState<string | null>(null);
  // Read once a token exists, so never on the server: the dashboard is served
  // from the instance's own origin, which is the MCP server's.
  const mcpServerUrl = rawToken ? `${window.location.origin}/api/mcp` : "";

  const form = useForm<CreateAgentTokenInput>({
    resolver: zodResolver(CreateAgentTokenSchema),
    defaultValues: EMPTY_VALUES,
  });

  const createToken = useMutation(
    trpc.authenticated.developers.agentToken.create.mutationOptions({
      onSuccess: (result) => setRawToken(result.rawToken),
      onError: (error) => toast.error(error.message),
    }),
  );

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      // Refresh the list on close only, once the token has been copied.
      if (rawToken) {
        void queryClient.invalidateQueries({
          queryKey: trpc.authenticated.developers.agentToken.list.queryKey({
            organizationId: activeOrg?.id ?? "",
          }),
        });
      }
      form.reset(EMPTY_VALUES);
      setRawToken(null);
      createToken.reset();
    }
    setOpen(next);
  };

  const onSubmit = (values: CreateAgentTokenInput) => {
    if (!activeOrg?.id) return;
    createToken.mutate({ ...values, organizationId: activeOrg.id });
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="w-full">
          <Plus className="size-4" />
          Create token
        </Button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col sm:max-w-lg">
        {rawToken ? (
          <>
            <DialogHeader>
              <DialogTitle>API token created</DialogTitle>
              <DialogDescription>
                Copy this token now. It will not be shown again.
              </DialogDescription>
            </DialogHeader>

            <div className="flex items-center gap-2 rounded-md border bg-muted/50 py-1.5 pr-1.5 pl-3">
              <code className="min-w-0 flex-1 font-mono text-sm break-all">
                {rawToken}
              </code>
              <CopyButton
                content={rawToken}
                variant="ghost"
                size="icon"
                aria-label="Copy token"
              />
            </div>

            <div className="flex flex-col gap-2">
              <p className="text-sm text-muted-foreground">
                Connect an MCP client to this URL, with the token in an{" "}
                <code className="font-mono">Authorization: Bearer</code> header.
              </p>
              <div className="flex items-center gap-2 rounded-md border bg-muted/50 py-1.5 pr-1.5 pl-3">
                <code className="min-w-0 flex-1 font-mono text-sm break-all">
                  {mcpServerUrl}
                </code>
                <CopyButton
                  content={mcpServerUrl}
                  variant="ghost"
                  size="icon"
                  aria-label="Copy MCP server URL"
                />
              </div>
            </div>

            <DialogFooter>
              <Button onClick={() => handleOpenChange(false)}>Done</Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Create API token</DialogTitle>
              <DialogDescription>
                This token authenticates the Faster Fixes MCP server and the
                REST API for this organization. Its projects, permissions and
                expiration cannot be changed later.
              </DialogDescription>
            </DialogHeader>

            <Form {...form}>
              <form
                onSubmit={form.handleSubmit(onSubmit)}
                className="flex min-h-0 min-w-0 flex-col gap-6"
              >
                {/* The padding keeps focus rings clear of the scroll edge. */}
                <div className="-mx-6 -my-1 flex min-h-0 flex-col gap-6 overflow-y-auto px-6 py-1">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Name</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="e.g. Claude Code"
                            autoComplete="off"
                            disabled={createToken.isPending}
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <ProjectCoverageFields
                    idPrefix="agent-token"
                    disabled={createToken.isPending}
                    onCoversAllProjectsChange={(coversAllProjects) => {
                      // The webhook scopes need every Project, so choosing a
                      // list drops them rather than leaving them refused.
                      if (coversAllProjects) return;
                      form.setValue(
                        "scopes",
                        form
                          .getValues("scopes")
                          .filter((scope) => !isFullCoverageScope(scope)),
                      );
                    }}
                  />

                  <AgentTokenScopeFields disabled={createToken.isPending} />

                  <FormField
                    control={form.control}
                    name="expiry"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Expiration</FormLabel>
                        <Select
                          value={field.value}
                          onValueChange={field.onChange}
                          disabled={createToken.isPending}
                        >
                          <FormControl>
                            <SelectTrigger className="w-full">
                              <SelectValue />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {AGENT_TOKEN_EXPIRY_OPTIONS.map((option) => (
                              <SelectItem
                                key={option.value}
                                value={option.value}
                              >
                                {option.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => handleOpenChange(false)}
                    disabled={createToken.isPending}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={createToken.isPending}>
                    {createToken.isPending ? "Creating..." : "Create token"}
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
