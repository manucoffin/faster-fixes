import { protectedProcedure, router } from "@/server/trpc/trpc";
import { createWebhookEndpoint } from "@/app/_domains/webhooks/_services/create-webhook-endpoint";
import { CreateWebhookEndpointSchema } from "@/app/_domains/webhooks/_services/create-webhook-endpoint.schema";
import { deleteWebhookEndpoint } from "@/app/_domains/webhooks/_services/delete-webhook-endpoint";
import { DeleteWebhookEndpointSchema } from "@/app/_domains/webhooks/_services/delete-webhook-endpoint.schema";
import { disableWebhookEndpoint } from "@/app/_domains/webhooks/_services/disable-webhook-endpoint";
import { DisableWebhookEndpointSchema } from "@/app/_domains/webhooks/_services/disable-webhook-endpoint.schema";
import { expireWebhookSigningSecret } from "@/app/_domains/webhooks/_services/expire-webhook-signing-secret";
import { ExpireWebhookSigningSecretSchema } from "@/app/_domains/webhooks/_services/expire-webhook-signing-secret.schema";
import { enableWebhookEndpoint } from "@/app/_domains/webhooks/_services/enable-webhook-endpoint";
import { EnableWebhookEndpointSchema } from "@/app/_domains/webhooks/_services/enable-webhook-endpoint.schema";
import { getWebhookEndpoint } from "@/app/_domains/webhooks/_services/get-webhook-endpoint";
import { GetWebhookEndpointSchema } from "@/app/_domains/webhooks/_services/get-webhook-endpoint.schema";
import { getWebhookDelivery } from "@/app/_domains/webhooks/_services/get-webhook-delivery";
import { GetWebhookDeliverySchema } from "@/app/_domains/webhooks/_services/get-webhook-delivery.schema";
import { listWebhookDeliveries } from "@/app/_domains/webhooks/_services/list-webhook-deliveries";
import { ListWebhookDeliveriesSchema } from "@/app/_domains/webhooks/_services/list-webhook-deliveries.schema";
import { listWebhookEndpoints } from "@/app/_domains/webhooks/_services/list-webhook-endpoints";
import { ListWebhookEndpointsSchema } from "@/app/_domains/webhooks/_services/list-webhook-endpoints.schema";
import { getWebhookSigningSecret } from "@/app/_domains/webhooks/_services/get-webhook-signing-secret";
import { GetWebhookSigningSecretSchema } from "@/app/_domains/webhooks/_services/get-webhook-signing-secret.schema";
import { sendWebhookTestEvent } from "@/app/_domains/webhooks/_services/send-webhook-test-event";
import { SendWebhookTestEventSchema } from "@/app/_domains/webhooks/_services/send-webhook-test-event.schema";
import { redeliverWebhookDelivery } from "@/app/_domains/webhooks/_services/redeliver-webhook-delivery";
import { RedeliverWebhookDeliverySchema } from "@/app/_domains/webhooks/_services/redeliver-webhook-delivery.schema";
import { rotateWebhookSigningSecret } from "@/app/_domains/webhooks/_services/rotate-webhook-signing-secret";
import { RotateWebhookSigningSecretSchema } from "@/app/_domains/webhooks/_services/rotate-webhook-signing-secret.schema";
import { updateWebhookEndpoint } from "@/app/_domains/webhooks/_services/update-webhook-endpoint";
import { UpdateWebhookEndpointSchema } from "@/app/_domains/webhooks/_services/update-webhook-endpoint.schema";
import { headers } from "next/headers";
import { createAgentToken } from "./_services/create-agent-token";
import { CreateAgentTokenSchema } from "./_services/create-agent-token.schema";
import { deleteAgentToken } from "./_services/delete-agent-token";
import { DeleteAgentTokenSchema } from "./_services/delete-agent-token.schema";
import { endMcpConnection } from "./_services/end-mcp-connection";
import { EndMcpConnectionSchema } from "./_services/end-mcp-connection.schema";
import { disconnectGitHub } from "./_services/disconnect-github";
import { disconnectJira } from "./_services/disconnect-jira";
import { disconnectLinear } from "./_services/disconnect-linear";
import { disconnectSlack } from "./_services/disconnect-slack";
import { disconnectTrello } from "./_services/disconnect-trello";
import { getGitHubInstallation } from "./_services/get-github-installation";
import { getJiraInstallation } from "./_services/get-jira-installation";
import { getLinearInstallation } from "./_services/get-linear-installation";
import { getSlackInstallation } from "./_services/get-slack-installation";
import { getTrelloInstallation } from "./_services/get-trello-installation";
import { listAccessibleJiraSites } from "./_services/list-accessible-jira-sites";
import { listAgentTokens } from "./_services/list-agent-tokens";
import { ListAgentTokensSchema } from "./_services/list-agent-tokens.schema";
import { listMcpConnections } from "./_services/list-mcp-connections";
import { ListMcpConnectionsSchema } from "./_services/list-mcp-connections.schema";
import { revokeAgentToken } from "./_services/revoke-agent-token";
import { RevokeAgentTokenSchema } from "./_services/revoke-agent-token.schema";
import { selectJiraSite } from "./_services/select-jira-site";
import { SelectJiraSiteSchema } from "./_services/select-jira-site.schema";
import { updateAgentToken } from "./_services/update-agent-token";
import { UpdateAgentTokenSchema } from "./_services/update-agent-token.schema";

