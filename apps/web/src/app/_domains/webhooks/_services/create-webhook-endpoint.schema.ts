import z from "zod";
import { WebhookEventTypeEnum } from "../_helpers/webhook-event-type";
import { WEBHOOK_ENDPOINT_DESCRIPTION_MAX_LENGTH } from "../_helpers/webhook-limits";

/**
 * The fields of a Webhook endpoint and their input rules, shared by
 * registration and edit.
 */
// No URL rule beyond presence: the registration check in the service owns the
// refusals and their sentences, so the form and the server never disagree.
export const WebhookEndpointFieldsSchema = z
  .object({
    url: z.string().trim().min(1, "Enter a valid URL."),
    description: z
      .string()
      .trim()
      .max(
        WEBHOOK_ENDPOINT_DESCRIPTION_MAX_LENGTH,
        `Use ${WEBHOOK_ENDPOINT_DESCRIPTION_MAX_LENGTH} characters or fewer.`,
      ),
    eventTypes: z
      .array(WebhookEventTypeEnum)
      .min(1, "Choose at least one event type.")
      .refine(
        (types) => new Set(types).size === types.length,
        "Choose each event type once.",
      ),
    coversAllProjects: z.boolean(),
    projectIds: z.array(z.string()),
  })
  .refine(
    ({ coversAllProjects, projectIds }) =>
      coversAllProjects || projectIds.length > 0,
    { message: "Choose at least one project.", path: ["projectIds"] },
  );

export type WebhookEndpointFieldsInput = z.infer<
  typeof WebhookEndpointFieldsSchema
>;

// `safeExtend` keeps the coverage refinement, which `extend` refuses.
export const CreateWebhookEndpointSchema =
  WebhookEndpointFieldsSchema.safeExtend({ organizationId: z.string() });

export type CreateWebhookEndpointInput = z.infer<
  typeof CreateWebhookEndpointSchema
>;
