/**
 * Browser audio helpers for phones and laptops.
 * - One shared <audio> element, "unlocked" by a tap: mobile Safari/Chrome only allow
 *   programmatic playback on an element that has played after a user gesture.
 * - speak() can never hang: it resolves on ended/error/pause or a timeout.
 * - Mic errors become plain advice instead of a raw DOMException.
 */

let voice: HTMLAudioElement | null = null;
let audioCtx: AudioContext | null = null;

/** Shared AudioContext for the level meter / silence detection (created inside the Start tap). */
export function getAudioContext(): AudioContext {
  audioCtx ??= new AudioContext();
  return audioCtx;
}
const SILENT_WAV = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

/** Call inside a tap/click handler, before any await. */
export function unlockAudio() {
  try {
    void getAudioContext().resume();
  } catch {
    /* no Web Audio: level meter and auto-stop fall back to the Done button and the timer */
  }
  voice ??= new Audio();
  voice.src = SILENT_WAV;
  voice.play().catch(() => {});
}

export async function speak(text: string, lang: "hi" | "mr" = "hi"): Promise<void> {
  try {
    const res = await fetch("/api/tts", { method: "POST", body: JSON.stringify({ text, lang }) });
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

export type MicCheck = { ok: true; stream: MediaStream } | { ok: false; message: string };

/** In-app browsers (Android WebView, Facebook/Instagram/LinkedIn/X/WhatsApp) refuse the mic silently. */
export function isInAppBrowser(ua: string): boolean {
  return /; wv\)|FBAN|FBAV|Instagram|LinkedInApp|Line\/|WhatsApp|Twitter|Snapchat|GSA\//i.test(ua);
}

export function micErrorMessage(e: unknown, ctx: { permission?: string; inApp?: boolean } = {}): string {
  const name = (e as { name?: string })?.name ?? "";
  if (ctx.inApp)
    return "You're in an app's built-in browser, which blocks the microphone. Tap ⋮ (or Share) → \"Open in Chrome/Safari\", then press Start again.";
  if (name === "NotAllowedError" || name === "SecurityError") {
    if (ctx.permission === "denied")
      return "The microphone was blocked for this site earlier. Tap the icon left of the address → Permissions (or Site settings) → Microphone → Allow, then reload.";
    return "The browser refused the microphone without asking. On Android: Settings → Apps → Chrome → Permissions → Microphone → Allow. Then reload and press Start.";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No microphone found on this device.";
  if (name === "NotReadableError") return "The microphone is busy in another app (call, recorder?). Close it and try again.";
  return `Microphone unavailable (${name || (e as Error)?.message || "unknown"}).`;
}

async function permissionState(): Promise<string> {
  try {
    return (await navigator.permissions.query({ name: "microphone" as PermissionName })).state;
  } catch {
    return "unknown";
  }
}

/** Short technical line so a screenshot tells us exactly what happened. */
function diagnostic(e: unknown, permission: string, inApp: boolean): string {
  const ua = navigator.userAgent;
  const browser = ua.match(/(EdgA|SamsungBrowser|Firefox|CriOS|Chrome|Version)\/[\d]+/)?.[0] ?? "unknown";
  return ` [${(e as { name?: string })?.name ?? "no-mediaDevices"} · permission: ${permission} · ${browser}${inApp ? " · in-app" : ""}]`;
}

/** Ask for mic permission now (shows the browser prompt). Keeps the stream open for the whole game. */
export async function checkMic(): Promise<MicCheck> {
  const inApp = isInAppBrowser(navigator.userAgent);
  if (!navigator.mediaDevices?.getUserMedia)
    return {
      ok: false,
      message: (inApp
        ? micErrorMessage(null, { inApp })
        : "This browser can't use the microphone. Open the link in Chrome or Safari.") + diagnostic(null, "n/a", inApp),
    };
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    return { ok: true, stream };
  } catch (e) {
    const permission = await permissionState();
    return { ok: false, message: micErrorMessage(e, { permission, inApp }) + diagnostic(e, permission, inApp) };
  }
}

/** File name whose extension matches what the browser actually recorded (iPhone = mp4). */
export function recordingName(mime: string): string {
  if (mime.includes("mp4") || mime.includes("aac")) return "line.m4a";
  if (mime.includes("ogg")) return "line.ogg";
  return "line.webm";
}
