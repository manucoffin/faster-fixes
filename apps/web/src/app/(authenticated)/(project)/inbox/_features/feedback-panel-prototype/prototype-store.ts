// PROTOTYPE, throwaway: in-memory stand-in for Comments, Attachments, the
// triage fields and the Activity of a Feedback. Nothing here is persisted and
// nothing reaches the server. Wayfinder ticket: "Prototype the conversation and
// triage fields in the inbox".

import * as React from "react";

export type ProtoActor = {
  kind: "user" | "reviewer" | "api";
  name: string;
};

export type ProtoAttachment = {
  id: string;
  name: string;
  size: string;
  isImage: boolean;
};

export type ProtoVisibility = "internal" | "reviewer";

export type ProtoComment = {
  id: string;
  visibility: ProtoVisibility;
  author: ProtoActor;
  body: string;
  attachments: ProtoAttachment[];
  createdAt: number;
  isEdited: boolean;
  notifiedAt: number | null;
};

export type ProtoActivityEntry = {
  id: string;
  actor: ProtoActor;
  text: string;
  createdAt: number;
};

export type ProtoPriority = "urgent" | "high" | "medium" | "low";

export type ProtoLabel = { id: string; name: string; color: string };

export type ProtoFeedback = {
  status: string;
  assigneeId: string | null;
  labelIds: string[];
  priority: ProtoPriority | null;
  dueDate: string | null;
  attachments: ProtoAttachment[];
  comments: ProtoComment[];
  activity: ProtoActivityEntry[];
};

// What decides the line under the reply field.
export type ReviewerChannel =
  | "email"
  | "no_address"
  | "stopped"
  | "project_off"
  | "no_channel";

export type FeedbackSeed = {
  id: string;
  status: string;
  assigneeId: string | null;
  reviewerName: string;
};

type ProtoState = {
  labels: ProtoLabel[];
  channel: ReviewerChannel;
  isSeeded: boolean;
  feedback: Record<string, ProtoFeedback>;
};

// The closed palette: named colours, never a hex code in the API.
export const LABEL_COLORS: Record<string, string> = {
  red: "#ef4444",
  orange: "#f97316",
  yellow: "#eab308",
  green: "#22c55e",
  teal: "#14b8a6",
  blue: "#3b82f6",
  indigo: "#6366f1",
  purple: "#a855f7",
  pink: "#ec4899",
  gray: "#6b7280",
};

const HOUR = 60 * 60 * 1000;

let state: ProtoState = {
  labels: [
    { id: "lbl_1", name: "Homepage", color: "blue" },
    { id: "lbl_2", name: "Mobile", color: "purple" },
    { id: "lbl_3", name: "Copy", color: "teal" },
    { id: "lbl_4", name: "Waiting on client", color: "orange" },
    { id: "lbl_5", name: "Regression", color: "red" },
  ],
  channel: "email",
  isSeeded: true,
  feedback: {},
};

const listeners = new Set<() => void>();
let counter = 0;

function nextId(prefix: string) {
  counter += 1;
  return `${prefix}_${counter}`;
}

