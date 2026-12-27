/**
 * Browser audio helpers for phones and laptops.
 * - One shared <audio> element, "unlocked" by a tap: mobile Safari/Chrome only allow
 *   programmatic playback on an element that has played after a user gesture.
 * - speak() can never hang: it resolves on ended/error/pause or a timeout.
 * - Mic errors become plain advice instead of a raw DOMException.
 */

let voice: HTMLAudioElement | null = null;
const SILENT_WAV = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

/** Call inside a tap/click handler, before any await. */
export function unlockAudio() {
  voice ??= new Audio();
  voice.src = SILENT_WAV;
  voice.play().catch(() => {});
}

export async function speak(text: string): Promise<void> {
  try {
    const res = await fetch("/api/tts", { method: "POST", body: JSON.stringify({ text }) });
    if (!res.ok) return;
    const url = URL.createObjectURL(await res.blob());
    voice ??= new Audio();
    const el = voice;
    el.src = url;
    await new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        el.onended = el.onerror = el.onpause = null;
        URL.revokeObjectURL(url);
        resolve();
      };
      // Watchdog: if the phone blocks or interrupts audio, never leave the game stuck.
      let timer = setTimeout(finish, 15000);
      el.onloadedmetadata = () => {
        if (Number.isFinite(el.duration)) {
          clearTimeout(timer);
          timer = setTimeout(finish, el.duration * 1000 + 1500);
        }
      };
      el.onended = el.onerror = el.onpause = finish;
      el.play().catch(finish);
    });
  } catch {
    /* voice is best-effort; the text is always on screen */
  }
}

export type MicCheck = { ok: true } | { ok: false; message: string };

export function micErrorMessage(e: unknown): string {
  const name = (e as { name?: string })?.name ?? "";
  if (name === "NotAllowedError" || name === "SecurityError")
    return "Microphone is blocked for this site. Tap the lock/settings icon next to the address → Permissions → Microphone → Allow, then reload.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No microphone found on this device.";
  if (name === "NotReadableError") return "The microphone is busy in another app (call, recorder?). Close it and try again.";
  return `Microphone unavailable (${name || (e as Error)?.message || "unknown"}).`;
}

/** Ask for mic permission now (shows the browser prompt). Releases the mic right away. */
export async function checkMic(): Promise<MicCheck> {
  if (!navigator.mediaDevices?.getUserMedia)
    return {
      ok: false,
      message: "This browser can't use the microphone. In-app browsers (WhatsApp, Instagram, X) block it: open the link in Chrome or Safari.",
    };
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
    return { ok: true };
  } catch (e) {
    return { ok: false, message: micErrorMessage(e) };
  }
}

/** File name whose extension matches what the browser actually recorded (iPhone = mp4). */
export function recordingName(mime: string): string {
  if (mime.includes("mp4") || mime.includes("aac")) return "line.m4a";
  if (mime.includes("ogg")) return "line.ogg";
  return "line.webm";
}
