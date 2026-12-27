/*
 * (C) 2026. - Rafael Urben
 */

export default interface PlaybackStateChangedPayload {
  playing: boolean;
  lastPlayBar: number | null;
  lastPlayTimestamp: string | null;
  tempoMultiplier: number;
  countIn: boolean;
}
