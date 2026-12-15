"use client";

import { ATTACHMENT_PICKER_ACCEPT } from "@/app/_domains/feedback/_helpers/attachment-pick";
import { Button } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";
import { Paperclip } from "lucide-react";
import * as React from "react";

type AttachFilesButtonProps = {
  onFiles: (files: File[]) => void;
  disabled?: boolean;
  className?: string;
};

// Opens the system picker, restricted to the closed list, several files at once.
export function AttachFilesButton({
  onFiles,
  disabled,
  className,
}: AttachFilesButtonProps) {
  const fileInput = React.useRef<HTMLInputElement>(null);

  return (
    <>
      <input
        ref={fileInput}
        type="file"
        multiple
        accept={ATTACHMENT_PICKER_ACCEPT}
        className="hidden"
        tabIndex={-1}
        onChange={(event) => {
          onFiles([...(event.target.files ?? [])]);
          event.target.value = "";
        }}
      />
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className={cn("text-muted-foreground", className)}
        disabled={disabled}
        onClick={() => fileInput.current?.click()}
      >
        <Paperclip className="size-3.5" />
        Attach files
      </Button>
    </>
  );
}
