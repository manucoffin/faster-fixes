"use client";

import type { GetWebhookEndpointOutput } from "@/app/_domains/webhooks/_services/get-webhook-endpoint";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@workspace/ui/components/alert-dialog";
import { Button } from "@workspace/ui/components/button";
import { useState } from "react";
import { MaskedSigningSecret } from "./masked-signing-secret.client";
import { useWebhookSigningSecret } from "./use-webhook-signing-secret";

const EXPIRE_DESCRIPTION =
  "Requests are signed with the current secret only from now on. A receiver still verifying with the previous secret rejects them.";

type WebhookSigningSecretSectionProps = {
  endpointId: string;
  signingSecret: GetWebhookEndpointOutput["signingSecret"];
  /** False on Free: reading only, no rotation and no expiry. */
  hasWebhooksFeature: boolean;
  /** False while the encryption key is missing: no reveal, no rotation. */
  isConfigured: boolean;
};

/**
 * The current Signing secret, masked, with "Rotate secret" and, during the
 * 24 hour overlap, when the previous secret expires and "Expire it now". The
 * previous secret's value is never shown. Rotating needs the Plan and the
 * key, revealing the key only, expiring the Plan only.
 */
export function WebhookSigningSecretSection({
  endpointId,
  signingSecret,
  hasWebhooksFeature,
  isConfigured,
}: WebhookSigningSecretSectionProps) {
  const secret = useWebhookSigningSecret(endpointId);
  const [confirming, setConfirming] = useState<"rotate" | "expire" | null>(
    null,
  );
  const previousExpiresAt = signingSecret.previousExpiresAt
    ? formatDateTime(signingSecret.previousExpiresAt)
    : null;

  const confirm = async () => {
    const done =
      confirming === "rotate" ? await secret.rotate() : await secret.expire();
    if (done) setConfirming(null);
  };
  const isPending = secret.isRotating || secret.isExpiring;
  const rotateDescription = previousExpiresAt
    ? "A new secret replaces the current one, which stays valid for 24 hours. The previous secret, still in its overlap, stops being valid now."
    : "A new secret replaces the current one, which stays valid for 24 hours so you can update your receiver.";

  return (
    <div className="flex flex-col gap-4">
      {isConfigured ? (
        <MaskedSigningSecret
          key={secret.rotationCount}
          value={secret.value}
          onReveal={secret.reveal}
          isRevealing={secret.isRevealing}
          defaultVisible={secret.rotationCount > 0}
        />
      ) : (
        <p className="text-sm text-muted-foreground">
          The signing secret cannot be read while webhooks are not configured on
          this instance. Set{" "}
          <code className="font-mono text-xs">
            WEBHOOK_SIGNING_SECRET_ENCRYPTION_KEY
          </code>{" "}
          to read and rotate it.
        </p>
      )}
      {previousExpiresAt && (
        <div className="flex flex-col gap-2 rounded-md border p-3 text-sm">
          <p className="text-muted-foreground">
            The previous secret stays valid until {previousExpiresAt}.
          </p>
          {hasWebhooksFeature && (
            <div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setConfirming("expire")}
              >
                Expire it now
              </Button>
            </div>
          )}
        </div>
      )}
      {hasWebhooksFeature && isConfigured && (
        <div>
          <Button variant="outline" onClick={() => setConfirming("rotate")}>
            Rotate secret
          </Button>
        </div>
      )}

      <AlertDialog
        open={confirming !== null}
        onOpenChange={(open) => !open && setConfirming(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirming === "expire"
                ? "Expire the previous secret?"
                : "Rotate signing secret?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirming === "expire" ? EXPIRE_DESCRIPTION : rotateDescription}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
            {/* A plain Button: AlertDialogAction would close before the mutation settles. */}
            <Button
              variant={confirming === "expire" ? "destructive" : "default"}
              disabled={isPending}
              onClick={confirm}
            >
              {confirming === "expire" ? "Expire it now" : "Rotate secret"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function formatDateTime(date: Date) {
  return new Date(date).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
