import { completeVideoUpload } from "@/app/_domains/video/_services/complete-video-upload";
import { CompleteVideoUploadSchema } from "@/app/_domains/video/_services/complete-video-upload.schema";
import { replaceVideoShareLink } from "@/app/_domains/video/_services/replace-video-share-link";
import { ReplaceVideoShareLinkSchema } from "@/app/_domains/video/_services/replace-video-share-link.schema";
import { updateVideoAnnotationsOpen } from "@/app/_domains/video/_services/update-video-annotations-open";
import { UpdateVideoAnnotationsOpenSchema } from "@/app/_domains/video/_services/update-video-annotations-open.schema";
import { updateVideoTitle } from "@/app/_domains/video/_services/update-video-title";
import { UpdateVideoTitleSchema } from "@/app/_domains/video/_services/update-video-title.schema";
import { createComment } from "@/app/_domains/feedback/_services/create-comment";
import { CreateCommentSchema } from "@/app/_domains/feedback/_services/create-comment.schema";
import { completeMemberAttachment } from "@/app/_domains/feedback/_services/complete-member-attachment";
import { CompleteMemberAttachmentSchema } from "@/app/_domains/feedback/_services/complete-member-attachment.schema";
import { createMemberAttachment } from "@/app/_domains/feedback/_services/create-member-attachment";
import { CreateMemberAttachmentSchema } from "@/app/_domains/feedback/_services/create-member-attachment.schema";
import { deleteAttachment } from "@/app/_domains/feedback/_services/delete-attachment";
import { DeleteAttachmentSchema } from "@/app/_domains/feedback/_services/delete-attachment.schema";
import { deleteComment } from "@/app/_domains/feedback/_services/delete-comment";
import { updateFeedbackTriage } from "@/app/_domains/feedback/_services/update-feedback-triage";
import { UpdateFeedbackTriageSchema } from "@/app/_domains/feedback/_services/update-feedback-triage.schema";
import { DeleteCommentSchema } from "@/app/_domains/feedback/_services/delete-comment.schema";
import { DismissAwaitingReplySchema } from "@/app/_domains/feedback/_services/dismiss-awaiting-reply.schema";
import { updateComment } from "@/app/_domains/feedback/_services/update-comment";
import { UpdateCommentSchema } from "@/app/_domains/feedback/_services/update-comment.schema";
import { getFeedbackConversation } from "@/app/_domains/feedback/_services/get-feedback-conversation";
import { getFeedbackLink } from "@/app/_domains/feedback/_services/get-feedback-link";
import { GetFeedbackLinkSchema } from "@/app/_domains/feedback/_services/get-feedback-link.schema";
import { GetFeedbackConversationSchema } from "@/app/_domains/feedback/_services/get-feedback-conversation.schema";
import { enforceFeature } from "@/server/trpc/middlewares/enforce-feature";
import { protectedProcedure, router } from "@/server/trpc/trpc";
import { headers } from "next/headers";
import { createReviewer } from "@/app/_domains/project/_services/create-reviewer";
import { CreateReviewerSchema } from "@/app/_domains/project/_services/create-reviewer.schema";
import { deleteReviewer } from "@/app/_domains/project/_services/delete-reviewer";
import { getReviewerLink } from "./reviewers/_services/get-reviewer-link";
import { GetReviewerLinkSchema } from "./reviewers/_services/get-reviewer-link.schema";
import { DeleteReviewerSchema } from "@/app/_domains/project/_services/delete-reviewer.schema";
import { listReviewers } from "./reviewers/_services/list-reviewers";
import { ListReviewersSchema } from "./reviewers/_services/list-reviewers.schema";
import { requestReviewerInvite } from "@/app/_domains/project/_services/request-reviewer-invite";
import { RequestReviewerInviteSchema } from "@/app/_domains/project/_services/request-reviewer-invite.schema";
import { regenerateReviewerToken } from "@/app/_domains/project/_services/regenerate-reviewer-token";
import { RegenerateReviewerTokenSchema } from "@/app/_domains/project/_services/regenerate-reviewer-token.schema";
import { updateReviewer } from "@/app/_domains/project/_services/update-reviewer";
import { UpdateReviewerSchema } from "@/app/_domains/project/_services/update-reviewer.schema";
import { deleteProject } from "@/app/_domains/project/_services/delete-project";
import { deleteWebhookEventSnapshots } from "@/app/_domains/webhooks/_services/delete-webhook-event-snapshots";
import { DeleteProjectSchema } from "./settings/_services/delete-project.schema";
import { getProject } from "./settings/_services/get-project";
import { GetProjectSchema } from "./settings/_services/get-project.schema";
import { updateProject } from "@/app/_domains/project/_services/update-project";
import { UpdateProjectSchema } from "./settings/_services/update-project.schema";
import { UpdateProjectExtraOriginsSchema } from "./settings/_services/update-project-extra-origins.schema";
import { UpdateProjectOpenOriginsSchema } from "./settings/_services/update-project-open-origins.schema";
import { getProjectGitHubLink } from "./settings/_services/get-project-github-link";
import { GetProjectGitHubLinkSchema } from "./settings/_services/get-project-github-link.schema";
import { getProjectJiraLink } from "./settings/_services/get-project-jira-link";
import { GetProjectJiraLinkSchema } from "./settings/_services/get-project-jira-link.schema";
import { linkJiraProject } from "./settings/_services/link-jira-project";
import { LinkJiraProjectSchema } from "./settings/_services/link-jira-project.schema";
import { listAccessibleJiraProjects } from "./settings/_services/list-accessible-jira-projects";
import { ListAccessibleJiraProjectsSchema } from "./settings/_services/list-accessible-jira-projects.schema";
import { listJiraIssueTypesForProject } from "./settings/_services/list-jira-issue-types-for-project";
import { ListJiraIssueTypesForProjectSchema } from "./settings/_services/list-jira-issue-types-for-project.schema";
import { unlinkJiraProject } from "./settings/_services/unlink-jira-project";
import { UnlinkJiraProjectSchema } from "./settings/_services/unlink-jira-project.schema";
import { updateProjectJiraLink } from "./settings/_services/update-project-jira-link";
import { UpdateProjectJiraLinkSchema } from "./settings/_services/update-project-jira-link.schema";
import { refreshProjectTrelloLink } from "./settings/_services/refresh-project-trello-link";
import { getProjectTrelloLink } from "./settings/_services/get-project-trello-link";
import { GetProjectTrelloLinkSchema } from "./settings/_services/get-project-trello-link.schema";
import { linkTrelloBoard } from "./settings/_services/link-trello-board";
import { LinkTrelloBoardSchema } from "./settings/_services/link-trello-board.schema";
import { listAccessibleTrelloBoards } from "./settings/_services/list-accessible-trello-boards";
import { ListAccessibleTrelloBoardsSchema } from "./settings/_services/list-accessible-trello-boards.schema";
import { listTrelloBoardLists } from "./settings/_services/list-trello-board-lists";
import { ListTrelloBoardListsSchema } from "./settings/_services/list-trello-board-lists.schema";
import { listTrelloBoardLabels } from "./settings/_services/list-trello-board-labels";
import { ListTrelloBoardLabelsSchema } from "./settings/_services/list-trello-board-labels.schema";
import { unlinkTrelloBoard } from "./settings/_services/unlink-trello-board";
import { UnlinkTrelloBoardSchema } from "./settings/_services/unlink-trello-board.schema";
import { updateProjectTrelloLink } from "./settings/_services/update-project-trello-link";
import { UpdateProjectTrelloLinkSchema } from "./settings/_services/update-project-trello-link.schema";
import { getProjectLinearLink } from "./settings/_services/get-project-linear-link";
import { GetProjectLinearLinkSchema } from "./settings/_services/get-project-linear-link.schema";
import { linkLinearTeam } from "./settings/_services/link-linear-team";
import { LinkLinearTeamSchema } from "./settings/_services/link-linear-team.schema";
import { listAccessibleLinearTeams } from "./settings/_services/list-accessible-linear-teams";
import { listLinearTeamLabels } from "./settings/_services/list-linear-team-labels";
import { ListLinearTeamLabelsSchema } from "./settings/_services/list-linear-team-labels.schema";
import { listLinearTeamStates } from "./settings/_services/list-linear-team-states";
import { ListLinearTeamStatesSchema } from "./settings/_services/list-linear-team-states.schema";
import { unlinkLinearTeam } from "./settings/_services/unlink-linear-team";
import { UnlinkLinearTeamSchema } from "./settings/_services/unlink-linear-team.schema";
import { updateProjectLinearLink } from "./settings/_services/update-project-linear-link";
import { UpdateProjectLinearLinkSchema } from "./settings/_services/update-project-linear-link.schema";
import { getProjectSlackLink } from "./settings/_services/get-project-slack-link";
import { GetProjectSlackLinkSchema } from "./settings/_services/get-project-slack-link.schema";
import { linkRepo } from "./settings/_services/link-repo";
import { LinkRepoSchema } from "./settings/_services/link-repo.schema";
import { linkSlackChannel } from "./settings/_services/link-slack-channel";
import { LinkSlackChannelSchema } from "./settings/_services/link-slack-channel.schema";
import { listAccessibleRepos } from "./settings/_services/list-accessible-repos";
import { listSlackChannels } from "./settings/_services/list-slack-channels";
import { unlinkRepo } from "./settings/_services/unlink-repo";
import { UnlinkRepoSchema } from "./settings/_services/unlink-repo.schema";
import { updateProjectGitHubLink } from "./settings/_services/update-project-github-link";
import { UpdateProjectGitHubLinkSchema } from "./settings/_services/update-project-github-link.schema";
import { updateProjectSlackLink } from "./settings/_services/update-project-slack-link";
import { getProjectReviewerSettings } from "./reviewers/_services/get-project-reviewer-settings";
import { GetProjectReviewerSettingsSchema } from "./reviewers/_services/get-project-reviewer-settings.schema";
import { UpdateProjectReviewerSettingsSchema } from "./reviewers/_services/update-project-reviewer-settings.schema";
import { UpdateProjectSlackLinkSchema } from "./settings/_services/update-project-slack-link.schema";
import { getOpenFeedbackPause } from "./_services/get-open-feedback-pause";
import { GetOpenFeedbackPauseSchema } from "./_services/get-open-feedback-pause.schema";
import { listProjects } from "./_services/list-projects";
import { ListProjectsSchema } from "./_services/list-projects.schema";
import { countFeedbackToHandle } from "./inbox/_services/count-feedback-to-handle";
import { getFeedbackShareLink } from "./inbox/_services/get-feedback-share-link";
import { GetFeedbackShareLinkSchema } from "./inbox/_services/get-feedback-share-link.schema";
import { CountFeedbackToHandleSchema } from "./inbox/_services/count-feedback-to-handle.schema";
import { createGitHubIssueForFeedback } from "./inbox/_services/create-github-issue-for-feedback";
import { CreateGitHubIssueForFeedbackSchema } from "./inbox/_services/create-github-issue-for-feedback.schema";
import { createJiraIssueForFeedback } from "./inbox/_services/create-jira-issue-for-feedback";
import { CreateJiraIssueForFeedbackSchema } from "./inbox/_services/create-jira-issue-for-feedback.schema";
import { createTrelloCardForFeedback } from "./inbox/_services/create-trello-card-for-feedback";
import { CreateTrelloCardForFeedbackSchema } from "./inbox/_services/create-trello-card-for-feedback.schema";
import { createLinearIssueForFeedback } from "./inbox/_services/create-linear-issue-for-feedback";
import { CreateLinearIssueForFeedbackSchema } from "./inbox/_services/create-linear-issue-for-feedback.schema";
import { deleteFeedback } from "./inbox/_services/delete-feedback";
import { DeleteFeedbackSchema } from "./inbox/_services/delete-feedback.schema";
import { deleteFeedbackRecording } from "./inbox/_services/delete-feedback-recording";
import { requestFeedbackTranscript } from "./inbox/_services/request-feedback-transcript";
import { RequestFeedbackTranscriptSchema } from "./inbox/_services/request-feedback-transcript.schema";
import { DeleteFeedbackRecordingSchema } from "./inbox/_services/delete-feedback-recording.schema";
import { deleteFeedbacks } from "./inbox/_services/delete-feedbacks";
import { DeleteFeedbacksSchema } from "./inbox/_services/delete-feedbacks.schema";
import { countFeedbackDiagnostics } from "./inbox/_services/count-feedback-diagnostics";
import { CountFeedbackDiagnosticsSchema } from "./inbox/_services/count-feedback-diagnostics.schema";
import { getFeedbackDiagnostics } from "./inbox/_services/get-feedback-diagnostics";
import { GetFeedbackDiagnosticsSchema } from "./inbox/_services/get-feedback-diagnostics.schema";
import { getRecordingPlayback } from "./inbox/_services/get-recording-playback";
import { GetRecordingPlaybackSchema } from "./inbox/_services/get-recording-playback.schema";
import { getFeedbackMarkdown } from "./inbox/_services/get-feedback-markdown";
import { GetFeedbackMarkdownSchema } from "./inbox/_services/get-feedback-markdown.schema";
import { listArchivedFeedback } from "./inbox/_services/list-archived-feedback";
import { ListArchivedFeedbackSchema } from "./inbox/_services/list-archived-feedback.schema";
import { listSources } from "./inbox/_services/list-sources";
import { ListSourcesSchema } from "./inbox/_services/list-sources.schema";
import { getFeedbackDetail } from "./inbox/_services/get-feedback-detail";
import { GetFeedbackDetailSchema } from "./inbox/_services/get-feedback-detail.schema";
import { listFeedback } from "./inbox/_services/list-feedback";
import { listFeedbackMarkdown } from "./inbox/_services/list-feedback-markdown";
import { ListFeedbackMarkdownSchema } from "./inbox/_services/list-feedback-markdown.schema";
import { ListFeedbackSchema } from "./inbox/_services/list-feedback.schema";
import { moveFeedback } from "./inbox/_services/move-feedback";
import { MoveFeedbackSchema } from "./inbox/_services/move-feedback.schema";
import { restoreFeedbacks } from "./inbox/_services/restore-feedbacks";
import { RestoreFeedbacksSchema } from "./inbox/_services/restore-feedbacks.schema";
import { updateFeedbackStatus } from "./inbox/_services/update-feedback-status";
import { UpdateFeedbackStatusSchema } from "./inbox/_services/update-feedback-status.schema";
import { updateFeedbacksStatus } from "./inbox/_services/update-feedbacks-status";
import { UpdateFeedbacksStatusSchema } from "./inbox/_services/update-feedbacks-status.schema";
import { listProjectSummaries } from "./projects/_services/list-project-summaries";
import { ListProjectSummariesSchema } from "./projects/_services/list-project-summaries.schema";
import { getVideo } from "./videos/[videoId]/_services/get-video";
import { GetVideoSchema } from "./videos/[videoId]/_services/get-video.schema";
import { getVideoFeedbackExport } from "./videos/[videoId]/_services/get-video-feedback-export";
import { GetVideoFeedbackExportSchema } from "./videos/[videoId]/_services/get-video-feedback-export.schema";
import { deleteVideo } from "./videos/_services/delete-video";
import { DeleteVideoSchema } from "./videos/_services/delete-video.schema";
import { getVideoUsage } from "./videos/_services/get-video-usage";
import { GetVideoUsageSchema } from "./videos/_services/get-video-usage.schema";
import { listVideos } from "./videos/_services/list-videos";
import { ListVideosSchema } from "./videos/_services/list-videos.schema";

