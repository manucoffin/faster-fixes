import { isCloud } from "@/utils/environment/env";
import { getAppUrl } from "@/utils/url/get-app-url";

/** The anchor of the section of the privacy policy written for Reviewers. */
export const REVIEWER_PRIVACY_SECTION_ID = "people-invited-to-give-feedback";

/** Path of the neutral notice a self-hosted instance serves by default. */
export const BUILT_IN_PRIVACY_NOTICE_PATH = "/privacy-notice";

/**
 * The privacy notice every email to a Reviewer links to: the Reviewers'
 * section of the policy on the cloud, the operator's own notice on a
 * self-hosted instance, or the built-in neutral page.
 */
export function getReviewerPrivacyNoticeUrl(
  appUrl: string = getAppUrl(),
): string {
  if (isCloud()) {
    return `${appUrl}/privacy-policy#${REVIEWER_PRIVACY_SECTION_ID}`;
  }
  const configured = process.env.REVIEWER_PRIVACY_NOTICE_URL?.trim() ?? "";
  return configured === ""
    ? `${appUrl}${BUILT_IN_PRIVACY_NOTICE_PATH}`
    : configured;
}
