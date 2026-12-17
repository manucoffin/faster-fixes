import type { FeedbackAttachment, Labels } from "@fasterfixes/core";

import { describeAttachmentTile } from "./attachment-tile.js";

export type TilesInput = {
  labels: Pick<Labels, "openAttachmentImage">;
  /** A click on an image's tile; the tile takes the focus back on close. */
  openImage: (attachment: FeedbackAttachment, tile: HTMLElement) => void;
};

function fileFace(document: Document, extension: string, name: string) {
  const badge = document.createElement("b");
  badge.className = "tile-ext";
  badge.textContent = extension;
  const label = document.createElement("span");
  label.className = "tile-name";
  label.textContent = name;
  return [badge, label];
}

function drawTile(
  document: Document,
  attachment: FeedbackAttachment,
  { labels, openImage }: TilesInput,
  asFile = false,
): HTMLElement {
  const tile = describeAttachmentTile(attachment, asFile);
  if (tile.kind === "file") {
    const link = document.createElement("a");
    link.className = "tile";
    link.href = tile.href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.title = tile.title;
    link.append(...fileFace(document, tile.extension, tile.name));
    return link;
  }
  const button = document.createElement("button");
  button.type = "button";
  button.className = "tile";
  button.title = tile.title;
  button.setAttribute("aria-label", labels.openAttachmentImage(tile.name));
  const picture = document.createElement("img");
  picture.alt = "";
  picture.loading = "lazy";
  picture.decoding = "async";
  // A picture the site's policy refuses fails like a broken one: the tile becomes the file's.
  picture.addEventListener("error", () => {
    button.replaceWith(
      drawTile(document, attachment, { labels, openImage }, true),
    );
  });
  picture.src = tile.src;
  button.append(picture);
  button.addEventListener("click", () => openImage(attachment, button));
  return button;
}

/**
 * The read-only Attachments of the Feedback or of a Reply as tiles of 96 by
 * 72 px: an image as its picture, loaded lazily, any other file as its
 * extension and name. `null` when there is none.
 */
export function drawAttachmentTiles(
  document: Document,
  attachments: readonly FeedbackAttachment[] | undefined,
  input: TilesInput,
) {
  if (!attachments?.length) return null;
  const list = document.createElement("ul");
  list.className = "tiles";
  list.append(
    ...attachments.map((attachment) => {
      const item = document.createElement("li");
      item.append(drawTile(document, attachment, input));
      return item;
    }),
  );
  return list;
}
