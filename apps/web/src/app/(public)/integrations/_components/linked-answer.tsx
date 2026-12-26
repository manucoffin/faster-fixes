import type { FaqItem } from "@/app/_components/seo/faq-schema";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

type LinkedPhraseProps = {
  text: string;
  href?: Route | `/docs/${string}`;
};

export type LinkedFaqItem = FaqItem & {
  // Phrases of the answer, in order, to show as links, or as code without a href.
  links?: LinkedPhraseProps[];
};

function LinkedPhrase({ text, href }: LinkedPhraseProps) {
  if (!href) return <code>{text}</code>;
  const external = href.startsWith("https://");
  return (
    <Link
      href={href}
      target={external ? "_blank" : undefined}
      rel={external ? "noopener noreferrer" : undefined}
      className="text-foreground underline underline-offset-4 hover:no-underline"
    >
      {text}
    </Link>
  );
}

type LinkedAnswerProps = {
  faq: LinkedFaqItem;
};

export function LinkedAnswer({ faq }: LinkedAnswerProps) {
  const parts: ReactNode[] = [];
  let rest = faq.answer;
  for (const link of faq.links ?? []) {
    const start = rest.indexOf(link.text);
    parts.push(
      rest.slice(0, start),
      <LinkedPhrase key={link.text} {...link} />,
    );
    rest = rest.slice(start + link.text.length);
  }
  return [...parts, rest];
}
