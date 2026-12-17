"use client";

import { mcpOrganizationUrl } from "@/app/_constants/routes";
import { $fetch } from "@/lib/auth";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@workspace/ui/components/button";
import { Checkbox } from "@workspace/ui/components/checkbox";
import { Label } from "@workspace/ui/components/label";
import Link from "next/link";
import { useState } from "react";

type PermissionGroup = {
  id: string;
  label: string;
  requires: string | null;
  scopes: readonly string[];
};

type McpConsentFormProps = {
  clientName: string;
  clientDomain: string;
  redirectUri: string;
  organizationName: string;
  /**
   * The signed query the Organization picker is opened with, for a Member of
   * several, so "Change" continues the same flow.
   */
  changeOrganizationQuery: string | null;
  groups: PermissionGroup[];
  /** The groups of the live MCP connection, `null` on a first connection. */
  currentGroupIds: string[] | null;
};

/** The scopes the checked groups give, with what lets the connection last. */
function scopeOf(groups: PermissionGroup[], checked: Set<string>) {
  return [
    ...groups
      .filter((group) => isChecked(group, checked))
      .flatMap((group) => group.scopes),
    "offline_access",
  ].join(" ");
}

function isChecked(group: PermissionGroup, checked: Set<string>) {
  return (
    checked.has(group.id) &&
    (group.requires === null || checked.has(group.requires))
  );
}

/** What the Member reads when the server refuses the answer. */
function describeRefusal(status: number) {
  if (status === 403) {
    return "A client cannot be authorized from an impersonated session.";
  }
  if (status === 400 || status === 401) {
    return "This sign-in has expired. Start again from your client.";
  }
  return "Something went wrong. Please try again.";
}

/** Posts the Member's answer; the client plugin adds the signed query. */
async function postConsent(answer: { accept: boolean; scope?: string }) {
  const { data, error } = await $fetch<{ url: string }>("/oauth2/consent", {
    method: "POST",
    body: answer,
  });
  if (error) throw new Error(describeRefusal(error.status));
  window.location.assign(data.url);
}

export function McpConsentForm({
  clientName,
  clientDomain,
  redirectUri,
  organizationName,
  changeOrganizationQuery,
  groups,
  currentGroupIds,
}: McpConsentFormProps) {
  const [checked, setChecked] = useState(
    () => new Set(currentGroupIds ?? groups.map((group) => group.id)),
  );
  const consentMutation = useMutation({ mutationFn: postConsent });
  const nothingChecked = !groups.some((group) => isChecked(group, checked));
  // The page is left on success, so the buttons stay disabled until then.
  const isAnswering = consentMutation.isPending || consentMutation.isSuccess;

  function toggle(id: string, value: boolean) {
    setChecked((current) => {
      const next = new Set(current);
      if (value) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  return (
    <div className="space-y-8">
      <div className="space-y-3 text-center">
        <h1 className="text-2xl leading-snug font-semibold">
          Connect {clientName} to {organizationName}
        </h1>
        <p className="text-muted-foreground">
          {clientName} will act as you in {organizationName}, with the
          permissions you choose below.
        </p>
      </div>

      {currentGroupIds && (
        <p className="rounded-lg border bg-muted/50 p-4 text-sm">
          {clientName} is already connected to {organizationName}. Changes apply
          everywhere it is connected.
        </p>
      )}

      <dl className="space-y-2 rounded-lg border p-4 text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">Client</dt>
          <dd className="truncate font-medium">{clientDomain}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="shrink-0 text-muted-foreground">Sends you back to</dt>
          <dd className="truncate font-medium" title={redirectUri}>
            {redirectUri}
          </dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">Organization</dt>
          <dd className="flex min-w-0 items-baseline gap-2">
            <span className="truncate font-medium">{organizationName}</span>
            {changeOrganizationQuery && (
              <Link
                href={`${mcpOrganizationUrl}?${changeOrganizationQuery}`}
                className="shrink-0 text-muted-foreground underline underline-offset-4 hover:text-foreground"
              >
                Change
              </Link>
            )}
          </dd>
        </div>
      </dl>

      <fieldset className="space-y-3">
        <legend className="mb-3 text-sm font-medium">Permissions</legend>
        {groups.map((group) => {
          const blocked =
            group.requires !== null && !checked.has(group.requires);
          return (
            <div key={group.id} className="flex items-center gap-3">
              <Checkbox
                id={`group-${group.id}`}
                checked={isChecked(group, checked)}
                disabled={blocked || isAnswering}
                onCheckedChange={(value) => toggle(group.id, value === true)}
              />
              <Label
                htmlFor={`group-${group.id}`}
                className={blocked ? "text-muted-foreground" : undefined}
              >
                {group.label}
              </Label>
            </div>
          );
        })}
      </fieldset>

      <div className="space-y-3">
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button
            variant="outline"
            disabled={isAnswering}
            onClick={() => consentMutation.mutate({ accept: false })}
          >
            Cancel
          </Button>
          <Button
            disabled={nothingChecked || isAnswering}
            onClick={() =>
              consentMutation.mutate({
                accept: true,
                scope: scopeOf(groups, checked),
              })
            }
          >
            Allow
          </Button>
        </div>
        {consentMutation.isError && (
          <p className="text-sm text-destructive">
            {consentMutation.error.message}
          </p>
        )}
      </div>
    </div>
  );
}
