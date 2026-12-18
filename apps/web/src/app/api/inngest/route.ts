import { inngest } from "@/server/inngest";
import { addContactToSegment } from "@/app/_domains/user/_services/add-contact-to-segment.inngest";
import { createGitHubIssue } from "@/app/_domains/integration/_services/github/create-github-issue.inngest";
import { createJiraIssue } from "@/app/_domains/integration/_services/jira/create-jira-issue.inngest";
import { createLinearIssue } from "@/app/_domains/integration/_services/linear/create-linear-issue.inngest";
import { handleJiraOAuthRevoked } from "@/app/_domains/integration/_services/jira/handle-jira-oauth-revoked.inngest";
import { handleTrelloOAuthRevoked } from "@/app/_domains/integration/_services/trello/handle-trello-oauth-revoked.inngest";
import { requestTrelloCard } from "@/app/_domains/integration/_services/trello/request-trello-card.inngest";
import { createTrelloCard } from "@/app/_domains/integration/_services/trello/create-trello-card.inngest";
import { refreshTrelloCardRecording } from "@/app/_domains/integration/_services/trello/refresh-trello-card-recording.inngest";
import { handleLinearOAuthRevoked } from "@/app/_domains/integration/_services/linear/handle-linear-oauth-revoked.inngest";
import { notifySlackFeedbackCreated } from "@/app/_domains/integration/_services/slack/notify-slack-feedback-created.inngest";
import { refreshJiraInstallationWebhooks } from "@/app/_domains/integration/_services/jira/refresh-jira-installation-webhooks.inngest";
import { refreshJiraWebhooks } from "@/app/_domains/integration/_services/jira/refresh-jira-webhooks.inngest";
import { scanTestimonialRequests } from "@/app/_domains/testimonial/_services/scan-testimonial-requests.inngest";
import { sendTestimonialRequestSequence } from "@/app/_domains/testimonial/_services/send-testimonial-request-sequence.inngest";
import { processNarratedRecording } from "@/app/_domains/feedback/_services/process-narrated-recording.inngest";
import { deliverReviewerEmailConfirmation } from "@/app/_domains/feedback/_services/deliver-reviewer-email-confirmation.inngest";
import { deliverReviewerInviteEmail } from "@/app/_domains/project/_services/deliver-reviewer-invite-email.inngest";
import { sendReviewerNotificationWhenWindowCloses } from "@/app/_domains/feedback/_services/send-reviewer-notification.inngest";
import { sendMemberReplyNotificationWhenWindowCloses } from "@/app/_domains/feedback/_services/send-member-reply-notification.inngest";
import { notifyNarratedRecordingLimitReached } from "@/app/_domains/subscription/_services/notify-narrated-recording-limit-reached.inngest";
import { notifyEmailCeilingReached } from "@/app/_domains/subscription/_services/notify-email-ceiling-reached.inngest";
import { reapAbandonedVideoUploads } from "@/app/_domains/video/_services/reap-abandoned-video-uploads.inngest";
import { reapUnattachedAttachments } from "@/app/_domains/feedback/_services/reap-unattached-attachments.inngest";
import { sendWelcomeEmail } from "@/app/_domains/user/_services/send-welcome-email.inngest";
import { syncFeedbackStatusToGitHub } from "@/app/_domains/integration/_services/github/sync-feedback-status-to-github.inngest";
import { syncFeedbackStatusToJira } from "@/app/_domains/integration/_services/jira/sync-feedback-status-to-jira.inngest";
import { syncFeedbackStatusToTrello } from "@/app/_domains/integration/_services/trello/sync-feedback-status-to-trello.inngest";
import { syncTrelloCardStatus } from "@/app/_domains/integration/_services/trello/sync-trello-card-status.inngest";
import { syncFeedbackStatusToLinear } from "@/app/_domains/integration/_services/linear/sync-feedback-status-to-linear.inngest";
import { syncGitHubIssueStatus } from "@/app/_domains/integration/_services/github/sync-github-issue-status.inngest";
import { syncJiraIssueStatus } from "@/app/_domains/integration/_services/jira/sync-jira-issue-status.inngest";
import { syncLinearIssueStatus } from "@/app/_domains/integration/_services/linear/sync-linear-issue-status.inngest";
import { updateSlackFeedbackMessage } from "@/app/_domains/integration/_services/slack/update-slack-feedback-message.inngest";
import { publishCommentCreated } from "@/app/_domains/webhooks/_services/publish-comment-created.inngest";
import { publishFeedbackUpdated } from "@/app/_domains/webhooks/_services/publish-feedback-updated.inngest";
import { publishFeedbackCreated } from "@/app/_domains/webhooks/_services/publish-feedback-created.inngest";
import { publishFeedbackStatusChanged } from "@/app/_domains/webhooks/_services/publish-feedback-status-changed.inngest";
import { deliverWebhookDelivery } from "@/app/_domains/webhooks/_services/deliver-webhook-delivery.inngest";
import { purgeExpiredWebhookDeliveries } from "@/app/_domains/webhooks/_services/purge-expired-webhook-deliveries.inngest";
import { notifyWebhookEndpointDeliveryFailed } from "@/app/_domains/webhooks/_services/notify-webhook-endpoint-delivery-failed.inngest";
import { notifyWebhookEndpointDisabled } from "@/app/_domains/webhooks/_services/notify-webhook-endpoint-disabled.inngest";
import { disablePayloadVersion1Endpoints } from "@/app/_domains/webhooks/_services/disable-payload-version-1-endpoints.inngest";
import { remindApiV1Callers } from "@/app/_domains/organization/_services/remind-api-v1-callers.inngest";
import { purgeExpiredIdempotencyKeys } from "@/app/_domains/organization/_services/purge-expired-idempotency-keys.inngest";
import { purgeEndedMcpConnections } from "@/app/_domains/integration/_services/purge-ended-mcp-connections.inngest";
import { purgeExpiredEmailCeilingUnits } from "@/app/_domains/subscription/_services/purge-expired-email-ceiling-units.inngest";
import { purgeExpiredOpenOriginAddressCounters } from "@/app/_domains/project/_services/purge-expired-open-origin-address-counters.inngest";
import { purgeExpiredUnconfirmedReviewerEmails } from "@/app/_domains/project/_services/purge-expired-unconfirmed-reviewer-emails.inngest";
import { serve } from "inngest/next";

