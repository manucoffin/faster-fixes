import type { FaqItem } from "@/app/_components/seo/faq-schema";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@workspace/ui/components/accordion";
import { SectionHeading } from "../../_components/section-heading";

export const narratedRecordingFaqs: FaqItem[] = [
  {
    question: "How is it different from a video bug report or a Loom link?",
    answer:
      "A video bug report is a file of a screen that someone has to watch and turn into steps. A narrated Recording is a reconstruction of the page with the client's voice, transcribed and synced to it, along with the console and network history. You read it in seconds, and your coding agent can read it too.",
  },
  {
    question: "Do clients need an account or a browser extension?",
    answer:
      "No. They open the site through a review link, start a narrated Recording from the widget, allow the microphone, talk through the bug and send it.",
  },
  {
    question: "Where does the audio go?",
    answer:
      "The voice is stored with the report in Faster Fixes. On the cloud, it is transcribed by Mistral AI on its EU endpoint. Trackers and notification channels never receive the audio, only the first sentence of the transcript as a title when the client wrote no note. On a self-hosted instance, transcription is off by default and can use Mistral or any OpenAI-compatible endpoint, including one you host.",
  },
  {
    question: "Does it work on phones and tablets?",
    answer:
      "No. Narrated Recordings are offered in desktop browsers over HTTPS, once the client allows the microphone. On phones and tablets the control is hidden, and clients can still click an element and comment.",
  },
  {
    question: "Can I turn narrated Recordings off?",
    answer:
      'Yes. Set the narratedRecording option to false, or add data-narrated-recording="false" to the script tag. The automatic replay attached to every report is not affected. To refuse the microphone to every script on your site, send a Permissions-Policy: microphone=() header.',
  },
  {
    question: "How many narrated Recordings does each plan include?",
    answer:
      "The Free plan includes 5 in total, up to 1 minute each. Pro includes 50 per month, up to 3 minutes each, and Agency 200 per month, up to 5 minutes each. Transcription is included on every plan, and self-hosted instances have no limit.",
  },
  {
    question: "Which frameworks does the widget support?",
    answer:
      "Any website. One script tag covers WordPress, Webflow and static HTML, and packages cover React, Vue, Angular and Svelte. Every install path mounts the same widget, narrated Recording included.",
  },
];

export function NarratedRecordingFaq() {
  return (
    <section className="w-full py-20 md:py-28">
      <div className="container mx-auto grid grid-cols-1 gap-10 px-4 lg:grid-cols-[1fr_2fr] lg:gap-16">
        <SectionHeading className="lg:sticky lg:top-24 lg:self-start">
          Frequently asked questions
        </SectionHeading>

        <Accordion type="single" collapsible className="border-t">
          {narratedRecordingFaqs.map((faq) => (
            <AccordionItem key={faq.question} value={faq.question}>
              <AccordionTrigger className="py-5 text-lg md:text-xl">
                {faq.question}
              </AccordionTrigger>
              <AccordionContent>
                <p className="max-w-2xl text-lg leading-relaxed text-pretty text-muted-foreground">
                  {faq.answer}
                </p>
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}
