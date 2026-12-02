import { beforeEach, describe, expect, it, vi } from "vitest";

const FEEDBACK_ID = "feedback_1";
const AUDIO_KEY = "feedback-audio/project_1/joined.webm";
const AUDIO_BYTES = Buffer.from(
  Array.from({ length: 200 }, (_, index) => index % 251),
);

const audioPrisma = {
  feedback: { findUnique: vi.fn() },
  member: { findFirst: vi.fn() },
};
const getSessionDouble = vi.fn();
const getStorageObjectDouble = vi.fn();

vi.mock("@workspace/db", () => ({ prisma: audioPrisma }));
vi.mock("@/server/auth", () => ({
  auth: { api: { getSession: getSessionDouble } },
}));
vi.mock("@/server/storage/objects", () => ({
  getStorageObject: getStorageObjectDouble,
}));

const { GET } = await import("./route");

function getAudio(headers: Record<string, string> = {}) {
  return GET(
    new Request(`https://app.test/api/feedback/${FEEDBACK_ID}/audio`, {
      headers,
    }),
    { params: Promise.resolve({ id: FEEDBACK_ID }) },
  );
}

function storedFeedback(joined: { key: string; contentType: string } | null) {
  audioPrisma.feedback.findUnique.mockResolvedValue({
    joinedAudio: joined && { key: joined.key },
    joinedAudioContentType: joined?.contentType ?? null,
    project: { organizationId: "org_1" },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  getSessionDouble.mockResolvedValue({ user: { id: "user_1" } });
  audioPrisma.member.findFirst.mockResolvedValue({ id: "member_1" });
  storedFeedback({ key: AUDIO_KEY, contentType: "audio/webm;codecs=opus" });
  getStorageObjectDouble.mockResolvedValue(AUDIO_BYTES);
});

describe("GET /api/feedback/:id/audio", () => {
  it("serves a Member the whole file with its stored content type", async () => {
    const response = await getAudio();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("audio/webm;codecs=opus");
    expect(response.headers.get("accept-ranges")).toBe("bytes");
    expect(response.headers.get("content-length")).toBe("200");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(Buffer.from(await response.arrayBuffer())).toEqual(AUDIO_BYTES);
    expect(getStorageObjectDouble).toHaveBeenCalledWith({ key: AUDIO_KEY });
  });

  it("answers with a private policy no shared cache stores", async () => {
    const response = await getAudio();

    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("answers a range with 206 and the exact slice", async () => {
    const response = await getAudio({ Range: "bytes=10-19" });

    expect(response.status).toBe(206);
    expect(response.headers.get("accept-ranges")).toBe("bytes");
    expect(response.headers.get("content-range")).toBe("bytes 10-19/200");
    expect(response.headers.get("content-length")).toBe("10");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(Buffer.from(await response.arrayBuffer())).toEqual(
      AUDIO_BYTES.subarray(10, 20),
    );
  });

  it("answers an open-ended range up to the last byte", async () => {
    const response = await getAudio({ Range: "bytes=150-" });

    expect(response.status).toBe(206);
    expect(response.headers.get("content-range")).toBe("bytes 150-199/200");
    expect(Buffer.from(await response.arrayBuffer())).toEqual(
      AUDIO_BYTES.subarray(150),
    );
  });

  it("answers a suffix range with the last bytes", async () => {
    const response = await getAudio({ Range: "bytes=-5" });

    expect(response.status).toBe(206);
    expect(response.headers.get("content-range")).toBe("bytes 195-199/200");
    expect(Buffer.from(await response.arrayBuffer())).toEqual(
      AUDIO_BYTES.subarray(195),
    );
  });

  it("answers 416 for a range past the end", async () => {
    const response = await getAudio({ Range: "bytes=200-" });

    expect(response.status).toBe(416);
    expect(response.headers.get("content-range")).toBe("bytes */200");
  });

  it("refuses a signed-out caller", async () => {
    getSessionDouble.mockResolvedValue(null);

    const response = await getAudio();

    expect(response.status).toBe(401);
    expect(audioPrisma.feedback.findUnique).not.toHaveBeenCalled();
    expect(getStorageObjectDouble).not.toHaveBeenCalled();
  });

  it("refuses a User who is not a Member before the file is read", async () => {
    audioPrisma.member.findFirst.mockResolvedValue(null);

    const response = await getAudio();

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: "Access denied.",
      code: "FORBIDDEN",
    });
    expect(getStorageObjectDouble).not.toHaveBeenCalled();
  });

  it("refuses a non-Member the same way whether or not a joined file exists", async () => {
    audioPrisma.member.findFirst.mockResolvedValue(null);
    storedFeedback(null);

    expect((await getAudio()).status).toBe(403);
  });

  it("answers not found for a Feedback that does not exist", async () => {
    audioPrisma.feedback.findUnique.mockResolvedValue(null);

    const response = await getAudio();

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: "Feedback not found.",
      code: "NOT_FOUND",
    });
  });

  it("answers not found for a Feedback with no joined file", async () => {
    storedFeedback(null);

    const response = await getAudio();

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: "Audio not found.",
      code: "NOT_FOUND",
    });
    expect(getStorageObjectDouble).not.toHaveBeenCalled();
  });

  it("answers not found when the storage object is missing", async () => {
    getStorageObjectDouble.mockResolvedValue(null);

    const response = await getAudio();

    expect(response.status).toBe(404);
  });
});
