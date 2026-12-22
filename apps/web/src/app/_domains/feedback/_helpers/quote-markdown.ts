// Text written outside the Organization (by a Reviewer, or captured from
// their page) goes into the Markdown read by agents. Quoting it keeps it from
// passing as the document's own words: it can neither leave its quotation nor
// start a heading.

// Every line break a Markdown renderer or a model may read as one.
const LINE_BREAK = /\r\n|[\n\r\v\f\u0085\u2028\u2029]/;

/**
 * `text` as a block quote, line by line. A blank line stays inside the
 * quote, and a line that would open a heading in it is escaped.
 */
export function quoteMarkdownLines(text: string): string {
  return text
    .split(LINE_BREAK)
    .map((line) => {
      if (line.trim() === "") return ">";
      // A heading opens with up to three spaces then `#`.
      return `> ${line.replace(/^(\s{0,3})#/, "$1\\#")}`;
    })
    .join("\n");
}

/**
 * `text` on one line as a code span: its fence is longer than any run of
 * backticks inside, so the text cannot close it.
 */
export function quoteMarkdownInline(text: string): string {
  const oneLine = text.split(LINE_BREAK).join(" ").replace(/\s+/g, " ").trim();
  const longestRun = Math.max(
    0,
    ...(oneLine.match(/`+/g) ?? []).map((run) => run.length),
  );
  const fence = "`".repeat(longestRun + 1);
  // A span that starts or ends with a backtick needs a space against its fence.
  const padding = oneLine.startsWith("`") || oneLine.endsWith("`") ? " " : "";
  return `${fence}${padding}${oneLine}${padding}${fence}`;
}
