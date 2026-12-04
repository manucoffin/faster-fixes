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

export type WebhookEndpointDisabledEmailProps = {
  endpointUrl: string;
  endpointDescription?: string;
  endpointLink: string;
};

export function WebhookEndpointDisabledEmail({
  endpointUrl,
  endpointDescription,
  endpointLink,
}: WebhookEndpointDisabledEmailProps) {
  return (
    <Html lang="en" dir="ltr">
      <Tailwind config={emailTailwindConfig}>
        <Head />
        <Body className="bg-secondary py-[40px] font-sans">
          <Container className="mx-auto max-w-[600px] bg-card px-[40px] py-[40px]">
            <Section>
              <Text className="mt-0 mb-[24px] text-[24px] font-bold text-foreground">
                A webhook endpoint was disabled
              </Text>

              <Text className="mt-0 mb-[8px] text-[16px] leading-[24px] break-all text-foreground">
                <strong>{endpointUrl}</strong>
              </Text>
              {endpointDescription ? (
                <Text className="mt-0 mb-[24px] text-[14px] leading-[20px] text-muted-foreground">
                  {endpointDescription}
                </Text>
              ) : null}

              <Text className="mt-[16px] mb-[24px] text-[16px] leading-[24px] text-foreground">
                Faster Fixes disabled this endpoint after 5 days of failed
                attempts.
              </Text>

              <Text className="mt-0 mb-[32px] text-[16px] leading-[24px] text-foreground">
                Nothing is sent to it while it is disabled, and the events of
                that period are not sent later. Once your receiver is fixed,
                enable the endpoint from its page.
              </Text>

              <Section className="mb-[32px] text-center">
                <Button
                  href={endpointLink}
                  className="box-border bg-primary px-[32px] py-[12px] text-[16px] font-medium text-primary-foreground no-underline"
                >
                  View endpoint
                </Button>
              </Section>

              <Text className="mt-0 mb-[24px] text-[14px] leading-[20px] text-muted-foreground">
                If you can&apos;t click the button, copy and paste this link
                into your browser:
              </Text>

              <Text className="mt-0 mb-[32px] text-[14px] break-all text-muted-foreground">
                {endpointLink}
              </Text>

              <Hr className="my-[32px] border-border" />

              <Text className="mt-0 mb-[8px] text-[12px] text-muted-foreground">
                You receive this email as an owner or admin of the organization.
              </Text>
            </Section>
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
}
