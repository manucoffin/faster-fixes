"use client";

import { useSetActiveUI } from "@c15t/nextjs";
import { Button } from "@workspace/ui/components/button";
import type { ReactNode } from "react";

type Props = {
  className?: string;
  children: ReactNode;
};

export function ManageConsentButton({ className, children }: Props) {
  const setActiveUI = useSetActiveUI();

  return (
    <Button
      variant="link"
      size="sm"
      onClick={() => setActiveUI("dialog")}
      className={className}
    >
      {children}
    </Button>
  );
}
