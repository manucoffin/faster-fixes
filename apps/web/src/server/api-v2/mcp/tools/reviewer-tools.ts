import type { CallToolResult } from "@modelcontextprotocol/server";
import { z } from "zod";

import { sortValues } from "../../list-query";
import {
  createReviewerInviteRoute,
  postReviewerInvite,
} from "../../routes/create-reviewer-invite-route";
import {
  createReviewerLinkRoute,
  postReviewerLink,
} from "../../routes/create-reviewer-link-route";
import {
  createReviewerRoute,
  postReviewer,
} from "../../routes/create-reviewer-route";
import {
  listReviewersRoute,
  readReviewerPage,
  REVIEWER_SORT_FIELDS,
} from "../../routes/list-reviewers-route";
import {
  type ApiV2Reviewer,
  REVIEWER_CREATED_VIA,
  serializeReviewer,
} from "../../routes/reviewer-schema";
import {
  patchReviewer,
  updateReviewerRoute,
} from "../../routes/update-reviewer-route";
import {
  missingProjectProblem,
  resolveProjectFilter,
} from "../default-project";
import { defineMcpTool } from "../define-mcp-tool";
import { jsonPageResult, mcpPaginationInput } from "../mcp-tool-result";

// The Reviewer link is a secret that gives Feedback as the Reviewer: only the
// two tools that issue one return it, so that reading or editing people never
// puts their links in a model's context.

function withoutLink<R extends ApiV2Reviewer>({ link: _link, ...rest }: R) {
  return rest;
}

function jsonResult(value: unknown): CallToolResult {
  return { content: [{ type: "text", text: JSON.stringify(value) }] };
}

const reviewerIdInput = z
  .string()
  .min(1)
  .describe("The Reviewer `id`, from `list_reviewers`.");

const nameInput = z
  .string()
  .trim()
  .min(1)
  .describe(
    "The name the dashboard shows on the Reviewer's Feedback. Not blank.",
  );

const emailInput = z
  .email()
  .transform((email) => email.toLowerCase())
  .describe(
    "The address the Invite email and the Reviewer notifications go to, stored in lower case. Unique among the Widget Reviewers of the Project. The Reviewer may also set it themself, and it is published once they confirmed it.",
  );

const sendInviteInput = z.boolean().default(false);

export const listReviewersTool = defineMcpTool({
  name: "list_reviewers",
  description: [
    "Lists the Reviewers of every Project the credential reaches, newest first, or of the default Project when the server's URL sets one: the people at the client who give Feedback.",
    "Each carries its `id`, name, address, whether they are `active`, whether an email reaches them, what brought them and when they were last invited. The Reviewer link is never returned.",
  ].join(" "),
  operation: listReviewersRoute,
  hints: { readOnly: true },
  input: z
    .object({
      project: z
        .string()
        .min(1)
        .optional()
        .describe(
          "A Project `id`, from `list_projects`. Replaces the default Project for this call.",
        ),
      created_via: z
        .array(z.enum(REVIEWER_CREATED_VIA))
        .min(1)
        .optional()
        .describe(
          "Only the Reviewers brought by one of these: `member`, a Member in the dashboard; `api`, an API token or this server; `open_origin`, a visit to an Open origin; `video`, a name claimed on a Video; `import`, an import of Feedback.",
        ),
      email: emailInput
        .optional()
        .describe(
          "Only the Reviewers with this address. Reviewers of a Video may share one.",
        ),
      active: z
        .boolean()
        .optional()
        .describe(
          "`true` for the active Reviewers only, `false` for the deactivated ones only.",
        ),
      sort: z
        .enum(sortValues(REVIEWER_SORT_FIELDS))
        .default("-created_at")
        .describe(
          "`created_at` or `updated_at`, prefixed with `-` for descending. `-created_at` by default.",
        ),
      ...mcpPaginationInput,
    })
    .strict(),
  call: async (
    { project, created_via, email, active, sort, limit, cursor },
    { caller, defaultProject },
  ) => {
    const resolved = resolveProjectFilter(project, defaultProject, caller);
    const { reviewers, nextCursor } = await readReviewerPage(
      {
        limit,
        cursor,
        sort,
        project: resolved ? [resolved] : undefined,
        created_via,
        email,
        active: active === undefined ? undefined : `${active}`,
      },
      caller,
    );
    return jsonPageResult(
      "list_reviewers",
      reviewers.map((reviewer) =>
        withoutLink(serializeReviewer(reviewer, { withLink: false })),
      ),
      nextCursor,
    );
  },
});

