"use client";

import { Button } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Copy, type LucideIcon } from "lucide-react";
import { useCallback, useRef, useState } from "react";

type CopyButtonProps = {
  content: string;
  /** Icon shown before the copy confirms (default: Copy) */
  icon?: LucideIcon;
} & Omit<React.ComponentProps<typeof Button>, "onClick">;

export function CopyButton({
  content,
  icon: Icon = Copy,
  children,
  className,
  ...props
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout>>(null);

  const handleCopy = useCallback(async () => {
    await navigator.clipboard.writeText(content);
    setCopied(true);
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => setCopied(false), 1500);
  }, [content]);

  return (
    <Button
      type="button"
      className={cn("relative", className)}
      onClick={handleCopy}
      {...props}
    >
      <AnimatePresence mode="wait" initial={false}>
        {copied ? (
          <motion.span
            key="check"
            initial={{ opacity: 0, rotate: -90 }}
            animate={{ opacity: 1, rotate: 0 }}
            exit={{ opacity: 0, rotate: 90 }}
            transition={{ duration: 0.1 }}
          >
            <Check className="text-success size-3.5" />
          </motion.span>
        ) : (
          <motion.span
            key="copy"
            initial={{ opacity: 0, rotate: -90 }}
            animate={{ opacity: 1, rotate: 0 }}
            exit={{ opacity: 0, rotate: 90 }}
            transition={{ duration: 0.1 }}
          >
            <Icon className="size-3.5" />
          </motion.span>
        )}
      </AnimatePresence>
      {children}
    </Button>
  );
}
