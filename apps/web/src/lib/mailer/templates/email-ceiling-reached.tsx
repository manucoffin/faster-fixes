import {
  Body,
  Button,
  Container,
  Head,
  Hr,
  Html,
  Section,
  Tailwind,
  Text,
} from "@react-email/components";

import { emailTailwindConfig } from "./tailwind.config";

export type EmailCeilingReachedEmailProps = {
  organizationName: string;
  limit: number;
  /** The day the period resets and emails to Reviewers resume, formatted. */
  resetsOn: string;
  settingsLink: string;
};

export function EmailCeilingReachedEmail({
  organizationName,
  limit,
  resetsOn,
  settingsLink,
}: EmailCeilingReachedEmailProps) {
  return (
    <Html lang="en" dir="ltr">
      <Tailwind config={emailTailwindConfig}>
        <Head />
        <Body className="bg-secondary py-[40px] font-sans">
          <Container className="mx-auto max-w-[600px] bg-card px-[40px] py-[40px]">
            <Section>
              <Text className="mt-0 mb-[24px] text-[24px] font-bold text-foreground">
                Emails to Reviewers have stopped
              </Text>

              <Text className="mt-0 mb-[24px] text-[16px] leading-[24px] text-foreground">
                <strong>{organizationName}</strong> has sent its {limit} emails
                to Reviewers for this period.
              </Text>

              <Text className="mt-0 mb-[32px] text-[16px] leading-[24px] text-foreground">
                {`Invite emails and Reviewer notifications are no longer sent until ${resetsOn}. Replies, Status changes and API calls keep working.`}
              </Text>

              <Section className="mb-[32px] text-center">
                <Button
                  href={settingsLink}
                  className="box-border bg-primary px-[32px] py-[12px] text-[16px] font-medium text-primary-foreground no-underline"
                >
                  View usage
                </Button>
              </Section>

              <Text className="mt-0 mb-[24px] text-[14px] leading-[20px] text-muted-foreground">
                If you can&apos;t click the button, copy and paste this link
                into your browser:
              </Text>

              <Text className="mt-0 mb-[32px] text-[14px] break-all text-muted-foreground">
                {settingsLink}
              </Text>

              <Hr className="my-[32px] border-border" />

              <Text className="mt-0 mb-[8px] text-[12px] text-muted-foreground">
                Emails not sent this period are not sent later.
              </Text>
            </Section>
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
}
