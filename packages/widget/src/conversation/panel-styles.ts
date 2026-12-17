// The panel's own lines, adopted by the Widget's shadow root when the panel
// is first created. The status dot, the close control and the Description
// reuse the script's stylesheet.
export const CONVERSATION_CSS = `
  .conversation {
    position: fixed;
    z-index: var(--ff-z-index);
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    width: 380px;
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
    flex: 1 1 auto;
    padding: 14px;
    overflow-y: auto;
    overscroll-behavior: contain;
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
