import {
  Body,
  Button,
  Container,
  Head,
  Hr,
  Html,
  Link,
  Section,
  Tailwind,
  Text,
} from "@react-email/components";
import type { ReactNode } from "react";

import { emailTailwindConfig } from "./tailwind.config";

export type ReviewerNotificationReply = {
  id: string;
  /** The author as a Reviewer is shown them. */
  authorName: string;
  /**
   * The body, already rendered through the safe subset of Markdown, `null`
   * for a Reply made of Attachments alone.
   */
  body: ReactNode | null;
  /** Its Attachments by name, oldest first: never a file nor a URL. */
  attachmentNames: string[];
};

export type ReviewerNotificationEmailProps = {
  organizationName: string;
  /** The Project's name, or the Video's title for a Feedback about a Video. */
  reviewedName: string;
  /** Whether the Reviewer confirmed the address themself, on the page. */
  addressSetByReviewer: boolean;
  /** A short reminder of what the Reviewer reported. */
  feedbackReminder: string;
  /** Oldest first. */
  replies: ReviewerNotificationReply[];
  /** Whether the email also announces that the Feedback was resolved. */
  resolved: boolean;
  feedbackLink: string;
  stopLink: string;
  privacyNoticeUrl: string;
};

/**
 * The Reviewer notification for Replies of the team: their full text, a
 * reminder of the Feedback, its resolution when it travels with them, and a
 * button to the Feedback page, or to the Share link page opened on the
 * Feedback when it is about a Video. Never holds the Reviewer token.
 */
export function ReviewerNotificationEmail({
  organizationName,
  reviewedName,
  addressSetByReviewer,
  feedbackReminder,
  replies,
  resolved,
  feedbackLink,
  stopLink,
  privacyNoticeUrl,
}: ReviewerNotificationEmailProps) {
  const heading =
    replies.length === 1
      ? `${organizationName} replied to your feedback`
      : `${organizationName} sent ${replies.length} replies to your feedback`;

  return (
    <Html lang="en" dir="ltr">
      <Tailwind config={emailTailwindConfig}>
        <Head />
        <Body className="bg-secondary py-[40px] font-sans">
          <Container className="mx-auto max-w-[600px] bg-card px-[40px] py-[40px]">
            <Section>
              <Text className="mt-0 mb-[24px] text-[24px] font-bold text-foreground">
                {heading}
              </Text>

              <Text className="mt-0 mb-[8px] text-[14px] text-muted-foreground">
                Your feedback on {reviewedName}:
              </Text>
              <Text className="mt-0 mb-[32px] border-l-[3px] border-border pl-[12px] text-[14px] leading-[20px] text-muted-foreground">
                {feedbackReminder}
              </Text>

              {replies.map((reply) => (
                <Section key={reply.id} className="mb-[24px]">
                  <Text className="mt-0 mb-[4px] text-[14px] font-bold text-foreground">
                    {reply.authorName}
                  </Text>
                  {reply.body ? (
                    <Section className="text-[16px] leading-[24px] text-foreground">
                      {reply.body}
                    </Section>
                  ) : null}
                  {reply.attachmentNames.length > 0 ? (
                    <Section className="mt-[8px]">
                      <Text className="mt-0 mb-[4px] text-[14px] text-muted-foreground">
                        {reply.attachmentNames.length === 1
                          ? "1 attached file:"
                          : `${reply.attachmentNames.length} attached files:`}
                      </Text>
                      {reply.attachmentNames.map((name, index) => (
                        <Text
                          key={index}
                          className="my-0 text-[14px] leading-[20px] text-foreground"
                        >
                          {name}
                        </Text>
                      ))}
                    </Section>
                  ) : null}
                </Section>
              ))}

              {resolved ? (
                <Text className="mt-0 mb-[24px] text-[16px] leading-[24px] text-foreground">
                  {organizationName} marked your feedback as resolved.
                </Text>
              ) : null}

              <Section className="mt-[8px] mb-[32px] text-center">
                <Button
                  href={feedbackLink}
                  className="box-border bg-primary px-[32px] py-[12px] text-[16px] font-medium text-primary-foreground no-underline"
                >
                  Open your feedback
                </Button>
              </Section>

              <Text className="mt-0 mb-[24px] text-[14px] leading-[20px] text-muted-foreground">
                Answers to this email are not read. To answer, open your
                feedback and reply there.
              </Text>

              <Hr className="my-[32px] border-border" />

              <Text className="mt-0 mb-[8px] text-[12px] text-muted-foreground">
                {addressSetByReviewer
                  ? `You receive this email because you asked for replies on ${reviewedName}.`
                  : `You receive this email because ${organizationName} added your address to review ${reviewedName}.`}{" "}
                <Link
                  href={stopLink}
                  className="text-muted-foreground underline"
                >
                  Stop these emails
                </Link>
                .{" "}
                <Link
                  href={privacyNoticeUrl}
                  className="text-muted-foreground underline"
                >
                  Privacy notice
                </Link>
                .
              </Text>
            </Section>
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
}