export const createReviewerTool = defineMcpTool({
  name: "create_reviewer",
  description: [
    "Creates a Reviewer of a Project, a person at the client who gives Feedback, and answers with them as JSON, their Reviewer `link` included.",
    "The link is a secret that gives Feedback as this Reviewer: hand it only to them. With `send_invite: true` the Invite email carries it to their address, and `invite` says whether it left.",
    "An address another Reviewer of the Project holds is refused, naming that Reviewer: use or restore them instead.",
  ].join(" "),
  operation: createReviewerRoute,
  hints: { openWorld: true },
  input: z
    .object({
      project: z
        .string()
        .min(1)
        .optional()
        .describe(
          "A Project `id`, from `list_projects`. Required unless the server's URL sets a default Project, which it replaces for this call.",
        ),
      name: nameInput,
      email: emailInput.optional(),
      send_invite: sendInviteInput.describe(
        "`true` sends the Invite email once the Reviewer is created. Needs `email`. `false` by default.",
      ),
    })
    .strict()
    .superRefine(({ email, send_invite }, ctx) => {
      if (send_invite && email === undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["email"],
          message: "An Invite email needs an address: set `email`.",
          params: { code: "required" },
        });
      }
    }),
  call: async ({ project, ...body }, { caller, defaultProject }) => {
    const target = resolveProjectFilter(project, defaultProject, caller);
    if (!target) throw missingProjectProblem("Name the Reviewer's Project");
    return jsonResult(await postReviewer({ ...body, project: target }, caller));
  },
});

export const updateReviewerTool = defineMcpTool({
  name: "update_reviewer",
  description: [
    "Renames a Reviewer, changes or removes their address, deactivates or restores them. Only the arguments sent change, and nothing is sent to the Reviewer.",
    "A deactivated Reviewer keeps their Feedback, but their link stops working until they are restored with the same link.",
    "The name of a `video` or `import` Reviewer cannot be changed, nor an address set for them; the address of a `video` Reviewer can be removed with `email: null`. Answers the Reviewer as JSON, without their link.",
  ].join(" "),
  operation: updateReviewerRoute,
  hints: {},
  input: z
    .object({
      reviewer_id: reviewerIdInput,
      name: nameInput.optional(),
      email: emailInput
        .nullable()
        .optional()
        .describe(
          "The address the Invite email and the Reviewer notifications go to, stored in lower case; `null` removes it. Unique among the Widget Reviewers of the Project. Replaces an address the Reviewer set themself, and one they were still confirming.",
        ),
      active: z
        .boolean()
        .optional()
        .describe("`false` deactivates the Reviewer, `true` restores them."),
    })
    .strict(),
  call: async ({ reviewer_id, ...patch }, { caller }) =>
    jsonResult(withoutLink(await patchReviewer(reviewer_id, patch, caller))),
});

export const renewReviewerLinkTool = defineMcpTool({
  name: "renew_reviewer_link",
  description: [
    "Issues a new Reviewer link, for one that leaked. The previous link and every Feedback link of the Reviewer stop working at once; their Feedback stays.",
    "To send the current link again, use `send_reviewer_invite` instead: this tool invalidates it.",
    "With `send_invite: true` the new link leaves by Invite email. Answers the Reviewer as JSON with the new `link`, a secret to hand only to them.",
  ].join(" "),
  operation: createReviewerLinkRoute,
  hints: { destructive: true, openWorld: true },
  input: z
    .object({
      reviewer_id: reviewerIdInput,
      send_invite: sendInviteInput.describe(
        "`true` sends the new link by Invite email. `false` by default.",
      ),
    })
    .strict(),
  call: async ({ reviewer_id, send_invite }, { caller }) =>
    jsonResult(await postReviewerLink(reviewer_id, { send_invite }, caller)),
});

export const sendReviewerInviteTool = defineMcpTool({
  name: "send_reviewer_invite",
  description: [
    "Sends a Reviewer their current link by Invite email, a first time or again for someone who lost it. The link stays as it is.",
    "The same link goes to the same Reviewer at most once per 24 hours. Answers the Reviewer as JSON, without their link, and `invite`, which says whether the email left.",
  ].join(" "),
  operation: createReviewerInviteRoute,
  hints: { openWorld: true },
  input: z.object({ reviewer_id: reviewerIdInput }).strict(),
  call: async ({ reviewer_id }, { caller }) =>
    jsonResult(withoutLink(await postReviewerInvite(reviewer_id, caller))),
});
