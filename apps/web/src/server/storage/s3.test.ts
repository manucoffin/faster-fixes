import { afterAll, describe, expect, it, vi } from "vitest";
import { S3Storage } from "./s3";

// Signing is local to the client: fake credentials sign a real URL and no
// request ever reaches a bucket.
vi.stubEnv("AWS_ACCESS_KEY_ID", "AKIAFAKEFAKEFAKE");
vi.stubEnv("AWS_SECRET_ACCESS_KEY", "fake-secret");
vi.stubEnv("AWS_REGION", "eu-west-3");
vi.stubEnv("R2_ACCOUNT_ID", "fake-account");
vi.stubEnv("R2_ACCESS_KEY_ID", "fake-r2-key");
vi.stubEnv("R2_SECRET_ACCESS_KEY", "fake-r2-secret");
vi.stubEnv("STORAGE_ENDPOINT", "");

afterAll(() => {
  vi.unstubAllEnvs();
});

const OBJECT = { bucket: "uploads", key: "attachments/org_1/attachment_1" };

describe.each(["s3", "r2"] as const)(
  "S3Storage.getSignedUrl on %s",
  (provider) => {
    it("signs both response overrides for a forced download", async () => {
      const signedUrl = new URL(
        await new S3Storage(provider).getSignedUrl(OBJECT, 300, {
          download: {
            filename: "Brief final.pdf",
            contentType: "application/pdf",
          },
        }),
      );

      expect(signedUrl.searchParams.get("response-content-disposition")).toBe(
        `attachment; filename="Brief final.pdf"; filename*=UTF-8''Brief%20final.pdf`,
      );
      expect(signedUrl.searchParams.get("response-content-type")).toBe(
        "application/pdf",
      );
      expect(signedUrl.searchParams.get("X-Amz-Expires")).toBe("300");
      expect(signedUrl.searchParams.get("X-Amz-Signature")).toMatch(
        /^[0-9a-f]{64}$/,
      );
    });

    it("signs a read without a download with no override", async () => {
      const signedUrl = new URL(
        await new S3Storage(provider).getSignedUrl(OBJECT, 3600),
      );

      expect(signedUrl.searchParams.has("response-content-disposition")).toBe(
        false,
      );
      expect(signedUrl.searchParams.has("response-content-type")).toBe(false);
      expect(signedUrl.searchParams.get("X-Amz-Expires")).toBe("3600");
      expect(signedUrl.pathname).toMatch(/attachments\/org_1\/attachment_1$/);
    });

    it("refuses a content type that is not a plain media type", async () => {
      await expect(
        new S3Storage(provider).getSignedUrl(OBJECT, 300, {
          download: {
            filename: "a.txt",
            contentType: "text/html\r\nX-Injected: 1",
          },
        }),
      ).rejects.toThrow("Invalid download content type");
    });
  },
);

describe.each(["s3", "r2"] as const)(
  "S3Storage.getSignedUploadUrl on %s",
  (provider) => {
    it("signs one PUT with its content type and length among the signed headers", async () => {
      const signedUrl = new URL(
        await new S3Storage(provider).getSignedUploadUrl(
          OBJECT,
          { contentType: "application/pdf", size: 1234 },
          900,
        ),
      );

      expect(signedUrl.searchParams.get("X-Amz-Expires")).toBe("900");
      expect(
        signedUrl.searchParams.get("X-Amz-SignedHeaders")?.split(";"),
      ).toEqual(expect.arrayContaining(["content-length", "content-type"]));
      expect(signedUrl.searchParams.get("X-Amz-Signature")).toMatch(
        /^[0-9a-f]{64}$/,
      );
    });

    it("signs a different URL for another size", async () => {
      const storage = new S3Storage(provider);
      const upload = { contentType: "application/pdf", size: 1234 };
      const [first, second] = await Promise.all([
        storage.getSignedUploadUrl(OBJECT, upload, 900),
        storage.getSignedUploadUrl(OBJECT, { ...upload, size: 1235 }, 900),
      ]);

      expect(new URL(first).searchParams.get("X-Amz-Signature")).not.toBe(
        new URL(second).searchParams.get("X-Amz-Signature"),
      );
    });
  },
);
