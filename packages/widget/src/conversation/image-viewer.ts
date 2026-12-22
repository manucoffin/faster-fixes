import type { FeedbackAttachment, Labels } from "@fasterfixes/core";

type ViewerInput = {
  labels: Pick<Labels, "closeButton" | "downloadAttachment">;
  createCloseIcon: () => SVGSVGElement;
};

/**
 * An image Attachment full size over the page, with its name, a download
 * link and a close control. It closes by that control, Escape or a click
 * outside the image, before the panel does, and gives the focus back to the
 * tile it came from. It lives inside the panel, so the panel keeps the focus
 * and the Widget's own Escape leaves it alone.
 */
export function createImageViewer(
  document: Document,
  { labels, createCloseIcon }: ViewerInput,
) {
  const viewer = document.createElement("div");
  viewer.className = "image-viewer";
  viewer.setAttribute("role", "dialog");
  viewer.tabIndex = -1;
  const bar = document.createElement("div");
  bar.className = "image-viewer-bar";
  const name = document.createElement("span");
  name.className = "image-viewer-name";
  const download = document.createElement("a");
  download.className = "action action-secondary";
  download.target = "_blank";
  download.rel = "noopener noreferrer";
  download.textContent = labels.downloadAttachment;
  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.className = "icon-action";
  closeButton.setAttribute("aria-label", labels.closeButton);
  closeButton.append(createCloseIcon());
  bar.append(name, download, closeButton);
  const picture = document.createElement("img");
  picture.className = "image-viewer-picture";
  picture.alt = "";
  viewer.append(bar, picture);

  let returnTo: HTMLElement | null = null;
  let fallback: HTMLElement | null = null;

  function close(restoreFocus: boolean) {
    if (!viewer.isConnected) return;
    viewer.remove();
    picture.removeAttribute("src");
    const target = returnTo;
    returnTo = null;
    if (!restoreFocus || !target) return;
    // The tile is gone when the Replies were drawn again meanwhile.
    if (target.isConnected) target.focus();
    else fallback?.focus();
  }

  closeButton.addEventListener("click", () => close(true));
  viewer.addEventListener("click", (event) => {
    if (event.target === viewer) close(true);
  });
  viewer.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    close(true);
  });

  return {
    /** Opens over the page inside `host`; the focus returns to `tile`, else to `host`. */
    open(host: HTMLElement, attachment: FeedbackAttachment, tile: HTMLElement) {
      returnTo = tile;
      fallback = host;
      name.textContent = attachment.filename;
      name.title = attachment.filename;
      viewer.setAttribute("aria-label", attachment.filename);
      download.href = attachment.url;
      picture.src = attachment.url;
      host.append(viewer);
      viewer.focus();
    },
    /** Closes at once, without moving the focus, as the panel closes. */
    close: () => close(false),
  };
}
