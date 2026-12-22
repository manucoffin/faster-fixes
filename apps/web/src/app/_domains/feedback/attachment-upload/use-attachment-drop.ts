import * as React from "react";

function hasFiles(event: React.DragEvent) {
  return event.dataTransfer.types.includes("Files");
}

/**
 * Lets files be dropped on a composer and images pasted in its text field:
 * the drop target's handlers, the paste handler, and whether files hover it.
 */
export function useAttachmentDrop(add: (files: File[]) => void) {
  const [isDragging, setIsDragging] = React.useState(false);

  const dropTarget = {
    onDragOver: (event: React.DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      setIsDragging(true);
    },
    onDragLeave: (event: React.DragEvent) => {
      if (event.currentTarget.contains(event.relatedTarget as Node | null)) {
        return;
      }
      setIsDragging(false);
    },
    onDrop: (event: React.DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      setIsDragging(false);
      add([...event.dataTransfer.files]);
    },
  };

  const onPaste = (event: React.ClipboardEvent) => {
    const files = [...event.clipboardData.files];
    if (files.length === 0) return;
    event.preventDefault();
    add(files);
  };

  return { isDragging, dropTarget, onPaste };
}
