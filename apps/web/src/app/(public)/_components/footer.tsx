import { GitHubStarsButton } from "../_features/github-stars/github-stars-button.client";
import { SITE_META_DESCRIPTION } from "@/app/_constants/seo";
import { ManageConsentButton } from "./manage-consent-button.client";
import { AnimatedText } from "@workspace/ui/components/animated-text";
import type { Route } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { AppLogo } from "@/app/_components/app-logo";
import { atarimAlternatives } from "../alternatives/atarim/_helpers/atarim-alternatives";
import { bugherdAlternatives } from "../alternatives/bugherd/_helpers/bugherd-alternatives";
import { gleapAlternatives } from "../alternatives/gleap/_helpers/gleap-alternatives";
import { markerIoAlternatives } from "../alternatives/marker-io/_helpers/marker-io-alternatives";
import { markupIoAlternatives } from "../alternatives/markup-io/_helpers/markup-io-alternatives";
import { ruttlAlternatives } from "../alternatives/ruttl/_helpers/ruttl-alternatives";
import { userbackAlternatives } from "../alternatives/userback/_helpers/userback-alternatives";
import { usersnapAlternatives } from "../alternatives/usersnap/_helpers/usersnap-alternatives";

const productLinks: { text: string; href: string; external?: boolean }[] = [
  { text: "Features", href: "/features" },
  { text: "Documentation", href: "/docs" },
  { text: "Blog", href: "/blog" },
  { text: "Pricing", href: "/pricing" },
  { text: "Open source", href: "/open-source" },
  { text: "Support", href: "mailto:support@faster-fixes.com", external: true },
];

const integrationLinks: { text: string; href: Route }[] = [
  { text: "GitHub integration", href: "/integrations/github" as Route },
  { text: "Linear integration", href: "/integrations/linear" as Route },
  { text: "Jira integration", href: "/integrations/jira" as Route },
  { text: "Trello integration", href: "/integrations/trello" as Route },
  { text: "Slack integration", href: "/integrations/slack" as Route },
  { text: "MCP server", href: "/integrations/mcp" as Route },
];

// Anchors keep each page's keyword: "X alternative" for /vs, "X alternatives" for /alternatives.
const comparisonLinks: { text: string; href: Route }[] = [
  { text: "BugHerd alternative", href: "/vs/bugherd" as Route },
  { text: "Marker.io alternative", href: "/vs/marker-io" as Route },
  { text: "Usersnap alternative", href: "/vs/usersnap" as Route },
  { text: "Userback alternative", href: "/vs/userback" as Route },
  { text: "Atarim alternative", href: "/vs/atarim" as Route },
  { text: "Gleap alternative", href: "/vs/gleap" as Route },
  { text: "Ruttl alternative", href: "/vs/ruttl" as Route },
  { text: "Markup.io alternative", href: "/vs/markup-io" as Route },
];

const alternativesLinks: { text: string; href: Route }[] = [
  {
    text: `${markupIoAlternatives.length} Markup.io alternatives`,
    href: "/alternatives/markup-io" as Route,
  },
  {
    text: `${userbackAlternatives.length} Userback alternatives`,
    href: "/alternatives/userback" as Route,
  },
  {
    text: `${bugherdAlternatives.length} BugHerd alternatives`,
    href: "/alternatives/bugherd" as Route,
  },
  {
    text: `${atarimAlternatives.length} Atarim alternatives`,
    href: "/alternatives/atarim" as Route,
  },
  {
    text: `${ruttlAlternatives.length} Ruttl alternatives`,
    href: "/alternatives/ruttl" as Route,
  },
  {
    text: `${usersnapAlternatives.length} Usersnap alternatives`,
    href: "/alternatives/usersnap" as Route,
  },
  {
    text: `${gleapAlternatives.length} Gleap alternatives`,
    href: "/alternatives/gleap" as Route,
  },
  {
    text: `${markerIoAlternatives.length} Marker.io alternatives`,
    href: "/alternatives/marker-io" as Route,
  },
];

