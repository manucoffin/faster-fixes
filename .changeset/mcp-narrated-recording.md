---
"@fasterfixes/mcp": minor
---

`get_feedback` and `list_feedbacks` describe the narrated Recording, where the Reviewer spoke while browsing. `list_feedbacks` lists it with the first sentence said and no console or network logs; `get_feedback` returns its Timeline with each sentence of the transcript at its instant, and the whole transcript under "What's wrong" after the note. When the transcript is still pending, the document says so: call `get_feedback` again a minute later. `FeedbackRecordingJson` gains `form` and `transcript`, with the new `RecordingForm`, `RecordingTranscriptJson` and `TranscriptSentenceJson` types. `ListFeedbacksJsonResponse` lists `ListedFeedbackJson` items, which carry a `recording` summary typed `FeedbackRecordingSummaryJson`. The Diagnostic Trail gains `count` on a console entry and `leftOut`, matching what the agent API returns.
