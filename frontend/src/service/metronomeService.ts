/*
 * (C) 2026. - Rafael Urben
 */

import { toast } from "sonner";
import type { PlayerPlaylistItem } from "../interfaces/player/playerPlaylistItem.ts";
import type { SoundName } from "@/interfaces/player/soundName.ts";
import { SOUND_FILES } from "@/data/soundFiles.ts";

const AUDIO_RESUME_TIMEOUT_MS = 500;
const PAST_BEAT_TOLERANCE_SEC = 0.05;

export class MetronomeService {
  private readonly audioContext: AudioContext;
  private readonly soundsMap: Partial<Record<SoundName, AudioBuffer>> = {};
  private readonly stateListeners = new Set<
    (state: AudioContextState) => void
  >();
  private gestureListenersAttached = false;

  private readonly handleUserGesture = () => {
    if (this.audioContext.state === "running") {
      this.detachUserGestureListeners();
      return;
    }
    this.unlockAudioContext();
  };

  constructor(audioContext?: AudioContext) {
    try {
      this.audioContext = audioContext ?? new AudioContext();
      this.audioContext.addEventListener("statechange", () => {
        const state = this.audioContext.state;
        console.log(`AudioContext state changed: ${state}`);
        if (state === "running") {
          this.detachUserGestureListeners();
        } else {
          this.attachUserGestureListeners();
        }
        this.stateListeners.forEach((listener) => {
          listener(state);
        });
      });
    } catch (error) {
      toast.error("Web Audio API is not supported in this browser");
      throw new Error(
        "Failed to initialize AudioContext: Web Audio API is not supported",
        { cause: error },
      );
    }

    if (this.audioContext.state !== "running") {
      this.attachUserGestureListeners();
    }

    for (const [name, url] of Object.entries(SOUND_FILES)) {
      void this.loadSound(url)
        .then((buffer) => {
          this.soundsMap[name as SoundName] = buffer;
        })
        .catch((error: unknown) => {
          console.error(`Failed to load metronome sound ${name}:`, error);
        });
    }

    // Fix for iOS/iPadOS not playing if mute switch is on
    if (
      typeof navigator !== "undefined" &&
      /iP(ad|od|hone)/i.test(navigator.userAgent) &&
      "audioSession" in navigator
    ) {
      console.log("Applying iOS fix for audio playback");
      // @ts-expect-error - audioSession is not yet in TypeScript lib.dom.d.ts
      navigator.audioSession.type = "playback";
    }
  }

  private attachUserGestureListeners() {
    if (this.gestureListenersAttached || typeof window === "undefined") {
      return;
    }
    this.gestureListenersAttached = true;
    window.addEventListener("pointerdown", this.handleUserGesture, {
      passive: true,
    });
    window.addEventListener("keydown", this.handleUserGesture, {
      passive: true,
    });
  }

  private detachUserGestureListeners() {
    if (!this.gestureListenersAttached || typeof window === "undefined") {
      return;
    }
    this.gestureListenersAttached = false;
    window.removeEventListener("pointerdown", this.handleUserGesture);
    window.removeEventListener("keydown", this.handleUserGesture);
  }

  private unlockAudioContext() {
    try {
      void this.audioContext.resume();
      // Play a silent 1-sample buffer to unlock WebAudio on Safari/WebKit
      const silentBuffer = this.audioContext.createBuffer(1, 1, 22050);
      const source = this.audioContext.createBufferSource();
      source.buffer = silentBuffer;
      source.connect(this.audioContext.destination);
      source.start(0);
    } catch {
      // Ignore unlock errors; resume() state will be checked separately
    }
  }

  private async loadSound(url: string): Promise<AudioBuffer> {
    const audioContext = this.audioContext;

    return fetch(url)
      .then((response) => {
        if (!response.ok) {
          throw new Error(
            `Failed to load sound ${url}: ${String(response.status)} ${response.statusText}`,
          );
        }

        return response.arrayBuffer();
      })
      .then((arrayBuffer) => audioContext.decodeAudioData(arrayBuffer));
  }

  /**
   * Play a sound and return the created source.
   */
  private playSound(buffer: AudioBuffer, time: number, gainValue = 1) {
    const source = this.audioContext.createBufferSource();
    const gainNode = this.audioContext.createGain();

    source.buffer = buffer;
    gainNode.gain.value = gainValue;

    source.connect(gainNode);
    gainNode.connect(this.audioContext.destination);
    source.start(time);

    return source;
  }

  private playMetronomePlaylistInternalTime(
    items: PlayerPlaylistItem[],
    startTime: number,
  ) {
    const sources: AudioBufferSourceNode[] = [];
    let scheduledTime = startTime;
    const now = this.audioContext.currentTime;
    for (const item of items) {
      // Ignore playback in the past and silent beats
      if (
        item.sound !== null &&
        item.gain > 0 &&
        scheduledTime >= now - PAST_BEAT_TOLERANCE_SEC
      ) {
        const buffer = this.soundsMap[item.sound];
        if (buffer) {
          sources.push(
            this.playSound(buffer, Math.max(scheduledTime, now), item.gain),
          );
        }
      }
      scheduledTime += item.duration;
    }

    return () => {
      sources.forEach((source) => {
        try {
          source.stop();
        } catch {
          // Ignore sources that already ended or were never started
        }
      });
    };
  }

  public isAudioContextRunning(): boolean {
    return this.audioContext.state === "running";
  }

  public subscribeAudioState(
    listener: (state: AudioContextState) => void,
  ): () => void {
    this.stateListeners.add(listener);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  public async initializeAudioContext(): Promise<void> {
    if (this.audioContext.state === "running") {
      console.debug("AudioContext is already running");
      return;
    }

    return new Promise<void>((resolve, reject) => {
      let settled = false;

      const onStateChange = () => {
        if (this.audioContext.state === "running") {
          finish();
        }
      };

      const timeoutId = setTimeout(() => {
        console.debug("AudioContext state: ", this.audioContext.state);
        if (this.audioContext.state === "running") {
          finish();
        } else {
          finish(new Error("AudioContext still not ready..."));
        }
      }, AUDIO_RESUME_TIMEOUT_MS);

      const finish = (error?: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        this.audioContext.removeEventListener("statechange", onStateChange);
        if (error) {
          reject(error);
        } else {
          resolve();
        }
      };

      this.audioContext.addEventListener("statechange", onStateChange);

      console.debug("Resuming AudioContext...");
      this.unlockAudioContext();

      // Resume may resolve immediately if user activation is present, or stay pending if blocked by autoplay policy
      void this.audioContext
        .resume()
        .then(() => {
          if (this.audioContext.state === "running") {
            finish();
          }
        })
        .catch((error: unknown) => {
          console.debug("AudioContext.resume() rejected:", error);
        });
    });
  }

  /**
   * Play a metronome playlist.
   * @param items the playlist
   * @param scheduledStart when the playback is/was scheduled to start
   * @returns a function to call in order to stop playback
   */
  public playMetronomePlaylist(
    items: PlayerPlaylistItem[],
    scheduledStart: Date,
  ) {
    if (this.audioContext.state !== "running") {
      void this.audioContext.resume();
    }

    const timeDiff = scheduledStart.getTime() - Date.now();

    return this.playMetronomePlaylistInternalTime(
      items,
      this.audioContext.currentTime + timeDiff / 1000,
    );
  }
}

export const metronomeService = new MetronomeService();
console.debug("MetronomeService initialized", metronomeService);