function setState(update: (current: ProtoState) => ProtoState) {
  state = update(state);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getState() {
  return state;
}

export function useProtoState() {
  return React.useSyncExternalStore(subscribe, getState, getState);
}

const seedCache = new Map<string, ProtoFeedback>();

function buildSeed(seed: FeedbackSeed, isSeeded: boolean): ProtoFeedback {
  const now = Date.now();
  const reviewer: ProtoActor = { kind: "reviewer", name: seed.reviewerName };
  const teammate: ProtoActor = { kind: "user", name: "Alex Martin" };
  const agent: ProtoActor = { kind: "api", name: "Support agent" };
  const created: ProtoActivityEntry = {
    id: nextId("act"),
    actor: reviewer,
    text: "submitted this Feedback",
    createdAt: now - 72 * HOUR,
  };

  if (!isSeeded) {
    return {
      status: seed.status,
      assigneeId: seed.assigneeId,
      labelIds: [],
      priority: null,
      dueDate: null,
      attachments: [],
      comments: [],
      activity: [created],
    };
  }

  return {
    status: seed.status,
    assigneeId: seed.assigneeId,
    labelIds: ["lbl_1", "lbl_2"],
    priority: "high",
    dueDate: new Date(now - 24 * HOUR).toISOString().slice(0, 10),
    attachments: [
      {
        id: nextId("att"),
        name: "expected-header.png",
        size: "340 KB",
        isImage: true,
      },
      {
        id: nextId("att"),
        name: "brand-guidelines.pdf",
        size: "1.2 MB",
        isImage: false,
      },
    ],
    comments: [
      {
        id: nextId("cmt"),
        visibility: "internal",
        author: teammate,
        body: "The hero image is served at 2x on mobile. Checking the crop settings in the CMS.",
        attachments: [],
        createdAt: now - 68 * HOUR,
        isEdited: false,
        notifiedAt: null,
      },
      {
        id: nextId("cmt"),
        visibility: "reviewer",
        author: agent,
        body: "Thanks for the report. Which phone and browser did you see this on?",
        attachments: [],
        createdAt: now - 66 * HOUR,
        isEdited: false,
        notifiedAt: now - 65.8 * HOUR,
      },
      {
        id: nextId("cmt"),
        visibility: "reviewer",
        author: reviewer,
        body: "iPhone 14, Safari. Here is what I see.",
        attachments: [
          {
            id: nextId("att"),
            name: "IMG_2041.jpg",
            size: "2.8 MB",
            isImage: true,
          },
        ],
        createdAt: now - 49 * HOUR,
        isEdited: false,
        notifiedAt: null,
      },
      {
        id: nextId("cmt"),
        visibility: "internal",
        author: agent,
        body: "Reproduced on iOS Safari 17. The object-fit rule is overridden by the theme stylesheet. Log attached.",
        attachments: [
          {
            id: nextId("att"),
            name: "safari-console.log",
            size: "18 KB",
            isImage: false,
          },
        ],
        createdAt: now - 48 * HOUR,
        isEdited: false,
        notifiedAt: null,
      },
      {
        id: nextId("cmt"),
        visibility: "reviewer",
        author: teammate,
        body: "A fix is on staging. We will tell you once it is live.",
        attachments: [],
        createdAt: now - 2 * HOUR,
        isEdited: true,
        notifiedAt: now - 1.8 * HOUR,
      },
    ],
    activity: [
      created,
      {
        id: nextId("act"),
        actor: teammate,
        text: "set Priority to High",
        createdAt: now - 70 * HOUR,
      },
      {
        id: nextId("act"),
        actor: teammate,
        text: "added the Label Homepage",
        createdAt: now - 70 * HOUR + 1000,
      },
      {
        id: nextId("act"),
        actor: teammate,
        text: "added the Label Mobile",
        createdAt: now - 70 * HOUR + 2000,
      },
      {
        id: nextId("act"),
        actor: agent,
        text: "changed Status from New to In progress",
        createdAt: now - 50 * HOUR,
      },
      {
        id: nextId("act"),
        actor: teammate,
        text: "set the due date",
        createdAt: now - 20 * HOUR,
      },
      {
        id: nextId("act"),
        actor: teammate,
        text: "deleted an Internal note",
        createdAt: now - 19 * HOUR,
      },
    ],
  };
}

export function getProtoFeedback(
  current: ProtoState,
  seed: FeedbackSeed,
): ProtoFeedback {
  const existing = current.feedback[seed.id];
  if (existing) return existing;

  const key = `${seed.id}:${current.isSeeded}`;
  const cached = seedCache.get(key);
  if (cached) return cached;

  const built = buildSeed(seed, current.isSeeded);
  seedCache.set(key, built);
  return built;
}

function updateFeedback(
  seed: FeedbackSeed,
  update: (feedback: ProtoFeedback) => ProtoFeedback,
) {
  setState((current) => ({
    ...current,
    feedback: {
      ...current.feedback,
      [seed.id]: update(getProtoFeedback(current, seed)),
    },
  }));
}

type NewComment = {
  visibility: ProtoVisibility;
  author: ProtoActor;
  body: string;
  attachments: ProtoAttachment[];
};

export function addComment(seed: FeedbackSeed, comment: NewComment) {
  updateFeedback(seed, (feedback) => ({
    ...feedback,
    comments: [
      ...feedback.comments,
      {
        ...comment,
        id: nextId("cmt"),
        createdAt: Date.now(),
        isEdited: false,
        notifiedAt: null,
      },
    ],
  }));
}

export function deleteComment(
  seed: FeedbackSeed,
  commentId: string,
  actor: ProtoActor,
) {
  updateFeedback(seed, (feedback) => {
    const comment = feedback.comments.find((c) => c.id === commentId);
    return {
      ...feedback,
      comments: feedback.comments.filter((c) => c.id !== commentId),
      activity: [
        ...feedback.activity,
        {
          id: nextId("act"),
          actor,
          text:
            comment?.visibility === "reviewer"
              ? "deleted a Reply"
              : "deleted an Internal note",
          createdAt: Date.now(),
        },
      ],
    };
  });
}

type TriagePatch = Partial<
  Pick<
    ProtoFeedback,
    "status" | "assigneeId" | "labelIds" | "priority" | "dueDate"
  >
>;

// One Activity entry per changed field, like the real thing.
export function updateTriage(
  seed: FeedbackSeed,
  patch: TriagePatch,
  actor: ProtoActor,
  text: string,
) {
  updateFeedback(seed, (feedback) => ({
    ...feedback,
    ...patch,
    activity: [
      ...feedback.activity,
      { id: nextId("act"), actor, text, createdAt: Date.now() },
    ],
  }));
}

export function createLabel(name: string) {
  const id = nextId("lbl_new");
  const colors = Object.keys(LABEL_COLORS);
  const color = colors[state.labels.length % colors.length] ?? "gray";
  setState((current) => ({
    ...current,
    labels: [...current.labels, { id, name, color }],
  }));
  return id;
}

export function buildDraftAttachment(index: number): ProtoAttachment {
  const samples = [
    { name: "screenshot-header.png", size: "412 KB", isImage: true },
    { name: "invoice-export.pdf", size: "2.1 MB", isImage: false },
    { name: "server.log", size: "64 KB", isImage: false },
    { name: "mobile-menu.jpg", size: "1.4 MB", isImage: true },
    { name: "copy-changes.docx", size: "88 KB", isImage: false },
  ];
  const sample = samples[index % samples.length];
  if (!sample) throw new Error("No sample Attachment.");
  return { id: nextId("att"), ...sample };
}

export function setChannel(channel: ReviewerChannel) {
  setState((current) => ({ ...current, channel }));
}

// Switching the fixture starts every Feedback over.
export function setIsSeeded(isSeeded: boolean) {
  setState((current) => ({ ...current, isSeeded, feedback: {} }));
}
