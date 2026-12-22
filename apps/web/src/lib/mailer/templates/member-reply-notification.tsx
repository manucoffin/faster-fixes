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

export type MemberReplyNotificationReply = {
  id: string;
  /**
   * The body, already rendered through the safe subset of Markdown, `null`
   * for a Reply made of Attachments alone.
   */
  body: ReactNode | null;
  /** Its Attachments by name, oldest first: never a file nor a URL. */
  attachmentNames: string[];
};

export type MemberReplyNotificationEmailProps = {
  reviewerName: string;
  projectName: string;
  /** A short reminder of what the Reviewer reported. */
  feedbackReminder: string;
  /** Oldest first. */
  replies: MemberReplyNotificationReply[];
  /** Opens the Feedback in the dashboard. */
  feedbackUrl: string;
  /** The Organization the Member receives this email as a Member of. */
  organizationName: string;
  /** Opens the Notifications section, where the Member turns these off. */
  notificationSettingsUrl: string;
};

/**
 * The email to a Member who follows a Feedback, assignee or author of a Reply,
 * when its Reviewer replied: the Replies of the window and a button that
 * opens the Feedback in the dashboard.
 */
export function MemberReplyNotificationEmail({
  reviewerName,
  projectName,
  feedbackReminder,
  replies,
  feedbackUrl,
  organizationName,
  notificationSettingsUrl,
}: MemberReplyNotificationEmailProps) {
  const heading =
    replies.length === 1
      ? `${reviewerName} replied on ${projectName}`
      : `${reviewerName} sent ${replies.length} replies on ${projectName}`;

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
                Feedback from {reviewerName}:
              </Text>
              <Text className="mt-0 mb-[32px] border-l-[3px] border-border pl-[12px] text-[14px] leading-[20px] text-muted-foreground">
                {feedbackReminder}
              </Text>

              {replies.map((reply) => (
                <Section key={reply.id} className="mb-[24px]">
                  <Text className="mt-0 mb-[4px] text-[14px] font-bold text-foreground">
                    {reviewerName}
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

              <Section className="mt-[8px] mb-[32px] text-center">
                <Button
                  href={feedbackUrl}
                  className="box-border bg-primary px-[32px] py-[12px] text-[16px] font-medium text-primary-foreground no-underline"
                >
                  Open the feedback
                </Button>
              </Section>

              <Hr className="my-[32px] border-border" />

              <Text className="mt-0 mb-[8px] text-[12px] text-muted-foreground">
                You receive this email because this feedback is assigned to you
                or you replied on it, in {organizationName}.
              </Text>
              <Text className="mt-0 mb-0 text-[12px] text-muted-foreground">
                <Link
                  href={notificationSettingsUrl}
                  className="text-muted-foreground underline"
                >
                  Manage your notification settings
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
