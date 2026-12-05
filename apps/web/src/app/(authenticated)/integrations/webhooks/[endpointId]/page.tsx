import { WebhookEndpointPage } from "./_features/webhook-endpoint-page.client";

export default async function Page({
  params,
}: PageProps<"/integrations/webhooks/[endpointId]">) {
  const { endpointId } = await params;
  return <WebhookEndpointPage endpointId={endpointId} />;
}
