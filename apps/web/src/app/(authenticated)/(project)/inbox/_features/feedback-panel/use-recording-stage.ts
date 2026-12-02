import { isPlayPauseShortcut } from "@/app/_domains/video/_helpers/is-play-pause-shortcut";
import { readRecordingFile } from "@/app/_domains/feedback/_helpers/read-recording-file";
import {
  buildDashboardMessage,
  type DashboardMessage,
  parsePlayerMessage,
} from "@/app/_domains/feedback/_helpers/recording-player-protocol";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useReducer,
  useRef,
  useState,
} from "react";
import {
  answerPlayerMessage,
  INITIAL_RECORDING_STAGE,
  isSelectionFrameShown,
  RECORDING_HANDSHAKE_TIMEOUT_MS,
  type RecordingFile,
  type RecordingSpeed,
  reduceRecordingStage,
  seekRecording,
  togglePlayback,
  viewRecordingStage,
} from "../../_helpers/recording-stage";
import { useRecordingVoice } from "./use-recording-voice";

/**
 * The dashboard's side of the player document (ADR-0023): it fetches and
 * reads the Recording file, hands the events to the framed player and folds
 * the player's answers into the stage. The replayer itself only ever runs in
 * the frame. A narrated Recording's voice follows the stage's playhead.
 */
export function useRecordingStage(feedbackId: string) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [speed, setSpeedState] = useState<RecordingSpeed>(1);
  const [stage, dispatch] = useReducer(
    reduceRecordingStage,
    INITIAL_RECORDING_STAGE,
  );
  // The same query the file query awaits, so the form is known before the
  // player document can answer.
  const { data: playback } = useQuery(
    trpc.authenticated.projects.feedback.getRecordingPlayback.queryOptions({
      feedbackId,
    }),
  );
  const form = playback?.form ?? "automatic";

  // A file that cannot be fetched or read resolves with its cause, never
  // throws, since every cause leads to the same notice.
  const fileQuery = useQuery({
    queryKey: ["recording-events", feedbackId],
    queryFn: async (): Promise<RecordingFile> => {
      try {
        const playback = await queryClient.fetchQuery(
          trpc.authenticated.projects.feedback.getRecordingPlayback.queryOptions(
            { feedbackId },
          ),
        );
        if (!playback.readable) {
          return { readable: false, cause: "unreadable-on-server" };
        }
        const response = await fetch(`/api/feedback/${feedbackId}/recording`);
        if (!response.ok) return { readable: false, cause: "not-fetched" };
        const file = await readRecordingFile({
          file: await response.arrayBuffer(),
          formatVersion: playback.formatVersion,
        });
        return file.readable ? file : { readable: false, cause: file.reason };
      } catch {
        return { readable: false, cause: "not-fetched" };
      }
    },
    // The file is fixed at creation; it is read once per opening.
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });
  const file = fileQuery.data;
  const events = file?.readable ? file.events : null;
  const view = viewRecordingStage(file, stage);

  const post = useCallback((message: DashboardMessage) => {
    frameRef.current?.contentWindow?.postMessage(
      buildDashboardMessage(message),
      window.location.origin,
    );
  }, []);

  useEffect(() => {
    const frame = frameRef.current;
    if (!events || !frame) return;
    let loadSent = false;

    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      if (!frame || event.source !== frame.contentWindow) return;
      const message = parsePlayerMessage(event.data);
      if (!message) return;

      if (message.type === "ready" && !loadSent && events) {
        loadSent = true;
        post({ type: "load", events });
      }
      answerPlayerMessage(message, form).forEach(post);
      dispatch(message);
    }

    window.addEventListener("message", onMessage);
    // Either side may be ready first: the player answers this with `ready`.
    post({ type: "listening" });
    const timeout = window.setTimeout(() => {
      dispatch({ type: "handshakeTimeout" });
    }, RECORDING_HANDSHAKE_TIMEOUT_MS);
    return () => {
      window.removeEventListener("message", onMessage);
      window.clearTimeout(timeout);
    };
  }, [events, form, post]);

  const voice = useRecordingVoice({
    feedbackId,
    voice: playback?.voice ?? null,
    startedAt: playback?.startedAt ?? null,
    isStagePlayable: view.status !== "unplayable",
    time: stage.time,
    state: stage.state,
    speed,
  });

  const toggle = () => {
    const messages = togglePlayback(stage);
    if (!messages.some((message) => message.type === "play")) {
      messages.forEach(post);
      return;
    }
    // Waits for the voice, so the first second is not the replay alone.
    const seek = messages.find((message) => message.type === "seek");
    void voice
      .prepareToPlay(seek?.type === "seek" ? seek.time : stage.time)
      .then(() => messages.forEach(post));
  };
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    // The player fills a dialog, which would otherwise keep Space for itself.
    const surface = frameRef.current?.closest('[role="dialog"]') ?? null;
    if (!isPlayPauseShortcut(event, { surface })) return;
    // Also keeps Space from clicking a focused button.
    event.preventDefault();
    toggle();
  });

  useEffect(() => {
    if (!events) return;
    // Capture runs before React's handlers, which sit on the root.
    document.addEventListener("keydown", onKeyDown, { capture: true });
    return () =>
      document.removeEventListener("keydown", onKeyDown, { capture: true });
  }, [events]);

  return {
    frameRef,
    events,
    form,
    status: view.status,
    areControlsEnabled: view.areControlsEnabled,
    isResourceNoticeShown: view.isResourceNoticeShown,
    state: stage.state,
    time: stage.time,
    duration: stage.duration,
    isOnSelectionInstant: isSelectionFrameShown(stage),
    speed,
    audioRef: voice.audioRef,
    audioSrc: voice.audioSrc,
    onAudioError: voice.onAudioError,
    voiceNotice: voice.notice,
    togglePlayback: toggle,
    seek: (time: number) => seekRecording(stage, time).forEach(post),
    setSpeed: (next: RecordingSpeed) => {
      setSpeedState(next);
      // A speed set before the Recording has loaded applies once it has.
      post({ type: "speed", speed: next });
    },
  };
}
