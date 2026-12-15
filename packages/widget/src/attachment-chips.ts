import type { FeedbackAttachment, Labels } from "@fasterfixes/core";

import { formatExtensionBadge, formatFileSize } from "./attachment-format.js";
import { createIcon } from "./icons.js";

type ChipsInput = {
  labels: Labels;
  /** Given, each chip has a remove control in place of its download. */
  onRemove?: (attachment: FeedbackAttachment) => void;
};

/**
 * The Attachments of a Feedback in the Pin popover. Read-only, a chip is a
 * link that downloads the file in a new tab; with `onRemove`, a chip carries
 * its remove control instead. No thumbnail: an image would load the whole
 * file, up to 4 MB, each time the popover opens.
 */
export function renderAttachmentChips(
  document: Document,
  list: HTMLElement,
  attachments: readonly FeedbackAttachment[],
  { labels, onRemove }: ChipsInput,
) {
  list.replaceChildren(
    ...attachments.map((attachment) => {
      const item = document.createElement("li");
      const link = onRemove ? null : document.createElement("a");
      const chip = link ?? item;
      chip.className = "attachment-chip";

      const badge = document.createElement("span");
      badge.className = "attachment-thumb attachment-ext";
      badge.textContent = formatExtensionBadge(attachment.filename);
      const name = document.createElement("span");
      name.className = "attachment-name";
      name.textContent = attachment.filename;
      name.title = attachment.filename;
      const size = document.createElement("span");
      size.className = "attachment-size";
      size.textContent = formatFileSize(attachment.size);
      chip.append(badge, name, size);

      if (link) {
        link.href = attachment.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        item.append(link);
      } else if (onRemove) {
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "attachment-remove";
        remove.setAttribute(
          "aria-label",
          labels.removeAttachment(attachment.filename),
        );
        remove.append(createIcon(document, "close", 12));
        remove.addEventListener("click", () => onRemove(attachment));
        chip.append(remove);
      }
      return item;
    }),
  );
}
