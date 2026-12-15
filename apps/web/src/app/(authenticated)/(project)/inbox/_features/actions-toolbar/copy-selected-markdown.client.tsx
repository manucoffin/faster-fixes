"use client";

import { formatFeedbackListAsMarkdown } from "@/app/_domains/feedback/_helpers/format-feedback-markdown";
import { readFeedbackSelection } from "@/app/_domains/feedback/_helpers/read-feedback-selection";
import { CopyButton } from "@workspace/ui/components/copy-button";
import { useMemo } from "react";
import type { ListFeedbackOutput } from "../../_services/list-feedback";

type FeedbackItem = ListFeedbackOutput[number];

type CopySelectedMarkdownProps = {
  items: FeedbackItem[];
};

export function CopySelectedMarkdown({ items }: CopySelectedMarkdownProps) {
  const markdown = useMemo(
    () =>
      formatFeedbackListAsMarkdown(
        items.map((item) => ({
          ...item,
          // An inbox item's description is its title: only a note is quoted as one.
          description: item.titleSource === "note" ? item.description : "",
          recording: item.recording && {
            ...item.recording,
            firstSentence:
              item.titleSource === "firstSentence" ? item.description : null,
          },
          selection: readFeedbackSelection(item),
        })),
      ),
    [items],
  );

  return (
    <CopyButton
      content={markdown}
      variant="outline"
      size="sm"
      className="h-7 text-xs"
    >
      Copy markdown
    </CopyButton>
  );
}
