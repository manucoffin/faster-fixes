# ADR-0027: A narrated Recording is a continuous DOM replay with the microphone, not a screen video

- **Status**: Accepted
- **Date**: 2026-11-26
- **Amends**: ADR-0021, on the deliberate capture mode it deferred

## Context

ADR-0021 made the automatic **Recording** a DOM replay (rrweb) and deferred a deliberate mode, noting that voice would bring one back. That mode is now specified (issue #490): a **narrated Recording**, which a Reviewer starts on purpose, speaks over and stops, and which is the subject of its Feedback.

Three techniques can run from the Widget alone: a screen video through `getDisplayMedia`, a continuous rrweb capture with the microphone recorded alongside, or both with a fallback. Every competitor that records from a widget films the screen, on desktop only.

The criteria of ADR-0021 still apply, in the same order when they conflict: (1) Reviewer effort, (2) usability by an agent, (3) fidelity for the human who watches, (4) cost and self-hosted compatibility. Mobile coverage is not a requirement; it weighs under criterion 1 as a strong tie-breaker.

## Decision

- **A narrated Recording is a continuous rrweb capture plus the Reviewer's microphone.** No screen video, and no fallback to one.
- **The voice is mandatory.** If the Reviewer refuses the microphone, or the customer's site blocks it (`Permissions-Policy: microphone=()`), there is no narrated Recording: the Widget says why and offers an ordinary Feedback. A silent narrated Recording with no written note would be a Feedback that says nothing.
- **Target browsers**: Chrome, Edge, Firefox, Safari on macOS 14.1+, Safari on iOS 14.3+ and Android browsers, in a secure context. Where the capture cannot work at all (no `MediaRecorder`, no HTTPS) the Widget does not offer it.
- **The first version is offered on desktop only** (amended 2026-11-27, issue #509). Nothing was verified on iOS, iPadOS or Android, so the Widget does not offer the narrated Recording there: the control is absent, with no message, as in every other case where it cannot be offered. The Widget tells these devices by their operating system (the user agent, plus a touch-capable `Macintosh` for an iPad in desktop mode), not by pointer type or viewport width. There is no option for a site to offer it there anyway. Phones and tablets remain target browsers: the exclusion is lifted once the resume after a full page load is verified on them (issue #506). Playback in the inbox is unaffected.
- **A full page load does not end the Recording.** What is captured is persisted locally as it is produced. After the load the Widget resumes by itself, with no gesture from the Reviewer, and the Recording carries a short gap. Where it cannot resume (the microphone is refused again, or the Reviewer left the origin) the Recording stops there and the Widget offers to send what was captured. Nothing spoken is lost silently.

## Alternatives considered

- **Screen video.** Rejected. One share prompt per Recording that no browser may remember, a wrong surface the Reviewer can pick, own-tab capture on Chromium only, and no phones (criterion 1). No interactions as data unless rrweb runs alongside anyway (criterion 2). 8 to 20 MB per minute against about 0.3 to 0.5, a format that depends on the recording browser, and a direct-to-storage upload path (criterion 4). It also films whatever is on screen, so the masking of ADR-0022 cannot apply. It wins only on fidelity (criterion 3), and the content Reviewers demonstrate is the page itself.
- **Both, with a fallback.** Rejected for the reason ADR-0021 gave: two storage paths, two players, two privacy models, two agent surfaces, and a team that cannot know which one it will receive.
- **Stopping at a full page load**, as most competitors do. Rejected as the target: many reviewed sites are multi-page, where every link is a full load, and a Recording that ends at each one is close to unusable. It remains the floor when resuming fails.

## Consequences

- Faster Fixes goes against the market norm. A Reviewer sees no share picker; the team never sees anything outside the page: browser chrome, other tabs, native dialogs, canvas content, video frames or third-party iframes.
- Playback gains an audio track to keep in step with the replay, and the audio needs remuxing before playback (Chromium's WebM carries no duration or seek index).
- The narrated Recording shares the one rrweb instance of the automatic Recording, and cannot keep its 30-second slicing: checkpoints decide the size.
- Measured on 2026-11-26 (amended 2026-11-30, issues #502 and #503; this replaces a line saying sizes were extrapolated and the resume unverified):
  - **Size**: 290 to 390 KB per minute on one page, events and voice together. The voice floor is 32 kbit/s on a mono track, always set explicitly: WebKit ignores a lower bitrate and records at about 197 kbit/s, and every engine records four to six times heavier when the bitrate is unset.
  - **Resume after a full page load**: with no gesture, in 0.1 to 0.6 s, on Chrome, Firefox and Safari on macOS. Firefox prompts again at each load when the first answer was not remembered; the voice is cut until the Reviewer answers, the replay is not.
  - **Safari** restores a page from its back/forward cache with an ended microphone track, which the Widget must detect and ask for again. It once locked IndexedDB for good after a write was in flight when the page entered that cache: open writes are aborted when the page is hidden.
  - Phones, tablets and Edge stay unverified.
- Reopen this decision if the fidelity limits turn out to hide the problems Reviewers narrate most, or if resuming after a full page load proves unreliable on the browsers Reviewers use.
