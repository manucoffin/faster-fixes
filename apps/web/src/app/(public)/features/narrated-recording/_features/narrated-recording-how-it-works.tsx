import type { Route } from "next";
import Link from "next/link";
import { SectionBody } from "../../_components/section-body";
import { SectionHeading } from "../../_components/section-heading";
import { NarratedStepsAnimation } from "../_components/illustrations/narrated-steps-animation";

const steps = [
  {
    title: "Send a review link.",
    body: "The widget only renders for reviewers who arrive through it, so your public visitors never see it and are never recorded. No account, no extension.",
  },
  {
    title: "Your client records and talks.",
    body: "They start a narrated Recording from the widget, allow the microphone, and walk through the bug the way they would on a call: navigate, scroll, click the dead button, say what they expected. The Recording follows them from page to page, full page loads included.",
  },
  {
    title: "They stop and send.",
    body: "A written note is optional: the voice already explains. You get one report with the replay, the transcript, the console and network history, and a screenshot taken when they stopped.",
  },
];

export function NarratedRecordingHowItWorks() {
  return (
    <section className="w-full py-20 md:py-28">
      <div className="container mx-auto px-4">
        <SectionHeading>The client talks, the Recording follows</SectionHeading>

        <div className="mt-12 grid grid-cols-1 items-start gap-12 lg:grid-cols-2 lg:gap-16">
          <SectionBody>
            <ol className="flex flex-col gap-6">
              {steps.map((step, index) => (
                <li key={step.title} className="flex gap-4">
                  <span
                    aria-hidden
                    className="flex size-8 shrink-0 items-center justify-center rounded-full border font-mono text-sm text-foreground"
                  >
                    {index + 1}
                  </span>
                  <p>
                    <span className="text-foreground">{step.title}</span>{" "}
                    {step.body}
                  </p>
                </li>
              ))}
            </ol>
            <p className="border-t pt-5 text-base">
              Narrated Recordings are offered in desktop browsers over HTTPS. On
              phones and tablets the control is hidden, and reviewers still
              click an element and comment. The{" "}
              <Link href={"/docs/widget/narrated-recording" as Route}>
                narrated Recording docs
              </Link>{" "}
              cover the details.
            </p>
          </SectionBody>

          <div className="lg:sticky lg:top-24">
            <NarratedStepsAnimation />
          </div>
        </div>
      </div>
    </section>
  );
}
