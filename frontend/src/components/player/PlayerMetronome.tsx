/*
 * (C) 2026. - Rafael Urben
 */
import {
  type CSSProperties,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { PieceStructureDto } from "@/api/generated/openapi";
import { metronomeService } from "@/service/metronomeService.ts";
import {
  type CompiledBeatTiming,
  compilePlaybackTimeline,
  evaluateBpmAt,
  getMeterAtBar,
  resolveStartBar,
} from "@/service/metronomeUtils.ts";
import type { PlayerSectionState } from "@/interfaces/player/playerSectionState.ts";
import { toast } from "sonner";
import { useMainStore } from "@/zustand/mainStore.ts";
import { useTranslation } from "react-i18next";
import BeatPatternBars from "@/components/BeatPatternBars.tsx";
import BpmDisplay from "@/components/BpmDisplay.tsx";

interface PlayerMetronomeProps {
  playing: boolean;
  lastPlayTimestamp?: string | null;
  lastPlayBar?: number | null;
  tempoMultiplier: number;
  countIn: boolean;
  structure?: PieceStructureDto;
  onSectionStateChange: (override: PlayerSectionState | null) => void;
  onActiveBarChange?: (bar: number | null) => void;
  onPlaybackEnded: (nextBar?: number) => void;
}

const AUDIO_CONTEXT_INIT_TOAST_ID = "room-audio-context-init";

export default function PlayerMetronome({
  playing,
  lastPlayTimestamp,
  lastPlayBar,
  tempoMultiplier,
  countIn,
  structure,
  onSectionStateChange,
  onActiveBarChange,
  onPlaybackEnded,
}: Readonly<PlayerMetronomeProps>) {
  const { t } = useTranslation("player");
  const audioContextReady = useMainStore((state) => state.audioContextReady);
  const showMetronome = useMainStore((state) => state.showMetronome);
  const setAudioContextReady = useMainStore(
    (state) => state.setAudioContextReady,
  );

  const initializeAudioContext = useCallback(
    async (showToastOnError: boolean) => {
      const showToast = (blockedAfterClick: boolean) => {
        toast.error(t("metronome.audioNotReady.title"), {
          id: AUDIO_CONTEXT_INIT_TOAST_ID,
          description: blockedAfterClick
            ? t("metronome.audioNotReady.blockedDescription")
            : t("metronome.audioNotReady.description"),
          closeButton: false,
          dismissible: false,
          duration: Infinity,
          action: {
            label: t("metronome.audioNotReady.enableAction"),
            onClick: () => {
              metronomeService
                .initializeAudioContext()
                .then(() => {
                  setAudioContextReady(true);
                  toast.dismiss(AUDIO_CONTEXT_INIT_TOAST_ID);
                })
                .catch((retryError: unknown) => {
                  console.error(
                    "Failed to initialize audio context",
                    retryError,
                  );
                  showToast(true);
                });
            },
          },
        });
      };

      try {
        await metronomeService.initializeAudioContext();
        setAudioContextReady(true);
        toast.dismiss(AUDIO_CONTEXT_INIT_TOAST_ID);
      } catch (error) {
        console.warn("Failed to initialize audio context", error);
        if (showToastOnError) {
          showToast(false);
        }
      }
    },
    [setAudioContextReady, t],
  );

  useEffect(() => {
    const syncState = (running: boolean) => {
      setAudioContextReady(running);
      if (running) {
        toast.dismiss(AUDIO_CONTEXT_INIT_TOAST_ID);
      }
    };

    if (metronomeService.isAudioContextRunning()) {
      syncState(true);
    }

    return metronomeService.subscribeAudioState((state) => {
      syncState(state === "running");
    });
  }, [setAudioContextReady]);

  useEffect(() => {
    if (!audioContextReady) {
      void initializeAudioContext(true);
    }
  }, [audioContextReady, initializeAudioContext]);

  const compiled = useMemo(
    () =>
      compilePlaybackTimeline(structure, lastPlayBar, tempoMultiplier, countIn),
    [structure, lastPlayBar, tempoMultiplier, countIn],
  );

  const [activeBeat, setActiveBeat] = useState<CompiledBeatTiming | null>(null);

  // Auditive metronome
  useEffect(() => {
    if (!audioContextReady || !playing || compiled.playlist.length === 0) {
      return;
    }

    const playTimestamp = lastPlayTimestamp
      ? new Date(lastPlayTimestamp)
      : new Date();
    const stopMetronome = metronomeService.playMetronomePlaylist(
      compiled.playlist,
      playTimestamp,
    );

    return () => {
      stopMetronome();
    };
  }, [audioContextReady, compiled.playlist, lastPlayTimestamp, playing]);

  // Visual: Section highlighting and automatic playback end
  useEffect(() => {
    if (!playing || compiled.playlist.length === 0) {
      return;
    }

    const playTimestamp = lastPlayTimestamp
      ? new Date(lastPlayTimestamp)
      : new Date();
    const nowMs = Date.now();
    const globalOffsetMs =
      playTimestamp.getTime() - nowMs + compiled.countInDurationMs;
    const timeoutHandles: number[] = [];

    for (const timing of compiled.sectionTimings) {
      const offsetMs = globalOffsetMs + timing.offsetMs;
      if (offsetMs < 0) {
        continue;
      }
      timeoutHandles.push(
        setTimeout(() => {
          const startTimeMs =
            playTimestamp.getTime() +
            compiled.countInDurationMs +
            timing.offsetMs;
          onSectionStateChange({
            sectionId: timing.sectionId,
            sectionPosition: timing.sectionPosition,
            nextSectionId: timing.nextSectionId,
            nextSectionPosition: timing.nextSectionPosition,
            startTimeMs,
            initialDelayMs: startTimeMs - Date.now(),
            durationMs: timing.durationMs,
            repeatIndex: timing.repeatIndex,
            repeatCount: timing.repeatCount,
            willRepeat: timing.willRepeat,
            willPauseAfter: timing.willPauseAfter,
          });
        }, offsetMs),
      );
    }

    const currentTiming = compiled.sectionTimings
      .slice()
      .reverse()
      .find((timing) => globalOffsetMs + timing.offsetMs < 0);
    if (currentTiming) {
      timeoutHandles.push(
        setTimeout(() => {
          const startTimeMs =
            playTimestamp.getTime() +
            compiled.countInDurationMs +
            currentTiming.offsetMs;
          onSectionStateChange({
            sectionId: currentTiming.sectionId,
            sectionPosition: currentTiming.sectionPosition,
            nextSectionId: currentTiming.nextSectionId,
            nextSectionPosition: currentTiming.nextSectionPosition,
            startTimeMs,
            initialDelayMs: startTimeMs - Date.now(),
            durationMs: currentTiming.durationMs,
            repeatIndex: currentTiming.repeatIndex,
            repeatCount: currentTiming.repeatCount,
            willRepeat: currentTiming.willRepeat,
            willPauseAfter: currentTiming.willPauseAfter,
          });
        }, 0),
      );
    }

    timeoutHandles.push(
      setTimeout(() => {
        onPlaybackEnded(compiled.nextBar);
      }, globalOffsetMs + compiled.totalDurationMs),
    );

    return () => {
      timeoutHandles.forEach((handle) => {
        clearTimeout(handle);
      });
      onSectionStateChange(null);
    };
  }, [
    compiled,
    lastPlayTimestamp,
    onPlaybackEnded,
    onSectionStateChange,
    playing,
  ]);

  // Visual: Beat & active bar tracking
  useEffect(() => {
    if (!playing || compiled.beatTimings.length === 0) {
      onActiveBarChange?.(null);
      return;
    }

    const playTimestamp = lastPlayTimestamp
      ? new Date(lastPlayTimestamp)
      : new Date();
    const startOffsetMs = playTimestamp.getTime() - Date.now();
    const timeoutHandles: number[] = [];
    let lastReportedBar: number | null = null;
    const reportBar = (bar: number) => {
      if (bar !== lastReportedBar) {
        lastReportedBar = bar;
        onActiveBarChange?.(bar);
      }
    };

    for (const beat of compiled.beatTimings) {
      const offsetMs = startOffsetMs + beat.offsetMs;
      if (offsetMs <= 0 && offsetMs + beat.durationMs > 0) {
        timeoutHandles.push(
          setTimeout(() => {
            setActiveBeat(beat);
            reportBar(beat.bar);
          }, 0),
        );
        continue;
      }
      if (offsetMs < 0) {
        continue;
      }
      timeoutHandles.push(
        setTimeout(() => {
          setActiveBeat(beat);
          reportBar(beat.bar);
        }, offsetMs),
      );
    }

    return () => {
      timeoutHandles.forEach((handle) => {
        clearTimeout(handle);
      });
      setActiveBeat(null);
      onActiveBarChange?.(null);
    };
  }, [compiled.beatTimings, lastPlayTimestamp, onActiveBarChange, playing]);

  if (!showMetronome || !structure || structure.totalBars <= 0) {
    return null;
  }

  const visibleActiveBeat = playing ? activeBeat : null;
  const idleBar = resolveStartBar(structure, lastPlayBar);
  const idleMeter = getMeterAtBar(idleBar, structure.meterChanges);
  const idleBpm = evaluateBpmAt(
    idleBar,
    1.0,
    structure.meterChanges,
    structure.tempoEvents,
  );

  const numerator = visibleActiveBeat?.numerator ?? idleMeter.numerator;
  const denominator = visibleActiveBeat?.denominator ?? idleMeter.denominator;
  const beatPattern = visibleActiveBeat?.beatPattern ?? idleMeter.beatPattern;
  const bpmDisplayUnit =
    visibleActiveBeat?.bpmDisplayUnit ?? idleMeter.bpmDisplayUnit;
  const bpm = visibleActiveBeat?.bpm ?? idleBpm;
  const effectiveStoredBpm = bpm * tempoMultiplier;

  const barLabel = visibleActiveBeat?.isCountIn
    ? t("metronome.countIn")
    : t("metronome.bar", {
        current: visibleActiveBeat?.bar ?? idleBar,
        total: structure.totalBars,
      });

  const repeatLabel =
    visibleActiveBeat &&
    !visibleActiveBeat.isCountIn &&
    (visibleActiveBeat.willRepeat || visibleActiveBeat.passCount > 1)
      ? t("metronome.repeat", {
          current: visibleActiveBeat.passIndex + 1,
          total: visibleActiveBeat.passCount,
        })
      : null;

  const flashAnimationDuration = Math.min(
    (60000 / bpm / tempoMultiplier) * 0.7,
    200,
  ).toFixed(0);

  return (
    <div className="flex items-center gap-4 justify-center flex-wrap">
      <div className="flex items-center gap-2 text-sm text-muted-foreground flex-wrap justify-center">
        <span>
          {numerator}/{denominator}
        </span>
        <span>·</span>
        <BpmDisplay
          bpm={effectiveStoredBpm}
          denominator={denominator}
          bpmDisplayUnit={bpmDisplayUnit}
        />
        <span>·</span>
        <span>{barLabel}</span>
        {repeatLabel && (
          <>
            <span>·</span>
            <span>{repeatLabel}</span>
          </>
        )}
      </div>
      <span>·</span>
      <BeatPatternBars
        pattern={beatPattern}
        size="live"
        activeBeatIndex={visibleActiveBeat?.beatIndex ?? null}
        style={
          {
            "--metronome-animation-duration": `${flashAnimationDuration}ms`,
          } as CSSProperties
        }
      />
    </div>
  );
}
