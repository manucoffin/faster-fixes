import { DEFAULT_WIDGET_COLOR } from "@fasterfixes/core";

import { PIN_DOT_SIZE, PIN_HEIGHT } from "./pin-placement.js";

// Theming surface: a customer overrides any of these on the `[data-ff-widget]`
// host. Rules in the page's stylesheet win over `:host`, so these are defaults.
export const THEME_DEFAULTS = {
  "--ff-accent": DEFAULT_WIDGET_COLOR,
  "--ff-background": "#1c1c1c",
  "--ff-foreground": "#e4e4e7",
  "--ff-radius": "8px",
  "--ff-font-family":
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  "--ff-z-index": "2147483647",
};

const themeDeclarations = Object.entries(THEME_DEFAULTS)
  .map(([name, value]) => `${name}: ${value};`)
  .join("\n    ");

// `all: initial` stops inherited page styles (fonts, colors, line height) from
// crossing the shadow boundary; custom properties are not reset by `all`.
export const WIDGET_CSS = `
  :host {
    all: initial;
    display: contents;
    ${themeDeclarations}
  }

  *, *::before, *::after {
    box-sizing: border-box;
  }

  .stack {
    position: fixed;
    z-index: var(--ff-z-index);
    display: flex;
    gap: 8px;
    font-family: var(--ff-font-family);
    color: var(--ff-foreground);
    pointer-events: auto;
  }

  .toolbar {
    position: relative;
    display: flex;
    width: 40px;
    height: 40px;
    border-radius: 20px;
    background-color: var(--ff-accent);
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
    animation: ff-button-pop 0.22s cubic-bezier(0.22, 1, 0.36, 1);
    transition:
      height 0.28s cubic-bezier(0.22, 1, 0.36, 1),
      border-radius 0.22s ease,
      transform 0.16s ease;
  }

  .toolbar[data-state="expanded"] {
    height: 112px;
    border-radius: 24px;
  }

  .toolbar[data-controls="4"][data-state="expanded"] {
    height: 148px;
  }

  .toolbar[data-state="collapsed"]:hover {
    transform: scale(1.05);
  }

  /* A class that sets display would otherwise beat the UA rule for hidden. */
  [hidden] {
    display: none !important;
  }

  .button {
    all: initial;
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
    color: #fff;
    cursor: pointer;
    transition:
      opacity 150ms ease,
      transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .button[data-visible="false"] {
    opacity: 0;
    pointer-events: none;
    transform: scale(0.72);
  }

  .button:focus-visible {
    outline: 2px solid var(--ff-accent);
    outline-offset: 2px;
  }

  .button svg,
  .control svg {
    display: block;
  }

  .controls {
    position: absolute;
    inset: 4px;
    display: flex;
    flex-direction: column;
    gap: 4px;
    transition:
      opacity 150ms ease,
      transform 180ms cubic-bezier(0.22, 1, 0.36, 1),
      filter 220ms ease;
  }

  .controls[data-visible="false"] {
    opacity: 0;
    pointer-events: none;
    filter: blur(6px);
    transform: scale(0.72) translateY(6px);
  }

  .control {
    all: initial;
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background-color: rgba(255, 255, 255, 0.15);
    color: #fff;
    cursor: pointer;
    transition: background-color 0.15s ease;
  }

  .control:hover {
    background-color: rgba(255, 255, 255, 0.3);
  }

  .control-pressed {
    background-color: rgba(0, 0, 0, 0.25);
  }

  .control:focus-visible {
    outline: 2px solid #fff;
    outline-offset: 1px;
  }

  .overlay {
    position: fixed;
    z-index: calc(var(--ff-z-index) - 2);
    border: 2px solid var(--ff-accent);
    border-radius: 4px;
    background-color: color-mix(in srgb, var(--ff-accent) 10%, transparent);
    pointer-events: none;
    transition: all 0.1s ease;
  }

  /* No transition: the rectangle tracks the pointer while dragging. */
  .area {
    position: fixed;
    z-index: calc(var(--ff-z-index) - 2);
    box-sizing: border-box;
    border: 2px solid var(--ff-accent);
    border-radius: 4px;
    background-color: color-mix(in srgb, var(--ff-accent) 10%, transparent);
    pointer-events: none;
  }

  /* Above the rectangles, below the toolbar and popovers. Placed by script. */
  .hint {
    position: fixed;
    z-index: calc(var(--ff-z-index) - 1);
    max-width: 240px;
    padding: 6px 8px;
    border-radius: calc(var(--ff-radius) - 2px);
    background: var(--ff-background);
    color: var(--ff-foreground);
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.28);
    font: 500 12px/1.3 var(--ff-font-family);
    pointer-events: none;
  }

  .highlight {
    position: fixed;
    z-index: calc(var(--ff-z-index) - 2);
    border: 2px solid var(--ff-accent);
    border-radius: 4px;
    background-color: color-mix(in srgb, var(--ff-accent) 10%, transparent);
    pointer-events: none;
  }

  /* Positioned at the anchor: the translate puts the dot's centre on it. */
  .pin {
    all: initial;
    position: absolute;
    z-index: calc(var(--ff-z-index) - 1);
    display: flex;
    align-items: center;
    gap: 6px;
    box-sizing: border-box;
    height: ${PIN_HEIGHT}px;
    border-radius: 999px;
    font-family: var(--ff-font-family);
    font-size: 12px;
    font-weight: 600;
    line-height: 1;
    color: var(--ff-foreground);
    cursor: pointer;
    pointer-events: auto;
    transform: translate(-${PIN_DOT_SIZE / 2}px, -50%);
  }

  .pin[data-ff-pin-side="left"] {
    flex-direction: row-reverse;
    transform: translate(calc(-100% + ${PIN_DOT_SIZE / 2}px), -50%);
  }

  .pin:focus-visible {
    outline: 2px solid var(--ff-accent);
    outline-offset: 2px;
  }

  .pin-dot {
    position: relative;
    flex: none;
    width: ${PIN_DOT_SIZE}px;
    height: ${PIN_DOT_SIZE}px;
    border: 2px solid #fff;
    border-radius: 50%;
    background-color: var(--ff-pin-color);
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.4);
  }

  .pin-dot::after {
    content: "";
    position: absolute;
    inset: -2px;
    border: 2px solid var(--ff-pin-color);
    border-radius: 50%;
    animation: ff-pin-pulse 1.8s cubic-bezier(0, 0, 0.2, 1) infinite;
  }

  .pin-label {
    display: flex;
    align-items: center;
    height: ${PIN_HEIGHT}px;
    padding: 0 8px;
    border: 1px solid color-mix(in srgb, var(--ff-pin-color) 60%, transparent);
    border-radius: 999px;
    background-color: var(--ff-background);
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
    white-space: nowrap;
  }

  .pin-number {
    color: var(--ff-pin-color);
    font-variant-numeric: tabular-nums;
  }

  .pin-excerpt {
    max-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    font-weight: 400;
    opacity: 0;
    transition: max-width 0.2s ease, margin-left 0.2s ease, opacity 0.2s ease;
  }

  .pin:hover .pin-excerpt,
  .pin:focus-visible .pin-excerpt,
  .pin-active .pin-excerpt {
    max-width: 240px;
    margin-left: 6px;
    opacity: 1;
  }

  .pin-active .pin-label {
    border-color: var(--ff-pin-color);
  }

  @keyframes ff-pin-pulse {
    75%, 100% { transform: scale(2.4); opacity: 0; }
  }

  .popover {
    position: fixed;
    top: 0;
    left: 0;
    z-index: var(--ff-z-index);
    width: 320px;
    padding: 16px;
    border-radius: var(--ff-radius);
    background-color: var(--ff-background);
    color: var(--ff-foreground);
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4);
    font: 14px/1.4 var(--ff-font-family);
    pointer-events: auto;
  }

  .popover.fading {
    animation: ff-popover-fadeout 200ms ease-in forwards;
  }

  .popover-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 10px;
  }

  .popover-meta {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }

  .status-dot {
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: 50%;
  }

  .reviewer {
    overflow: hidden;
    color: #71717a;
    font-size: 12px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .icon-action {
    all: initial;
    display: flex;
    padding: 4px;
    border-radius: calc(var(--ff-radius) - 2px);
    color: #a1a1aa;
    cursor: pointer;
  }

  .icon-action:hover {
    color: var(--ff-foreground);
  }

  .icon-action:focus-visible {
    outline: 2px solid var(--ff-accent);
    outline-offset: 2px;
  }

  .comment {
    margin: 0 0 10px;
    overflow-wrap: anywhere;
    white-space: pre-wrap;
  }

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

  a.attachment-chip {
    color: inherit;
    text-decoration: none;
  }

  a.attachment-chip:hover .attachment-name {
    text-decoration: underline;
  }

  a.attachment-chip:focus-visible {
    outline: 2px solid var(--ff-accent);
    outline-offset: 2px;
  }

  .attachment-chips-read {
    margin: 0 0 10px;
  }

  .attachment-chips:empty {
    display: none;
  }

  .textarea {
    all: initial;
    display: block;
    box-sizing: border-box;
    width: 100%;
    min-height: 80px;
    padding: 8px;
    border: 1px solid #3f3f46;
    border-radius: calc(var(--ff-radius) - 2px);
    background-color: #27272a;
    color: var(--ff-foreground);
    font: 14px/1.4 var(--ff-font-family);
    resize: vertical;
    white-space: pre-wrap;
  }

  .textarea:focus {
    border-color: var(--ff-accent);
  }

  .textarea::placeholder {
    color: #71717a;
  }

  /* The name a visitor of an Open origin gives with their first Feedback. */
  .visitor-name {
    margin-top: 8px;
  }

  .visitor-name-input {
    min-height: 0;
    resize: none;
  }

  .visitor-readers {
    margin: 6px 0 0;
    color: #71717a;
    font-size: 12px;
  }

  .recording-included {
    margin: 8px 0 0;
    color: #71717a;
    font-size: 12px;
  }

  .actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 8px;
  }

  .attach {
    all: initial;
    display: flex;
    align-items: center;
    gap: 4px;
    margin-right: auto;
    padding: 4px 6px;
    border-radius: calc(var(--ff-radius) - 2px);
    color: #a1a1aa;
    font: 12px/1 var(--ff-font-family);
    cursor: pointer;
  }

  .attach:hover {
    color: var(--ff-foreground);
  }

  .attach:focus-visible {
    outline: 2px solid var(--ff-accent);
    outline-offset: 2px;
  }

  .attach:disabled {
    cursor: default;
    opacity: 0.5;
  }

  .actions-start {
    justify-content: flex-start;
  }

  .action {
    all: initial;
    padding: 6px 14px;
    border-radius: calc(var(--ff-radius) - 2px);
    font: 500 13px/1.4 var(--ff-font-family);
    cursor: pointer;
    transition: opacity 0.15s ease;
  }

  .action:focus-visible {
    outline: 2px solid var(--ff-accent);
    outline-offset: 2px;
  }

  .action:disabled {
    opacity: 0.6;
    cursor: default;
  }

  .action-primary {
    background-color: var(--ff-accent);
    color: #fff;
  }

  .action-secondary {
    background-color: transparent;
    color: #a1a1aa;
  }

  .action-danger {
    background-color: #dc2626;
    color: #fff;
  }

  .action-destructive {
    color: #dc2626;
  }

  .error-message {
    margin: 0 0 8px;
    color: #dc2626;
    font-size: 13px;
  }

  /* The neutral line of a link whose Feedback cannot be shown, beside the toolbar. */
  .notice {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 6px 6px 12px;
    border-radius: var(--ff-radius);
    background-color: var(--ff-background);
    color: var(--ff-foreground);
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4);
    font: 13px/1.4 var(--ff-font-family);
    white-space: nowrap;
  }

  /* The narrated Recording flow, beside the toolbar. */
  .card {
    width: 300px;
    padding: 14px;
    border-radius: var(--ff-radius);
    background-color: var(--ff-background);
    color: var(--ff-foreground);
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4);
    font: 14px/1.4 var(--ff-font-family);
    pointer-events: auto;
  }

  /* Stands in the toolbar's place while a narrated Recording runs. */
  .pill {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    min-width: 40px;
    padding: 10px 4px 4px;
    box-sizing: border-box;
    border-radius: 20px;
    background-color: var(--ff-background);
    color: var(--ff-foreground);
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
    font: 500 11px/1 var(--ff-font-family);
    font-variant-numeric: tabular-nums;
  }

  .pill-dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background-color: #ef4444;
    animation: ff-recording-pulse 1.4s ease-in-out infinite;
  }

  /* Beside the pill in the last seconds, in a warning colour. */
  .pill-time-left {
    padding: 6px 8px;
    border-radius: calc(var(--ff-radius) - 2px);
    background-color: var(--ff-background);
    color: #fbbf24;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.28);
    font: 500 12px/1.3 var(--ff-font-family);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  /* A passing line, such as the voice recorded again after a page load. */
  .pill-time-left.is-notice {
    color: var(--ff-foreground);
  }

  .pill-stop {
    margin-left: 0;
    color: var(--ff-foreground);
    cursor: pointer;
  }

  /* Widens to hold "Discard?" while it asks. */
  .pill-discard {
    margin-left: 0;
    width: auto;
    min-width: 32px;
    color: var(--ff-foreground);
    font: 500 11px/1 var(--ff-font-family);
    white-space: nowrap;
    cursor: pointer;
  }

  .pill-stop:focus-visible,
  .pill-discard:focus-visible {
    outline: 2px solid var(--ff-accent);
    outline-offset: 1px;
  }

  /* Read by a screen reader, never seen. */
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  @keyframes ff-recording-pulse {
    50% { opacity: 0.35; }
  }

  @media (prefers-reduced-motion: reduce) {
    .pill-dot {
      animation: none;
    }
  }

  /* Translated labels may not fit on one row. */
  .card .actions {
    flex-wrap: wrap;
  }

  .card-title {
    margin: 0 0 6px;
    font-weight: 600;
  }

  .card-text {
    margin: 0 0 10px;
    color: #a1a1aa;
    font-size: 13px;
  }

  .card-note {
    min-height: 64px;
    margin-bottom: 10px;
  }

  .card-note:disabled {
    opacity: 0.6;
  }

  .card-progress {
    height: 4px;
    margin-bottom: 6px;
    overflow: hidden;
    border-radius: 2px;
    background-color: #3f3f46;
  }

  .card-progress-fill {
    width: 0;
    height: 100%;
    background-color: var(--ff-accent);
    transition: width 0.2s ease-out;
  }

  .card-progress-text {
    font-variant-numeric: tabular-nums;
  }

  @media (prefers-reduced-motion: reduce) {
    .card-progress-fill {
      transition: none;
    }
  }

  .list {
    display: flex;
    flex-direction: column;
    width: 320px;
    max-height: 320px;
    overflow: hidden;
    border-radius: var(--ff-radius);
    background-color: var(--ff-background);
    color: var(--ff-foreground);
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4);
    font: 13px/1.4 var(--ff-font-family);
    animation: 0.2s cubic-bezier(0.34, 1.56, 0.64, 1);
  }

  .list[data-from="right"] {
    animation-name: ff-list-slide-left;
  }

  .list[data-from="left"] {
    animation-name: ff-list-slide-right;
  }

  .list.closing {
    animation: 150ms ease-in forwards;
  }

  .list.closing[data-from="right"] {
    animation-name: ff-list-exit-left;
  }

  .list.closing[data-from="left"] {
    animation-name: ff-list-exit-right;
  }

  .list-header {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: space-between;
    padding: 10px 14px;
    border-bottom: 1px solid #3f3f46;
  }

  .list-title {
    font-weight: 600;
  }

  .list-toggle {
    all: initial;
    padding: 2px 8px;
    border-radius: calc(var(--ff-radius) - 2px);
    color: inherit;
    font: 11px/1.4 var(--ff-font-family);
    text-decoration: underline;
    cursor: pointer;
  }

  .list-toggle:focus-visible,
  .list-footer a:focus-visible {
    outline: 2px solid var(--ff-accent);
    outline-offset: 2px;
  }

  .list-rows {
    flex: 1 1 auto;
    margin: 0;
    padding: 0;
    overflow-y: auto;
    list-style: none;
  }

  .list-item {
    all: initial;
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 10px 14px;
    border-bottom: 1px solid #3f3f46;
    box-sizing: border-box;
    color: var(--ff-foreground);
    font: 13px/1.4 var(--ff-font-family);
    cursor: pointer;
    transition: background-color 0.1s ease;
  }

  .list-item:hover {
    background-color: rgba(255, 255, 255, 0.05);
  }

  .list-item:focus-visible {
    outline: 2px solid var(--ff-accent);
    outline-offset: -2px;
  }

  .list-item-text {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }

  .list-item-comment,
  .list-item-page {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .list-item-page {
    color: #71717a;
    font-size: 11px;
  }

  .list-empty {
    margin: 0;
    padding: 20px 14px;
    color: #71717a;
    text-align: center;
  }

  .list-footer {
    flex: none;
    padding: 6px 14px;
    border-top: 1px solid #3f3f46;
    font-size: 10px;
    text-align: center;
  }

  .list-footer a {
    color: #71717a;
    text-decoration: none;
  }

  .tooltip {
    position: absolute;
    top: 50%;
    width: max-content;
    max-width: 180px;
    padding: 6px 8px;
    border-radius: calc(var(--ff-radius) - 2px);
    background: var(--ff-background);
    color: var(--ff-foreground);
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.28);
    font: 500 12px/1.2 var(--ff-font-family);
    opacity: 0;
    visibility: hidden;
    pointer-events: none;
    transition:
      opacity 130ms ease,
      transform 130ms ease,
      visibility 130ms ease;
    transition-delay: 650ms;
  }

  .tooltip[data-side="left"] {
    right: calc(100% + 10px);
    transform: translate(4px, -50%) scale(0.96);
  }

  .tooltip[data-side="right"] {
    left: calc(100% + 10px);
    transform: translate(-4px, -50%) scale(0.96);
  }

  .button:hover .tooltip,
  .button:focus-visible .tooltip,
  .control:hover .tooltip,
  .control:focus-visible .tooltip {
    opacity: 1;
    visibility: visible;
    transform: translate(0, -50%) scale(1);
  }

  @keyframes ff-button-pop {
    from { transform: scale(0.6); opacity: 0; }
    to { transform: scale(1); opacity: 1; }
  }

  @keyframes ff-list-slide-left {
    from { transform: translateX(12px); opacity: 0; }
    to { transform: translateX(0); opacity: 1; }
  }

  @keyframes ff-list-slide-right {
    from { transform: translateX(-12px); opacity: 0; }
    to { transform: translateX(0); opacity: 1; }
  }

  @keyframes ff-list-exit-left {
    from { transform: translateX(0); opacity: 1; }
    to { transform: translateX(12px); opacity: 0; }
  }

  @keyframes ff-list-exit-right {
    from { transform: translateX(0); opacity: 1; }
    to { transform: translateX(-12px); opacity: 0; }
  }

  @keyframes ff-popover-fadeout {
    from { transform: translateY(0); opacity: 1; }
    to { transform: translateY(8px); opacity: 0; }
  }

  @media (prefers-reduced-motion: reduce) {
    .toolbar,
    .button,
    .controls,
    .list-item,
    .overlay,
    .pin-excerpt,
    .popover.fading,
    .tooltip {
      animation: none;
      transition-duration: 1ms;
    }

    /* Without its animation the pulse ring would sit still around the dot. */
    .pin-dot::after {
      display: none;
    }

    /* The list's exit animation is timed, so it is shortened rather than removed. */
    .list,
    .list.closing {
      animation-duration: 1ms;
    }
  }
`;

/**
 * The `color` option as a `:host` rule rather than an inline style, so a page
 * stylesheet that sets `--ff-accent` on the host still wins over it.
 */
export function accentRule(color: string) {
  // The value lands in a stylesheet: a `;` or a brace would escape the declaration.
  return /[;{}]/.test(color) ? "" : `:host { --ff-accent: ${color}; }`;
}
