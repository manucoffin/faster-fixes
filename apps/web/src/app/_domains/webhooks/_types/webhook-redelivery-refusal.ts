/**
 * Why a Delivery cannot be redelivered, as the open Delivery reports it and
 * as a redelivery is refused. The Plan and the encryption key are not among
 * them: the endpoint read carries those.
 */
export type WebhookRedeliveryRefusal =
  | "deliveryPending"
  | "testDelivery"
  | "payloadDeleted"
  | "endpointDisabled";
