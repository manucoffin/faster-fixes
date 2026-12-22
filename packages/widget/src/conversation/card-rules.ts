/** What the card of the Feedback shows: its reading form, its edit, or the confirmation of a deletion. */
export type CardView = "view" | "edit" | "confirm-delete";

/**
 * Save is enabled when no request is under way and the text is not blank,
 * unless the Feedback is a narrated Recording, whose note is optional.
 */
export function canSaveDescription(
  text: string,
  narrated: boolean,
  busy: boolean,
) {
  return !busy && (narrated || text.trim() !== "");
}

/**
 * What Escape does from inside the panel: it first leaves the edit or the
 * confirmation, then closes the panel. Nothing while a request is under way,
 * so a refusal still has a card to show in.
 */
export function escapeFromCard(
  view: CardView,
  busy: boolean,
): "nothing" | "leave" | "close" {
  if (view === "view") return "close";
  return busy ? "nothing" : "leave";
}
