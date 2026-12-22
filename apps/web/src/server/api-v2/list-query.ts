import { createHash } from "node:crypto";

import { z } from "@hono/zod-openapi";

import { ProblemError } from "./problem-error";

/**
 * The pieces every v2 list shares (ADR-0037, cross-cutting digest 4.10 to
 * 4.14): `limit`, an opaque `cursor`, one `sort`, comma-separated filters and
 * the `{ data, next_cursor }` envelope.
 */

export const LIST_LIMIT_DEFAULT = 50;
export const LIST_LIMIT_MAX = 100;

/** `limit` and `cursor`, to spread into a list's query schema. */
export const paginationQuery = {
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .default(LIST_LIMIT_DEFAULT)
    // Coerced down rather than refused, so an optimistic client still works.
    .transform((limit) => Math.min(limit, LIST_LIMIT_MAX))
    .openapi({
      param: { name: "limit", in: "query" },
      description: `How many items a page holds, ${LIST_LIMIT_DEFAULT} by default. A value above ${LIST_LIMIT_MAX} is read as ${LIST_LIMIT_MAX}.`,
      example: 20,
    }),
  cursor: z
    .string()
    .min(1)
    .optional()
    .openapi({
      param: { name: "cursor", in: "query" },
      description:
        "The `next_cursor` of the previous page, sent with the same filters and `sort`. Omit it for the first page.",
      example: "eyJ2IjoiMjAyNi0xMS0wNFQwOToxMjozMy4wMDBaIn0",
    }),
};

type SortValue<F extends string> = F | `-${F}`;

/** Every `sort` value `fields` allow: each field, and `-` it for descending. */
export function sortValues<const F extends string>(
  fields: readonly [F, ...F[]],
) {
  return fields.flatMap((field) => [field, `-${field}` as const]) as [
    SortValue<F>,
    ...SortValue<F>[],
  ];
}

/** The reference of a list's `sort`, given its fields and its default. */
export function sortParameter<F extends string>(
  fields: readonly [F, ...F[]],
  defaultSort: SortValue<F>,
) {
  return {
    param: { name: "sort", in: "query" as const },
    description: `The order of the list: ${fields.map((field) => `\`${field}\``).join(" or ")}, prefixed with \`-\` for descending, \`${defaultSort}\` by default. Items sharing a value are ordered by \`id\`.`,
    example: defaultSort,
  };
}

/** A `sort` value as its field and direction. */
export function readSort<F extends string>(sort: SortValue<F>) {
  return sort.startsWith("-")
    ? { field: sort.slice(1) as F, direction: "desc" as const }
    : { field: sort as F, direction: "asc" as const };
}

/**
 * A filter taking one value or several separated by commas
 * (`status=new,in_progress`), each checked by `item`.
 */
export function commaSeparated<T extends z.ZodType<unknown, string>>(item: T) {
  return z
    .string()
    .transform((value) =>
      value
        .split(",")
        .map((part) => part.trim())
        .filter((part) => part !== ""),
    )
    .pipe(z.array(item).min(1));
}

/** The `{ data, next_cursor }` envelope of a list, named `name`. */
export function listSchema<T extends z.ZodType>(name: string, item: T) {
  return z
    .object({
      data: z.array(item),
      next_cursor: z.string().nullable().openapi({
        description:
          "Send it as `cursor` to read the next page; `null` on the last page.",
      }),
    })
    .openapi(name);
}

/** The filters and the sort a cursor was issued for. */
type ListScope = Record<string, string | string[] | undefined>;

/**
 * A short digest of the scope, insensitive to the order of the keys and of
 * comma-separated values, so `status=new,triaged` and `status=triaged,new`
 * page alike.
 */
function fingerprintOf(scope: ListScope) {
  const normalized = Object.keys(scope)
    .sort()
    .map((key) => {
      const value = scope[key];
      return [
        key,
        Array.isArray(value) ? [...new Set(value)].sort() : (value ?? null),
      ];
    });
  return createHash("sha256")
    .update(JSON.stringify(normalized))
    .digest("base64url")
    .slice(0, 22);
}

type ListPosition = { value: string; id: string };

const CursorSchema = z.object({ v: z.string(), id: z.string(), f: z.string() });

/** The opaque cursor of the page after `position`, valid for `scope` only. */
export function encodeCursor(position: ListPosition, scope: ListScope) {
  const payload = {
    v: position.value,
    id: position.id,
    f: fingerprintOf(scope),
  };
  return Buffer.from(JSON.stringify(payload)).toString("base64url");
}

function invalidCursor() {
  return new ProblemError({
    status: 400,
    code: "invalid_cursor",
    detail:
      "The cursor is unreadable, or was issued for other filters or another sort. Send the same filters and `sort` as the request that returned it, or omit `cursor` to start over.",
  });
}

/**
 * The position `cursor` encodes, its value read by `value`. Throws `400`
 * `invalid_cursor` when the cursor cannot be read or was issued for another
 * scope. Cursors carry no date: they do not expire.
 */
export function readCursor<T>(
  cursor: string,
  scope: ListScope,
  value: z.ZodType<T, string>,
): { value: T; id: string } {
  let decoded: unknown;
  try {
    decoded = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
  } catch {
    throw invalidCursor();
  }

  const parsed = CursorSchema.safeParse(decoded);
  if (!parsed.success || parsed.data.f !== fingerprintOf(scope)) {
    throw invalidCursor();
  }
  const parsedValue = value.safeParse(parsed.data.v);
  if (!parsedValue.success) throw invalidCursor();

  return { value: parsedValue.data, id: parsed.data.id };
}

/** A timestamp position, as `readCursor` reads it. */
export const TimestampCursorValueSchema = z.iso
  .datetime()
  .transform((value) => new Date(value));
