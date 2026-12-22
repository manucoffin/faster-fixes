import { auth } from "@/server/auth";
import { ForbiddenError } from "@/server/errors/domain-errors";
import { isCloud } from "@/utils/environment/env";
import { getAppUrl } from "@/utils/url/get-app-url";

export async function upgradeSubscription({
  planName,
  annual,
  headers,
}: {
  planName: string;
  annual?: boolean;
  headers: Headers;
}) {
  if (!isCloud()) {
    throw new ForbiddenError("Billing is only available in cloud mode.");
  }

  const activeOrganization = await auth.api.getFullOrganization({ headers });

  // The denial needs the loaded Organization, so it belongs here rather than
  // at the transport edge.
  if (!activeOrganization) {
    throw new ForbiddenError("You do not have an active organization");
  }

  const appUrl = getAppUrl();

  return auth.api.upgradeSubscription({
    body: {
      plan: planName,
      referenceId: activeOrganization.id,
      customerType: "organization",
      annual: annual ?? false,
      successUrl: `${appUrl}/organization/billing?success=true`,
      cancelUrl: `${appUrl}/organization/billing?cancelled=true`,
      disableRedirect: true,
      returnUrl: `${appUrl}/organization/billing`,
    },
    headers,
  });
}
