import { createIcon } from "../icons.js";
import type { AttachmentTray, AttachmentTrayInput } from "./contract.js";
import {
  formatExtensionBadge,
  formatFileSize,
  pickAttachments,
} from "./pick.js";
import { TRAY_CSS } from "./tray-styles.js";

type Chip = {
  name: string;
  size: number;
  /** Set once the server answered with the stored Attachment. */
  id: string | null;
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
 * picked, and one line under the chips gives the last refusal, cleared at the
 * next add or remove.
 */
export function createAttachmentTray({
  document,
  container,
  labels,
  upload,
  onChange,
}: AttachmentTrayInput): AttachmentTray {
  adoptStyles(container);

  const element = document.createElement("div");
  element.className = "attachment-tray";
  const list = document.createElement("ul");
  list.className = "attachment-chips";
  const refusalLine = document.createElement("p");
  refusalLine.className = "attachment-refusal";
  refusalLine.setAttribute("aria-live", "polite");
  element.append(list, refusalLine);

  let chips: Chip[] = [];

  function render() {
    list.replaceChildren(...chips.map(renderChip));
    onChange();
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
    size.textContent = chip.id
      ? formatFileSize(chip.size)
      : labels.attachmentUploading;

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "attachment-remove";
    remove.setAttribute("aria-label", labels.removeAttachment(chip.name));
    remove.append(createIcon(document, "close", 12));
    remove.addEventListener("click", () => {
      drop(chip);
      refusalLine.textContent = "";
      render();
    });

    item.append(name, size, remove);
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

  function drop(chip: Chip) {
    chips = chips.filter((other) => other !== chip);
    if (chip.previewUrl) URL.revokeObjectURL(chip.previewUrl);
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

  return {
    element,
    add(files) {
      const { accepted, refusal } = pickAttachments(files, {
        taken: chips.length,
        labels,
      });
      refusalLine.textContent = refusal ?? "";
      for (const { file, contentType } of accepted) {
        const chip: Chip = {
          name: file.name,
          size: file.size,
          id: null,
          previewUrl: contentType.startsWith("image/")
            ? URL.createObjectURL(file)
            : null,
        };
        chips.push(chip);
        void send(chip, file, contentType);
      }
      render();
    },
    get count() {
      return chips.length;
    },
    get busy() {
      return chips.some((chip) => chip.id === null);
    },
    get ids() {
      return chips.flatMap((chip) => (chip.id ? [chip.id] : []));
    },
    clear() {
      for (const chip of chips) drop(chip);
      refusalLine.textContent = "";
      render();
    },
  };
}
