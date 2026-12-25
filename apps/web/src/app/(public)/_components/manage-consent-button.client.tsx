"use client";

import { useSetActiveUI } from "@c15t/nextjs";
import type { buttonVariants } from "@workspace/ui/components/button";
import { Button } from "@workspace/ui/components/button";
import type { VariantProps } from "class-variance-authority";
import React from "react";

type Props = React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  };

export function ManageConsentButton({
  variant = "link",
  size = "sm",
  children = "Privacy preferences",
  ...props
}: Props) {
  const setActiveUI = useSetActiveUI();

  return (
    <Button
      variant={variant}
      size={size}
      onClick={() => setActiveUI("dialog")}
      {...props}
    >
      {children}
    </Button>
  );
}
