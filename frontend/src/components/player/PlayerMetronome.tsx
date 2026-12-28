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
      try {
        await metronomeService.initializeAudioContext();
        setAudioContextReady(true);
        toast.dismiss(AUDIO_CONTEXT_INIT_TOAST_ID);
      } catch (error) {
        console.warn("Failed to initialize audio context", error);
        if (showToastOnError) {
          toast.error(t("metronome.audioNotReady.title"), {
            id: AUDIO_CONTEXT_INIT_TOAST_ID,
            description: t("metronome.audioNotReady.description"),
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
                  });
              },
            },
          });
        }
      }
    },
    [setAudioContextReady, t],
  );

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
            sectionPosition: timing.sectionPosition,
            startTimeMs,
            initialDelayMs: startTimeMs - Date.now(),
            durationMs: timing.durationMs,
            repeatIndex: timing.repeatIndex,
            repeatCount: timing.repeatCount,
            willRepeat: timing.willRepeat,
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
            sectionPosition: currentTiming.sectionPosition,
            startTimeMs,
            initialDelayMs: startTimeMs - Date.now(),
            durationMs: currentTiming.durationMs,
            repeatIndex: currentTiming.repeatIndex,
            repeatCount: currentTiming.repeatCount,
            willRepeat: currentTiming.willRepeat,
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
  const bpm = visibleActiveBeat?.bpm ?? idleBpm;
  const effectiveBpm = Math.round(bpm * tempoMultiplier);

  const statusBarParts = [
    `${numerator}/${denominator}`,
    t("metronome.bpm", { bpm: effectiveBpm }),
    visibleActiveBeat?.isCountIn
      ? t("metronome.countIn")
      : t("metronome.bar", {
          current: visibleActiveBeat?.bar ?? idleBar,
          total: structure.totalBars,
        }),
  ];

  if (
    visibleActiveBeat &&
    !visibleActiveBeat.isCountIn &&
    (visibleActiveBeat.willRepeat || visibleActiveBeat.passCount > 1)
  ) {
    statusBarParts.push(
      t("metronome.repeat", {
        current: visibleActiveBeat.passIndex + 1,
        total: visibleActiveBeat.passCount,
      }),
    );
  }

  const flashAnimationDuration = Math.min(
    (60000 / bpm / tempoMultiplier) * 0.7,
    200,
  ).toFixed(0);

  const beatSlots = Array.from({ length: numerator }, (_, idx) => idx);

  return (
    <div className="flex items-center gap-4 justify-center flex-wrap">
      <div className="flex items-center gap-2 text-sm text-muted-foreground flex-wrap justify-center">
        {statusBarParts.join(" · ")}
      </div>
      <span>·</span>
      <div
        className="flex items-center gap-2 flex-wrap"
        style={
          {
            "--metronome-animation-duration": `${flashAnimationDuration}ms`,
          } as CSSProperties
        }
      >
        {beatSlots.map((beatIndex) => {
          const isActive = visibleActiveBeat?.beatIndex === beatIndex;
          const activeClasses = isActive
            ? "metronome-beat metronome-beat-active"
            : "metronome-beat";
          return (
            <div
              key={`beat-${beatIndex}`}
              className={`w-3 h-3 rounded-sm transition-transform duration-100 ${activeClasses}`}
            />
          );
        })}
      </div>
    </div>
  );
}
