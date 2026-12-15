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

export type ReviewerInviteEmailProps = {
  organizationName: string;
  /** The Member who sent it. Absent when an API token did. */
  inviterName?: string;
  projectName: string;
  /** Whether an answer reaches someone: false when no Member sent it. */
  repliesRead: boolean;
  projectDomain: string;
  reviewerLink: string;
  stopLink: string;
  privacyNoticeUrl: string;
};

/**
 * The Invite email: delivers a Reviewer their Reviewer link. Holds no free
 * text from the customer, only names.
 */
export function ReviewerInviteEmail({
  organizationName,
  inviterName,
  projectName,
  repliesRead,
  projectDomain,
  reviewerLink,
  stopLink,
  privacyNoticeUrl,
}: ReviewerInviteEmailProps) {
  const inviter = inviterName
    ? `${inviterName} from ${organizationName}`
    : organizationName;

  return (
    <Html lang="en" dir="ltr">
      <Tailwind config={emailTailwindConfig}>
        <Head />
        <Body className="bg-secondary py-[40px] font-sans">
          <Container className="mx-auto max-w-[600px] bg-card px-[40px] py-[40px]">
            <Section>
              <Text className="mt-0 mb-[24px] text-[24px] font-bold text-foreground">
                You are invited to review {projectName}
              </Text>

              <Text className="mt-0 mb-[16px] text-[16px] leading-[24px] text-foreground">
                {inviter} invites you to give feedback on{" "}
                <strong>{projectName}</strong> ({projectDomain}).
              </Text>

              <Text className="mt-0 mb-[32px] text-[16px] leading-[24px] text-foreground">
                The button opens the website with a feedback tool. Click any
                part of the page to report what you see. You may later receive
                emails when the team replies to your feedback.
              </Text>

              <Section className="mb-[32px] text-center">
                <Button
                  href={reviewerLink}
                  className="box-border bg-primary px-[32px] py-[12px] text-[16px] font-medium text-primary-foreground no-underline"
                >
                  Start reviewing
                </Button>
              </Section>

              <Text className="mt-0 mb-[24px] text-[14px] leading-[20px] text-muted-foreground">
                If you can&apos;t click the button, copy and paste this link
                into your browser. It is personal: do not share it.
              </Text>

              <Text className="mt-0 mb-[32px] text-[14px] break-all text-muted-foreground">
                {reviewerLink}
              </Text>

              {repliesRead ? null : (
                <Text className="mt-0 mb-[24px] text-[14px] leading-[20px] text-muted-foreground">
                  Answers to this email are not read.
                </Text>
              )}

              <Hr className="my-[32px] border-border" />

              <Text className="mt-0 mb-[8px] text-[12px] text-muted-foreground">
                You receive this email because {organizationName} added your
                address to review {projectName}.{" "}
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
