import type { FaqItem } from "@/app/_components/seo/faq-schema";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { SectionBody } from "../../features/_components/section-body";
import { SectionHeading } from "../../features/_components/section-heading";
import { FaqDisclosureList } from "./faq-disclosure-list";

export type VsFaqItem = FaqItem & {
  // Closes the visible answer with "<lead> <link>."; the JSON-LD leaves it out.
  link?: { lead: string; href: Route; label: string };
  // Replaces the visible answer when it carries links of its own.
  content?: ReactNode;
};

type VsFaqAnswerProps = {
  children: ReactNode;
};

// Answers with links render through this, so links pick up the section body style.
export function VsFaqAnswer({ children }: VsFaqAnswerProps) {
  return (
    <SectionBody className="max-w-2xl">
      <p>{children}</p>
    </SectionBody>
  );
}

type VsFaqSectionProps = {
  faqs: VsFaqItem[];
};

export function VsFaqSection({ faqs }: VsFaqSectionProps) {
  return (
    <section className="w-full py-20 md:py-28">
      <div className="container mx-auto grid grid-cols-1 gap-10 px-4 lg:grid-cols-[1fr_2fr] lg:gap-16">
        <SectionHeading className="lg:sticky lg:top-24 lg:self-start">
          Frequently asked questions
        </SectionHeading>

        <FaqDisclosureList
          className="border-t"
          questionClassName="text-lg md:text-xl"
          items={faqs.map((faq) => ({
            question: faq.question,
            content: faq.content ?? (
              <VsFaqAnswer>
                {faq.link ? `${faq.answer} ${faq.link.lead}` : faq.answer}
                {faq.link && (
                  <>
                    {" "}
                    <Link href={faq.link.href}>{faq.link.label}</Link>.
                  </>
                )}
              </VsFaqAnswer>
            ),
          }))}
        />
      </div>
    </section>
  );
}
