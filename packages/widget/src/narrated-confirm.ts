// Long enough to read the question and press again, short enough that a
// stray click is forgotten.
const CONFIRM_REVERT_MS = 3_000;

export type ConfirmControl = {
  /** Back to the first state, the pending revert cancelled. */
  reset: () => void;
};

/**
 * Makes `button` ask once more before `onConfirm`: the first press calls
 * `ask`, which shows the question, and the control falls back by itself
 * through `revert` after a few seconds. One element throughout, so the
 * focus stays on it.
 */
export function confirmOnSecondPress(
  button: HTMLButtonElement,
  {
    ask,
    revert,
    onConfirm,
  }: { ask: () => void; revert: () => void; onConfirm: () => void },
): ConfirmControl {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let asking = false;

  function reset() {
    clearTimeout(timer);
    timer = undefined;
    if (!asking) return;
    asking = false;
    revert();
  }

  button.addEventListener("click", () => {
    if (asking) {
      reset();
      onConfirm();
      return;
    }
    asking = true;
    ask();
    timer = setTimeout(reset, CONFIRM_REVERT_MS);
  });

  return { reset };
}
