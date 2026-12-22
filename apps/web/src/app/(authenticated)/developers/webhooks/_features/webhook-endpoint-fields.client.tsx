"use client";

import type { WebhookEndpointFieldsInput } from "@/app/_domains/webhooks/_services/create-webhook-endpoint.schema";
import { Checkbox } from "@workspace/ui/components/checkbox";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@workspace/ui/components/form";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { useFormContext } from "react-hook-form";
import { ProjectCoverageFields } from "../../_features/project-coverage/project-coverage-fields.client";
import { getWebhookEventTypeOptions } from "./webhook-event-type-options";

type WebhookEndpointFieldsProps = {
  /** The endpoint's, or the one a new endpoint is created with. */
  payloadVersion: number;
  disabled?: boolean;
};

/**
 * The fields of a Webhook endpoint, shared by registration and edit: URL,
 * description, the Webhook event types of its Payload version and Project
 * coverage.
 */
export function WebhookEndpointFields({
  payloadVersion,
  disabled,
}: WebhookEndpointFieldsProps) {
  const { control } = useFormContext<WebhookEndpointFieldsInput>();

  return (
    <div className="flex flex-col gap-5">
      <FormField
        control={control}
        name="url"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Endpoint URL</FormLabel>
            <FormControl>
              <Input
                placeholder="https://example.com/webhooks/faster-fixes"
                autoComplete="off"
                spellCheck={false}
                disabled={disabled}
                {...field}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={control}
        name="description"
        render={({ field }) => (
          <FormItem>
            <FormLabel>
              Description{" "}
              <span className="font-normal text-muted-foreground">
                (optional)
              </span>
            </FormLabel>
            <FormControl>
              <Input
                placeholder="e.g. Support desk"
                disabled={disabled}
                {...field}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={control}
        name="eventTypes"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Events</FormLabel>
            <FormDescription>
              Only the events you choose are sent to this endpoint.
            </FormDescription>
            <div className="flex flex-col gap-2">
              {getWebhookEventTypeOptions(payloadVersion).map((option) => (
                <div key={option.value} className="flex items-center gap-2">
                  <Checkbox
                    id={`webhook-event-${option.value}`}
                    checked={field.value.includes(option.value)}
                    disabled={disabled}
                    onCheckedChange={(checked) =>
                      field.onChange(
                        checked
                          ? [...field.value, option.value]
                          : field.value.filter((type) => type !== option.value),
                      )
                    }
                  />
                  <Label
                    htmlFor={`webhook-event-${option.value}`}
                    className="font-normal"
                  >
                    {option.label}
                    <code className="text-xs text-muted-foreground">
                      {option.value}
                    </code>
                  </Label>
                </div>
              ))}
            </div>
            {field.value.includes("comment.created") && (
              <p className="text-sm text-muted-foreground">
                Comment posted includes Internal notes, which your Reviewers
                never see.
              </p>
            )}
            <FormMessage />
          </FormItem>
        )}
      />

      <ProjectCoverageFields idPrefix="webhook" disabled={disabled} />
    </div>
  );
}
