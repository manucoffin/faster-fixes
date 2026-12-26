"use client";

import { useUploadFile } from "@better-upload/client";
import { Button } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";
import { Loader2, Upload } from "lucide-react";
import { useId, useRef } from "react";

type UploadButtonProps = {
  /** better-upload route name */
  route: string;
  /** File accept attribute */
  accept?: string;
  /** Button label (default: "Choose a file") */
  label?: string;
  /** Description shown below the button (e.g. file constraints) */
  description?: string;
  disabled?: boolean;
  /** Client metadata to send with the upload */
  metadata?: Record<string, string>;
  onUploadComplete?: (info: { key: string; raw: File }) => void;
  onError?: (error: { type: string; message: string }) => void;
  className?: string;
};

export function UploadButton({
  route: uploadRoute,
  accept,
  label = "Choose a file",
  description,
  disabled = false,
  metadata,
  onUploadComplete,
  onError,
  className,
}: UploadButtonProps) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  const { control } = useUploadFile({
    route: uploadRoute,
    onUploadComplete: ({ file }) => {
      onUploadComplete?.({
        key: file.objectInfo.key,
        raw: file.raw,
      });
    },
    onError: onError ? (error) => onError(error) : undefined,
  });

  const isDisabled = disabled || control.isPending;

  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept={accept}
        disabled={isDisabled}
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file && !control.isPending) {
            // upload() never rejects: failures are reported through onError
            void control.upload(file, { metadata });
          }
          e.target.value = "";
        }}
      />

      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={isDisabled}
        onClick={() => inputRef.current?.click()}
        className="self-start"
      >
        {control.isPending ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <Upload className="size-4" />
        )}
        {control.isPending ? "Uploading..." : label}
      </Button>

      {description && (
        <p className="text-xs text-muted-foreground">{description}</p>
      )}
    </div>
  );
}
