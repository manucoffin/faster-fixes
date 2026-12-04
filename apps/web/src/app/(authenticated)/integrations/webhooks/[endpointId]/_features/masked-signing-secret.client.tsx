"use client";

import { Button } from "@workspace/ui/components/button";
import { CopyButton } from "@workspace/ui/components/copy-button";
import { Copy, Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

const MASK = "whsec_••••••••••••••••••••••••";

type MaskedSigningSecretProps = {
  /** The plain value once fetched, null until then. */
  value: string | null;
  /**
   * Fetches the plain value, null when refused. Called on the first reveal or
   * copy.
   */
  onReveal: () => Promise<string | null>;
  isRevealing: boolean;
  /** Shows the value without a click, as after a rotation. */
  defaultVisible?: boolean;
};

/**
 * A Signing secret masked by default, with reveal and copy. The value is
 * fetched on demand, so a page load never carries it.
 */
export function MaskedSigningSecret({
  value,
  onReveal,
  isRevealing,
  defaultVisible = false,
}: MaskedSigningSecretProps) {
  const [isVisible, setIsVisible] = useState(defaultVisible);

  const toggle = async () => {
    if (!isVisible && value === null && (await onReveal()) === null) return;
    setIsVisible(!isVisible);
  };

  // Copies in one click even while the value is not fetched yet.
  const revealAndCopy = async () => {
    const plain = await onReveal();
    if (plain === null) return;
    await navigator.clipboard.writeText(plain);
    toast.success("Signing secret copied.");
  };

  return (
    <div className="flex items-center gap-1 rounded-md border bg-muted/50 py-1.5 pr-1.5 pl-3">
      <code className="min-w-0 flex-1 font-mono text-sm break-all">
        {isVisible && value !== null ? value : MASK}
      </code>
      <Button
        variant="ghost"
        size="icon"
        disabled={isRevealing}
        onClick={toggle}
        aria-label={isVisible ? "Hide signing secret" : "Reveal signing secret"}
      >
        {isVisible ? <EyeOff /> : <Eye />}
      </Button>
      {value !== null ? (
        <CopyButton
          content={value}
          variant="ghost"
          size="icon"
          aria-label="Copy signing secret"
        />
      ) : (
        <Button
          variant="ghost"
          size="icon"
          disabled={isRevealing}
          onClick={revealAndCopy}
          aria-label="Copy signing secret"
        >
          <Copy />
        </Button>
      )}
    </div>
  );
}
