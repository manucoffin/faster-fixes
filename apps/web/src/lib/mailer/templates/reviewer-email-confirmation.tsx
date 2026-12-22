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

export type ReviewerEmailConfirmationEmailProps = {
  organizationName: string;
  /** What the Reviewer's replies are about: a website, or a Video. */
  about:
    | { kind: "website"; projectName: string; projectDomain: string }
    | { kind: "video"; videoTitle: string };
  confirmationLink: string;
  privacyNoticeUrl: string;
};

/**
 * The confirmation email: the one email an address a Reviewer typed receives
 * before it is confirmed. It carries no Stop link, since ignoring it ends
 * everything. Holds no free text from the customer, only names.
 */
export function ReviewerEmailConfirmationEmail({
  organizationName,
  about,
  confirmationLink,
  privacyNoticeUrl,
}: ReviewerEmailConfirmationEmailProps) {
  return (
    <Html lang="en" dir="ltr">
      <Tailwind config={emailTailwindConfig}>
        <Head />
        <Body className="bg-secondary py-[40px] font-sans">
          <Container className="mx-auto max-w-[600px] bg-card px-[40px] py-[40px]">
            <Section>
              <Text className="mt-0 mb-[24px] text-[24px] font-bold text-foreground">
                Confirm your email address
              </Text>

              <Text className="mt-0 mb-[32px] text-[16px] leading-[24px] text-foreground">
                Someone asked to receive the replies of {organizationName} to
                their{" "}
                {about.kind === "website" ? (
                  <>
                    feedback on <strong>{about.projectName}</strong> (
                    {about.projectDomain})
                  </>
                ) : (
                  <>
                    comments on the video <strong>{about.videoTitle}</strong>
                  </>
                )}{" "}
                at this address.
              </Text>

              <Section className="mb-[32px] text-center">
                <Button
                  href={confirmationLink}
                  className="box-border bg-primary px-[32px] py-[12px] text-[16px] font-medium text-primary-foreground no-underline"
                >
                  Confirm email address
                </Button>
              </Section>

              <Text className="mt-0 mb-[24px] text-[14px] leading-[20px] text-muted-foreground">
                The link works for 7 days. Answers to this email are not read.
              </Text>

              <Text className="mt-0 mb-[32px] text-[14px] break-all text-muted-foreground">
                {confirmationLink}
              </Text>

              <Hr className="my-[32px] border-border" />

              <Text className="mt-0 mb-[8px] text-[12px] text-muted-foreground">
                If this was not you, ignore this email. The address is erased
                after 7 days and no other email is sent.{" "}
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
