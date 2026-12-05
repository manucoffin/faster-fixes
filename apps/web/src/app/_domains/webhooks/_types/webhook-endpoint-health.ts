/**
 * What the screen shows of a Webhook endpoint's health, derived from its
 * fields and the clock and never stored. `failing` is the screen's word for
 * an endpoint that is still sent Webhook events while its Attempts fail; it
 * is not a state of the glossary.
 */
export type WebhookEndpointHealth =
  | { kind: "active" }
  | {
      kind: "failing";
      /** The start of the failure streak. */
      since: Date;
      /** When the endpoint becomes Disabled if no Attempt succeeds. */
      disablesAt: Date;
      /**
       * The date has passed: the health rule runs on a failed Attempt only,
       * so the next one disables the endpoint.
       */
      disablesAtNextFailure: boolean;
    }
  | { kind: "disabled" };
