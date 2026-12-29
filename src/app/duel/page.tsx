"use client";
/**
 * Day-1 UI: mic → STT → editable "heard" box → judge + opponent → TTS.
 * Timer policy (open design decision, see README): the 8 s clock runs until you
 * STOP recording (or submit typed text); STT latency and tap-to-correct don't count.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { requestGame } from "@/lib/client/game";
import { endKey } from "@/lib/akshara";
import { newGame, TURN_SECONDS, type GameState, type Verdict } from "@/lib/game/engine";

type Phase = "idle" | "turn" | "recording" | "transcribing" | "review" | "thinking" | "over";
const VERDICT_HI: Record<Verdict, string> = {
  ok: "✓ सही",
  repeat: "✗ दोहराया!",
  "wrong-start": "✗ ग़लत अक्षर",
  "not-in-dictionary": "✗ शब्दकोश में नहीं",
  timeout: "✗ समय ख़त्म",
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function Home() {
  const [state, setState] = useState<GameState>(() => newGame());
  const [phase, setPhase] = useState<Phase>("idle");
  const [left, setLeft] = useState(TURN_SECONDS);
  const [heard, setHeard] = useState("");
  const [rawHeard, setRawHeard] = useState("");
  const [line, setLine] = useState("");
  const [error, setError] = useState("");
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);

  const key = state.lastWord ? endKey(state.lastWord) : null;
  const timerRunning = phase === "turn" || phase === "recording";

  const submit = useCallback(
    async (word: string | null) => {
      setPhase("thinking");
      setError("");
      const t0 = Date.now();
      try {
        const res = await fetch("/api/turn", { method: "POST", body: JSON.stringify({ state, word }) });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        setState({ ...data.state, turn: "opponent" }); // show player's result while opponent "thinks"
        if (data.opponent) {
          await sleep(Math.max(0, data.opponent.thinkMs - (Date.now() - t0)));
          setLine(data.opponent.line);
          const tts = await fetch("/api/tts", { method: "POST", body: JSON.stringify({ text: data.opponent.line }) });
          if (tts.ok) {
            const audio = new Audio(URL.createObjectURL(await tts.blob()));
            await audio.play().catch(() => {});
            await new Promise((r) => (audio.onended = r)).catch(() => {});
          }
        }
        setState(data.state);
        setHeard("");
        setRawHeard("");
        setLeft(TURN_SECONDS);
        setPhase(data.state.over ? "over" : "turn");
      } catch (e) {
        setError((e as Error).message);
        setPhase("review");
      }
    },
    [state],
  );

  const stopRecording = useCallback(() => rec.current?.state === "recording" && rec.current.stop(), []);

  // 8-second clock
  useEffect(() => {
    if (!timerRunning) return;
    if (left <= 0) {
      if (phase === "recording") stopRecording(); // got the word out in time; transcribe it
      else void submit(null);
      return;
    }
    const id = setTimeout(() => setLeft((l) => +(l - 0.1).toFixed(1)), 100);
    return () => clearTimeout(id);
  }, [timerRunning, left, phase, stopRecording, submit]);

  async function startRecording() {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunks.current = [];
      mr.ondataavailable = (e) => chunks.current.push(e.data);
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setPhase("transcribing");
        const form = new FormData();
        form.append("audio", new Blob(chunks.current, { type: mr.mimeType }), "turn.webm");
        const res = await fetch("/api/stt", { method: "POST", body: form });
        const data = await res.json();
        if (!res.ok) setError(data.error);
        setHeard(data.word ?? "");
        setRawHeard(data.heard ?? "");
        setPhase("review");
      };
      mr.start();
      rec.current = mr;
      setPhase("recording");
    } catch (e) {
      setError(`Mic unavailable: ${(e as Error).message}. Type your word instead.`);
    }
  }

  async function start() {
    const pass = await requestGame();
    if (!pass.ok) {
      setError(pass.message);
      return;
    }
    setState(newGame());
    setLine("");
    setLeft(TURN_SECONDS);
    setPhase("turn");
  }

  return (
    <main>
      <h1>Antu · अंतु</h1>
      <p className="sub">Say a Hindi word that starts with the shown letter. 8 seconds!</p>

      <div className="bar">
        <span>You {"❤️".repeat(state.lives.player)}</span>
        <span>Antu {"❤️".repeat(state.lives.opponent)}</span>
      </div>

      <div className="key">{key ?? "★"}</div>
      <div className="timer">
        <div style={{ width: `${(left / TURN_SECONDS) * 100}%` }} />
      </div>

      {line && <p>🗣️ {line}</p>}

      {phase === "idle" || phase === "over" ? (
        <div className="row">
          {phase === "over" && <strong>{state.winner === "player" ? "🎉 You win!" : "Antu wins!"}</strong>}
          <button onClick={start}>{phase === "over" ? "Play again" : "Start"}</button>
        </div>
      ) : (
        <>
          <div className="row">
            {phase === "recording" ? (
              <button className="rec" onClick={stopRecording}>■ Stop</button>
            ) : (
              <button onClick={startRecording} disabled={phase !== "turn"}>🎤 Speak</button>
            )}
          </div>
          <div className="row">
            <input
              value={heard}
              onChange={(e) => setHeard(e.target.value)}
              placeholder={phase === "transcribing" ? "सुन रही हूँ…" : "heard / type your word"}
              disabled={phase === "thinking"}
            />
            <button onClick={() => submit(heard)} disabled={!heard.trim() || phase === "thinking" || phase === "recording"}>
              Submit
            </button>
          </div>
          {rawHeard && rawHeard !== heard && <p className="muted">STT heard: “{rawHeard}”</p>}
          {phase === "thinking" && <p className="muted">Antu सोच रही है…</p>}
        </>
      )}
      {error && <p className="bad">{error}</p>}

      <ul className="log">
        {state.history.map((m, i) => (
          <li key={i} className={m.verdict === "ok" ? "ok" : "bad"}>
            {m.by === "player" ? "You" : "Antu"}: {m.word ?? "—"} <span className="muted">{VERDICT_HI[m.verdict]}</span>
          </li>
        ))}
      </ul>
    </main>
  );
}
