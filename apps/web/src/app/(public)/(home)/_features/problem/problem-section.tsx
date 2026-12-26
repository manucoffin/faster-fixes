import { SectionIntro } from "@/app/(public)/_components/section-intro";
import { ProblemChatAnimation } from "./problem-chat-animation.client";

export function ProblemSection() {
  return (
    <section className="w-full">
      <div className="container mx-auto px-4 pt-16 md:pt-24">
        <SectionIntro
          eyebrow="Why we built this"
          title={"Clients don't write dev tickets"}
          introClassName="md:text-xl"
        >
          Before you can fix anything, you have to understand what they meant,
          find what they&apos;re pointing at, and translate it into something
          actionable. That overhead is not the job.
        </SectionIntro>
      </div>

      <ProblemChatAnimation />
    </section>
  );
}
