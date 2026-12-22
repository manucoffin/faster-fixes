// The panel's own lines, adopted by the Widget's shadow root when the panel
// is first created. The status dot, the close control and the Description
// reuse the script's stylesheet.
//
// With little room, above an on-screen keyboard, the conversation gives up all
// its height first: a basis of 0, and its vertical space in pseudo-elements,
// since a padding would not shrink. Then the composer's files scroll, the
// tiles before the lines under them. The 4px paddings and negative margins of
// the two scrollers keep the "+" tile's focus outline from being clipped.
export const CONVERSATION_CSS = `
  .conversation {
    position: fixed;
    z-index: var(--ff-z-index);
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    max-width: calc(100vw - 40px);
    border-radius: 12px;
    background-color: var(--ff-background);
    color: var(--ff-foreground);
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.45);
    font: 14px/1.4 var(--ff-font-family);
    pointer-events: auto;
    outline: none;
    animation: ff-conversation-in 160ms ease-out;
  }

  .conversation[data-side="left"] {
    animation-name: ff-conversation-in-left;
  }

  .conversation:focus-visible {
    outline: 2px solid var(--ff-accent);
    outline-offset: 2px;
  }

  .conversation-header {
    display: flex;
    flex: none;
    align-items: center;
    gap: 8px;
    padding: 12px 14px;
    border-bottom: 1px solid #3f3f46;
  }

  .conversation-status {
    color: #a1a1aa;
    font-size: 12px;
    white-space: nowrap;
  }

  .conversation-path {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    color: #71717a;
    font-size: 12px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .conversation-scroll {
    flex: 1 1 0;
    padding: 0 14px;
    overflow-y: auto;
    overscroll-behavior: contain;
  }

  .conversation-scroll::before,
  .conversation-scroll::after {
    display: block;
    height: 14px;
    content: "";
  }

  .conversation-card {
    padding: 12px;
    border: 1px solid #3f3f46;
    border-radius: 10px;
  }

  .conversation-card-title {
    margin: 0;
    color: #71717a;
    font-size: 12px;
    font-weight: 400;
  }

  .conversation-card .comment {
    margin: 4px 0 0;
  }

  .conversation-card .error-message {
    margin: 4px 0 0;
  }

  .replies-line {
    margin: 14px 0 10px;
    color: #71717a;
    font-size: 11px;
    text-align: center;
  }

  .replies > .action {
    display: block;
    margin: 0 auto;
  }

  .replies-list {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .reply {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    max-width: 82%;
    margin-bottom: 10px;
  }

  .reply[data-author="reviewer"] {
    align-items: flex-end;
    margin-left: auto;
  }

  .reply-meta {
    margin: 0 4px 3px;
    color: #71717a;
    font-size: 11px;
  }

  .reply-body {
    margin: 0;
    padding: 8px 11px;
    border-radius: 14px;
    background-color: #27272a;
    font-size: 13px;
    overflow-wrap: anywhere;
  }

  .reply[data-author="reviewer"] .reply-body {
    background-color: var(--ff-accent);
    color: #fff;
  }

  .reply-body > :first-child {
    margin-top: 0;
  }

  .reply-body > :last-child {
    margin-bottom: 0;
  }

  .reply-body :is(p, ul, ol, pre, blockquote, h1, h2, h3, h4, h5, h6) {
    margin: 6px 0;
  }

  .reply-body :is(h1, h2, h3, h4, h5, h6) {
    font-size: 13px;
    font-weight: 600;
  }

  .reply-body :is(ul, ol) {
    padding-left: 18px;
  }

  .reply-body ul {
    list-style: disc;
  }

  .reply-body ol {
    list-style: decimal;
  }

  .reply-body a {
    color: inherit;
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  .reply-body code {
    padding: 1px 4px;
    border-radius: 4px;
    background-color: rgba(0, 0, 0, 0.3);
    font: 12px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace;
  }

  .reply-body pre {
    padding: 8px;
    border-radius: 6px;
    background-color: rgba(0, 0, 0, 0.3);
    overflow-x: auto;
    white-space: pre;
  }

  .reply-body pre code {
    padding: 0;
    background: none;
  }

  .reply-body blockquote {
    padding-left: 8px;
    border-left: 2px solid currentColor;
    opacity: 0.85;
  }

  .reply-body hr {
    border: 0;
    border-top: 1px solid currentColor;
    opacity: 0.4;
  }

  .tiles {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 8px 0 0;
    padding: 0;
    list-style: none;
  }

  .reply[data-author="reviewer"] .tiles {
    justify-content: flex-end;
  }

  .reply-body + .tiles {
    margin-top: 6px;
  }

  .reply-meta + .tiles {
    margin-top: 0;
  }

  .tile {
    all: initial;
    position: relative;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    width: 96px;
    height: 72px;
    padding: 4px;
    overflow: hidden;
    border: 1px solid #3f3f46;
    border-radius: 8px;
    background-color: #27272a;
    color: #d4d4d8;
    font: 10px/1.2 var(--ff-font-family);
    text-align: center;
    cursor: pointer;
  }

  .tile:hover {
    border-color: #52525b;
  }

  .tile:focus-visible {
    outline: 2px solid var(--ff-accent);
    outline-offset: 2px;
  }

  .tile img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .tile-ext {
    font-size: 11px;
    font-weight: 700;
  }

  .tile-name {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .image-viewer {
    position: fixed;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    box-sizing: border-box;
    padding: 24px;
    background-color: rgba(0, 0, 0, 0.8);
    outline: none;
    cursor: zoom-out;
  }

  .image-viewer-bar {
    display: flex;
    align-items: center;
    gap: 10px;
    max-width: 100%;
    padding: 6px 6px 6px 12px;
    border-radius: 10px;
    background-color: var(--ff-background);
    cursor: auto;
  }

  .image-viewer-name {
    min-width: 0;
    overflow: hidden;
    font-size: 13px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .image-viewer-bar a.action {
    text-decoration: none;
  }

  .image-viewer-picture {
    max-width: 100%;
    max-height: calc(100% - 60px);
    border-radius: 6px;
    object-fit: contain;
    cursor: auto;
  }

  .composer {
    display: flex;
    flex-direction: column;
    min-height: 0;
    padding: 10px 14px 12px;
    border-top: 1px solid #3f3f46;
  }

  .composer-field {
    flex: none;
    min-height: 0;
    max-height: 160px;
    resize: none;
  }

  .composer-files {
    display: contents;
  }

  .composer .attachment-tray {
    display: flex;
    flex-direction: column;
    margin: 0 -4px -4px;
    padding: 0 4px 4px;
    overflow-y: auto;
    overscroll-behavior: contain;
  }

  .composer .attachment-tray > p {
    overflow-wrap: anywhere;
  }

  .attachment-tiles {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 4px -4px -4px;
    padding: 4px;
    overflow-y: auto;
    overscroll-behavior: contain;
    list-style: none;
  }

  .attachment-tile {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    box-sizing: border-box;
    width: 64px;
    height: 64px;
    padding: 4px;
    overflow: hidden;
    border: 1px solid #3f3f46;
    border-radius: 8px;
    background-color: #27272a;
    font-size: 10px;
  }

  .attachment-tile img.attachment-thumb {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    border-radius: 0;
  }

  .attachment-tile .attachment-name {
    flex: none;
    max-width: 100%;
  }

  .attachment-tile-state {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background-color: rgba(0, 0, 0, 0.6);
    padding: 2px;
    color: #e4e4e7;
    font-size: 9px;
    text-align: center;
  }

  .attachment-tile .attachment-remove {
    position: absolute;
    top: 2px;
    right: 2px;
    background-color: rgba(0, 0, 0, 0.6);
    color: #e4e4e7;
  }

  .attachment-add {
    all: initial;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 64px;
    height: 64px;
    border: 1px dashed #52525b;
    border-radius: 8px;
    color: #a1a1aa;
    font: 20px/1 var(--ff-font-family);
    cursor: pointer;
  }

  .attachment-add:hover {
    border-color: #a1a1aa;
    color: #e4e4e7;
  }

  .attachment-add:focus-visible {
    outline: 2px solid var(--ff-accent);
    outline-offset: 2px;
  }

  .attachment-add:disabled,
  .attachment-tile .attachment-remove:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .composer-field:disabled {
    opacity: 0.6;
  }

  .composer-failed {
    margin: 6px 0 0;
    color: #f87171;
    font-size: 12px;
  }

  .composer-failed:empty {
    display: none;
  }

  @keyframes ff-conversation-in {
    from { transform: translateX(12px); opacity: 0; }
    to { transform: translateX(0); opacity: 1; }
  }

  @keyframes ff-conversation-in-left {
    from { transform: translateX(-12px); opacity: 0; }
    to { transform: translateX(0); opacity: 1; }
  }

  @media (prefers-reduced-motion: reduce) {
    .conversation {
      animation: none;
    }
  }
`;
