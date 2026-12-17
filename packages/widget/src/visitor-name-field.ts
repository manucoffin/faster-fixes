import type { Labels } from "@fasterfixes/core";

/**
 * The required "Your name" input of a visitor's first Feedback, with the line
 * on who reads it as its description. `id` names that line, unique in the
 * Widget's shadow root.
 */
export function createVisitorNameField(
  document: Document,
  labels: Labels,
  { sharedReview, id }: { sharedReview: boolean; id: string },
) {
  const element = document.createElement("div");
  element.className = "visitor-name";
  const input = document.createElement("input");
  input.type = "text";
  input.className = "textarea visitor-name-input";
  input.setAttribute("part", "name-input");
  input.required = true;
  input.maxLength = 50;
  input.autocomplete = "name";
  input.placeholder = labels.visitorName;
  input.setAttribute("aria-label", labels.visitorName);
  const readers = document.createElement("p");
  readers.className = "visitor-readers";
  readers.id = id;
  readers.textContent = sharedReview
    ? labels.visibleToEveryone
    : labels.visibleToTeam;
  input.setAttribute("aria-describedby", id);
  element.append(input, readers);
  return { element, input };
}
