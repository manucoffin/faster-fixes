# ADR-0028: The voice of a narrated Recording never leaves Faster Fixes, except to an EU sub-processor that transcribes it

- **Status**: Accepted
- **Date**: 2026-11-30

## Context

A **narrated Recording** (ADR-0027) always carries the Reviewer's voice, and that voice is never filtered (ADR-0022). The Reviewer has no contract with Faster Fixes, and the privacy policy already promises storage in the EU: the voice is the most sensitive data the product collects.

The inbox (captions, the "Voice" log source, the first sentence said as a title), the Trackers and the agent surface all rely on a transcript, so the voice has to reach a transcription service. The cheapest ones run outside the EU (issues #507, #513, #514).

## Decision

- **The voice is processed in the EU only**, and never routed outside it.
- **The audio is handed to nobody else.** Agents, Trackers and Notification channels get no audio link: the voice is played in Faster Fixes only. Of the transcript, at most the first sentence said leaves, as a title.
- **One exception: the sub-processor that transcribes it.** The remuxed file is the one transcribed, in one request per narrated Recording.
- **The current vendor is Mistral, Voxtral Mini Transcribe, on its EU endpoint**, behind an adapter. The vendor is replaceable; the rule above is the decision. The model is a Public Preview, outside Mistral's training opt-out and zero data retention: these terms are accepted as they stand, and the privacy policy states what Mistral actually grants.

## Alternatives considered

- **Groq or Cloudflare Workers AI (Whisper).** Rejected: about five times cheaper (under USD 1 a month for a fully used agency Plan, against about 4), but Groq runs in the United States and Cloudflare cannot be pinned to a region.
- **OpenAI.** Rejected: its Whisper models shut down in February 2027 and the model that stays documents no timestamps.
- **An audio link for agents.** Rejected for the first version: the transcript is enough for an agent, and a link to a voice is personal data handed out.

## Consequences

- On a self-hosted instance the voice goes nowhere until the owner configures a provider, so transcription is off by default there. The owner is the controller and picks the provider; the EU rule binds the cloud only.
- A site that refuses transcription turns the narrated Recording off: there is no switch for transcription alone.
- The privacy policy states the rule and lists the vendor as a sub-processor, in the same release as the feature.
- Reopen this decision if Mistral's terms on training or retention change, if no EU vendor transcribes well enough, or if an agent able to listen needs the audio.

## Amendment 2026-12-04: the whole transcript leaves in a Webhook event

"Of the transcript, at most the first sentence said leaves, as a title" no longer holds: a **Webhook event** carries the whole transcript, pushed to a URL an `owner` or `admin` registered (ADR-0030, issue #638). Any API token holder could already read it, so withholding it protected nothing. Trackers and Notification channels still get the first sentence only, and the audio rule is unchanged: no audio link leaves Faster Fixes.
