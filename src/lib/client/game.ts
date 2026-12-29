/** Ask the server for a game pass (limits games per browser per day; see lib/server/pass.ts). */
export async function requestGame(): Promise<{ ok: true; gamesLeft: number } | { ok: false; message: string; limit: boolean }> {
  try {
    const res = await fetch("/api/game", { method: "POST" });
    const data = (await res.json().catch(() => ({}))) as { error?: string; gamesLeft?: number; code?: string };
    if (res.ok) return { ok: true, gamesLeft: data.gamesLeft ?? 0 };
    return { ok: false, message: data.error ?? "Couldn't start a game. Try again in a minute.", limit: data.code === "limit" };
  } catch {
    return { ok: false, message: "Couldn't reach Antu. Check your internet and try again.", limit: false };
  }
}