// Every denial of the migrated operations reads a loaded row (the Project, or
// the Feedback and its Project), so all of them live in their service;
// `protectedProcedure` answers identity alone.
export const projectsRouter = router({
  list: protectedProcedure.input(ListProjectsSchema).query(({ input, ctx }) =>
    listProjects({
      organizationId: input.organizationId,
      userId: ctx.session.user.id,
    }),
  ),
  listSummaries: protectedProcedure
    .input(ListProjectSummariesSchema)
    .query(({ input, ctx }) =>
      listProjectSummaries({
        organizationId: input.organizationId,
        userId: ctx.session.user.id,
      }),
    ),
  get: protectedProcedure.input(GetProjectSchema).query(({ input, ctx }) =>
    getProject({
      projectId: input.projectId,
      userId: ctx.session.user.id,
    }),
  ),
  // Read by any Member; charges none of the counters it reports on.
  getOpenFeedbackPause: protectedProcedure
    .input(GetOpenFeedbackPauseSchema)
    .query(({ input, ctx }) =>
      getOpenFeedbackPause({
        projectId: input.projectId,
        userId: ctx.session.user.id,
      }),
    ),
  update: protectedProcedure
    .input(UpdateProjectSchema)
    .mutation(({ input, ctx }) =>
      updateProject({
        projectId: input.projectId,
        name: input.name,
        domain: input.domain,
        widgetEnabled: input.widgetEnabled,
        actor: { kind: "user", userId: ctx.session.user.id },
      }),
    ),
  delete: protectedProcedure
    .input(DeleteProjectSchema)
    .mutation(({ input, ctx }) =>
      deleteProject(
        {
          projectId: input.projectId,
          actor: { kind: "user", userId: ctx.session.user.id },
        },
        { deleteWebhookSnapshots: deleteWebhookEventSnapshots },
      ),
    ),
  reviewer: router({
    list: protectedProcedure
      .input(ListReviewersSchema)
      .query(({ input, ctx }) =>
        listReviewers({
          projectId: input.projectId,
          userId: ctx.session.user.id,
        }),
      ),
    getLink: protectedProcedure
      .input(GetReviewerLinkSchema)
      .query(({ input, ctx }) =>
        getReviewerLink({
          reviewerId: input.reviewerId,
          url: input.url,
          actor: { kind: "user", userId: ctx.session.user.id },
        }),
      ),
    create: protectedProcedure
      .input(CreateReviewerSchema)
      .mutation(({ input, ctx }) =>
        createReviewer({
          projectId: input.projectId,
          name: input.name,
          email: input.email,
          sendInvite: input.sendInvite,
          actor: { kind: "user", userId: ctx.session.user.id },
        }),
      ),
    update: protectedProcedure
      .input(UpdateReviewerSchema)
      .mutation(({ input, ctx }) =>
        updateReviewer({
          reviewerId: input.reviewerId,
          name: input.name,
          email: input.email,
          active: input.active,
          actor: { kind: "user", userId: ctx.session.user.id },
        }),
      ),
    sendInvite: protectedProcedure
      .input(RequestReviewerInviteSchema)
      .mutation(({ input, ctx }) =>
        requestReviewerInvite({
          reviewerId: input.reviewerId,
          actor: { kind: "user", userId: ctx.session.user.id },
        }),
      ),
    regenerateToken: protectedProcedure
      .input(RegenerateReviewerTokenSchema)
      .mutation(({ input, ctx }) =>
        regenerateReviewerToken({
          reviewerId: input.reviewerId,
          sendInvite: input.sendInvite,
          actor: { kind: "user", userId: ctx.session.user.id },
        }),
      ),
    delete: protectedProcedure
      .input(DeleteReviewerSchema)
      .mutation(({ input, ctx }) =>
        deleteReviewer(
          {
            reviewerId: input.reviewerId,
            actor: { kind: "user", userId: ctx.session.user.id },
          },
          { deleteWebhookSnapshots: deleteWebhookEventSnapshots },
        ),
      ),
  }),
  video: router({
    list: protectedProcedure.input(ListVideosSchema).query(({ input, ctx }) =>
      listVideos({
        projectId: input.projectId,
        userId: ctx.session.user.id,
      }),
    ),
    get: protectedProcedure
      .input(GetVideoSchema)
      .query(({ input, ctx }) =>
        getVideo({ videoId: input.videoId, userId: ctx.session.user.id }),
      ),
    getUsage: protectedProcedure
      .input(GetVideoUsageSchema)
      .query(({ input, ctx }) =>
        getVideoUsage({
          projectId: input.projectId,
          userId: ctx.session.user.id,
        }),
      ),
    completeUpload: protectedProcedure
      .input(CompleteVideoUploadSchema)
      .mutation(({ input, ctx }) =>
        completeVideoUpload({
          videoId: input.videoId,
          posterKey: input.posterKey,
          userId: ctx.session.user.id,
        }),
      ),
    rename: protectedProcedure
      .input(UpdateVideoTitleSchema)
      .mutation(({ input, ctx }) =>
        updateVideoTitle({
          videoId: input.videoId,
          title: input.title,
          userId: ctx.session.user.id,
        }),
      ),
    replaceShareLink: protectedProcedure
      .input(ReplaceVideoShareLinkSchema)
      .mutation(({ input, ctx }) =>
        replaceVideoShareLink({
          videoId: input.videoId,
          userId: ctx.session.user.id,
        }),
      ),
    setAnnotationsOpen: protectedProcedure
      .input(UpdateVideoAnnotationsOpenSchema)
      .mutation(({ input, ctx }) =>
        updateVideoAnnotationsOpen({
          videoId: input.videoId,
          open: input.open,
          userId: ctx.session.user.id,
        }),
      ),
    delete: protectedProcedure
      .input(DeleteVideoSchema)
      .mutation(({ input, ctx }) =>
        deleteVideo({ videoId: input.videoId, userId: ctx.session.user.id }),
      ),
    exportFeedback: protectedProcedure
      .input(GetVideoFeedbackExportSchema)
      .query(({ input, ctx }) =>
        getVideoFeedbackExport({
          videoId: input.videoId,
          userId: ctx.session.user.id,
        }),
      ),
  }),
  feedback: router({
    list: protectedProcedure.input(ListFeedbackSchema).query(({ input, ctx }) =>
      listFeedback({
        projectId: input.projectId,
        userId: ctx.session.user.id,
      }),
    ),
    getDetail: protectedProcedure
      .input(GetFeedbackDetailSchema)
      .query(({ input, ctx }) =>
        getFeedbackDetail({
          projectId: input.projectId,
          feedbackId: input.feedbackId,
          userId: ctx.session.user.id,
        }),
      ),
    // A read sent as a mutation: the ids of a whole selected column do not fit
    // in the URL of a query.
    copyMarkdown: protectedProcedure
      .input(ListFeedbackMarkdownSchema)
      .mutation(({ input, ctx }) =>
        listFeedbackMarkdown({
          projectId: input.projectId,
          feedbackIds: input.feedbackIds,
          userId: ctx.session.user.id,
        }),
      ),
    countToHandle: protectedProcedure
      .input(CountFeedbackToHandleSchema)
      .query(({ input, ctx }) =>
        countFeedbackToHandle({
          projectId: input.projectId,
          userId: ctx.session.user.id,
        }),
      ),
    listArchived: protectedProcedure
      .input(ListArchivedFeedbackSchema)
      .query(({ input, ctx }) =>
        listArchivedFeedback({
          projectId: input.projectId,
          page: input.page,
          pageSize: input.pageSize,
          search: input.search,
          sortBy: input.sortBy,
          sortOrder: input.sortOrder,
          userId: ctx.session.user.id,
        }),
      ),
    listSources: protectedProcedure
      .input(ListSourcesSchema)
      .query(({ input, ctx }) =>
        listSources({
          projectId: input.projectId,
          userId: ctx.session.user.id,
        }),
      ),
    getDiagnostics: protectedProcedure
      .input(GetFeedbackDiagnosticsSchema)
      .query(({ input, ctx }) =>
        getFeedbackDiagnostics({
          projectId: input.projectId,
          feedbackId: input.feedbackId,
          userId: ctx.session.user.id,
        }),
      ),
    countDiagnostics: protectedProcedure
      .input(CountFeedbackDiagnosticsSchema)
      .query(({ input, ctx }) =>
        countFeedbackDiagnostics({
          feedbackId: input.feedbackId,
          userId: ctx.session.user.id,
        }),
      ),
    getRecordingPlayback: protectedProcedure
      .input(GetRecordingPlaybackSchema)
      .query(({ input, ctx }) =>
        getRecordingPlayback({
          feedbackId: input.feedbackId,
          userId: ctx.session.user.id,
        }),
      ),
    getMarkdown: protectedProcedure
      .input(GetFeedbackMarkdownSchema)
      .query(({ input, ctx }) =>
        getFeedbackMarkdown({
          projectId: input.projectId,
          feedbackId: input.feedbackId,
          userId: ctx.session.user.id,
        }),
      ),
    getConversation: protectedProcedure
      .input(GetFeedbackConversationSchema)
      .query(({ input, ctx }) =>
        getFeedbackConversation({
          feedbackId: input.feedbackId,
          userId: ctx.session.user.id,
        }),
      ),
    // Open to every Role: every Member already reads and answers the Feedback.
    getFeedbackLink: protectedProcedure
      .input(GetFeedbackLinkSchema)
      .query(({ input, ctx }) =>
        getFeedbackLink({
          feedbackId: input.feedbackId,
          userId: ctx.session.user.id,
        }),
      ),
    // A Video's Feedback has its Share link instead. Open to every Role too.
    getShareLink: protectedProcedure
      .input(GetFeedbackShareLinkSchema)
      .query(({ input, ctx }) =>
        getFeedbackShareLink({
          feedbackId: input.feedbackId,
          userId: ctx.session.user.id,
        }),
      ),
    // An Internal note or a Reply: every Member may write both.
    createComment: protectedProcedure
      .input(CreateCommentSchema)
      .mutation(({ input, ctx }) =>
        createComment({
          feedbackId: input.feedbackId,
          body: input.body,
          visibility: input.visibility,
          attachmentIds: input.attachmentIds,
          actor: { kind: "user", userId: ctx.session.user.id },
        }),
      ),
    // Both steps of an upload, open to every Role that may write a Comment.
    createAttachment: protectedProcedure
      .input(CreateMemberAttachmentSchema)
      .mutation(({ input, ctx }) =>
        createMemberAttachment({
          ...input,
          userId: ctx.session.user.id,
        }),
      ),
    completeAttachment: protectedProcedure
      .input(CompleteMemberAttachmentSchema)
      .mutation(({ input, ctx }) =>
        completeMemberAttachment({
          attachmentId: input.attachmentId,
          userId: ctx.session.user.id,
        }),
      ),
    // The author only; the service refuses anyone else.
    updateComment: protectedProcedure
      .input(UpdateCommentSchema)
      .mutation(({ input, ctx }) =>
        updateComment({
          commentId: input.commentId,
          body: input.body,
          attachmentIds: input.attachmentIds,
          actor: { kind: "user", userId: ctx.session.user.id },
        }),
      ),
    // The author, an owner or an admin; the service refuses anyone else.
    deleteComment: protectedProcedure
      .input(DeleteCommentSchema)
      .mutation(({ input, ctx }) =>
        deleteComment({
          commentId: input.commentId,
          actor: { kind: "user", userId: ctx.session.user.id },
        }),
      ),
    // One Attachment alone: of a Comment for its author, an owner or an
    // admin; of the Feedback for an owner or an admin. The service decides.
    deleteAttachment: protectedProcedure
      .input(DeleteAttachmentSchema)
      .mutation(({ input, ctx }) =>
        deleteAttachment({
          attachmentId: input.attachmentId,
          actor: { kind: "user", userId: ctx.session.user.id },
        }),
      ),
    // "No reply needed": every Member may clear Awaiting reply.
    dismissAwaitingReply: protectedProcedure
      .input(DismissAwaitingReplySchema)
      .mutation(({ input, ctx }) =>
        updateFeedbackTriage({
          feedbackId: input.feedbackId,
          awaitingReply: false,
          actor: { kind: "user", userId: ctx.session.user.id },
        }),
      ),
    updateStatus: protectedProcedure
      .input(UpdateFeedbackStatusSchema)
      .mutation(({ input, ctx }) =>
        updateFeedbackStatus({
          feedbackId: input.feedbackId,
          status: input.status,
          actor: { kind: "user", userId: ctx.session.user.id },
        }),
      ),
    updateTriage: protectedProcedure
      .input(UpdateFeedbackTriageSchema)
      .mutation(({ input, ctx }) =>
        updateFeedbackTriage({
          ...input,
          actor: { kind: "user", userId: ctx.session.user.id },
        }),
      ),
    move: protectedProcedure
      .input(MoveFeedbackSchema)
      .mutation(({ input, ctx }) =>
        moveFeedback({
          projectId: input.projectId,
          feedbackId: input.feedbackId,
          status: input.status,
          beforeId: input.beforeId,
          afterId: input.afterId,
          actor: { kind: "user", userId: ctx.session.user.id },
        }),
      ),
    // The plural services drop the entity the router already carries, so the
    // key keeps only the `Many` that tells the two apart.
    updateManyStatus: protectedProcedure
      .input(UpdateFeedbacksStatusSchema)
      .mutation(({ input, ctx }) =>
        updateFeedbacksStatus({
          projectId: input.projectId,
          feedbackIds: input.feedbackIds,
          status: input.status,
          actor: { kind: "user", userId: ctx.session.user.id },
        }),
      ),
    restoreMany: protectedProcedure
      .input(RestoreFeedbacksSchema)
      .mutation(({ input, ctx }) =>
        restoreFeedbacks({
          projectId: input.projectId,
          feedbackIds: input.feedbackIds,
          actor: { kind: "user", userId: ctx.session.user.id },
        }),
      ),
    delete: protectedProcedure
      .input(DeleteFeedbackSchema)
      .mutation(({ input, ctx }) =>
        deleteFeedback({
          feedbackId: input.feedbackId,
          userId: ctx.session.user.id,
        }),
      ),
    deleteRecording: protectedProcedure
      .input(DeleteFeedbackRecordingSchema)
      .mutation(({ input, ctx }) =>
        deleteFeedbackRecording({
          feedbackId: input.feedbackId,
          actor: { kind: "user", userId: ctx.session.user.id },
        }),
      ),
    requestTranscript: protectedProcedure
      .input(RequestFeedbackTranscriptSchema)
      .mutation(({ input, ctx }) =>
        requestFeedbackTranscript({
          feedbackId: input.feedbackId,
          userId: ctx.session.user.id,
        }),
      ),
    deleteMany: protectedProcedure
      .input(DeleteFeedbacksSchema)
      .mutation(({ input, ctx }) =>
        deleteFeedbacks({
          projectId: input.projectId,
          feedbackIds: input.feedbackIds,
          userId: ctx.session.user.id,
        }),
      ),
    // The three tracker keys are symmetric now that the GitHub one names its
    // tracker like its two siblings.
    createGitHubIssue: protectedProcedure
      .input(CreateGitHubIssueForFeedbackSchema)
      .mutation(({ input, ctx }) =>
        createGitHubIssueForFeedback({
          feedbackId: input.feedbackId,
          userId: ctx.session.user.id,
        }),
      ),
    createLinearIssue: protectedProcedure
      .input(CreateLinearIssueForFeedbackSchema)
      .mutation(({ input, ctx }) =>
        createLinearIssueForFeedback({
          feedbackId: input.feedbackId,
          userId: ctx.session.user.id,
        }),
      ),
    createJiraIssue: protectedProcedure
      .input(CreateJiraIssueForFeedbackSchema)
      .mutation(({ input, ctx }) =>
        createJiraIssueForFeedback({
          feedbackId: input.feedbackId,
          userId: ctx.session.user.id,
        }),
      ),
    createTrelloCard: protectedProcedure
      .input(CreateTrelloCardForFeedbackSchema)
      .mutation(({ input, ctx }) =>
        createTrelloCardForFeedback({
          feedbackId: input.feedbackId,
          userId: ctx.session.user.id,
        }),
      ),
  }),
  // The plan-gated writes keep `enforceFeature`: a plan denial is transport
  // policy and has no domain-error equivalent.
  github: router({
    getLink: protectedProcedure
      .input(GetProjectGitHubLinkSchema)
      .query(({ input, ctx }) =>
        getProjectGitHubLink({
          projectId: input.projectId,
          userId: ctx.session.user.id,
        }),
      ),
    listRepos: protectedProcedure.query(async ({ ctx }) =>
      listAccessibleRepos({
        userId: ctx.session.user.id,
        headers: await headers(),
      }),
    ),
    linkRepo: protectedProcedure
      .input(LinkRepoSchema)
      .use(enforceFeature("githubIntegration"))
      .mutation(({ input, ctx }) =>
        linkRepo({ ...input, userId: ctx.session.user.id }),
      ),
    // Not plan-gated: a downgraded Organization must always be able to unlink.
    unlinkRepo: protectedProcedure
      .input(UnlinkRepoSchema)
      .mutation(({ input, ctx }) =>
        unlinkRepo({
          projectId: input.projectId,
          userId: ctx.session.user.id,
        }),
      ),
    updateLink: protectedProcedure
      .input(UpdateProjectGitHubLinkSchema)
      .use(enforceFeature("githubIntegration"))
      .mutation(({ input, ctx }) =>
        updateProjectGitHubLink({
          projectId: input.projectId,
          autoCreateIssues: input.autoCreateIssues,
          defaultLabels: input.defaultLabels,
          userId: ctx.session.user.id,
        }),
      ),
  }),
  linear: router({
    getLink: protectedProcedure
      .input(GetProjectLinearLinkSchema)
      .query(({ input, ctx }) =>
        getProjectLinearLink({
          projectId: input.projectId,
          userId: ctx.session.user.id,
        }),
      ),
    listTeams: protectedProcedure.query(async ({ ctx }) =>
      listAccessibleLinearTeams({
        userId: ctx.session.user.id,
        headers: await headers(),
      }),
    ),
    listTeamStates: protectedProcedure
      .input(ListLinearTeamStatesSchema)
      .query(({ input, ctx }) =>
        listLinearTeamStates({
          teamId: input.teamId,
          userId: ctx.session.user.id,
        }),
      ),
    listTeamLabels: protectedProcedure
      .input(ListLinearTeamLabelsSchema)
      .query(({ input, ctx }) =>
        listLinearTeamLabels({
          teamId: input.teamId,
          userId: ctx.session.user.id,
        }),
      ),
    linkTeam: protectedProcedure
      .input(LinkLinearTeamSchema)
      .use(enforceFeature("linearIntegration"))
      .mutation(({ input, ctx }) =>
        linkLinearTeam({ ...input, userId: ctx.session.user.id }),
      ),
    // Not plan-gated: a downgraded Organization must always be able to unlink.
    unlinkTeam: protectedProcedure
      .input(UnlinkLinearTeamSchema)
      .mutation(({ input, ctx }) =>
        unlinkLinearTeam({
          projectId: input.projectId,
          userId: ctx.session.user.id,
        }),
      ),
    updateLink: protectedProcedure
      .input(UpdateProjectLinearLinkSchema)
      .use(enforceFeature("linearIntegration"))
      .mutation(({ input, ctx }) =>
        updateProjectLinearLink({ ...input, userId: ctx.session.user.id }),
      ),
  }),
  jira: router({
    getLink: protectedProcedure
      .input(GetProjectJiraLinkSchema)
      .query(({ input, ctx }) =>
        getProjectJiraLink({
          projectId: input.projectId,
          userId: ctx.session.user.id,
        }),
      ),
    listProjects: protectedProcedure
      .input(ListAccessibleJiraProjectsSchema)
      .query(({ input, ctx }) =>
        listAccessibleJiraProjects({
          projectId: input.projectId,
          userId: ctx.session.user.id,
        }),
      ),
    listIssueTypes: protectedProcedure
      .input(ListJiraIssueTypesForProjectSchema)
      .query(({ input, ctx }) =>
        listJiraIssueTypesForProject({
          projectId: input.projectId,
          jiraProjectId: input.jiraProjectId,
          userId: ctx.session.user.id,
        }),
      ),
    linkProject: protectedProcedure
      .input(LinkJiraProjectSchema)
      .use(enforceFeature("jiraIntegration"))
      .mutation(({ input, ctx }) =>
        linkJiraProject({ ...input, userId: ctx.session.user.id }),
      ),
    // Not plan-gated: a downgraded Organization must always be able to unlink.
    unlinkProject: protectedProcedure
      .input(UnlinkJiraProjectSchema)
      .mutation(({ input, ctx }) =>
        unlinkJiraProject({
          projectId: input.projectId,
          userId: ctx.session.user.id,
        }),
      ),
    updateLink: protectedProcedure
      .input(UpdateProjectJiraLinkSchema)
      .use(enforceFeature("jiraIntegration"))
      .mutation(({ input, ctx }) =>
        updateProjectJiraLink({
          projectId: input.projectId,
          autoCreateIssues: input.autoCreateIssues,
          defaultLabels: input.defaultLabels,
          userId: ctx.session.user.id,
        }),
      ),
  }),
  trello: router({
    getLink: protectedProcedure
      .input(GetProjectTrelloLinkSchema)
      .query(({ input, ctx }) =>
        refreshProjectTrelloLink({
          projectId: input.projectId,
          userId: ctx.session.user.id,
        }),
      ),
    // The stored link without re-reading Trello, for the inbox and the Video
    // review, which only need to know whether a board is linked.
    getStoredLink: protectedProcedure
      .input(GetProjectTrelloLinkSchema)
      .query(({ input, ctx }) =>
        getProjectTrelloLink({
          projectId: input.projectId,
          userId: ctx.session.user.id,
        }),
      ),
    listBoards: protectedProcedure
      .input(ListAccessibleTrelloBoardsSchema)
      .query(({ input, ctx }) =>
        listAccessibleTrelloBoards({
          projectId: input.projectId,
          userId: ctx.session.user.id,
        }),
      ),
    listBoardLists: protectedProcedure
      .input(ListTrelloBoardListsSchema)
      .query(({ input, ctx }) =>
        listTrelloBoardLists({
          projectId: input.projectId,
          boardId: input.boardId,
          userId: ctx.session.user.id,
        }),
      ),
    listBoardLabels: protectedProcedure
      .input(ListTrelloBoardLabelsSchema)
      .query(({ input, ctx }) =>
        listTrelloBoardLabels({
          projectId: input.projectId,
          userId: ctx.session.user.id,
        }),
      ),
    // The plan gate lives in the service, so no `enforceFeature` here.
    linkBoard: protectedProcedure
      .input(LinkTrelloBoardSchema)
      .mutation(({ input, ctx }) =>
        linkTrelloBoard({ ...input, userId: ctx.session.user.id }),
      ),
    updateLink: protectedProcedure
      .input(UpdateProjectTrelloLinkSchema)
      .mutation(({ input, ctx }) =>
        updateProjectTrelloLink({ ...input, userId: ctx.session.user.id }),
      ),
    // Not plan-gated: a downgraded Organization must always be able to unlink.
    unlinkBoard: protectedProcedure
      .input(UnlinkTrelloBoardSchema)
      .mutation(({ input, ctx }) =>
        unlinkTrelloBoard({
          projectId: input.projectId,
          userId: ctx.session.user.id,
        }),
      ),
  }),
  slack: router({
    getLink: protectedProcedure
      .input(GetProjectSlackLinkSchema)
      .query(({ input, ctx }) =>
        getProjectSlackLink({
          projectId: input.projectId,
          userId: ctx.session.user.id,
        }),
      ),
    listChannels: protectedProcedure.query(async ({ ctx }) =>
      listSlackChannels({
        userId: ctx.session.user.id,
        headers: await headers(),
      }),
    ),
    linkChannel: protectedProcedure
      .input(LinkSlackChannelSchema)
      .use(enforceFeature("slackIntegration"))
      .mutation(({ input, ctx }) =>
        linkSlackChannel({
          projectId: input.projectId,
          channelId: input.channelId,
          channelName: input.channelName,
          userId: ctx.session.user.id,
        }),
      ),
    updateLink: protectedProcedure
      .input(UpdateProjectSlackLinkSchema)
      .use(enforceFeature("slackIntegration"))
      .mutation(({ input, ctx }) =>
        updateProjectSlackLink({
          projectId: input.projectId,
          enabled: input.enabled,
          userId: ctx.session.user.id,
        }),
      ),
  }),
  extraOrigins: router({
    update: protectedProcedure
      .input(UpdateProjectExtraOriginsSchema)
      .mutation(({ input, ctx }) =>
        updateProject({
          projectId: input.projectId,
          extraOrigins: input.extraOrigins,
          actor: { kind: "user", userId: ctx.session.user.id },
        }),
      ),
  }),
  openOrigins: router({
    update: protectedProcedure
      .input(UpdateProjectOpenOriginsSchema)
      .mutation(({ input, ctx }) =>
        updateProject({
          projectId: input.projectId,
          openOrigins: input.openOrigins,
          actor: { kind: "user", userId: ctx.session.user.id },
        }),
      ),
  }),
  // Read by any Member; the service lets an owner or admin change them.
  reviewerSettings: router({
    get: protectedProcedure
      .input(GetProjectReviewerSettingsSchema)
      .query(({ input, ctx }) =>
        getProjectReviewerSettings({
          projectId: input.projectId,
          userId: ctx.session.user.id,
        }),
      ),
    update: protectedProcedure
      .input(UpdateProjectReviewerSettingsSchema)
      .mutation(({ input, ctx }) =>
        updateProject({
          projectId: input.projectId,
          sharedReview: input.sharedReview,
          notifyReviewerOnReply: input.notifyReviewerOnReply,
          notifyReviewerOnResolved: input.notifyReviewerOnResolved,
          actor: { kind: "user", userId: ctx.session.user.id },
        }),
      ),
  }),
});
