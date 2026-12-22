"use client";

import type { CustomMetadata } from "@fasterfixes/core";
import { CopyButton } from "@workspace/ui/components/copy-button";
import { getCustomMetadataRows } from "../../_helpers/feedback-detail";
import { Fact, FactList } from "./fact-list";
import { Property } from "./property";

type CustomMetadataSectionProps = {
  customMetadata: CustomMetadata | null;
};

export function CustomMetadataSection({
  customMetadata,
}: CustomMetadataSectionProps) {
  const rows = getCustomMetadataRows(customMetadata);
  if (rows.length === 0) return null;

  return (
    <Property label="Custom metadata">
      <FactList>
        {rows.map(({ key, value }) => (
          <Fact key={key} label={key}>
            <span className="truncate font-mono text-xs" title={value}>
              {value}
            </span>
            <CopyButton
              content={value}
              variant="ghost"
              size="icon-xs"
              className="size-6 shrink-0 text-muted-foreground"
              aria-label={`Copy ${key}`}
              title={`Copy ${key}`}
            />
          </Fact>
        ))}
      </FactList>
    </Property>
  );
}
