import { ATTACHMENTS_PER_PARENT } from "@fasterfixes/core";

import type { AttachmentTray, AttachmentTrayInput } from "./contract.js";
import { formatExtensionBadge, formatFileSize } from "../attachment-format.js";
import { uploadHeldFiles } from "./held-uploads.js";
import { pickAttachments } from "./pick.js";
import { resizeImage } from "./resize.js";
import { TRAY_CSS } from "./tray-styles.js";

type Chip = {
  name: string;
  size: number;
  /** Set once the server answered with the stored Attachment. */
  id: string | null;
  /** The file held until Submit, shown as added. */
  held: { file: File; contentType: string } | null;
  /** An image above 4 MB being downscaled, before it uploads. */
  resizing: boolean;
  /** An object URL of the picked image, revoked when the chip goes. */
  previewUrl: string | null;
};

const styled = new WeakSet<ShadowRoot>();

function adoptStyles(container: ShadowRoot) {
  if (styled.has(container)) return;
  styled.add(container);
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(TRAY_CSS);
  container.adoptedStyleSheets = [...container.adoptedStyleSheets, sheet];
}

/**
 * The comment form's chips: each accepted file uploads as soon as it is
 * picked, an image above 4 MB once downscaled, unless `holds` keeps it for
 * Submit. One line under the chips gives
 * the last refusal and a muted one the last resize, both cleared at the next
 * add or remove.
 */