// Required by v4 checkpointing: client maxRuntime ("50s") must sit below this.
export const maxDuration = 60;

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [
    createGitHubIssue,
    syncGitHubIssueStatus,
    syncFeedbackStatusToGitHub,
    createLinearIssue,
    syncLinearIssueStatus,
    syncFeedbackStatusToLinear,
    handleLinearOAuthRevoked,
    createJiraIssue,
    syncJiraIssueStatus,
    syncFeedbackStatusToJira,
    syncFeedbackStatusToTrello,
    syncTrelloCardStatus,
    handleJiraOAuthRevoked,
    refreshJiraWebhooks,
    refreshJiraInstallationWebhooks,
    handleTrelloOAuthRevoked,
    requestTrelloCard,
    createTrelloCard,
    refreshTrelloCardRecording,
    sendWelcomeEmail,
    addContactToSegment,
    scanTestimonialRequests,
    sendTestimonialRequestSequence,
    notifySlackFeedbackCreated,
    updateSlackFeedbackMessage,
    reapAbandonedVideoUploads,
    reapUnattachedAttachments,
    processNarratedRecording,
    notifyNarratedRecordingLimitReached,
    notifyEmailCeilingReached,
    deliverReviewerInviteEmail,
    deliverReviewerEmailConfirmation,
    sendReviewerNotificationWhenWindowCloses,
    sendMemberReplyNotificationWhenWindowCloses,
    publishFeedbackCreated,
    publishCommentCreated,
    publishFeedbackUpdated,
    publishFeedbackStatusChanged,
    deliverWebhookDelivery,
    purgeExpiredWebhookDeliveries,
    notifyWebhookEndpointDeliveryFailed,
    notifyWebhookEndpointDisabled,
    disablePayloadVersion1Endpoints,
    purgeExpiredIdempotencyKeys,
    remindApiV1Callers,
    purgeExpiredEmailCeilingUnits,
    purgeExpiredOpenOriginAddressCounters,
    purgeExpiredUnconfirmedReviewerEmails,
    purgeEndedMcpConnections,
  ],
});
