import { pickAttachments } from "@/app/_domains/feedback/_helpers/attachment-pick";
import type { AttachmentContentType } from "@/app/_domains/feedback/_helpers/attachment-types";
import type { ComposerAttachment } from "@/app/_domains/feedback/_helpers/comment-composer-state";
import * as React from "react";

export type AttachmentChip = ComposerAttachment & {
  key: string;
  filename: string;
  contentType: AttachmentContentType;
  size: number;
  /** 0 to 1 while the file uploads. */
  progress: number;
  /** A local preview of an image, revoked with the chip. */
  previewUrl: string | null;
};

/**
 * How a surface reaches the two upload steps it owns. The bytes themselves
 * always go from the browser to the upload URL.
 */
export type AttachmentUploadTransport = {
  reserve: (file: {
    filename: string;
    contentType: AttachmentContentType;
    size: number;
  }) => Promise<{ attachmentId: string; uploadUrl: string }>;
  complete: (attachmentId: string) => Promise<unknown>;
  /** The sentence a surface shows for a refusal, `null` for the neutral one. */
  toRefusal: (error: unknown) => string | null;
};

// Sends the bytes straight to the storage, reporting progress as it goes.
function putFile(
  url: string,
  file: File,
  contentType: string,
  onProgress: (progress: number) => void,
  signal: AbortSignal,
) {
  return new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("PUT", url);
    request.setRequestHeader("Content-Type", contentType);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    request.onload = () =>
      request.status >= 200 && request.status < 300
        ? resolve()
        : reject(new Error(`Upload failed with ${request.status}.`));
    request.onerror = () => reject(new Error("Upload failed."));
    request.onabort = () => reject(new DOMException("Aborted", "AbortError"));
    signal.addEventListener("abort", () => request.abort());
    request.send(file);
  });
}

/**
 * The files a person adds to a Comment before posting it: each is uploaded
 * in the three steps as soon as it is added, and shown as a chip until the
 * Comment leaves. The last refusal is kept, cleared at the next add or remove.
 */
export function useAttachmentUploads(transport: AttachmentUploadTransport) {
  const [chips, setChips] = React.useState<AttachmentChip[]>([]);
  const [refusal, setRefusal] = React.useState<string | null>(null);
  const uploads = React.useRef(new Map<string, AbortController>());
  // The count a pick is checked against, current even within one render.
  const chipCount = React.useRef(0);
  // The latest transport, so a surface need not memoise the one it passes.
  const transportRef = React.useRef(transport);
  React.useEffect(() => {
    transportRef.current = transport;
  });

  const update = React.useCallback(
    (key: string, change: Partial<AttachmentChip>) =>
      setChips((current) =>
        current.map((chip) =>
          chip.key === key ? { ...chip, ...change } : chip,
        ),
      ),
    [],
  );

  const drop = React.useCallback((key: string) => {
    uploads.current.get(key)?.abort();
    uploads.current.delete(key);
    setChips((current) => {
      const chip = current.find((candidate) => candidate.key === key);
      if (chip?.previewUrl) URL.revokeObjectURL(chip.previewUrl);
      const rest = current.filter((candidate) => candidate.key !== key);
      chipCount.current = rest.length;
      return rest;
    });
  }, []);

  const upload = React.useCallback(
    async (chip: AttachmentChip, file: File) => {
      const controller = new AbortController();
      uploads.current.set(chip.key, controller);
      // A chip removed mid-upload is forgotten: its file is reaped unattached.
      const isRemoved = () => controller.signal.aborted;
      const { reserve, complete, toRefusal } = transportRef.current;
      try {
        const { attachmentId, uploadUrl } = await reserve({
          filename: chip.filename,
          contentType: chip.contentType,
          size: chip.size,
        });
        await putFile(
          uploadUrl,
          file,
          chip.contentType,
          (progress) => update(chip.key, { progress }),
          controller.signal,
        );
        if (isRemoved()) return;
        await complete(attachmentId);
        if (isRemoved()) return;
        uploads.current.delete(chip.key);
        update(chip.key, { state: "ready", attachmentId, progress: 1 });
      } catch (error) {
        if (isRemoved()) return;
        drop(chip.key);
        setRefusal(toRefusal(error) ?? `${chip.filename} could not be added.`);
      }
    },
    [drop, update],
  );

  const add = React.useCallback(
    (files: File[]) => {
      if (files.length === 0) return;
      const { accepted, refusal: pickRefusal } = pickAttachments(files, {
        taken: chipCount.current,
      });
      setRefusal(pickRefusal);
      const added = accepted.map(({ file, contentType }) => ({
        file,
        chip: {
          key: crypto.randomUUID(),
          filename: file.name,
          contentType,
          size: file.size,
          state: "uploading" as const,
          attachmentId: null,
          progress: 0,
          previewUrl: contentType.startsWith("image/")
            ? URL.createObjectURL(file)
            : null,
        },
      }));
      chipCount.current += added.length;
      setChips((current) => [...current, ...added.map(({ chip }) => chip)]);
      for (const { chip, file } of added) void upload(chip, file);
    },
    [upload],
  );

  const remove = React.useCallback(
    (key: string) => {
      setRefusal(null);
      drop(key);
    },
    [drop],
  );

  /** Forgets every chip once the Comment carrying them was posted. */
  const clear = React.useCallback(() => {
    setChips((current) => {
      for (const chip of current) {
        if (chip.previewUrl) URL.revokeObjectURL(chip.previewUrl);
      }
      return [];
    });
    chipCount.current = 0;
    setRefusal(null);
  }, []);

  React.useEffect(() => {
    const pending = uploads.current;
    return () => {
      for (const controller of pending.values()) controller.abort();
    };
  }, []);

  return { chips, refusal, add, remove, clear };
}
