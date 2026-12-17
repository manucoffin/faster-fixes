import { FasterFixesClient, resolveReviewerToken } from "@fasterfixes/core";

import { createWidget } from "./create-widget.js";
import { captureLinkedFeedback, hasLinkedFeedback } from "./linked-feedback.js";
import { createDeferredWidget, createInertWidget } from "./instance.js";
import type { Widget } from "./instance.js";
import { validateOptions } from "./options.js";
import type { WidgetOptions } from "./options.js";
import type { LoadAttachments } from "./attachments/contract.js";
import type { LoadConversation } from "./conversation/contract.js";
import type { LoadRecorder } from "./recorder/contract.js";
import { whenBodyReady } from "./script-options.js";

/** How the files the script loads on demand are reached. */
export type WidgetLoaders = {
  loadRecorder: LoadRecorder;
  loadAttachments: LoadAttachments;
  loadConversation: LoadConversation;
};

let current: Widget | null = null;

function start(
  input: unknown,
  { loadRecorder, loadAttachments, loadConversation }: WidgetLoaders,
): Widget {
  const result = validateOptions(input);
  if (!result.valid) return createInertWidget();

  // Before the token, and whether or not there is one: a forwarded link must
  // not leave the parameter in a visitor's URL.
  captureLinkedFeedback();
  const reviewerToken = resolveReviewerToken();
  if (!reviewerToken) return createInertWidget();

  const { projectId, ...options } = result.options;
  const client = new FasterFixesClient({
    apiKey: projectId,
    apiOrigin: options.apiOrigin,
  });
  const deferred = createDeferredWidget();
  // Fetched alongside the config for the automatic Recording; with it off,
  // only on "Start recording".
  if (options.captureRecording) void loadRecorder();
  // A link opens a Feedback as soon as the list loads, likely in the panel.
  if (hasLinkedFeedback()) void loadConversation();

  // The script tag may run in the head, before `document.body` exists.
  Promise.all([client.getConfig(), whenBodyReady(document)])
    .then(([config]) => {
      // A later `init` or `destroy` may have landed while the request ran.
      if (deferred.destroyed) return;
      deferred.attach(
        createWidget({
          ...options,
          client,
          reviewerToken,
          config,
          loadRecorder,
          loadAttachments,
          loadConversation,
        }),
      );
    })
    .catch(() => {
      // Config fetch failed: the Widget stays unmounted, like the React Embed
    });

  return deferred.widget;
}

/**
 * `init` with the way the files loaded on demand are reached, which
 * differs between the script embed and a bundled import.
 */
export function startWidget(
  options: WidgetOptions,
  loaders: WidgetLoaders,
): Widget {
  current?.destroy();
  current = start(options, loaders);
  return current;
}
