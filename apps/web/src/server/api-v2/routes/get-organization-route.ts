import { z } from "@hono/zod-openapi";

import { getOrganizationCeilings } from "@/app/_domains/organization/_services/get-organization-ceilings";
import { SubscriptionPlanName } from "@/app/_domains/subscription";

import {
  getAttachmentStorage,
  getEmailCeiling,
} from "@/server/auth/subscription";
import { prisma } from "@workspace/db";

import { getApiRequestBudget } from "../../rate-limit/api-request-budget";
import { getInviteEmailCeiling } from "../../rate-limit/invite-email-ceiling";
import { createApiV2Route } from "../create-api-v2-route";
import { ProblemSchema } from "../problem";

const CeilingSchema = z
  .object({
    limit: z.number().int().nullable().openapi({
      description:
        "The Plan's ceiling, or `null` where there is none, so always on a self-hosted instance.",
      example: 5,
    }),
    used: z.number().int().openapi({
      description: "How much of it is used.",
      example: 3,
    }),
  })
  .openapi("Ceiling");

const RequestCounterSchema = z
  .object({
    limit: z.number().int().nullable().openapi({
      description:
        "Requests allowed per hour, or `null` on a self-hosted instance, which has no request budget.",
      example: 10000,
    }),
    used: z.number().int().openapi({
      description: "Requests counted in the current window.",
      example: 127,
    }),
    resets_at: z.string().nullable().openapi({
      description:
        "ISO 8601, UTC. When the current window ends, or `null` when no request opened one.",
      example: "2026-12-14T10:30:00.000Z",
    }),
  })
  .openapi("RequestCounter");

const EmailCeilingSchema = z
  .object({
    limit: z.number().int().nullable().openapi({
      description:
        "Emails allowed in the current window, or `null` on a self-hosted instance, which has no ceiling.",
      example: 5000,
    }),
    used: z.number().int().openapi({
      description: "Emails counted in the current window.",
      example: 412,
    }),
    resets_at: z.string().nullable().openapi({
      description:
        "ISO 8601, UTC. When the current window ends and the count starts again, or `null` when no window is open.",
      example: "2027-01-03T08:00:00.000Z",
    }),
  })
  .openapi("EmailCeiling");

const AttachmentStorageSchema = z
  .object({
    limit: z.number().int().nullable().openapi({
      description:
        "The Plan's Attachment storage in bytes, or `null` on a self-hosted instance, which has no limit.",
      example: 5000000000,
    }),
    used: z.number().int().openapi({
      description:
        "The bytes of the Organization's Attachments, those still uploading excepted.",
      example: 182044000,
    }),
  })
  .openapi("AttachmentStorage");

export const OrganizationSchema = z
  .object({
    id: z.string().openapi({ example: "3f2a1b0c-9d8e-4f7a-8b6c-5d4e3f2a1b0c" }),
    name: z.string().openapi({ example: "Acme Studio" }),
    plan: z.enum(Object.values(SubscriptionPlanName)).openapi({
      description:
        "The Plan the Organization is on. A self-hosted instance reports `agency`.",
      example: "pro",
    }),
    projects: CeilingSchema.openapi({
      description: "The Projects ceiling.",
    }),
    members: CeilingSchema.openapi({
      description: "The Members ceiling.",
    }),
    open_origins_per_project: z
      .object({
        limit: z.number().int().nullable().openapi({
          description:
            "The most Open origins a Project may hold: `0` on Free, which does not include them, and `null` on a self-hosted instance, which has no ceiling.",
          example: 3,
        }),
      })
      .openapi("PerProjectCeiling", {
        description:
          "The Open origins ceiling, which applies to each Project, so it has no `used`.",
      }),
    request_budget: z
      .object({
        reads: RequestCounterSchema,
        writes: RequestCounterSchema,
      })
      .openapi("RequestBudget", {
        description:
          "The two hourly counters every API token of the Organization shares, on v1 and v2: a `GET` is a read, any other method a write.",
      }),
    email_ceiling: EmailCeilingSchema.openapi({
      description:
        "The Email ceiling: emails to Reviewers, Invite emails and Reviewer notifications, the Organization may send per period. The period is the current month of the billing period on a paid Plan, the calendar month in UTC on the free Plan. Once reached, emails to Reviewers stop and nothing else does.",
    }),
    invite_email_ceiling: EmailCeilingSchema.openapi({
      description:
        "The Invite email ceiling: Invite emails the Organization may send per 24 hours, counted from the first one of the window.",
    }),
    attachment_storage: AttachmentStorageSchema.openapi({
      description:
        "Attachment storage: the bytes of Attachments the Plan allows the Organization to keep, apart from Video storage. Deleting an Attachment gives its bytes back at once. Once reached, new uploads are refused and nothing stored is touched.",
    }),
  })
  .openapi("Organization");

