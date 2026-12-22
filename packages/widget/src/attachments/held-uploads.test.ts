import { describe, expect, it } from "vitest";

import { uploadHeldFiles } from "./held-uploads.js";

type Item = { id: string | null; held: { name: string } | null };

function held(name: string): Item {
  return { id: null, held: { name } };
}

// Stores each file under `stored_<name>`, refusing the names in `refused`.
function fakeUpload(refused: Set<string> = new Set()) {
  const sent: string[] = [];
  return {
    sent,
    upload: async (_item: Item, file: { name: string }) => {
      sent.push(file.name);
      if (refused.has(file.name)) throw new Error("Upload failed");
      return `stored_${file.name}`;
    },
  };
}

describe("uploadHeldFiles", () => {
  it("uploads the held files one at a time, in the order they were added", async () => {
    const items = [held("a.png"), held("b.pdf"), held("c.txt")];
    const { sent, upload } = fakeUpload();

    await expect(uploadHeldFiles(items, upload)).resolves.toEqual([
      "stored_a.png",
      "stored_b.pdf",
      "stored_c.txt",
    ]);
    expect(sent).toEqual(["a.png", "b.pdf", "c.txt"]);
    expect(items.every((item) => item.held === null)).toBe(true);
  });

  it("keeps the ids of files uploaded before the pick was held", async () => {
    const items: Item[] = [{ id: "stored_early", held: null }, held("b.pdf")];
    const { sent, upload } = fakeUpload();

    await expect(uploadHeldFiles(items, upload)).resolves.toEqual([
      "stored_early",
      "stored_b.pdf",
    ]);
    expect(sent).toEqual(["b.pdf"]);
  });

  it("stops at a failed file, then a retry sends only what is still held", async () => {
    const items = [held("a.png"), held("b.pdf"), held("c.txt")];
    const refused = new Set(["b.pdf"]);
    const { sent, upload } = fakeUpload(refused);

    await expect(uploadHeldFiles(items, upload)).rejects.toThrow();
    expect(sent).toEqual(["a.png", "b.pdf"]);
    expect(items.map((item) => item.id)).toEqual(["stored_a.png", null, null]);

    // The form drops the failed file; the retry resumes after the first.
    refused.clear();
    const kept = [items[0], items[2]].filter((item) => item !== undefined);
    await expect(uploadHeldFiles(kept, upload)).resolves.toEqual([
      "stored_a.png",
      "stored_c.txt",
    ]);
    expect(sent).toEqual(["a.png", "b.pdf", "c.txt"]);
  });

  it("resolves with no id when nothing was added", async () => {
    await expect(uploadHeldFiles([], fakeUpload().upload)).resolves.toEqual([]);
  });
});
