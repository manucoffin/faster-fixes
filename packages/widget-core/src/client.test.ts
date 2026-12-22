import { afterEach, describe, expect, it, vi } from "vitest";

import { FasterFixesClient } from "./client.js";

const client = new FasterFixesClient({
  apiKey: "project_key",
  apiOrigin: "https://api.test/",
});

function stubFetch(response: Response) {
  const fetchDouble = vi.fn<typeof fetch>().mockResolvedValue(response);
  vi.stubGlobal("fetch", fetchDouble);
  return fetchDouble;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("FasterFixesClient.attachRecording", () => {
  it("puts the gzip file, its duration and its format version on the feedback", async () => {
    const fetchDouble = stubFetch(new Response(null, { status: 204 }));
    const recording = new Blob([new Uint8Array([0x1f, 0x8b, 8])], {
      type: "application/gzip",
    });

    await client.attachRecording(
      "feedback_1",
      recording,
      { durationMs: 42_000, formatVersion: 1 },
      "reviewer_token",
    );

    expect(fetchDouble).toHaveBeenCalledOnce();
    const [url, init] = fetchDouble.mock.calls[0]!;
    expect(url).toBe("https://api.test/api/v1/feedback/feedback_1/recording");
    expect(init?.method).toBe("PUT");
    expect(init?.headers).toEqual({
      "X-API-Key": "project_key",
      "X-Reviewer-Token": "reviewer_token",
    });

    const body = init?.body as FormData;
    const file = body.get("recording");
    expect(file).toBeInstanceOf(File);
    expect((file as File).name).toBe("recording.gz");
    expect(new Uint8Array(await (file as File).arrayBuffer())).toEqual(
      new Uint8Array([0x1f, 0x8b, 8]),
    );
    expect(body.get("durationMs")).toBe("42000");
    expect(body.get("formatVersion")).toBe("1");
  });

  it("rejects with the status when the server refuses the Recording", async () => {
    stubFetch(
      Response.json({ error: "Recording already attached" }, { status: 409 }),
    );

    await expect(
      client.attachRecording(
        "feedback_1",
        new Blob([]),
        { durationMs: 1_000, formatVersion: 1 },
        "reviewer_token",
      ),
    ).rejects.toMatchObject({
      name: "ApiError",
      status: 409,
      message: "Recording already attached",
    });
  });
});

describe("FasterFixesClient.uploadAttachment", () => {
  it("posts the file with its declared type and name", async () => {
    const attachment = {
      id: "attachment_1",
      filename: "server.log",
      contentType: "text/plain",
      size: 3,
      url: "https://files.test/server.log",
    };
    const fetchDouble = stubFetch(Response.json(attachment, { status: 201 }));

    const stored = await client.uploadAttachment(
      {
        // A browser gives a `.log` no type of its own.
        file: new File(["abc"], "server.log", { type: "" }),
        filename: "server.log",
        contentType: "text/plain",
      },
      "reviewer_token",
    );

    expect(stored).toEqual(attachment);
    const [url, init] = fetchDouble.mock.calls[0]!;
    expect(url).toBe("https://api.test/api/v1/feedback/attachments");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toEqual({
      "X-API-Key": "project_key",
      "X-Reviewer-Token": "reviewer_token",
    });
    const file = (init?.body as FormData).get("file") as File;
    expect(file.name).toBe("server.log");
    expect(file.type).toBe("text/plain");
    expect(await file.text()).toBe("abc");
  });

  it("rejects when the server cannot store the file", async () => {
    stubFetch(
      Response.json({ error: "This file cannot be stored." }, { status: 403 }),
    );

    await expect(
      client.uploadAttachment(
        {
          file: new Blob(["%PDF"]),
          filename: "brief.pdf",
          contentType: "application/pdf",
        },
        "reviewer_token",
      ),
    ).rejects.toMatchObject({ name: "ApiError", status: 403 });
  });
});

describe("FasterFixesClient.createFeedback", () => {
  it("sends the Recording declaration in the data field", async () => {
    const fetchDouble = stubFetch(Response.json({ id: "feedback_1" }));

    await client.createFeedback(
      {
        comment: "Menu closes too early",
        pageUrl: "https://site.test/",
        recordingFollows: true,
      },
      "reviewer_token",
    );

    const body = fetchDouble.mock.calls[0]![1]?.body as FormData;
    expect(JSON.parse(body.get("data") as string)).toMatchObject({
      recordingFollows: true,
    });
  });
});

type XhrAnswer =
  | { status: number; body: unknown; progress?: [number, number][] }
  | "network-error";

// Stands in for XMLHttpRequest, the one way a browser reports upload progress.
function stubXhr(answer: XhrAnswer) {
  const sent: {
    method: string;
    url: string;
    headers: Record<string, string>;
    body: FormData;
  }[] = [];

  class XhrDouble {
    status = 0;
    responseText = "";
    upload: { onprogress: ((event: ProgressEvent) => void) | null } = {
      onprogress: null,
    };
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    onabort: (() => void) | null = null;
    ontimeout: (() => void) | null = null;
    private request = {
      method: "",
      url: "",
      headers: {} as Record<string, string>,
    };

    open(method: string, url: string) {
      this.request.method = method;
      this.request.url = url;
    }

    setRequestHeader(name: string, value: string) {
      this.request.headers[name] = value;
    }

    send(body: FormData) {
      sent.push({ ...this.request, body });
      queueMicrotask(() => {
        if (answer === "network-error") {
          this.onerror?.();
          return;
        }
        for (const [loaded, total] of answer.progress ?? []) {
          this.upload.onprogress?.({
            lengthComputable: true,
            loaded,
            total,
          } as ProgressEvent);
        }
        this.status = answer.status;
        this.responseText = JSON.stringify(answer.body);
        this.onload?.();
      });
    }
  }

  vi.stubGlobal("XMLHttpRequest", XhrDouble);
  return sent;
}

const RECORDING_ID = "3f0c1a52-7c55-4e4b-9a8e-2b1b6a0c9d11";

function narratedUpload() {
  return {
    recordingId: RECORDING_ID,
    data: {
      pageUrl: "https://site.test/checkout",
      durationMs: 42_000,
      formatVersion: 2,
      languageHint: { languages: ["fr-FR", "en"], documentLang: "fr" },
      audioSegments: [
        {
          contentType: "audio/webm;codecs=opus",
          startedAt: 1_700_000_000_000,
          durationMs: 42_000,
        },
      ],
    },
    events: new Blob([new Uint8Array([0x1f, 0x8b, 8])], {
      type: "application/gzip",
    }),
    audio: [new Blob([new Uint8Array([1, 2, 3])], { type: "audio/webm" })],
  };
}

describe("FasterFixesClient.sendNarratedRecording", () => {
  it("posts the data, the events and each audio part with the identifier in the query", async () => {
    const sent = stubXhr({ status: 201, body: { id: "feedback_1" } });
    const upload = narratedUpload();
    const secondSegment = new Blob([new Uint8Array([4, 5])], {
      type: "audio/webm",
    });

    await client.sendNarratedRecording(
      { ...upload, audio: [...upload.audio, secondSegment] },
      "reviewer_token",
    );

    expect(sent).toHaveLength(1);
    const { method, url, headers, body } = sent[0]!;
    expect(method).toBe("POST");
    expect(url).toBe(
      `https://api.test/api/v1/feedback/narrated-recording?recordingId=${RECORDING_ID}`,
    );
    expect(headers).toEqual({
      "X-API-Key": "project_key",
      "X-Reviewer-Token": "reviewer_token",
    });

    expect(JSON.parse(body.get("data") as string)).toEqual(upload.data);
    const events = body.get("events") as File;
    expect(new Uint8Array(await events.arrayBuffer())).toEqual(
      new Uint8Array([0x1f, 0x8b, 8]),
    );
    const audio = body.getAll("audio") as File[];
    expect(
      await Promise.all(
        audio.map(async (part) => [
          ...new Uint8Array(await part.arrayBuffer()),
        ]),
      ),
    ).toEqual([
      [1, 2, 3],
      [4, 5],
    ]);
    expect(audio.map((part) => part.type)).toEqual([
      "audio/webm",
      "audio/webm",
    ]);
  });

  it("reports the share of the body sent so far", async () => {
    stubXhr({
      status: 201,
      body: { id: "feedback_1" },
      progress: [
        [250, 1000],
        [1000, 1000],
      ],
    });
    const onProgress = vi.fn();

    await client.sendNarratedRecording(narratedUpload(), "reviewer_token", {
      onProgress,
    });

    expect(onProgress.mock.calls).toEqual([[0.25], [1]]);
  });

  it.each([201, 200])(
    "answers sent with the Feedback on %i",
    async (status) => {
      stubXhr({ status, body: { id: "feedback_1", comment: "" } });

      await expect(
        client.sendNarratedRecording(narratedUpload(), "reviewer_token"),
      ).resolves.toEqual({
        outcome: "sent",
        feedback: { id: "feedback_1", comment: "" },
      });
    },
  );

  it("tells the resource-limit refusal apart from any other 403", async () => {
    stubXhr({
      status: 403,
      body: {
        error: "Feedback limit reached",
        code: "RESOURCE_LIMIT_EXCEEDED",
      },
    });
    await expect(
      client.sendNarratedRecording(narratedUpload(), "reviewer_token"),
    ).resolves.toEqual({ outcome: "plan-refused" });

    stubXhr({ status: 403, body: { error: "Origin not allowed" } });
    await expect(
      client.sendNarratedRecording(narratedUpload(), "reviewer_token"),
    ).resolves.toEqual({ outcome: "failed", status: 403 });
  });

  it("answers failed on a server error and on a network error", async () => {
    stubXhr({ status: 500, body: { error: "Internal error" } });
    await expect(
      client.sendNarratedRecording(narratedUpload(), "reviewer_token"),
    ).resolves.toEqual({ outcome: "failed", status: 500 });

    stubXhr("network-error");
    await expect(
      client.sendNarratedRecording(narratedUpload(), "reviewer_token"),
    ).resolves.toEqual({ outcome: "failed", status: 0 });
  });
});

describe("FasterFixesClient.getReplies", () => {
  it("reads the Replies of the Feedback with the Reviewer token", async () => {
    const replies = [
      {
        id: "comment_1",
        body: "Fixed on staging.",
        author: { kind: "team", name: "Alex" },
        createdAt: "2026-12-01T10:00:00.000Z",
      },
    ];
    const fetchDouble = stubFetch(Response.json({ replies }));

    const read = await client.getReplies("feedback_1", "reviewer_token");

    expect(read).toEqual({ replies });
    const [url, init] = fetchDouble.mock.calls[0]!;
    expect(url).toBe("https://api.test/api/v1/feedback/feedback_1/replies");
    expect(init?.method).toBe("GET");
    expect(init?.headers).toEqual({
      "X-API-Key": "project_key",
      "X-Reviewer-Token": "reviewer_token",
    });
  });

  it("rejects with the status when the Feedback is not the Reviewer's", async () => {
    stubFetch(Response.json({ error: "Feedback not found" }, { status: 404 }));

    await expect(
      client.getReplies("feedback_1", "reviewer_token"),
    ).rejects.toMatchObject({
      name: "ApiError",
      status: 404,
      message: "Feedback not found",
    });
  });
});

describe("FasterFixesClient.createReply", () => {
  it("posts the text and the Attachment ids as JSON, and returns the Reply", async () => {
    const reply = {
      id: "comment_2",
      body: "Still broken on Safari.",
      author: { kind: "reviewer", name: "Dana" },
      createdAt: "2026-12-01T11:00:00.000Z",
    };
    const fetchDouble = stubFetch(Response.json(reply, { status: 201 }));

    const created = await client.createReply(
      "feedback_1",
      { body: "Still broken on Safari.", attachments: ["attachment_1"] },
      "reviewer_token",
    );

    expect(created).toEqual(reply);
    const [url, init] = fetchDouble.mock.calls[0]!;
    expect(url).toBe("https://api.test/api/v1/feedback/feedback_1/replies");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toEqual({
      "X-API-Key": "project_key",
      "X-Reviewer-Token": "reviewer_token",
      "Content-Type": "application/json",
    });
    expect(JSON.parse(init?.body as string)).toEqual({
      body: "Still broken on Safari.",
      attachments: ["attachment_1"],
    });
  });

  it("rejects with the status and the details when the Reply is refused", async () => {
    stubFetch(
      Response.json(
        { error: "Validation failed", details: { fieldErrors: {} } },
        { status: 422 },
      ),
    );

    await expect(
      client.createReply("feedback_1", {}, "reviewer_token"),
    ).rejects.toMatchObject({
      name: "ApiError",
      status: 422,
      details: { fieldErrors: {} },
    });
  });
});

describe("FasterFixesClient.getConfig", () => {
  it("sends the Reviewer token when there is one", async () => {
    const fetchDouble = stubFetch(
      Response.json({ enabled: true, branding: false, reviewer: "accepted" }),
    );

    const config = await client.getConfig("reviewer_token");

    const [url, init] = fetchDouble.mock.calls[0]!;
    expect(url).toBe("https://api.test/api/v1/widget/config");
    expect(init?.headers).toEqual({
      "X-API-Key": "project_key",
      "X-Reviewer-Token": "reviewer_token",
    });
    expect(config.reviewer).toBe("accepted");
  });

  it("sends the Project alone without a token", async () => {
    const fetchDouble = stubFetch(
      Response.json({ enabled: true, branding: false }),
    );

    await client.getConfig();

    expect(fetchDouble.mock.calls[0]![1]?.headers).toEqual({
      "X-API-Key": "project_key",
    });
  });
});

describe("FasterFixesClient.getVisitorAccess", () => {
  it("asks with the Project in the query and no header at all", async () => {
    const fetchDouble = stubFetch(Response.json({ open: false }));

    const access = await client.getVisitorAccess();

    expect(access).toEqual({ open: false });
    const [url, init] = fetchDouble.mock.calls[0]!;
    expect(url).toBe(
      "https://api.test/api/v1/widget/visitor?project=project_key",
    );
    expect(init?.method).toBe("GET");
    expect(init?.headers).toBeUndefined();
  });

  it("returns the config of an open origin", async () => {
    const config = {
      enabled: true,
      branding: false,
      openOrigin: true,
      sharedReview: true,
      reviewer: "unknown",
    };
    stubFetch(Response.json({ open: true, config }));

    await expect(client.getVisitorAccess()).resolves.toEqual({
      open: true,
      config,
    });
  });

  it("rejects with the status when the server is older than the operation", async () => {
    stubFetch(new Response("Not found", { status: 404 }));

    await expect(client.getVisitorAccess()).rejects.toMatchObject({
      name: "ApiError",
      status: 404,
    });
  });
});

describe("FasterFixesClient.createReviewer", () => {
  it("posts the name with the secret as the Reviewer token", async () => {
    const reviewer = { id: "reviewer_1", name: "Marie" };
    const fetchDouble = stubFetch(Response.json({ reviewer }, { status: 201 }));

    const created = await client.createReviewer("Marie", "a".repeat(48));

    expect(created).toEqual({ reviewer });
    const [url, init] = fetchDouble.mock.calls[0]!;
    expect(url).toBe("https://api.test/api/v1/widget/reviewer");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toEqual({
      "X-API-Key": "project_key",
      "X-Reviewer-Token": "a".repeat(48),
      "Content-Type": "application/json",
    });
    expect(JSON.parse(init?.body as string)).toEqual({ name: "Marie" });
  });

  it("rejects with the status when a limit is reached", async () => {
    stubFetch(
      Response.json(
        { error: "Rate limit exceeded. Try again later." },
        { status: 429 },
      ),
    );

    await expect(
      client.createReviewer("Marie", "a".repeat(48)),
    ).rejects.toMatchObject({ name: "ApiError", status: 429 });
  });
});

describe("FasterFixesClient.getFeedback", () => {
  it("reads the list without a token for a visitor", async () => {
    const fetchDouble = stubFetch(Response.json({ feedback: [] }));

    await client.getFeedback(null);

    const [url, init] = fetchDouble.mock.calls[0]!;
    expect(url).toBe("https://api.test/api/v1/feedback");
    expect(init?.headers).toEqual({ "X-API-Key": "project_key" });
  });
});
