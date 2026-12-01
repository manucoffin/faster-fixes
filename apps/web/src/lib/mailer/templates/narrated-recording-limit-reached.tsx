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

export type NarratedRecordingLimitReachedEmailProps = {
  organizationName: string;
  limit: number;
  /** The day the count starts again, formatted. Absent on the free Plan, whose total never starts again. */
  startsAgainOn?: string;
  billingLink: string;
};

export function NarratedRecordingLimitReachedEmail({
  organizationName,
  limit,
  startsAgainOn,
  billingLink,
}: NarratedRecordingLimitReachedEmailProps) {
  return (
    <Html lang="en" dir="ltr">
      <Tailwind config={emailTailwindConfig}>
        <Head />
        <Body className="bg-secondary py-[40px] font-sans">
          <Container className="mx-auto max-w-[600px] bg-card px-[40px] py-[40px]">
            <Section>
              <Text className="mt-0 mb-[24px] text-[24px] font-bold text-foreground">
                Narrated recording limit reached
              </Text>

              <Text className="mt-0 mb-[24px] text-[16px] leading-[24px] text-foreground">
                <strong>{organizationName}</strong>{" "}
                {startsAgainOn
                  ? `has received its ${limit} narrated recordings for this month.`
                  : `has reached its total of ${limit} narrated recordings on the free plan.`}
              </Text>

              <Text className="mt-0 mb-[32px] text-[16px] leading-[24px] text-foreground">
                {startsAgainOn
                  ? `Reviewers are no longer offered a narrated recording. The count starts again on ${startsAgainOn}.`
                  : "Reviewers are no longer offered a narrated recording. Removing a narrated recording frees a place, and changing plan raises the limit."}
              </Text>

              <Section className="mb-[32px] text-center">
                <Button
                  href={billingLink}
                  className="box-border bg-primary px-[32px] py-[12px] text-[16px] font-medium text-primary-foreground no-underline"
                >
                  View billing
                </Button>
              </Section>

              <Text className="mt-0 mb-[24px] text-[14px] leading-[20px] text-muted-foreground">
                If you can&apos;t click the button, copy and paste this link
                into your browser:
              </Text>

              <Text className="mt-0 mb-[32px] text-[14px] break-all text-muted-foreground">
                {billingLink}
              </Text>

              <Hr className="my-[32px] border-border" />

              <Text className="mt-0 mb-[8px] text-[12px] text-muted-foreground">
                Narrated recordings already received stay playable with their
                transcripts.
              </Text>
            </Section>
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
}