// Every denial of this scope reads a loaded row (a membership, or the Jira site
// list), so all of them live in their service; `protectedProcedure` answers
// identity alone. The installation services resolve the active Organization
// themselves from the request headers the procedure hands them.
export const integrationsRouter = router({
  agentToken: router({
    list: protectedProcedure
      .input(ListAgentTokensSchema)
      .query(({ input, ctx }) =>
        listAgentTokens({
          organizationId: input.organizationId,
          userId: ctx.session.user.id,
        }),
      ),
    create: protectedProcedure
      .input(CreateAgentTokenSchema)
      .mutation(({ input, ctx }) =>
        createAgentToken({
          organizationId: input.organizationId,
          name: input.name,
          scopes: input.scopes,
          expiry: input.expiry,
          coversAllProjects: input.coversAllProjects,
          projectIds: input.projectIds,
          userId: ctx.session.user.id,
        }),
      ),
    update: protectedProcedure
      .input(UpdateAgentTokenSchema)
      .mutation(({ input, ctx }) =>
        updateAgentToken({
          organizationId: input.organizationId,
          tokenId: input.tokenId,
          name: input.name,
          userId: ctx.session.user.id,
        }),
      ),
    revoke: protectedProcedure
      .input(RevokeAgentTokenSchema)
      .mutation(({ input, ctx }) =>
        revokeAgentToken({
          organizationId: input.organizationId,
          tokenId: input.tokenId,
          userId: ctx.session.user.id,
        }),
      ),
    delete: protectedProcedure
      .input(DeleteAgentTokenSchema)
      .mutation(({ input, ctx }) =>
        deleteAgentToken({
          organizationId: input.organizationId,
          tokenId: input.tokenId,
          userId: ctx.session.user.id,
        }),
      ),
  }),
  mcpConnection: router({
    list: protectedProcedure
      .input(ListMcpConnectionsSchema)
      .query(({ input, ctx }) =>
        listMcpConnections({
          organizationId: input.organizationId,
          userId: ctx.session.user.id,
        }),
      ),
    end: protectedProcedure
      .input(EndMcpConnectionSchema)
      .mutation(({ input, ctx }) =>
        endMcpConnection({
          organizationId: input.organizationId,
          connectionId: input.connectionId,
          userId: ctx.session.user.id,
        }),
      ),
  }),
  webhookEndpoint: router({
    list: protectedProcedure
      .input(ListWebhookEndpointsSchema)
      .query(({ input, ctx }) =>
        listWebhookEndpoints({
          organizationId: input.organizationId,
          userId: ctx.session.user.id,
        }),
      ),
    get: protectedProcedure
      .input(GetWebhookEndpointSchema)
      .query(({ input, ctx }) =>
        getWebhookEndpoint({
          endpointId: input.endpointId,
          userId: ctx.session.user.id,
        }),
      ),
    listDeliveries: protectedProcedure
      .input(ListWebhookDeliveriesSchema)
      .query(({ input, ctx }) =>
        listWebhookDeliveries({
          endpointId: input.endpointId,
          cursor: input.cursor,
          userId: ctx.session.user.id,
        }),
      ),
    getDelivery: protectedProcedure
      .input(GetWebhookDeliverySchema)
      .query(({ input, ctx }) =>
        getWebhookDelivery({
          endpointId: input.endpointId,
          deliveryId: input.deliveryId,
          userId: ctx.session.user.id,
        }),
      ),
    create: protectedProcedure
      .input(CreateWebhookEndpointSchema)
      .mutation(({ input, ctx }) =>
        createWebhookEndpoint({ ...input, userId: ctx.session.user.id }),
      ),
    update: protectedProcedure
      .input(UpdateWebhookEndpointSchema)
      .mutation(({ input, ctx }) =>
        updateWebhookEndpoint({ ...input, userId: ctx.session.user.id }),
      ),
    disable: protectedProcedure
      .input(DisableWebhookEndpointSchema)
      .mutation(({ input, ctx }) =>
        disableWebhookEndpoint({
          endpointId: input.endpointId,
          userId: ctx.session.user.id,
        }),
      ),
    enable: protectedProcedure
      .input(EnableWebhookEndpointSchema)
      .mutation(({ input, ctx }) =>
        enableWebhookEndpoint({
          endpointId: input.endpointId,
          userId: ctx.session.user.id,
        }),
      ),
    // Waits for the one Attempt, at most its 10 second timeout.
    sendTestEvent: protectedProcedure
      .input(SendWebhookTestEventSchema)
      .mutation(({ input, ctx }) =>
        sendWebhookTestEvent({
          endpointId: input.endpointId,
          type: input.type,
          userId: ctx.session.user.id,
        }),
      ),
    // Waits for the one manual Attempt, at most its 10 second timeout, outside
    // the durable Delivery function.
    redeliverDelivery: protectedProcedure
      .input(RedeliverWebhookDeliverySchema)
      .mutation(({ input, ctx }) =>
        redeliverWebhookDelivery({
          endpointId: input.endpointId,
          deliveryId: input.deliveryId,
          userId: ctx.session.user.id,
        }),
      ),
    delete: protectedProcedure
      .input(DeleteWebhookEndpointSchema)
      .mutation(({ input, ctx }) =>
        deleteWebhookEndpoint({
          endpointId: input.endpointId,
          userId: ctx.session.user.id,
        }),
      ),
    // A mutation, so the plain value is fetched on demand and never cached.
    revealSigningSecret: protectedProcedure
      .input(GetWebhookSigningSecretSchema)
      .mutation(({ input, ctx }) =>
        getWebhookSigningSecret({
          endpointId: input.endpointId,
          userId: ctx.session.user.id,
        }),
      ),
    rotateSigningSecret: protectedProcedure
      .input(RotateWebhookSigningSecretSchema)
      .mutation(({ input, ctx }) =>
        rotateWebhookSigningSecret({
          endpointId: input.endpointId,
          userId: ctx.session.user.id,
        }),
      ),
    expireSigningSecret: protectedProcedure
      .input(ExpireWebhookSigningSecretSchema)
      .mutation(({ input, ctx }) =>
        expireWebhookSigningSecret({
          endpointId: input.endpointId,
          userId: ctx.session.user.id,
        }),
      ),
  }),
  github: router({
    getInstallation: protectedProcedure.query(async ({ ctx }) =>
      getGitHubInstallation({
        headers: await headers(),
        userId: ctx.session.user.id,
      }),
    ),
    disconnect: protectedProcedure.mutation(async ({ ctx }) =>
      disconnectGitHub({
        headers: await headers(),
        userId: ctx.session.user.id,
      }),
    ),
  }),
  linear: router({
    getInstallation: protectedProcedure.query(async ({ ctx }) =>
      getLinearInstallation({
        headers: await headers(),
        userId: ctx.session.user.id,
      }),
    ),
    disconnect: protectedProcedure.mutation(async ({ ctx }) =>
      disconnectLinear({
        headers: await headers(),
        userId: ctx.session.user.id,
      }),
    ),
  }),
  jira: router({
    getInstallation: protectedProcedure.query(async ({ ctx }) =>
      getJiraInstallation({
        headers: await headers(),
        userId: ctx.session.user.id,
      }),
    ),
    listAccessibleSites: protectedProcedure.query(async ({ ctx }) =>
      listAccessibleJiraSites({
        headers: await headers(),
        userId: ctx.session.user.id,
      }),
    ),
    selectSite: protectedProcedure
      .input(SelectJiraSiteSchema)
      .mutation(async ({ input, ctx }) =>
        selectJiraSite({
          cloudId: input.cloudId,
          headers: await headers(),
          userId: ctx.session.user.id,
        }),
      ),
    disconnect: protectedProcedure.mutation(async ({ ctx }) =>
      disconnectJira({
        headers: await headers(),
        userId: ctx.session.user.id,
      }),
    ),
  }),
  trello: router({
    getInstallation: protectedProcedure.query(async ({ ctx }) =>
      getTrelloInstallation({
        headers: await headers(),
        userId: ctx.session.user.id,
      }),
    ),
    disconnect: protectedProcedure.mutation(async ({ ctx }) =>
      disconnectTrello({
        headers: await headers(),
        userId: ctx.session.user.id,
      }),
    ),
  }),
  slack: router({
    getInstallation: protectedProcedure.query(async ({ ctx }) =>
      getSlackInstallation({
        headers: await headers(),
        userId: ctx.session.user.id,
      }),
    ),
    disconnect: protectedProcedure.mutation(async ({ ctx }) =>
      disconnectSlack({
        headers: await headers(),
        userId: ctx.session.user.id,
      }),
    ),
  }),
});
