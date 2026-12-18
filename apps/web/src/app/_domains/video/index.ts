// Public surface of the video domain.
export { describeVideoFeedbackTime } from "./_helpers/describe-video-feedback-time";
export { describeVideoSelection } from "./_helpers/describe-video-selection";
export { readVideoSelection } from "./_helpers/read-video-selection";
export type { VideoSelection } from "./_types/video-selection";
export { formatBytes } from "./_helpers/format-bytes";
export {
  buildReviewerShareLinkPageUrl,
  buildShareLinkPageUrlOf,
  generateShareLinkSecret,
} from "./_helpers/share-link-secret";
