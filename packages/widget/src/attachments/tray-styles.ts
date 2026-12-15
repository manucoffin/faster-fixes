// The tray's own lines, adopted by the Widget's shadow root when the tray is
// first created. The chips' rules are in the script's stylesheet, since the
// Pin popover shows read-only chips too.
export const TRAY_CSS = `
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

  .attachment-refusal:empty,
  .attachment-resized:empty {
    display: none;
  }
`;