export function createAttachmentTray({
  document,
  container,
  labels,
  upload,
  createRemoveIcon,
  holds = () => false,
  onChange,
  presentation = "chips",
  addControl,
}: AttachmentTrayInput): AttachmentTray {
  adoptStyles(container);

  const element = document.createElement("div");
  element.className = "attachment-tray";
  const list = document.createElement("ul");
  list.className =
    presentation === "tiles" ? "attachment-tiles" : "attachment-chips";
  const addItem = document.createElement("li");
  if (addControl) addItem.append(addControl);
  const refusalLine = document.createElement("p");
  refusalLine.className = "attachment-refusal";
  refusalLine.setAttribute("aria-live", "polite");
  const resizedLine = document.createElement("p");
  resizedLine.className = "attachment-resized";
  resizedLine.setAttribute("aria-live", "polite");
  element.append(list, refusalLine, resizedLine);

  let chips: Chip[] = [];
  // The held chip being uploaded on Submit, shown as uploading.
  let sending: Chip | null = null;
  let isLocked = false;

  function drawList() {
    const items = chips.map(presentation === "tiles" ? renderTile : renderChip);
    if (addControl && chips.length < ATTACHMENTS_PER_PARENT) {
      items.push(addItem);
    }
    list.replaceChildren(...items);
  }

  function render() {
    drawList();
    onChange();
  }

  function describeSize(chip: Chip) {
    if (chip.resizing) return labels.attachmentResizing;
    return isSettled(chip)
      ? formatFileSize(chip.size)
      : labels.attachmentUploading;
  }

  // Uploaded, or held and not being sent: shown with its size.
  function isSettled(chip: Chip) {
    return chip.id !== null || (chip.held !== null && chip !== sending);
  }

  function renderRemove(chip: Chip) {
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "attachment-remove";
    remove.disabled = isLocked;
    remove.setAttribute("aria-label", labels.removeAttachment(chip.name));
    remove.append(createRemoveIcon());
    remove.addEventListener("click", () => {
      drop(chip);
      clearLines();
      render();
    });
    return remove;
  }

  // The panel's presentation: the picture or the extension and the name,
  // with "Uploading…" or "Resizing…" over the tile until the file is stored.
  function renderTile(chip: Chip) {
    const item = document.createElement("li");
    item.className = "attachment-tile";
    item.title = chip.name;
    if (chip.previewUrl) {
      item.append(renderThumb(chip));
    } else {
      const name = document.createElement("span");
      name.className = "attachment-name";
      name.textContent = chip.name;
      item.append(renderBadge(chip), name);
    }
    if (!isSettled(chip)) {
      const state = document.createElement("span");
      state.className = "attachment-tile-state";
      state.textContent = describeSize(chip);
      item.append(state);
    }
    item.append(renderRemove(chip));
    return item;
  }

  function renderChip(chip: Chip) {
    const item = document.createElement("li");
    item.className = "attachment-chip";
    item.append(renderThumb(chip));

    const name = document.createElement("span");
    name.className = "attachment-name";
    name.textContent = chip.name;
    name.title = chip.name;

    const size = document.createElement("span");
    size.className = "attachment-size";
    size.textContent = describeSize(chip);

    item.append(name, size, renderRemove(chip));
    return item;
  }

  function renderBadge(chip: Chip) {
    const badge = document.createElement("span");
    badge.className = "attachment-thumb attachment-ext";
    badge.textContent = formatExtensionBadge(chip.name);
    return badge;
  }

  function renderThumb(chip: Chip) {
    if (!chip.previewUrl) return renderBadge(chip);
    const image = document.createElement("img");
    image.className = "attachment-thumb";
    image.alt = "";
    image.src = chip.previewUrl;
    // A page whose policy refuses `blob:` images gets the extension instead.
    image.addEventListener("error", () => image.replaceWith(renderBadge(chip)));
    return image;
  }

  function clearLines() {
    refusalLine.textContent = "";
    resizedLine.textContent = "";
  }

  function drop(chip: Chip) {
    chips = chips.filter((other) => other !== chip);
    if (chip.previewUrl) URL.revokeObjectURL(chip.previewUrl);
  }

  async function resizeThenSend(chip: Chip, file: File) {
    const resized = await resizeImage(document, file);
    // Removed, or the form cleared, while it was resized.
    if (!chips.includes(chip)) return;
    if (!resized) {
      drop(chip);
      refusalLine.textContent = labels.attachmentResizeFailed(chip.name);
      render();
      return;
    }
    chip.resizing = false;
    chip.name = resized.name;
    chip.size = resized.size;
    resizedLine.textContent = labels.attachmentResized(
      resized.name,
      formatFileSize(file.size),
    );
    render();
    await place(chip, resized, resized.type);
  }

  async function place(chip: Chip, file: File, contentType: string) {
    if (!holds()) return send(chip, file, contentType);
    chip.held = { file, contentType };
    render();
  }

  async function send(chip: Chip, file: File, contentType: string) {
    try {
      const stored = await upload({ file, filename: chip.name, contentType });
      // Removed, or the form cleared, while it uploaded: the server reaps it.
      if (!chips.includes(chip)) return;
      chip.id = stored.id;
    } catch {
      if (!chips.includes(chip)) return;
      drop(chip);
      refusalLine.textContent = labels.attachmentFailed(chip.name);
    }
    render();
  }

  function uploadedIds() {
    return chips.flatMap((chip) => (chip.id ? [chip.id] : []));
  }

  // The "+" tile shows before any file is picked.
  drawList();

  return {
    element,
    add(files) {
      const { accepted, refusal } = pickAttachments(files, {
        taken: chips.length,
        labels,
      });
      clearLines();
      refusalLine.textContent = refusal ?? "";
      for (const { file, contentType, resize } of accepted) {
        const chip: Chip = {
          name: file.name,
          size: file.size,
          id: null,
          held: null,
          resizing: resize,
          previewUrl: contentType.startsWith("image/")
            ? URL.createObjectURL(file)
            : null,
        };
        chips.push(chip);
        void (resize
          ? resizeThenSend(chip, file)
          : place(chip, file, contentType));
      }
      render();
    },
    get count() {
      return chips.length;
    },
    async uploadHeld() {
      await uploadHeldFiles(chips, async (chip, held) => {
        sending = chip;
        clearLines();
        render();
        try {
          const stored = await upload({ ...held, filename: chip.name });
          return stored.id;
        } catch (error) {
          drop(chip);
          refusalLine.textContent = labels.attachmentFailed(chip.name);
          throw error;
        } finally {
          sending = null;
          render();
        }
      });
      // Read from the chips left: one removed meanwhile is not sent with it.
      return uploadedIds();
    },
    get busy() {
      return chips.some((chip) => chip.id === null && chip.held === null);
    },
    get ids() {
      return uploadedIds();
    },
    setLocked(locked) {
      isLocked = locked;
      addControl?.toggleAttribute("disabled", locked);
      for (const remove of list.querySelectorAll(".attachment-remove")) {
        remove.toggleAttribute("disabled", locked);
      }
    },
    clear() {
      for (const chip of chips) drop(chip);
      clearLines();
      render();
    },
  };
}
