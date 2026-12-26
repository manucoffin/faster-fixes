/**
 * What the v2 list tests ask of one list operation. Each test file mocks
 * `@workspace/db` with the v2 doubles, since this module loads the app.
 *
 * Test-only module: nothing under `src/` imports it at runtime.
 */

import { expect } from "vitest";

import { apiV2Request } from "./api-v2-test-doubles";
import { apiV2App } from "./app";

type ListItem = { id: string } & Record<string, unknown>;

export function listCaller<Item extends { id: string } = ListItem>(
  path: string,
) {
  type ListBody = { data: Item[]; next_cursor: string | null };

  async function list(query = "") {
    const response = await apiV2App.fetch(apiV2Request(`${path}${query}`));
    return { response, body: (await response.json()) as ListBody };
  }

  async function problemOf(query: string) {
    const response = await apiV2App.fetch(apiV2Request(`${path}${query}`));
    const body = (await response.json()) as {
      code: string;
      errors?: { pointer: string; code: string }[];
    };
    return { status: response.status, ...body };
  }

  const ids = (body: ListBody) => body.data.map(({ id }) => id);

  /** The ids of every page, following the cursor to its end. */
  async function readAll(limit: number, sort = "-created_at") {
    const seen: string[] = [];
    let query = `?sort=${sort}&limit=${limit}`;
    for (;;) {
      const { response, body } = await list(query);
      expect(response.status).toBe(200);
      seen.push(...ids(body));
      if (!body.next_cursor) return seen;
      query = `?sort=${sort}&limit=${limit}&cursor=${body.next_cursor}`;
    }
  }

  return { list, problemOf, ids, readAll };
}
