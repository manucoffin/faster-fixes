import { describe, expect, it, vi } from "vitest";

import { listOrganizationFiles } from "./list-organization-files";

type FakeDb = NonNullable<Parameters<typeof listOrganizationFiles>[1]>;

type FeedbackAssets = {
  screenshotId: string | null;
  recordingId: string | null;
  audioSegments: Array<{ assetId: string }>;
  joinedAudioId: string | null;
};
type VideoAssets = { fileAssetId: string | null; posterAssetId: string | null };
type AttachmentFile = {
  id: string;
  organizationId: string;
  assetId: string | null;
};

function fakeDb({
  feedbacks = [] as FeedbackAssets[],
  videos = [] as VideoAssets[],
  attachments = [] as AttachmentFile[],
  organization = { logo: null } as { logo: string | null } | null,
} = {}) {
  return {
    feedback: { findMany: vi.fn().mockResolvedValue(feedbacks) },
    video: { findMany: vi.fn().mockResolvedValue(videos) },
    attachment: { findMany: vi.fn().mockResolvedValue(attachments) },
    organization: { findUnique: vi.fn().mockResolvedValue(organization) },
  } as unknown as FakeDb;
}

const input = { organizationId: "org_1" };

describe("listOrganizationFiles", () => {
  it("lists nothing for an Organization that stores no file", async () => {
    await expect(listOrganizationFiles(input, fakeDb())).resolves.toEqual({
      assetIds: [],
      attachmentFiles: [],
      logoKey: null,
    });
  });

  it("lists the Screenshots, Recordings and audio of the Feedback of every Project", async () => {
    const db = fakeDb({
      feedbacks: [
        {
          screenshotId: "shot_1",
          recordingId: "events_1",
          audioSegments: [],
          joinedAudioId: "joined_1",
        },
        {
          screenshotId: null,
          recordingId: "events_2",
          audioSegments: [{ assetId: "audio_1" }, { assetId: "audio_2" }],
          joinedAudioId: null,
        },
      ],
    });

    const { assetIds } = await listOrganizationFiles(input, db);

    expect(db.feedback.findMany).toHaveBeenCalledWith({
      where: {
        project: { organizationId: "org_1" },
        OR: [
          { screenshotId: { not: null } },
          { recordingId: { not: null } },
          { audioSegments: { some: {} } },
          { joinedAudioId: { not: null } },
        ],
      },
      select: {
        screenshotId: true,
        recordingId: true,
        audioSegments: { select: { assetId: true } },
        joinedAudioId: true,
      },
    });
    expect(assetIds).toEqual([
      "shot_1",
      "events_1",
      "joined_1",
      "events_2",
      "audio_1",
      "audio_2",
    ]);
  });

  it("lists the file and Poster of the Videos of every Project", async () => {
    const db = fakeDb({
      videos: [
        { fileAssetId: "file_1", posterAssetId: "poster_1" },
        { fileAssetId: "file_2", posterAssetId: null },
        { fileAssetId: null, posterAssetId: null },
      ],
    });

    const { assetIds } = await listOrganizationFiles(input, db);

    expect(db.video.findMany).toHaveBeenCalledWith({
      where: { project: { organizationId: "org_1" } },
      select: { fileAssetId: true, posterAssetId: true },
    });
    expect(assetIds).toEqual(["file_1", "poster_1", "file_2"]);
  });

  it("lists every Attachment of the Organization, the ones not attached yet included", async () => {
    const attachments = [
      { id: "attachment_1", organizationId: "org_1", assetId: "asset_1" },
      { id: "attachment_2", organizationId: "org_1", assetId: null },
    ];
    const db = fakeDb({ attachments });

    const { attachmentFiles } = await listOrganizationFiles(input, db);

    expect(db.attachment.findMany).toHaveBeenCalledWith({
      where: { organizationId: "org_1" },
      select: { id: true, organizationId: true, assetId: true },
    });
    expect(attachmentFiles).toEqual(attachments);
  });

  it("lists the logo stored in the Organization's own folder", async () => {
    const db = fakeDb({
      organization: { logo: "organization-logos/org_1/1700000000000.png" },
    });

    const { logoKey } = await listOrganizationFiles(input, db);

    expect(logoKey).toBe("organization-logos/org_1/1700000000000.png");
  });

  it.each([
    ["another Organization's logo", "organization-logos/org_2/1.png"],
    ["a key climbing out of the folder", "organization-logos/org_1/../x.png"],
    ["an external URL", "https://example.com/logo.png"],
  ])("leaves %s where it is", async (_case, logo) => {
    const db = fakeDb({ organization: { logo } });

    const { logoKey } = await listOrganizationFiles(input, db);

    expect(logoKey).toBeNull();
  });
});
