/** The part of a transcript sentence this rule reads. */
type TranscriptSentenceText = { text: string };

// A full stop, a question mark, an exclamation mark or an ellipsis, followed by
// a space or the end: "3.5 s" and "Really?!" do not end on their first mark.
const FIRST_SENTENCE = /^([\s\S]*?(?:\.\.\.|…|[.?!]))(?=\s|$)/;

/**
 * The first sentence said: the first provider segment up to its first sentence
 * end, or that whole segment when it has none. Abbreviations are not handled,
 * so "e.g. the button" gives "e.g.", accepted for a first version.
 */
export function getFirstSentence(
  sentences: readonly TranscriptSentenceText[],
): string {
  const first = sentences.find((sentence) => sentence.text.trim() !== "");
  if (!first) return "";
  const text = first.text.trim();
  return FIRST_SENTENCE.exec(text)?.[1]?.trim() ?? text;
}