const legalLinks = [
  { text: "Privacy policy", href: "/privacy-policy" as Route },
  { text: "Terms of use", href: "/terms" as Route },
  { text: "Terms of sale", href: "/terms-of-sale" as Route },
];

export function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="w-full place-self-end border-t">
      <div className="mx-auto px-4 pt-16 pb-12 lg:pt-24 lg:pb-16">
        <div className="grid grid-cols-1 gap-14 lg:grid-cols-[1fr_2fr] lg:gap-8">
          <div className="flex flex-col items-start">
            <AppLogo />

            <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted-foreground">
              {SITE_META_DESCRIPTION}
            </p>

            <div className="mt-6 flex flex-col items-start gap-3">
              <GitHubStarsButton />
              <a
                href="https://startupbase.io/products/fasterfixes?utm_source=startupbase&utm_medium=badge&utm_campaign=featured-badge-dark"
                target="_blank"
                rel="noopener noreferrer"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- external badge served by StartupBase */}
                <img
                  src="https://statics.startupbase.io/site/badges/featured-on-sb-dark.svg"
                  alt="Featured on StartupBase"
                  width={165}
                  height={44}
                />
              </a>
            </div>
          </div>

          {/* One grid for every link group, so Compare's two inner columns line up with Product and Integrations. */}
          <div className="grid grid-cols-2 gap-x-8 gap-y-12 sm:grid-cols-3 lg:gap-y-14">
            <FooterColumn title="Product" links={productLinks} />
            <FooterColumn title="Integrations" links={integrationLinks} />
            <FooterColumn title="Legal" links={legalLinks}>
              <li>
                <ManageConsentButton className="h-fit px-0 py-0 font-normal text-muted-foreground transition-colors hover:text-foreground hover:no-underline dark:hover:text-primary-foreground">
                  <AnimatedText>Privacy preferences</AnimatedText>
                </ManageConsentButton>
              </li>
            </FooterColumn>
            <FooterColumn
              title="Compare"
              links={comparisonLinks}
              className="col-span-2"
              listClassName="grid grid-cols-2 gap-x-8 gap-y-3"
            />
            <FooterColumn
              title="Alternatives"
              links={alternativesLinks}
              className="col-span-2 sm:col-span-1"
            />
          </div>
        </div>
      </div>

      <div className="border-t border-border/40">
        <div className="mx-auto flex flex-col gap-2 px-4 py-6 text-sm text-muted-foreground sm:flex-row sm:justify-between">
          <p>&copy; {currentYear} FasterFixes</p>
          <p>
            Open source under{" "}
            <a
              href="https://github.com/manucoffin/faster-fixes/blob/main/LICENSE"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-4 hover:text-foreground hover:no-underline"
            >
              AGPL-3.0
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}

type FooterLinkItem = {
  text: string;
  href: string;
  external?: boolean;
};

type FooterColumnProps = {
  title: string;
  links: FooterLinkItem[];
  className?: string;
  listClassName?: string;
  children?: ReactNode;
};

function FooterColumn({
  title,
  links,
  className,
  listClassName = "flex flex-col gap-3",
  children,
}: FooterColumnProps) {
  return (
    <nav aria-label={title} className={className}>
      <p className="text-sm font-medium text-foreground">{title}</p>
      <ul className={`mt-4 text-sm ${listClassName}`}>
        {links.map(({ text, href, external }) => (
          <li key={text}>
            <FooterLink text={text} href={href} external={external} />
          </li>
        ))}
        {children}
      </ul>
    </nav>
  );
}

type FooterLinkProps = {
  text: string;
  href: string;
  external?: boolean;
};

function FooterLink({ text, href, external }: FooterLinkProps) {
  const className =
    "text-muted-foreground transition-colors hover:text-foreground dark:hover:text-primary-foreground";

  if (external) {
    return (
      <a href={href} className={className}>
        <AnimatedText>{text}</AnimatedText>
      </a>
    );
  }

  return (
    <Link href={href as Route} className={className}>
      <AnimatedText>{text}</AnimatedText>
    </Link>
  );
}
