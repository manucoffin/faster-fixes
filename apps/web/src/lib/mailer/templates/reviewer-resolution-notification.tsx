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

import { emailTailwindConfig } from "./tailwind.config";

export type ResolvedFeedbackItem = {
  id: string;
  /** A short reminder of what the Reviewer reported. */
  reminder: string;
  feedbackLink: string;
};

export type ReviewerResolutionNotificationEmailProps = {
  organizationName: string;
  /** The Project's name, or the Video's title for a Feedback about a Video. */
  reviewedName: string;
  /** Whether the Reviewer confirmed the address themself, on the page. */
  addressSetByReviewer: boolean;
  /** Oldest first. */
  feedback: ResolvedFeedbackItem[];
  stopLink: string;
  privacyNoticeUrl: string;
};

/**
 * The Reviewer notification for resolutions with no Reply: each resolved
 * Feedback with its reminder and its own link: its Feedback page, or the
 * Share link page opened on it. Never holds the Reviewer token.
 */
export function ReviewerResolutionNotificationEmail({
  organizationName,
  reviewedName,
  addressSetByReviewer,
  feedback,
  stopLink,
  privacyNoticeUrl,
}: ReviewerResolutionNotificationEmailProps) {
  const [only] = feedback;
  const heading =
    feedback.length === 1
      ? `${organizationName} resolved your feedback`
      : `${organizationName} resolved ${feedback.length} of your feedback`;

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

              <Text className="mt-0 mb-[16px] text-[14px] text-muted-foreground">
                Your feedback on {reviewedName} was marked as resolved. Open it
                to check the fix.
              </Text>

              {feedback.length === 1 && only ? (
                <>
                  <Text className="mt-0 mb-[32px] border-l-[3px] border-border pl-[12px] text-[14px] leading-[20px] text-muted-foreground">
                    {only.reminder}
                  </Text>
                  <Section className="mt-[8px] mb-[32px] text-center">
                    <Button
                      href={only.feedbackLink}
                      className="box-border bg-primary px-[32px] py-[12px] text-[16px] font-medium text-primary-foreground no-underline"
                    >
                      Open your feedback
                    </Button>
                  </Section>
                </>
              ) : (
                feedback.map((item) => (
                  <Section key={item.id} className="mb-[16px]">
                    <Text className="mt-0 mb-[4px] border-l-[3px] border-border pl-[12px] text-[14px] leading-[20px] text-foreground">
                      {item.reminder}
                    </Text>
                    <Link
                      href={item.feedbackLink}
                      className="pl-[15px] text-[14px] text-primary underline"
                    >
                      Open this feedback
                    </Link>
                  </Section>
                ))
              )}

              <Text className="mt-[16px] mb-[24px] text-[14px] leading-[20px] text-muted-foreground">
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
