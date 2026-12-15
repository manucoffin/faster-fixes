import { pickAttachments } from "@/app/_domains/feedback/_helpers/attachment-pick";
import type { AttachmentContentType } from "@/app/_domains/feedback/_helpers/attachment-types";
import { useTRPCClient } from "@/lib/trpc/trpc-client";
import type { AppRouter } from "@/server/trpc/routers/_app";
import { TRPCClientError } from "@trpc/client";
import * as React from "react";

import type { ComposerAttachment } from "../../_helpers/comment-composer-state";

export type ComposerChip = ComposerAttachment & {
  key: string;
  filename: string;
  contentType: AttachmentContentType;
  size: number;
  /** 0 to 1 while the file uploads. */
  progress: number;
  /** A local preview of an image, revoked with the chip. */
  previewUrl: string | null;
};

// Sends the bytes straight to the storage, the one step tRPC cannot carry,
// reporting progress as it goes.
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
 * The files a Member adds to a Comment before posting it: each is uploaded
 * in the three steps as soon as it is added, and shown as a chip until the
 * Comment leaves. The last refusal is kept, cleared at the next add or remove.
 */
export function useComposerAttachments(feedbackId: string) {
  const client = useTRPCClient();
  const [chips, setChips] = React.useState<ComposerChip[]>([]);
  const [refusal, setRefusal] = React.useState<string | null>(null);
  const uploads = React.useRef(new Map<string, AbortController>());
  // The count a pick is checked against, current even within one render.
  const chipCount = React.useRef(0);

  const update = React.useCallback(
    (key: string, change: Partial<ComposerChip>) =>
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
    async (chip: ComposerChip, file: File) => {
      const controller = new AbortController();
      uploads.current.set(chip.key, controller);
      // A chip removed mid-upload is forgotten: its file is reaped unattached.
      const isRemoved = () => controller.signal.aborted;
      try {
        const { attachmentId, uploadUrl } =
          await client.authenticated.projects.feedback.createAttachment.mutate({
            feedbackId,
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
        await client.authenticated.projects.feedback.completeAttachment.mutate({
          attachmentId,
        });
        if (isRemoved()) return;
        uploads.current.delete(chip.key);
        update(chip.key, { state: "ready", attachmentId, progress: 1 });
      } catch (error) {
        if (isRemoved()) return;
        drop(chip.key);
        // The procedures word their refusals for a Member; anything else,
        // a network failure included, gets the neutral sentence.
        setRefusal(
          error instanceof TRPCClientError &&
            (error as TRPCClientError<AppRouter>).data?.code !==
              "INTERNAL_SERVER_ERROR"
            ? error.message
            : `${chip.filename} could not be added.`,
        );
      }
    },
    [client, drop, feedbackId, update],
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
