import { z } from "@hono/zod-openapi";

import { type MemberRead, MemberRoleEnum } from "@/app/_domains/organization";
import { listMembers } from "@/app/_domains/organization/_services/list-members";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { createApiV2Route } from "../create-api-v2-route";
import {
  encodeCursor,
  listSchema,
  paginationQuery,
  readCursor,
  readSort,
  sortParameter,
  sortValues,
  TimestampCursorValueSchema,
} from "../list-query";
import { ProblemSchema } from "../problem";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

export const MemberSchema = z
  .object({
    id: z.string().openapi({
      description: "The Member: the value a Feedback's assignee takes.",
      example: "8e4b2c1a-7d6f-4e3b-9a2c-1f0e9d8c7b6a",
    }),
    user_id: z.string().openapi({
      description:
        "The User behind the Member: the id that names the author of a Comment or the Actor of an Activity entry.",
      example: "Kq7vX2mP9sT4wY1zB3nR6cF8",
    }),
    name: z.string().openapi({ example: "Camille Martin" }),
    role: z.enum(MemberRoleEnum.options).openapi({
      description: "The Member's Role in the Organization.",
      example: "admin",
    }),
    created_at: z.string().openapi({
      description: "ISO 8601, UTC. When they joined the Organization.",
      example: "2026-09-12T08:30:00.000Z",
    }),
    updated_at: z.string().openapi({
      description: "ISO 8601, UTC.",
      example: "2026-10-02T16:45:10.000Z",
    }),
  })
  .openapi("Member");

type ApiV2Member = z.infer<typeof MemberSchema>;

const MEMBER_EXAMPLE: ApiV2Member = {
  id: "8e4b2c1a-7d6f-4e3b-9a2c-1f0e9d8c7b6a",
  user_id: "Kq7vX2mP9sT4wY1zB3nR6cF8",
  name: "Camille Martin",
  role: "admin",
  created_at: "2026-09-12T08:30:00.000Z",
  updated_at: "2026-10-02T16:45:10.000Z",
};

/** A Member in the v2 conventions: no address and no photo. */
export function serializeMember(member: MemberRead): ApiV2Member {
  return {
    id: member.id,
    user_id: member.userId,
    name: member.name,
    role: member.role,
    created_at: member.createdAt.toISOString(),
    updated_at: member.updatedAt.toISOString(),
  };
}

export const MEMBER_SORT_FIELDS = ["created_at", "updated_at"] as const;

const ListMembersQuerySchema = z
  .object({
    ...paginationQuery,
    sort: z
      .enum(sortValues(MEMBER_SORT_FIELDS))
      .default("-created_at")
      .openapi(sortParameter(MEMBER_SORT_FIELDS, "-created_at")),
  })
  .strict();

type ListMembersQuery = z.infer<typeof ListMembersQuerySchema>;

const MemberListSchema = listSchema("MemberList", MemberSchema);

export const listMembersRoute = createApiV2Route({
  method: "get",
  path: "/members",
  operationId: "listMembers",
  tags: ["Member"],
  summary: "List Members",
  description:
    "Returns a page of the Members of the token's Organization, newest first by default: who a Feedback can be assigned to. Members belong to the Organization, so the list is the same whatever Projects the token covers. No email address and no photo is returned. Read the next page by sending `next_cursor` as `cursor` with the same `sort`.",
  scopes: ["feedbacks:read"],
  request: { query: ListMembersQuerySchema },
  responses: {
    200: {
      description: "A page of Members.",
      content: {
        "application/json": {
          schema: MemberListSchema,
          example: { data: [MEMBER_EXAMPLE], next_cursor: null },
        },
      },
    },
    400: {
      description:
        "A query parameter is unknown or invalid, or the cursor is invalid (`invalid_cursor`).",
      content: problemContent,
    },
    401: {
      description: "The token is missing, unknown, revoked or expired.",
      content: problemContent,
    },
    403: {
      description: "The token does not hold `feedbacks:read`.",
      content: problemContent,
    },
  },
});

const SORT_FIELD = {
  created_at: "createdAt",
  updated_at: "updatedAt",
} as const;

/** One page of the token's Organization's Members, with the next cursor. */
export async function readMemberPage(
  { limit, cursor, sort }: ListMembersQuery,
  apiToken: AuthenticatedApiToken,
) {
  // The cursor is valid only for the sort it was issued for.
  const scope = { sort };
  const after = cursor
    ? readCursor(cursor, scope, TimestampCursorValueSchema)
    : null;

  const { field, direction } = readSort(sort);
  const page = await listMembers({
    organizationId: apiToken.organizationId,
    sort: { field: SORT_FIELD[field], direction },
    after,
    limit,
  });

  return {
    members: page.items,
    nextCursor: page.next
      ? encodeCursor(
          { value: page.next.value.toISOString(), id: page.next.id },
          scope,
        )
      : null,
  };
}