const ORGANIZATION_EXAMPLE = {
  id: "3f2a1b0c-9d8e-4f7a-8b6c-5d4e3f2a1b0c",
  name: "Acme Studio",
  plan: "pro",
  projects: { limit: 5, used: 3 },
  members: { limit: 5, used: 2 },
  open_origins_per_project: { limit: 3 },
  request_budget: {
    reads: {
      limit: 10000,
      used: 127,
      resets_at: "2026-12-14T10:30:00.000Z",
    },
    writes: {
      limit: 3000,
      used: 0,
      resets_at: null,
    },
  },
  email_ceiling: {
    limit: 5000,
    used: 412,
    resets_at: "2027-01-03T08:00:00.000Z",
  },
  invite_email_ceiling: {
    limit: 200,
    used: 3,
    resets_at: "2026-12-15T09:12:00.000Z",
  },
  attachment_storage: { limit: 5000000000, used: 182044000 },
} satisfies z.infer<typeof OrganizationSchema>;

export const getOrganizationRoute = createApiV2Route({
  method: "get",
  path: "/organization",
  operationId: "getOrganization",
  tags: ["Organization"],
  summary: "Read the Organization",
  description:
    "Returns the Organization the token belongs to, its Plan, each ceiling of the Plan with what is used, the request budget of the current hour, the two ceilings on emails to Reviewers, and Attachment storage. Any token may call it. A tool can read it to warn before a ceiling or the budget is reached.",
  scopes: [],
  responses: {
    200: {
      description: "The Organization.",
      content: {
        "application/json": {
          schema: OrganizationSchema,
          example: ORGANIZATION_EXAMPLE,
        },
      },
    },
    401: {
      description: "The token is missing, unknown, revoked or expired.",
      content: { "application/problem+json": { schema: ProblemSchema } },
    },
  },
});

/** The token's Organization in the `Organization` shape. */
export async function readOrganization(
  organizationId: string,
): Promise<z.infer<typeof OrganizationSchema>> {
  const organization = await getOrganizationCeilings(organizationId);
  const [budget, emailCeiling, inviteEmailCeiling, attachmentStorage] =
    await Promise.all([
      getApiRequestBudget(organizationId, organization.planName),
      getEmailCeiling(organizationId, prisma),
      getInviteEmailCeiling(organizationId, organization.planName),
      getAttachmentStorage(organizationId, prisma),
    ]);
  const counter = (figures: {
    limit: number | null;
    used: number;
    resetsAt: Date | null;
  }) => ({
    limit: figures.limit,
    used: figures.used,
    resets_at: figures.resetsAt?.toISOString() ?? null,
  });

  return {
    id: organization.id,
    name: organization.name,
    plan: organization.planName,
    projects: organization.projects,
    members: organization.members,
    open_origins_per_project: organization.openOriginsPerProject,
    request_budget: {
      reads: counter(budget.reads),
      writes: counter(budget.writes),
    },
    email_ceiling: counter(emailCeiling),
    invite_email_ceiling: counter(inviteEmailCeiling),
    attachment_storage: {
      limit: attachmentStorage.limit,
      used: attachmentStorage.used,
    },
  };
}
