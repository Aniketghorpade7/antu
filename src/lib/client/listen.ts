/**
 * Hands-free listening for one turn: record from an already-open mic stream and stop
 * by itself when the singing ends. No taps needed (stranger test, Dec 27: "too much input").
 *
 * Voice activity detection is a simple RMS gate on a Web Audio AnalyserNode:
 *  - calibrate the room's noise floor for ~300 ms,
 *  - "singing started" once the level stays above the gate for ~200 ms,
 *  - stop after `silenceMs` below the gate (default 1.6 s, forgiving for breaths),
 *  - give up if nobody starts within `startTimeoutMs`, cap singing at `maxSingMs`.
 * The pure decision logic lives in `VadState` so it can be unit-tested without a mic.
 */

export interface VadConfig {
  calibrateMs: number;
  minGate: number; // absolute floor for the RMS gate (0..1)
  gateFactor: number; // gate = max(minGate, noiseFloor * gateFactor)
  startHoldMs: number; // time above the gate before we call it singing
  silenceMs: number; // time below the gate after singing to stop
  startTimeoutMs: number;
  maxSingMs: number;
}

export const DEFAULT_VAD: VadConfig = {
  calibrateMs: 300,
  minGate: 0.02,
  gateFactor: 2.5,
  startHoldMs: 200,
  silenceMs: 1600,
  startTimeoutMs: 10_000,
  maxSingMs: 20_000,
};

export type VadEvent = "none" | "started" | "stop-silence" | "stop-max" | "stop-no-start";

/** Feed it (time, level) samples; it says when singing starts and when to stop. Pure. */
export class VadState {
  private t0: number | null = null;
  private floorSum = 0;
  private floorN = 0;
  gate = 0;
  started = false;
  startedAt = 0;
  private aboveSince: number | null = null;
  private belowSince: number | null = null;

  constructor(private cfg: VadConfig = DEFAULT_VAD) {}

  push(t: number, level: number): VadEvent {
    this.t0 ??= t;
    const age = t - this.t0;
    if (age < this.cfg.calibrateMs) {
      this.floorSum += level;
      this.floorN += 1;
      return "none";
    }
    if (!this.gate) this.gate = Math.max(this.cfg.minGate, (this.floorSum / Math.max(1, this.floorN)) * this.cfg.gateFactor);
    const loud = level >= this.gate;

    if (!this.started) {
      if (loud) {
        this.aboveSince ??= t;
        if (t - this.aboveSince >= this.cfg.startHoldMs) {
          this.started = true;
          this.startedAt = this.aboveSince;
          return "started";
        }
      } else this.aboveSince = null;
      return age >= this.cfg.startTimeoutMs ? "stop-no-start" : "none";
    }

    if (t - this.startedAt >= this.cfg.maxSingMs) return "stop-max";
    if (loud) this.belowSince = null;
    else {
      this.belowSince ??= t;
      if (t - this.belowSince >= this.cfg.silenceMs) return "stop-silence";
    }
    return "none";
  }
}

export interface Listening {
  /** Resolves when recording stops; `sang` is false if nobody started singing. */
  result: Promise<{ blob: Blob; mime: string; sang: boolean }>;
  /** Manual "Done singing". */
  stop: () => void;
}

/**
 * Record one sung line from `stream`. `onLevel` gets 0..1 for the meter, `onStart` fires
 * when singing is detected (the UI switches its clock from "start" to "sing").
 */
export function listenOnce(
  stream: MediaStream,
  ctx: AudioContext,
  opts: { onLevel?: (l: number) => void; onStart?: () => void; cfg?: VadConfig } = {},
): Listening {
  const vad = new VadState(opts.cfg ?? DEFAULT_VAD);
  const rec = new MediaRecorder(stream);
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);

  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  source.connect(analyser);
  const buf = new Float32Array(analyser.fftSize);

  let timer: ReturnType<typeof setInterval> | null = null;
  let finished = false;

  const result = new Promise<{ blob: Blob; mime: string; sang: boolean }>((resolve) => {
    rec.onstop = () => {
      if (timer) clearInterval(timer);
      source.disconnect();
      resolve({ blob: new Blob(chunks, { type: rec.mimeType }), mime: rec.mimeType, sang: vad.started });
    };
  });

  const stop = () => {
    if (finished) return;
    finished = true;
    if (rec.state === "recording") rec.stop();
  };

  void ctx.resume().catch(() => {});
  rec.start(250);
  timer = setInterval(() => {
    analyser.getFloatTimeDomainData(buf);
    let sum = 0;
    for (const v of buf) sum += v * v;
    const rms = Math.sqrt(sum / buf.length);
    opts.onLevel?.(Math.min(1, rms / 0.25));
    const ev = vad.push(performance.now(), rms);
    if (ev === "started") opts.onStart?.();
    else if (ev !== "none") stop();
  }, 50);

  return { result, stop };
}
