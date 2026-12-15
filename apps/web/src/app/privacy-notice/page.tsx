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
          invited you to give feedback on one of its websites. This notice says
          what is kept about you and whom to ask about it.
        </p>

        <h2>What is kept</h2>
        <ul>
          <li>The name the organization gave you.</li>
          <li>Your email address, when the organization added one.</li>
          <li>
            What you submit: your feedback, its screenshot, the page and browser
            details sent with it, any recording, and your replies.
          </li>
        </ul>

        <h2>Why</h2>
        <p>
          To show your feedback to the organization that invited you, to send
          you the link that opens the feedback tool, and to tell you when the
          organization replies to your feedback or resolves it.
        </p>

        <h2>For how long</h2>
        <p>
          Your name and email address are kept for as long as the organization
          keeps you as a reviewer of its website. What you submit is kept for as
          long as the organization keeps that feedback.
        </p>

        <h2>Stopping the emails</h2>
        <p>
          Every email links to a page that stops the emails sent to you. Once
          stopped, that email address receives nothing more for that website. To
          remember the stop, a fingerprint of the address is kept, never a
          second copy of the address itself.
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
