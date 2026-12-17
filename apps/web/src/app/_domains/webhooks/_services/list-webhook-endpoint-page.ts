import { isApiV1Enabled as readApiV1Switch } from "@/server/api-tokens/is-api-v1-enabled";
import type { WebhookManager } from "../_types/webhook-manager";
import { prismaWebhookEndpointStore } from "./_prisma-webhook-endpoint-store";
import { toWebhookEndpointRead } from "./_webhook-endpoint-row";
import type {
  WebhookEndpointPagePosition,
  WebhookEndpointPageSort,
  WebhookEndpointStore,
} from "./_webhook-endpoint-store";
import { requireWebhookManager } from "./require-webhook-manager";

type ListWebhookEndpointPageInput = {
  organizationId: string;
  sort: WebhookEndpointPageSort;
  /** `null` for the first page. */
  after: WebhookEndpointPagePosition | null;
  limit: number;
};

type ListWebhookEndpointPageDependencies = {
  store: WebhookEndpointStore;
  now: () => Date;
  isApiV1Enabled: boolean;
};

/**
 * One page of the Organization's Webhook endpoints, Disabled ones included,
 * for a Member or an API token. Allowed on every Plan and while the
 * encryption key is missing. `next` is the position the following page
 * starts after, `null` on the last page.
 */
export async function listWebhookEndpointPage(
  {
    organizationId,
    sort,
    after,
    limit,
    ...manager
  }: ListWebhookEndpointPageInput & WebhookManager,
  {
    store = prismaWebhookEndpointStore(),
    now = () => new Date(),
    isApiV1Enabled = readApiV1Switch(),
  }: Partial<ListWebhookEndpointPageDependencies> = {},
) {
  await requireWebhookManager({ organizationId, ...manager }, store);

  // One row past the page tells whether another page follows.
  const rows = await store.listEndpointPage({
    organizationId,
    sort,
    after,
    take: limit + 1,
  });
  const page = rows.slice(0, limit);
  const last = page.at(-1);

  const at = now();
  return {
    items: page.map((endpoint) =>
      toWebhookEndpointRead(endpoint, at, isApiV1Enabled),
    ),
    next:
      rows.length > limit && last
        ? { value: last[sort.field], id: last.id }
        : null,
  };
}

export type ListWebhookEndpointPageOutput = Awaited<
  ReturnType<typeof listWebhookEndpointPage>
>;
