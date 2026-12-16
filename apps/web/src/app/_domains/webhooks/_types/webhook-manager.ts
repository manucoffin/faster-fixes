/**
 * Who manages the Webhook endpoints of an Organization: a Member, checked by
 * Role, or an API token of that Organization, which must cover every Project
 * since an endpoint's payloads carry Feedback of any of them.
 */
export type WebhookManager =
  | { userId: string }
  | {
      apiToken: {
        id: string;
        /** Copied where the token is recorded, e.g. on a disabled endpoint. */
        name: string;
        organizationId: string;
        /** `false` when the token is restricted to a chosen list of Projects. */
        coversEveryProject: boolean;
      };
    };
