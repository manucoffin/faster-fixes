// The Attachments file the script embed inserts from the CDN, built as
// `dist/attachments.iife.js`. It hands its module to the script through a
// global, since a classic script has no exports.
import { ATTACHMENTS_GLOBAL } from "./script-loader.js";
import { createAttachmentTray } from "./tray.js";

Object.assign(window, {
  [ATTACHMENTS_GLOBAL]: { createAttachmentTray },
});
