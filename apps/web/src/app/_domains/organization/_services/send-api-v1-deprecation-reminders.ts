import {
  API_V1_MIGRATION_GUIDE_URL,
  formatApiV1Day,
  getApiV1Deprecation,
  type ApiV1Deprecation,
} from "@/app/_constants/api-v1-deprecation";
import { mailer } from "@/lib/mailer/client";
import { SENDER_EMAIL } from "@/lib/mailer/constants";
import { renderEmail } from "@/lib/mailer/render-email";
import {
  ApiV1DeprecationReminderEmail,
  type ApiV1DeprecationReminderEmailProps,
} from "@/lib/mailer/templates/api-v1-deprecation-reminder";
import type { Mailer } from "@/lib/mailer/types";
import { getAppUrl } from "@/utils/url/get-app-url";
import { prisma } from "@workspace/db";
import { createElement } from "react";

import {
  getApiV1DeprecationMoment,
  type ApiV1DeprecationMoment,
} from "../_helpers/get-api-v1-deprecation-moment";
import {
  isStillCallingApiV1,
  RECENT_V1_CALL_MS,
} from "../_helpers/is-still-calling-api-v1";

const NOTIFIED_ROLES = ["owner", "admin"];

const SUBJECTS: Record<
  Exclude<ApiV1DeprecationMoment, "deprecation">,
  string
> = {
  six_months: "REST API v1 ends in 6 months",
  three_months: "REST API v1 ends in 3 months",
  one_month: "REST API v1 ends in 1 month",
  one_week: "REST API v1 ends in 1 week",
};

type CallingToken = {
  name: string;
  tokenLastFour: string;
  lastV1CallAt: Date;
};

/** What makes an Organization depend on v1: its tokens and its endpoints. */
type ApiV1Usage = {
  tokens: CallingToken[];
  /** The URLs of its enabled version 1 Webhook endpoints. */
  endpointUrls: string[];
};

/**
 * The daily reminder of the end of REST API v1 (ADR-0035): each Organization
 * with a token that still calls v1, or an enabled Webhook endpoint in Payload
 * version 1, which ends with it, receives the latest moment that has passed, once per `Sunset`, at its `owner` and `admin` Members. A moment is
 * claimed before the send, so a retry or a second run sends nothing twice and
 * a failed send is not retried. These are service emails to Members: outside
 * the Email ceiling and with no Stop link.
 */
export async function sendApiV1DeprecationReminders(
  {
    now = new Date(),
    deprecation = getApiV1Deprecation(),
  }: { now?: Date; deprecation?: ApiV1Deprecation | null } = {},
  db: typeof prisma = prisma,
  mail: Mailer = mailer,
) {
  if (!deprecation) return { moment: null, organizations: [] } as const;
  const moment = getApiV1DeprecationMoment(deprecation, now);
  if (!moment) return { moment: null, organizations: [] } as const;

  const usageByOrganization = await listApiV1Usage(now, db);
  const organizations = [];
  for (const [organizationId, usage] of usageByOrganization) {
    organizations.push({
      organizationId,
      ...(await sendReminder(
        { organizationId, usage, moment, deprecation },
        db,
        mail,
      )),
    });
  }
  return { moment, organizations } as const;
}

async function listApiV1Usage(now: Date, db: typeof prisma) {
  const [candidates, endpoints] = await Promise.all([
    listTokenCandidates(now, db),
    db.webhookEndpoint.findMany({
      where: { payloadVersion: 1, disabledAt: null },
      select: { organizationId: true, url: true },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  const byOrganization = new Map<string, ApiV1Usage>();
  const usageOf = (organizationId: string) => {
    const usage = byOrganization.get(organizationId) ?? {
      tokens: [],
      endpointUrls: [],
    };
    byOrganization.set(organizationId, usage);
    return usage;
  };
  for (const token of candidates) {
    // The query narrows; the shared definition decides, expiry included.
    if (!token.lastV1CallAt || !isStillCallingApiV1(token, now)) continue;
    usageOf(token.organizationId).tokens.push({
      name: token.name,
      tokenLastFour: token.tokenLastFour,
      lastV1CallAt: token.lastV1CallAt,
    });
  }
  for (const endpoint of endpoints) {
    usageOf(endpoint.organizationId).endpointUrls.push(endpoint.url);
  }
  return byOrganization;
}

function listTokenCandidates(now: Date, db: typeof prisma) {
  return db.agentToken.findMany({
    where: {
      lastV1CallAt: { gte: new Date(now.getTime() - RECENT_V1_CALL_MS) },
      revokedAt: null,
      isActive: true,
    },
    select: {
      organizationId: true,
      name: true,
      tokenLastFour: true,
      lastV1CallAt: true,
      revokedAt: true,
      isActive: true,
      expiresAt: true,
    },
    orderBy: { lastV1CallAt: "desc" },
  });
}

async function sendReminder(
  {
    organizationId,
    usage,
    moment,
    deprecation,
  }: {
    organizationId: string;
    usage: ApiV1Usage;
    moment: ApiV1DeprecationMoment;
    deprecation: ApiV1Deprecation;
  },
  db: typeof prisma,
  mail: Mailer,
) {
  const organization = await db.organization.findUnique({
    where: { id: organizationId },
    select: {
      name: true,
      members: {
        where: { role: { in: NOTIFIED_ROLES } },
        select: { user: { select: { email: true } } },
      },
    },
  });
  const recipients = [
    ...new Set(
      (organization?.members ?? [])
        .map((member) => member.user.email.toLowerCase().trim())
        .filter(Boolean),
    ),
  ];
  // Unclaimed, so an `owner` or `admin` added later still gets this moment.
  if (!organization || recipients.length === 0) {
    return { sent: false, reason: "no_recipient" } as const;
  }

  // An insert the unique triple refuses: only the first claim of a moment
  // for this `Sunset` wins, and a postponed `Sunset` starts afresh.
  const claim = await db.apiV1DeprecationNotice.createMany({
    data: [{ organizationId, sunsetAt: deprecation.sunsetAt, moment }],
    skipDuplicates: true,
  });
  if (claim.count === 0) {
    return { sent: false, reason: "already_sent" } as const;
  }

  const sunsetDay = formatApiV1Day(deprecation.sunsetAt);
  const subject =
    moment === "deprecation"
      ? `REST API v1 ends on ${sunsetDay}`
      : SUBJECTS[moment];
  const { html, text } = await renderEmail(
    createElement<ApiV1DeprecationReminderEmailProps>(
      ApiV1DeprecationReminderEmail,
      {
        title: subject,
        organizationName: organization.name,
        sunsetDay,
        tokens: usage.tokens.map((token) => ({
          name: token.name,
          lastFour: token.tokenLastFour,
          lastV1CallDay: formatApiV1Day(token.lastV1CallAt),
        })),
        endpointUrls: usage.endpointUrls,
        guideLink: API_V1_MIGRATION_GUIDE_URL,
        tokensLink: `${getAppUrl()}/developers/api-keys`,
      },
    ),
  );

  // Settled one by one, so an address the mailer refuses does not keep the
  // others from being told.
  const results = await Promise.allSettled(
    recipients.map((to) =>
      mail.emails.send({ from: SENDER_EMAIL, to, subject, body: html, text }),
    ),
  );
  return {
    sent: true,
    delivered: results.filter((result) => result.status === "fulfilled").length,
    failed: results.filter((result) => result.status === "rejected").length,
  } as const;
}

export type SendApiV1DeprecationRemindersOutput = Awaited<
  ReturnType<typeof sendApiV1DeprecationReminders>
>;
