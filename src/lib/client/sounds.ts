/**
 * Party sound cues, synthesised with Web Audio: no files, no network, no credits.
 * Kept short and quiet so they never cover Antu's voice; cues are not played while a team sings
 * (the mic would record them), except soft ticks before anyone has started.
 */
import { getAudioContext } from "./media";

interface Note {
  freq: number; // Hz (end frequency if `to` is set)
  to?: number; // glide to this frequency
  at: number; // start, seconds from now
  dur: number;
  gain: number;
  wave: OscillatorType;
}

const n = (freq: number, at: number, dur: number, gain = 0.18, wave: OscillatorType = "triangle", to?: number): Note => ({ freq, at, dur, gain, wave, to });

export const CUES = {
  /** your turn: the mic is open */
  go: [n(660, 0, 0.09, 0.12, "sine"), n(990, 0.08, 0.14, 0.12, "sine")],
  /** correct song: bright rising arpeggio */
  correct: [n(523, 0, 0.12), n(659, 0.09, 0.12), n(784, 0.18, 0.14), n(1047, 0.27, 0.35, 0.16)],
  /** miss / repeat / time up: gentle "aww", not a harsh buzzer (it is a family game) */
  miss: [n(392, 0, 0.22, 0.16, "triangle", 370), n(311, 0.22, 0.4, 0.16, "triangle", 262)],
  /** last seconds before a team starts singing */
  tick: [n(1500, 0, 0.035, 0.08, "square")],
  /** winner */
  fanfare: [n(523, 0, 0.14), n(523, 0.15, 0.1), n(523, 0.27, 0.1), n(659, 0.4, 0.25), n(784, 0.66, 0.2), n(1047, 0.88, 0.6, 0.2)],
} satisfies Record<string, Note[]>;

export type Cue = keyof typeof CUES;

let muted = false;
export const setMuted = (m: boolean) => void (muted = m);
export const isMuted = () => muted;

export function playCue(cue: Cue) {
  if (muted) return;
  try {
    const ctx = getAudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    const t0 = ctx.currentTime + 0.02;
    for (const note of CUES[cue]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = note.wave;
      osc.frequency.setValueAtTime(note.freq, t0 + note.at);
      if (note.to) osc.frequency.exponentialRampToValueAtTime(note.to, t0 + note.at + note.dur);
      // quick attack, smooth release: no clicks
      g.gain.setValueAtTime(0.0001, t0 + note.at);
      g.gain.exponentialRampToValueAtTime(note.gain, t0 + note.at + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + note.at + note.dur);
      osc.connect(g).connect(ctx.destination);
      osc.start(t0 + note.at);
      osc.stop(t0 + note.at + note.dur + 0.05);
    }
  } catch {
    /* sound is a nicety: never break the game over it */
  }
}

/** True when the countdown just crossed 3, 2 or 1 seconds left. */
export function tickDue(prevLeft: number, left: number): boolean {
  for (const s of [3, 2, 1]) if (prevLeft > s - 1e-9 && left < s) return true;
  return false;
}

/** Wait helper for sequencing a cue before speech. */
export const cueLength = (cue: Cue) => Math.max(...CUES[cue].map((x) => x.at + x.dur)) * 1000;
