"use client";

import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@workspace/ui/components/hover-card";
import { Check, Minus } from "lucide-react";
import { Fragment } from "react";
import { describeAgentTokenScopes } from "../../_helpers/describe-agent-token-scopes";
import {
  AGENT_TOKEN_RESOURCE_OPTIONS,
  AGENT_TOKEN_SINGLE_SCOPES,
} from "./agent-token-scope-options";

type AgentTokenPermissionsProps = {
  scopes: readonly string[];
};

/** The permissions in a few words, and each of them on hover or focus. */
export function AgentTokenPermissions({ scopes }: AgentTokenPermissionsProps) {
  const holds = (scope: string) => scopes.includes(scope);

  return (
    <HoverCard openDelay={150} closeDelay={100}>
      <HoverCardTrigger asChild>
        <button
          type="button"
          className="cursor-help rounded-sm text-left underline decoration-muted-foreground/60 decoration-dashed underline-offset-4 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          {describeAgentTokenScopes(scopes).map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
        </button>
      </HoverCardTrigger>
      <HoverCardContent align="start" className="w-72">
        <div className="grid grid-cols-[1fr_auto_auto] items-center gap-x-6 gap-y-2 text-sm">
          <span className="text-xs font-medium text-muted-foreground">
            Resource
          </span>
          <span className="text-xs font-medium text-muted-foreground">
            Read
          </span>
          <span className="text-xs font-medium text-muted-foreground">
            Write
          </span>
          {AGENT_TOKEN_RESOURCE_OPTIONS.map(({ label, read, write }) => (
            <Fragment key={label}>
              <span>{label}</span>
              <PermissionMark granted={holds(read)} />
              <PermissionMark granted={holds(write)} />
            </Fragment>
          ))}
          {AGENT_TOKEN_SINGLE_SCOPES.filter(
            ({ scope, legacy }) => !legacy || holds(scope),
          ).map(({ scope, label }) => (
            <Fragment key={scope}>
              <span className="col-span-2">{label}</span>
              <PermissionMark granted={holds(scope)} />
            </Fragment>
          ))}
        </div>
      </HoverCardContent>
    </HoverCard>
  );
}

type PermissionMarkProps = {
  granted: boolean;
};

function PermissionMark({ granted }: PermissionMarkProps) {
  return (
    <span className="flex justify-center">
      {granted ? (
        <Check className="size-4 text-success" aria-hidden />
      ) : (
        <Minus className="size-4 text-muted-foreground/50" aria-hidden />
      )}
      <span className="sr-only">{granted ? "Yes" : "No"}</span>
    </span>
  );
}
