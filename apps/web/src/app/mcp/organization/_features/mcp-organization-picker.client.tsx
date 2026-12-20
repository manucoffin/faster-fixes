"use client";

import { $fetch } from "@/lib/auth";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@workspace/ui/components/button";
import { Label } from "@workspace/ui/components/label";
import {
  RadioGroup,
  RadioGroupItem,
} from "@workspace/ui/components/radio-group";
import { useState } from "react";

type OrganizationChoice = {
  id: string;
  name: string;
  roleLabel: string;
};

type McpOrganizationPickerProps = {
  clientName: string;
  organizations: OrganizationChoice[];
  preselectedId: string;
};

/** What the Member reads when the server refuses the choice. */
function describeRefusal(status: number) {
  if (status === 403) return "You are not a Member of this Organization.";
  if (status === 400 || status === 401) {
    return "This sign-in has expired. Start again from your client.";
  }
  return "Something went wrong. Please try again.";
}

/**
 * Keeps the choice for this flow, then continues it to the consent page.
 * The client plugin adds the signed query to both requests.
 */
async function pickOrganization(organizationId: string) {
  const picked = await $fetch("/mcp/organization", {
    method: "POST",
    body: { organizationId },
  });
  if (picked.error) throw new Error(describeRefusal(picked.error.status));

  const continued = await $fetch<{ url: string }>("/oauth2/continue", {
    method: "POST",
    body: { postLogin: true },
  });
  if (continued.error) {
    throw new Error(describeRefusal(continued.error.status));
  }
  window.location.assign(continued.data.url);
}

export function McpOrganizationPicker({
  clientName,
  organizations,
  preselectedId,
}: McpOrganizationPickerProps) {
  const [selected, setSelected] = useState(preselectedId);
  const pickMutation = useMutation({ mutationFn: pickOrganization });
  // The page is left on success, so the form stays disabled until then.
  const isPicking = pickMutation.isPending || pickMutation.isSuccess;

  return (
    <div className="space-y-8">
      <div className="space-y-3 text-center">
        <h1 className="text-2xl leading-snug font-semibold">
          Choose an Organization
        </h1>
        <p className="text-muted-foreground">
          {clientName} will work in the Organization you choose. Your dashboard
          stays on its current Organization.
        </p>
      </div>

      <RadioGroup
        value={selected}
        onValueChange={setSelected}
        disabled={isPicking}
        aria-label="Organization"
        className="grid-cols-1 gap-0 divide-y rounded-lg border"
      >
        {organizations.map((organization) => (
          <Label
            key={organization.id}
            htmlFor={`organization-${organization.id}`}
            className="flex cursor-pointer items-center gap-3 p-4"
          >
            <RadioGroupItem
              value={organization.id}
              id={`organization-${organization.id}`}
            />
            <span className="min-w-0 flex-1 truncate font-medium">
              {organization.name}
            </span>
            <span className="shrink-0 text-sm font-normal text-muted-foreground">
              {organization.roleLabel}
            </span>
          </Label>
        ))}
      </RadioGroup>

      <div className="space-y-3">
        <Button
          className="w-full"
          disabled={isPicking}
          onClick={() => pickMutation.mutate(selected)}
        >
          Continue
        </Button>
        {pickMutation.isError && (
          <p className="text-sm text-destructive">
            {pickMutation.error.message}
          </p>
        )}
      </div>
    </div>
  );
}
