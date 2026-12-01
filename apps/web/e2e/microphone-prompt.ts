import type { Page } from "@playwright/test";

/**
 * From the next page load on, each microphone request stays unanswered until
 * `answerMicrophone`, as Firefox's prompt does when its first answer was not
 * remembered.
 */
export function holdMicrophoneRequest(page: Page) {
  return page.addInitScript(() => {
    const devices = navigator.mediaDevices;
    const original = devices.getUserMedia.bind(devices);
    const held = window as unknown as {
      answerMicrophone: (allow: boolean) => void;
    };
    devices.getUserMedia = (constraints) =>
      new Promise((resolve, reject) => {
        held.answerMicrophone = (allow) => {
          if (allow) resolve(original(constraints));
          else reject(new DOMException("Blocked.", "NotAllowedError"));
        };
      });
  });
}

/** Answers the request `holdMicrophoneRequest` holds: allow or block. */
export function answerMicrophone(page: Page, allow: boolean) {
  return page.evaluate(
    (answer) =>
      (
        window as unknown as { answerMicrophone: (allow: boolean) => void }
      ).answerMicrophone(answer),
    allow,
  );
}
