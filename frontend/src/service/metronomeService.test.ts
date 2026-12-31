/*
 * (C) 2026. - Rafael Urben
 */
import { describe, expect, it, vi, beforeEach } from "vitest";

vi.hoisted(() => {
  class StubAudioContext extends EventTarget {
    public state: AudioContextState = "suspended";
    public currentTime = 0;
    public destination = {};
    public resume() {
      return Promise.resolve();
    }
    public decodeAudioData() {
      return Promise.resolve({});
    }
    public createBuffer() {
      return {};
    }
    public createBufferSource() {
      return {
        buffer: null,
        connect: () => undefined,
        start: () => undefined,
        stop: () => undefined,
      };
    }
    public createGain() {
      return {
        gain: { value: 1 },
        connect: () => undefined,
      };
    }
  }
  if (typeof globalThis.AudioContext === "undefined") {
    globalThis.AudioContext =
      StubAudioContext as unknown as typeof AudioContext;
  }
});

import { MetronomeService } from "@/service/metronomeService.ts";

class FakeAudioContext extends EventTarget {
  public state: AudioContextState;
  public currentTime = 0;
  public destination = {} as AudioDestinationNode;
  public resume = vi.fn<() => Promise<void>>(() => Promise.resolve());
  public decodeAudioData = vi.fn<() => Promise<AudioBuffer>>(() =>
    Promise.resolve({} as AudioBuffer),
  );
  public createBuffer = vi.fn(() => ({}) as AudioBuffer);
  public createBufferSource = vi.fn(
    () =>
      ({
        buffer: null,
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      }) as unknown as AudioBufferSourceNode,
  );
  public createGain = vi.fn(
    () =>
      ({
        gain: { value: 1 },
        connect: vi.fn(),
      }) as unknown as GainNode,
  );

  constructor(initialState: AudioContextState) {
    super();
    this.state = initialState;
  }

  public setState(nextState: AudioContextState) {
    this.state = nextState;
    this.dispatchEvent(new Event("statechange"));
  }
}

describe("MetronomeService", () => {
  beforeEach(() => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
    } as Response);
  });

  it("resolves initializeAudioContext immediately when AudioContext is already running", async () => {
    const fakeCtx = new FakeAudioContext("running");
    const service = new MetronomeService(fakeCtx as unknown as AudioContext);

    await expect(service.initializeAudioContext()).resolves.toBeUndefined();
    expect(service.isAudioContextRunning()).toBe(true);
    expect(fakeCtx.resume).not.toHaveBeenCalled();
  });

  it("resumes suspended AudioContext and resolves when it transitions to running", async () => {
    const fakeCtx = new FakeAudioContext("suspended");
    fakeCtx.resume.mockImplementation(() => {
      fakeCtx.setState("running");
      return Promise.resolve();
    });
    const service = new MetronomeService(fakeCtx as unknown as AudioContext);

    await expect(service.initializeAudioContext()).resolves.toBeUndefined();
    expect(fakeCtx.resume).toHaveBeenCalled();
    expect(service.isAudioContextRunning()).toBe(true);
  });

  it("rejects initializeAudioContext when AudioContext remains suspended past timeout", async () => {
    vi.useFakeTimers();
    const fakeCtx = new FakeAudioContext("suspended");
    fakeCtx.resume.mockImplementation(
      () =>
        new Promise<void>(() => {
          // Stays pending when blocked by autoplay policy
        }),
    );
    const service = new MetronomeService(fakeCtx as unknown as AudioContext);

    const initPromise = service.initializeAudioContext();
    const rejectionExpectation = expect(initPromise).rejects.toThrow(
      "AudioContext still not ready...",
    );

    await vi.advanceTimersByTimeAsync(600);
    await rejectionExpectation;
  });

  it("notifies state subscribers when AudioContext state changes", () => {
    const fakeCtx = new FakeAudioContext("suspended");
    const service = new MetronomeService(fakeCtx as unknown as AudioContext);
    const listener = vi.fn();
    const unsubscribe = service.subscribeAudioState(listener);

    fakeCtx.setState("running");
    fakeCtx.setState("suspended");

    expect(listener).toHaveBeenNthCalledWith(1, "running");
    expect(listener).toHaveBeenNthCalledWith(2, "suspended");

    unsubscribe();
    fakeCtx.setState("running");
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
