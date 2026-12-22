"use client";

import { formatFeedbackTime } from "@/app/_domains/video/_helpers/format-timecode";
import { ExternalLink } from "lucide-react";
import Link from "next/link";
import {
  formatPagePath,
  getElementContext,
  getEnvironmentRows,
  type getFeedbackDetailSections,
} from "../../_helpers/feedback-detail";
import type { GetFeedbackDetailOutput } from "../../_services/get-feedback-detail";
import { CustomMetadataSection } from "./custom-metadata-section.client";
import { ElementContextCard } from "./element-context-card.client";
import { Fact, FactList } from "./fact-list";
import { Property } from "./property";
import { ReportedByProperty } from "./reported-by-property.client";

type FeedbackContextTabProps = {
  feedback: GetFeedbackDetailOutput;
  sections: ReturnType<typeof getFeedbackDetailSections>;
  projectId: string;
  onReviewerDeleted: () => void;
};

/** Where the Feedback comes from: its page or Video, its browser, its Reviewer. */
export function FeedbackContextTab({
  feedback,
  sections,
  projectId,
  onReviewerDeleted,
}: FeedbackContextTabProps) {
  const element = getElementContext(feedback);

  return (
    <>
      {sections.video && feedback.videoId && (
        <Property label="Video">
          <Link
            href={`/videos/${feedback.videoId}?feedbackId=${feedback.id}`}
            className="max-w-full text-sm text-primary hover:underline"
            title={feedback.videoTitle ?? undefined}
          >
            <span className="block truncate">{feedback.videoTitle}</span>
          </Link>
          {feedback.startMs !== null && (
            <span className="font-mono text-xs text-muted-foreground tabular-nums">
              {formatFeedbackTime(feedback.startMs, feedback.endMs)}
            </span>
          )}
        </Property>
      )}

      {sections.page && feedback.pageUrl && (
        <Property label="Page">
          <a
            href={feedback.pageUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex max-w-full items-center gap-1 text-sm text-primary hover:underline"
            title={feedback.pageUrl}
          >
            <span className="truncate">{formatPagePath(feedback.pageUrl)}</span>
            <ExternalLink className="size-3 shrink-0" />
          </a>
        </Property>
      )}

      {sections.elementContext && element.hasContext && (
        <ElementContextCard element={element} />
      )}

      {sections.environment && (
        <Property label="Environment">
          <FactList>
            {getEnvironmentRows(feedback).map(({ key, value }) => (
              <Fact key={key} label={key}>
                <span className="truncate" title={value}>
                  {value}
                </span>
              </Fact>
            ))}
          </FactList>
        </Property>
      )}

      {sections.customMetadata && (
        <CustomMetadataSection customMetadata={feedback.customMetadata} />
      )}

      <Property label="Reported by">
        <ReportedByProperty
          feedback={feedback}
          projectId={projectId}
          onReviewerDeleted={onReviewerDeleted}
        />
      </Property>
    </>
  );
}
