"use client";
/**
 * Team mode: teams sing on one shared screen, Antu (neutral host) listens and judges.
 * Flow per turn: Antu announces → 10 s to start → record (max 20 s) → STT → room confirms or
 * fixes what was heard → engine judges → Antu speaks the verdict → host may overrule.
 * All rules live in src/lib/game/team.ts (unit-tested); this file is only UI and audio.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { announceTurn, finale, letterText, overruleLine, verdictLine, welcome } from "@/lib/game/antuLines";
import { newTeamGame, overrule, playTurn, winners, type SungLine, type SongVerdict, type TeamGame } from "@/lib/game/team";
import { checkMic, micErrorMessage, recordingName, speak, unlockAudio } from "@/lib/client/media";

const START_SECONDS = 10;
const SING_SECONDS = 20;
type Phase = "setup" | "speaking" | "ready" | "arming" | "recording" | "transcribing" | "review" | "over";

const VERDICT_LABEL: Record<SongVerdict, string> = {
  ok: "✓ सही",
  "wrong-start": "✗ ग़लत अक्षर",
  repeat: "✗ दोहराया!",
  timeout: "✗ समय ख़त्म",
  "no-line": "✗ सुनाई नहीं दिया",
};

export default function TeamMode() {
  const [names, setNames] = useState(["Jhankaar", "Filmy", "", ""]);
  const [rounds, setRounds] = useState(5);
  const [game, setGame] = useState<TeamGame | null>(null);
  const [phase, setPhase] = useState<Phase>("setup");
  const [left, setLeft] = useState(START_SECONDS);
  const [antuSays, setAntuSays] = useState("");
  const [heard, setHeard] = useState("");
  const [draft, setDraft] = useState<SungLine>({ firstWord: "", lastWord: "" });
  const [error, setError] = useState("");
  const [micNote, setMicNote] = useState(""); // persistent: mic blocked → typed mode
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);

  const say = useCallback(async (text: string) => {
    setAntuSays(text);
    setPhase("speaking");
    await speak(text);
  }, []);

  const startTurn = useCallback(
    async (g: TeamGame) => {
      if (g.over) {
        await say(finale(winners(g)));
        setPhase("over");
        return;
      }
      await say(announceTurn(g.teams[g.turn].name, g.keys));
      setHeard("");
      setError("");
      setDraft({ firstWord: "", lastWord: "" });
      setLeft(START_SECONDS);
      setPhase("ready");
    },
    [say],
  );

  const judge = useCallback(
    async (line: SungLine | null) => {
      if (!game) return;
      const team = game.teams[game.turn].name;
      const keysBefore = game.keys;
      const { game: next, verdict } = playTurn(game, line);
      setGame(next);
      await say(verdictLine(verdict, team, verdict === "ok" ? next.keys : keysBefore));
      await startTurn(next);
    },
    [game, say, startTurn],
  );

  // Countdown for "ready" (time to start singing) and "recording" (time to finish).
  useEffect(() => {
    if (phase !== "ready" && phase !== "recording") return;
    if (left <= 0) {
      if (phase === "recording") rec.current?.stop();
      else void judge(null);
      return;
    }
    const id = setTimeout(() => setLeft((l) => +(l - 0.1).toFixed(1)), 100);
    return () => clearTimeout(id);
  }, [phase, left, judge]);

  async function startRecording() {
    setError("");
    // "arming" pauses the clock: a mic-permission prompt must not eat the team's time.
    setPhase("arming");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunks.current = [];
      mr.ondataavailable = (e) => chunks.current.push(e.data);
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setPhase("transcribing");
        const form = new FormData();
        form.append("audio", new Blob(chunks.current, { type: mr.mimeType }), recordingName(mr.mimeType));
        try {
          const res = await fetch("/api/stt", { method: "POST", body: form });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error);
          setHeard(data.heard ?? "");
          setDraft({ firstWord: data.firstWord ?? "", lastWord: data.lastWord ?? "", opening: data.opening ?? "" });
        } catch (e) {
          setError(`Couldn't transcribe: ${(e as Error).message}. Type the first and last word below.`);
        }
        setPhase("review");
      };
      mr.start();
      rec.current = mr;
      setLeft(SING_SECONDS);
      setPhase("recording");
    } catch (e) {
      setError(`${micErrorMessage(e)} You can type the first and last word instead.`);
      setPhase("review");
    }
  }

  async function begin() {
    unlockAudio(); // must run inside the tap, before any await (mobile autoplay rules)
    try {
      const g = newTeamGame(names, rounds);
      // Ask for the mic now, while the host is looking at the screen, not mid-turn.
      const mic = await checkMic();
      setMicNote(mic.ok ? "" : mic.message + " Until then, type the first and last word of each song.");
      setGame(g);
      setError("");
      await say(welcome(g.teams));
      await startTurn(g);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function doOverrule() {
    if (!game) return;
    const g = overrule(game);
    if (g === game) return;
    setGame(g);
    const nowAccepted = g.history.at(-1)!.verdict === "ok";
    await say(overruleLine(nowAccepted) + (nowAccepted ? ` अगला अक्षर ${letterText(g.keys)}।` : ""));
    if (g.over) setPhase("over");
    else await startTurn(g);
  }

  if (phase === "setup" || !game) {
    return (
      <main>
        <h1>Antu · अंतु</h1>
        <p className="sub">Your AI Antakshari anchor. Teams sing, Antu listens, judges and keeps score.</p>
        <h3>Teams (2–4)</h3>
        {names.map((n, i) => (
          <div className="row" key={i}>
            <input value={n} placeholder={`Team ${i + 1}${i >= 2 ? " (optional)" : ""}`} onChange={(e) => setNames(names.map((x, j) => (j === i ? e.target.value : x)))} />
          </div>
        ))}
        <div className="row">
          <label>
            Rounds:{" "}
            <select value={rounds} onChange={(e) => setRounds(Number(e.target.value))}>
              {[3, 5, 7].map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
        </div>
        <button onClick={begin}>Start Antakshari 🎤</button>
        {error && <p className="bad">{error}</p>}
        <p className="muted">
          One shared screen. Antu never takes sides, and the host can always overrule her. Prefer words? Try the <a href="/duel">word round</a>.
        </p>
      </main>
    );
  }

  const team = game.teams[game.turn];
  const total = phase === "recording" ? SING_SECONDS : START_SECONDS;
  const last = game.history.at(-1);

  return (
    <main className="wide">
      <div className="topbar">
        <strong>Antu · अंतु</strong>
        <span>
          Round {Math.min(game.round, game.rounds)} / {game.rounds}
        </span>
      </div>

      <div className="grid">
        <section className="card">
          {phase === "over" ? (
            <h2>🏆 {winners(game).map((w) => w.name).join(" & ")}</h2>
          ) : (
            <>
              <div className="muted">Now singing</div>
              <h2>{team.name}</h2>
              <div className="letter">{game.keys.length ? game.keys.join(" / ") : "★"}</div>
              <div className="timer">
                <div style={{ width: `${(left / total) * 100}%` }} />
              </div>
              {phase === "ready" && (
                <button className="big" onClick={startRecording}>
                  🎤 Sing now ({Math.ceil(left)}s)
                </button>
              )}
              {phase === "recording" && (
                <button className="big rec" onClick={() => rec.current?.stop()}>
                  ■ Done singing ({Math.ceil(left)}s)
                </button>
              )}
              {phase === "arming" && <p>🎤 Starting the mic…</p>}
              {phase === "transcribing" && <p>🎧 Antu सुन रही है…</p>}
              {phase === "review" && (
                <div className="review">
                  {heard && (
                    <p className="muted">
                      What we heard: <em>{heard}</em>
                    </p>
                  )}
                  <div className="row">
                    <label>
                      First word
                      <input value={draft.firstWord} onChange={(e) => setDraft({ ...draft, firstWord: e.target.value })} />
                    </label>
                    <label>
                      Last word
                      <input value={draft.lastWord} onChange={(e) => setDraft({ ...draft, lastWord: e.target.value })} />
                    </label>
                  </div>
                  <div className="row">
                    <input placeholder="Song title (optional, helps catch repeats)" value={draft.title ?? ""} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
                  </div>
                  <div className="row">
                    <button onClick={() => judge(draft)} disabled={!draft.firstWord.trim() || !draft.lastWord.trim()}>
                      ✓ Confirm
                    </button>
                    <button className="ghost" onClick={() => judge(null)}>
                      ✗ Couldn&apos;t sing
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>

        <aside className="card">
          <h3>Scoreboard</h3>
          {game.teams.map((t, i) => (
            <div key={t.name} className={`score ${i === game.turn && phase !== "over" ? "active" : ""}`}>
              <span>{t.name}</span>
              <strong>{t.score}</strong>
            </div>
          ))}
          {last && (
            <p className="muted">
              Last: {game.teams[last.team].name} {VERDICT_LABEL[last.verdict]}
              {last.overruled ? " (host)" : ""}
            </p>
          )}
        </aside>
      </div>

      {antuSays && (
        <div className="antu">
          <span className="avatar">🎙️</span>
          <span>{antuSays}</span>
        </div>
      )}

      <div className="row">
        <button className="ghost" onClick={doOverrule} disabled={!last?.line || ["speaking", "arming", "recording", "transcribing"].includes(phase)}>
          ⚖️ Overrule last call
        </button>
        {phase === "over" && <button onClick={() => setPhase("setup")}>Play again</button>}
      </div>
      {micNote && <p className="bad">🎤 {micNote}</p>}
      {error && <p className="bad">{error}</p>}
    </main>
  );
}
