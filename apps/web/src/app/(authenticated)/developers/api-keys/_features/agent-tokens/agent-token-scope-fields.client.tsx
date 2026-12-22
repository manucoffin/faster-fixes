"use client";

import { Checkbox } from "@workspace/ui/components/checkbox";
import {
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@workspace/ui/components/form";
import { Label } from "@workspace/ui/components/label";
import { useFormContext, useWatch } from "react-hook-form";
import { isFullCoverageScope } from "../../../_helpers/is-full-coverage-scope";
import { type CreateAgentTokenInput } from "../../../_services/create-agent-token.schema";
import { AGENT_TOKEN_RESOURCE_OPTIONS } from "./agent-token-scope-options";

type AgentTokenScope = CreateAgentTokenInput["scopes"][number];

type AgentTokenScopeFieldsProps = {
  disabled?: boolean;
};

/**
 * One Read and one Write checkbox per resource, plus Reply under Comments,
 * which requires Write on Comments. The webhook scopes need a token covering
 * every Project and are disabled once a list is chosen.
 */
export function AgentTokenScopeFields({
  disabled = false,
}: AgentTokenScopeFieldsProps) {
  const { control } = useFormContext<CreateAgentTokenInput>();
  const coversAllProjects = useWatch({ control, name: "coversAllProjects" });

  return (
    <FormField
      control={control}
      name="scopes"
      render={({ field }) => {
        const toggle = (scope: AgentTokenScope, checked: boolean) => {
          const next = checked
            ? [...field.value, scope]
            : field.value.filter((value) => value !== scope);
          // Reply cannot outlive Write on Comments.
          field.onChange(
            next.includes("comments:write")
              ? next
              : next.filter((value) => value !== "comments:reply"),
          );
        };
        const canReply = field.value.includes("comments:write");

        return (
          <FormItem>
            <FormLabel>Permissions</FormLabel>
            <FormDescription>
              Write access does not include read access.
              {!coversAllProjects &&
                " Webhook access requires a token covering every project."}
            </FormDescription>
            <div className="grid grid-cols-[1fr_auto_auto] items-center gap-x-6 gap-y-2.5 rounded-md border p-3">
              <span className="text-xs font-medium text-muted-foreground">
                Resource
              </span>
              <span className="text-xs font-medium text-muted-foreground">
                Read
              </span>
              <span className="text-xs font-medium text-muted-foreground">
                Write
              </span>
              {AGENT_TOKEN_RESOURCE_OPTIONS.map((resource) => (
                <ScopeRow
                  key={resource.label}
                  label={resource.label}
                  readScope={resource.read}
                  writeScope={resource.write}
                  scopes={field.value}
                  disabled={
                    disabled ||
                    (!coversAllProjects && isFullCoverageScope(resource.read))
                  }
                  onToggle={toggle}
                />
              ))}
              <div className="col-span-3 flex items-start gap-2 border-t pt-2.5">
                <Checkbox
                  id="agent-token-scope-comments-reply"
                  className="mt-0.5"
                  checked={field.value.includes("comments:reply")}
                  disabled={!canReply || disabled}
                  onCheckedChange={(checked) =>
                    toggle("comments:reply", checked === true)
                  }
                />
                <Label
                  htmlFor="agent-token-scope-comments-reply"
                  className="flex flex-col items-start gap-0.5 font-normal"
                >
                  Reply to comments
                  <span className="text-xs text-muted-foreground">
                    Sends an email to the reviewer. Requires write access to
                    comments.
                  </span>
                </Label>
              </div>
            </div>
            <FormMessage />
          </FormItem>
        );
      }}
    />
  );
}

type ScopeRowProps = {
  label: string;
  readScope: AgentTokenScope;
  writeScope: AgentTokenScope;
  scopes: AgentTokenScope[];
  disabled?: boolean;
  onToggle: (scope: AgentTokenScope, checked: boolean) => void;
};

function ScopeRow({
  label,
  readScope,
  writeScope,
  scopes,
  disabled,
  onToggle,
}: ScopeRowProps) {
  return (
    <>
      <span className="text-sm">{label}</span>
      {[readScope, writeScope].map((scope) => (
        <Checkbox
          key={scope}
          aria-label={`${label}: ${scope.endsWith(":read") ? "read" : "write"}`}
          checked={scopes.includes(scope)}
          disabled={disabled}
          onCheckedChange={(checked) => onToggle(scope, checked === true)}
          className="justify-self-center"
        />
      ))}
    </>
  );
}
