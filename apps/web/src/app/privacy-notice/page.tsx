import { getInstanceName } from "@/lib/mailer/instance-name";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy notice",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

// The default notice the emails to Reviewers link to on a self-hosted
// instance whose operator did not configure their own. It names no operator,
// since the instance does not know who runs it.
export default function PrivacyNoticePage() {
  const instanceName = getInstanceName();

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-16">
      <article className="wysiwyg max-w-none dark:wysiwyg-invert">
        <h1>Privacy notice</h1>
        <p>
          You received an email from {instanceName} because an organization
          invited you to give feedback on one of its websites or videos, or
          because this address was given to receive its replies. This notice
          says what is kept about you and whom to ask about it.
        </p>

        <h2>What is kept</h2>
        <ul>
          <li>The name the organization gave you.</li>
          <li>
            Your email address, when the organization added one or when you gave
            it yourself on a feedback page or a video&apos;s review page.
          </li>
          <li>
            What you submit: your feedback, its screenshot, the page and browser
            details sent with it, any recording, and your replies.
          </li>
        </ul>

        <h2>Why</h2>
        <p>
          To show your feedback to the organization that invited you, to send
          you the link that opens the feedback tool, to confirm an email address
          you gave, and to tell you when the organization replies to your
          feedback or resolves it.
        </p>

        <h2>For how long</h2>
        <p>
          Your name and email address are kept for as long as the organization
          keeps you as a reviewer of its website. What you submit is kept for as
          long as the organization keeps that feedback. An email address you
          typed yourself and did not confirm from the email sent to it is erased
          after 7 days, and no other email is sent to it.
        </p>

        <h2>Stopping the emails</h2>
        <p>
          Every email links to a page that stops the emails sent to you, except
          the one that asks you to confirm your address, which you can ignore.
          Once stopped, that email address receives nothing more for that
          website. To remember the stop, a fingerprint of the address is kept,
          never a second copy of the address itself. You can turn the emails
          back on yourself from the &quot;Replies by email&quot; card of your
          feedback page or the video&apos;s review page, which erases that
          fingerprint.
        </p>

        <h2>Removing your address yourself</h2>
        <p>
          On your feedback page or the video&apos;s review page, the
          &quot;Replies by email&quot; card shows the address replies are sent
          to. &quot;Stop emails&quot; or &quot;Remove address&quot; erases it at
          once, whoever added it. You can also change it there.
        </p>

        <h2>Your requests</h2>
        <p>
          The organization that invited you decides what is kept and for how
          long. To access, correct or erase your data, write to that
          organization.
        </p>
      </article>
    </main>
  );
}
