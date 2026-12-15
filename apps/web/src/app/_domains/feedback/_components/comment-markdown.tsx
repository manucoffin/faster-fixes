import Markdown from "react-markdown";

import { commentMarkdownOptions } from "../_helpers/comment-markdown-options";

type CommentMarkdownProps = {
  body: string;
};

/** A Comment body through the safe Markdown renderer. `@name` stays text. */
export function CommentMarkdown({ body }: CommentMarkdownProps) {
  return (
    <div className="wysiwyg wysiwyg-sm max-w-none break-words dark:wysiwyg-invert">
      <Markdown {...commentMarkdownOptions}>{body}</Markdown>
    </div>
  );
}
