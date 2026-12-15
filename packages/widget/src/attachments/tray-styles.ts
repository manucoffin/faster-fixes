// The tray's rules, adopted by the Widget's shadow root when the tray is first
// created, so the script every visitor downloads does not carry them.
export const TRAY_CSS = `
  .attachment-chips {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 8px 0 0;
    padding: 0;
    list-style: none;
  }

  .attachment-chip {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    padding: 4px 6px;
    border: 1px solid #3f3f46;
    border-radius: calc(var(--ff-radius) - 2px);
    font-size: 12px;
  }

  .attachment-thumb {
    flex: none;
    width: 24px;
    height: 24px;
    border-radius: 4px;
    object-fit: cover;
  }

  .attachment-ext {
    display: flex;
    align-items: center;
    justify-content: center;
    background-color: #3f3f46;
    color: #d4d4d8;
    font: 700 8px/1 var(--ff-font-family);
  }

  .attachment-name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .attachment-size {
    flex: none;
    color: #71717a;
  }

  .attachment-remove {
    all: initial;
    display: flex;
    flex: none;
    padding: 2px;
    border-radius: 4px;
    color: #a1a1aa;
    cursor: pointer;
  }

  .attachment-remove:hover {
    color: var(--ff-foreground);
  }

  .attachment-remove:focus-visible {
    outline: 2px solid var(--ff-accent);
    outline-offset: 2px;
  }

  .attachment-refusal {
    margin: 6px 0 0;
    color: #dc2626;
    font-size: 12px;
  }

  .attachment-resized {
    margin: 6px 0 0;
    color: #71717a;
    font-size: 12px;
  }

  .attachment-chips:empty,
  .attachment-refusal:empty,
  .attachment-resized:empty {
    display: none;
  }
`;
