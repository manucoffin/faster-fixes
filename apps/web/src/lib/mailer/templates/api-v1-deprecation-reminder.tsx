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

export type ApiV1DeprecationReminderEmailProps = {
  title: string;
  organizationName: string;
  sunsetDay: string;
  tokens: { name: string; lastFour: string; lastV1CallDay: string }[];
  /** The URLs of the enabled Webhook endpoints in payload version 1. */
  endpointUrls: string[];
  guideLink: string;
  tokensLink: string;
};

export function ApiV1DeprecationReminderEmail({
  title,
  organizationName,
  sunsetDay,
  tokens,
  endpointUrls,
  guideLink,
  tokensLink,
}: ApiV1DeprecationReminderEmailProps) {
  return (
    <Html lang="en" dir="ltr">
      <Tailwind config={emailTailwindConfig}>
        <Head />
        <Body className="bg-secondary py-[40px] font-sans">
          <Container className="mx-auto max-w-[600px] bg-card px-[40px] py-[40px]">
            <Section>
              <Text className="mt-0 mb-[24px] text-[24px] font-bold text-foreground">
                {title}
              </Text>

              <Text className="mt-0 mb-[16px] text-[16px] leading-[24px] text-foreground">
                {organizationName} still depends on REST API v1. It ends on{" "}
                {sunsetDay}: from that day, its calls are refused and webhook
                endpoints in payload version 1 are disabled.
              </Text>

              {tokens.length > 0 ? (
                <>
                  <Text className="mt-0 mb-[8px] text-[16px] leading-[24px] text-foreground">
                    Tokens that called v1 in the last 90 days:
                  </Text>

                  {tokens.map((token) => (
                    <Text
                      key={`${token.name}-${token.lastFour}`}
                      className="mt-0 mb-[4px] text-[14px] leading-[20px] text-foreground"
                    >
                      <strong>{token.name}</strong> (••••{token.lastFour}), last
                      v1 call on {token.lastV1CallDay}
                    </Text>
                  ))}

                  <Text className="mt-[16px] mb-[24px] text-[16px] leading-[24px] text-foreground">
                    Move these calls to REST API v2, or upgrade{" "}
                    <code>@fasterfixes/mcp</code> to 1.x. The guide maps each v1
                    operation to its v2 equivalent.
                  </Text>
                </>
              ) : null}

              {endpointUrls.length > 0 ? (
                <>
                  <Text className="mt-0 mb-[8px] text-[16px] leading-[24px] text-foreground">
                    Webhook endpoints that receive payload version 1:
                  </Text>

                  {endpointUrls.map((url) => (
                    <Text
                      key={url}
                      className="mt-0 mb-[4px] text-[14px] leading-[20px] break-all text-foreground"
                    >
                      <strong>{url}</strong>
                    </Text>
                  ))}

                  <Text className="mt-[16px] mb-[24px] text-[16px] leading-[24px] text-foreground">
                    Create a version 2 endpoint for each of them. The guide
                    explains what changes.
                  </Text>
                </>
              ) : null}

              <Section className="mb-[32px] text-center">
                <Button
                  href={guideLink}
                  className="box-border bg-primary px-[32px] py-[12px] text-[16px] font-medium text-primary-foreground no-underline"
                >
                  Read the migration guide
                </Button>
              </Section>

              <Text className="mt-0 mb-[8px] text-[14px] leading-[20px] text-muted-foreground">
                If you can&apos;t click the button, copy and paste this link
                into your browser:
              </Text>

              <Text className="mt-0 mb-[24px] text-[14px] break-all text-muted-foreground">
                {guideLink}
              </Text>

              <Text className="mt-0 mb-[8px] text-[14px] leading-[20px] text-muted-foreground">
                Your tokens and webhook endpoints are listed at:
              </Text>

              <Text className="mt-0 mb-[32px] text-[14px] break-all text-muted-foreground">
                {tokensLink}
              </Text>

              <Hr className="my-[32px] border-border" />

              <Text className="mt-0 mb-[8px] text-[12px] text-muted-foreground">
                You receive this email as an owner or admin of the organization.
                The reminders stop once no token has called v1 for 90 days and
                no webhook endpoint receives payload version 1.
              </Text>
            </Section>
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
}
