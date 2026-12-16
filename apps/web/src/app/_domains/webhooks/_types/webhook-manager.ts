/**
 * Who manages the Webhook endpoints of an Organization: a Member, checked by
 * Role, or an API token of that Organization, which must cover every Project
 * since an endpoint's payloads carry Feedback of any of them.
 */
export type WebhookManager =
  | { userId: string }
  | {
      apiToken: {
        organizationId: string;
        /** `false` when the token is restricted to a chosen list of Projects. */
        coversEveryProject: boolean;
      };
    };
