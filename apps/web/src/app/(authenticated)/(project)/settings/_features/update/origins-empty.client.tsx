"use client";

import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty";
import { GlobeIcon } from "lucide-react";
import type { ReactNode } from "react";

type OriginsEmptyProps = {
  title: string;
  description: string;
  action: ReactNode;
};

export function OriginsEmpty({
  title,
  description,
  action,
}: OriginsEmptyProps) {
  return (
    <Empty className="md:p-6">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <GlobeIcon />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>{action}</EmptyContent>
    </Empty>
  );
}
