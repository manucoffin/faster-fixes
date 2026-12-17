import type { ApiV2Feedback } from "./feedback-schema";

/** The Feedback the reference shows, in a read and in a list. */
export const FEEDBACK_EXAMPLE: ApiV2Feedback = {
  id: "11111111-1111-4111-8111-111111111111",
  status: "new",
  description: "The save button does nothing.",
  project: {
    id: "9c1d4e6f-0b5e-4f7e-8c1a-2a3b4c5d6e7f",
    name: "Marketing site",
  },
  reviewer: {
    id: "3e5a7c9b-1d2f-4a6b-8c0e-4f6a8b0c2d4e",
    name: "Dana",
  },
  video_id: null,
  page_url: "https://client.example/settings",
  selection: null,
  selector: "#save",
  click_x: 412,
  click_y: 230,
  viewport_width: 1280,
  viewport_height: 800,
  browser_name: "Chrome",
  browser_version: "142",
  os: "macOS",
  screenshot_url: "https://assets.example/screenshots/abc.png",
  metadata: { elementDescription: 'button "Save"' },
  attachments: [],
  diagnostic_trail: {
    console: [
      {
        level: "error",
        message: "Save failed",
        occurred_at: "2026-11-04T09:12:30.000Z",
        count: 1,
      },
    ],
    network: [
      {
        method: "POST",
        url: "https://client.example/api/settings",
        status: 500,
        duration_ms: 120,
        occurred_at: "2026-11-04T09:12:29.880Z",
      },
    ],
    left_out: null,
  },
  custom_metadata: { plan: "pro" },
  recording: null,
  assignee: null,
  labels: [],
  priority: null,
  due_date: null,
  awaiting_reply: false,
  awaiting_reply_since: null,
  feedback_link: null,
  dashboard_url:
    "https://www.faster-fixes.com/inbox?feedbackId=11111111-1111-4111-8111-111111111111",
  created_at: "2026-11-04T09:12:33.000Z",
  updated_at: "2026-11-05T14:02:10.000Z",
};
