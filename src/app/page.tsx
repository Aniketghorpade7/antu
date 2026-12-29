"use client";
/**
 * Team mode, hands-free (stranger test, Dec 27: "too much human input").
 * Per turn: Antu announces → mic opens by itself → stops when singing ends → STT + song guess →
 *   clear match: auto-accept (+1, song card) with a short host-overrule window, 0 taps
 *   unsure (wrong start / nothing heard): one card with Fix words · Accept anyway · Miss
 * Rules live in src/lib/game/team.ts (tested); listening in src/lib/client/listen.ts (tested).
 * Layout: one column on phones; stage + scoreboard/playlist sidebar from 900 px up.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { linesFor } from "@/lib/game/antuLines";
import { LANGS, type Lang } from "@/lib/game/language";
import { judgeLine, newTeamGame, overrule, playTurn, winners, type SongVerdict, type SungLine, type TeamGame } from "@/lib/game/team";
import { checkMic, getAudioContext, recordingName, speak, unlockAudio } from "@/lib/client/media";
import { DEFAULT_VAD, listenOnce, type Listening } from "@/lib/client/listen";
import { cueLength, isMuted, playCue, setMuted, tickDue } from "@/lib/client/sounds";
import { requestGame } from "@/lib/client/game";

type Phase = "setup" | "speaking" | "listening" | "thinking" | "result" | "check" | "typing" | "over";

/** Team colours: solid, light tint, dark text. Used on chips, score rows, playlist dots. */
const TEAM_COLORS = [
  { solid: "#D85A30", light: "#FAECE7", dark: "#712B13" },
  { solid: "#1D9E75", light: "#E1F5EE", dark: "#085041" },
  { solid: "#534AB7", light: "#EEEDFE", dark: "#3C3489" },
  { solid: "#D4537E", light: "#FBEAF0", dark: "#72243E" },
];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const OVERRULE_SECONDS = 3;
const METER_COLORS = ["#D4537E", "#D85A30", "#EF9F27", "#1D9E75", "#378ADD", "#534AB7", "#D4537E"];

/** Short form of what was sung (first and last few words), shown for a moment and never stored. */
function sungSnippet(heard: string): string {
  const w = heard.replace(/[।,.!?]/g, " ").split(/\s+/).filter(Boolean);
  return w.length <= 7 ? w.join(" ") : `${w.slice(0, 3).join(" ")} … ${w.slice(-3).join(" ")}`;
}

const VERDICT_LABEL: Record<SongVerdict, string> = {
  ok: "✓",
  "wrong-start": "✗ wrong letter",
  repeat: "✗ repeat",
  timeout: "✗ time up",
  "no-line": "✗ not heard",
};

export default function TeamMode() {
  const [names, setNames] = useState(["Jhankaar", "Filmy", "", ""]);
  const [rounds, setRounds] = useState(5);
  const [lang, setLangState] = useState<Lang>("hi");
  const langRef = useRef<Lang>("hi"); // read inside async turn flow
  const setLang = (l: Lang) => {
    langRef.current = l;
    setLangState(l);
  };
  const T = () => linesFor(langRef.current); // Antu's lines in the game's language
  useEffect(() => {
    document.documentElement.lang = lang; // screen readers and fonts follow the game language
  }, [lang]);
  const [game, setGame] = useState<TeamGame | null>(null);
  const [phase, setPhase] = useState<Phase>("setup");
  const [antuSays, setAntuSays] = useState("");
  const [draft, setDraft] = useState<SungLine>({ firstWord: "", lastWord: "" });
  const [heard, setHeard] = useState("");
  const [editing, setEditing] = useState(false);
  const [micNote, setMicNote] = useState("");
  const [limitNote, setLimitNote] = useState(""); // daily game limit reached
  const [error, setError] = useState("");
  // listening clock + meter
  const [clock, setClock] = useState({ left: DEFAULT_VAD.startTimeoutMs / 1000, total: DEFAULT_VAD.startTimeoutMs / 1000, singing: false });
  const [level, setLevel] = useState(0);
  const [overruleLeft, setOverruleLeft] = useState(0);

  const gameRef = useRef<TeamGame | null>(null);
  const micRef = useRef<MediaStream | null>(null);
  const listenRef = useRef<Listening | null>(null);
  const advanceRef = useRef<(() => void) | null>(null);
  const recentRef = useRef<string[]>([]); // Antu's last reactions, so she doesn't repeat herself
  const prevLeftRef = useRef(0);
  const [muted, setMutedState] = useState(false);
  useEffect(() => {
    const m = localStorage.getItem("antu-muted") === "1";
    setMuted(m);
    setMutedState(m);
  }, []);
  const toggleMute = () => {
    const m = !isMuted();
    setMuted(m);
    setMutedState(m);
    localStorage.setItem("antu-muted", m ? "1" : "0");
  };
  const setG = (g: TeamGame) => {
    gameRef.current = g;
    setGame(g);
  };

  const say = useCallback(async (text: string) => {
    setAntuSays(text);
    await speak(text, langRef.current);
  }, []);

  // ---------- turn flow ----------
  async function startTurn(g: TeamGame) {
    setError("");
    setEditing(false);
    setHeard("");
    setDraft({ firstWord: "", lastWord: "" });
    setPhase("speaking");
    if (g.over) {
      playCue("fanfare");
      await sleep(cueLength("fanfare"));
      await say(T().finale(winners(g)));
      setPhase("over");
      return;
    }
    await say(T().announceTurn(g.teams[g.turn].name, g.keys));
    if (!micRef.current) {
      setPhase("typing");
      return;
    }
    void beginListening();
  }

  async function beginListening() {
    const stream = micRef.current;
    if (!stream) return;
    playCue("go"); // "sing now", finished before the mic starts measuring room noise
    await sleep(cueLength("go") + 150);
    const start = DEFAULT_VAD.startTimeoutMs / 1000;
    setClock({ left: start, total: start, singing: false });
    setPhase("listening");
    const l = listenOnce(stream, getAudioContext(), {
      onLevel: setLevel,
      onStart: () => setClock({ left: DEFAULT_VAD.maxSingMs / 1000, total: DEFAULT_VAD.maxSingMs / 1000, singing: true }),
    });
    listenRef.current = l;
    void l.result.then(async ({ blob, mime, sang }) => {
      listenRef.current = null;
      setLevel(0);
      if (!sang) return finishTurn(null);
      await transcribe(blob, mime);
    });
  }

  async function transcribe(blob: Blob, mime: string) {
    setPhase("thinking");
    try {
      const form = new FormData();
      form.append("audio", blob, recordingName(mime));
      form.append("lang", langRef.current);
      const res = await fetch("/api/stt", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      const line: SungLine = { firstWord: data.firstWord ?? "", lastWord: data.lastWord ?? "", opening: data.opening ?? "" };
      setHeard(data.heard ?? "");
      const song = await guessSong(data.heard ?? "");
      if (song) Object.assign(line, { title: song.title, film: song.film, year: song.year });
      setDraft(line);
      const g = gameRef.current!;
      const v = judgeLine(g, line);
      if (v === "ok" || v === "repeat") return finishTurn(line);
      setPhase("check");
      void say(T().unsureLine(g.teams[g.turn].name));
    } catch (e) {
      setError(`Couldn't hear that clearly (${(e as Error).message}). Type the first and last word.`);
      setEditing(true);
      setPhase("check");
    }
  }

  async function guessSong(text: string): Promise<{ title: string; film: string | null; year: number | null } | null> {
    if (text.split(/\s+/).length < 3) return null;
    try {
      const res = await fetch("/api/song", { method: "POST", body: JSON.stringify({ heard: text }), signal: AbortSignal.timeout(5000) });
      if (!res.ok) return null;
      return (await res.json()).song ?? null;
    } catch {
      return null;
    }
  }

  /** Apply the line (null = nothing sung), let Antu react, offer a short overrule window, move on. */
  async function finishTurn(line: SungLine | null, forceAccept = false) {
    const g = gameRef.current!;
    const team = g.teams[g.turn].name;
    const keysBefore = g.keys;
    let { game: next, verdict } = playTurn(g, line);
    if (forceAccept && verdict !== "ok") {
      next = overrule(next);
      verdict = "ok";
    }
    setG(next);
    setPhase("result");
    playCue(verdict === "ok" ? "correct" : "miss");
    const keys = verdict === "ok" ? next.keys : keysBefore;
    const title = verdict === "ok" || verdict === "repeat" ? line?.title : undefined;
    const reaction = await fetchReaction(verdict, team, title, next);
    const words = reaction ? `${reaction} ${T().verdictFacts(verdict, team, keys)}` : T().verdictLine(verdict, team, keys, Math.random, verdict === "ok" ? line?.title : undefined);
    await say(words);
    if (line) {
      // Overrule window: the host can flip Antu's call before the next turn starts.
      await new Promise<void>((resolve) => {
        let left = OVERRULE_SECONDS;
        setOverruleLeft(left);
        const done = () => {
          clearInterval(id);
          advanceRef.current = null;
          setOverruleLeft(0);
          resolve();
        };
        const id = setInterval(() => {
          left -= 1;
          setOverruleLeft(left);
          if (left <= 0) done();
        }, 1000);
        advanceRef.current = done;
      });
    }
    await startTurn(gameRef.current!);
  }

  /** A fresh line from Antu (checked server-side); null means use her fixed line. Never waits long. */
  async function fetchReaction(verdict: SongVerdict, team: string, songTitle: string | undefined, g: TeamGame): Promise<string | null> {
    try {
      const res = await fetch("/api/react", {
        method: "POST",
        body: JSON.stringify({ verdict, team, songTitle, scores: g.teams, round: Math.min(g.round, g.rounds), rounds: g.rounds, recent: recentRef.current, lang: langRef.current }),
        signal: AbortSignal.timeout(3000),
      });
      if (!res.ok) return null;
      const { reaction } = (await res.json()) as { reaction: string | null };
      if (reaction) recentRef.current = [...recentRef.current, reaction].slice(-3);
      return reaction;
    } catch {
      return null;
    }
  }

  async function doOverrule() {
    const g = gameRef.current;
    if (!g || !g.history.at(-1)?.line) return;
    const flipped = overrule(g);
    setG(flipped);
    const ok = flipped.history.at(-1)!.verdict === "ok";
    const close = advanceRef.current;
    advanceRef.current = null;
    setOverruleLeft(0);
    await say(T().overruleLine(ok) + (ok ? ` ${T().nextLetter(flipped.keys)}` : ""));
    close?.(); // resume the turn flow after Antu has spoken
  }

  async function begin() {
    unlockAudio(); // inside the tap, before any await (mobile autoplay rules)
    setError("");
    setLimitNote("");
    try {
      const g = newTeamGame(names, rounds);
      // The mic request stays on the tap (mobile); the game pass is fetched alongside it.
      const [pass, mic] = await Promise.all([requestGame(), checkMic()]);
      if (!pass.ok) {
        if (mic.ok) mic.stream.getTracks().forEach((t) => t.stop());
        if (pass.limit) setLimitNote(pass.message);
        else setError(pass.message);
        return;
      }
      micRef.current = mic.ok ? mic.stream : null;
      setMicNote(mic.ok ? "" : `${mic.message} Until then, type the first and last word of each song.`);
      setG(g);
      setPhase("speaking");
      await say(T().welcome(g.teams));
      await startTurn(g);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  // visual countdown while listening (the VAD itself decides when to stop)
  useEffect(() => {
    if (phase !== "listening") return;
    const id = setInterval(() => setClock((c) => ({ ...c, left: Math.max(0, +(c.left - 0.1).toFixed(1)) })), 100);
    return () => clearInterval(id);
  }, [phase]);

  // soft ticks in the last seconds before a team starts singing (never while they sing)
  useEffect(() => {
    if (phase === "listening" && !clock.singing && tickDue(prevLeftRef.current, clock.left)) playCue("tick");
    prevLeftRef.current = clock.left;
  }, [clock.left, clock.singing, phase]);

  // release the mic when leaving the page
  useEffect(() => () => micRef.current?.getTracks().forEach((t) => t.stop()), []);

  // ---------- render ----------
  if (phase === "setup" || !game) {
    return (
      <main className="setup">
        <header className="topbar">
          <span className="brand serif">
            Antu <i>अंतु</i>
          </span>
        </header>
        <section className="setup-card">
          <div className="setup-intro">
            <span className="lbl">Your AI Antakshari host</span>
            <h1 className="serif">
              Antakshari night, <i>hosted by Antu</i>
            </h1>
            <p className="hint">Teams sing, Antu listens, judges the last letter and keeps score. Just sing, no buttons needed.</p>
            <div className="checks">
              <span>Hands-free</span>
              <span>2–4 teams</span>
              <span>Hindi or Marathi host</span>
            </div>
            <p className="hint small fine">One shared screen. Antu never takes sides; the host can always overrule her. Each browser can play 2 games a day.</p>
          </div>
          <div className="setup-form">
          <h3 className="serif">Teams</h3>
          {names.map((n, i) => (
            <div className="team-input" key={i}>
              <span className="dot" style={{ background: TEAM_COLORS[i].solid }} />
              <input value={n} placeholder={`Team ${i + 1}${i >= 2 ? " (optional)" : ""}`} onChange={(e) => setNames(names.map((x, j) => (j === i ? e.target.value : x)))} />
            </div>
          ))}
          <h3 className="serif">Antu speaks</h3>
          <div className="pills">
            {(Object.keys(LANGS) as Lang[]).map((l) => (
              <button key={l} className={l === lang ? "pill on" : "pill"} onClick={() => setLang(l)} aria-pressed={l === lang} lang={l}>
                {LANGS[l].native}
              </button>
            ))}
          </div>
          <h3 className="serif">Rounds</h3>
          <div className="pills">
            {[3, 5, 7].map((r) => (
              <button key={r} className={r === rounds ? "pill on" : "pill"} onClick={() => setRounds(r)}>
                {r}
              </button>
            ))}
          </div>
          <button className="cta" onClick={begin}>
            Start Antakshari 🎤
          </button>
          {limitNote && (
            <Notice tone="limit" icon="🌙" title="That's your 2 games for today">
              {limitNote}
            </Notice>
          )}
          {error && (
            <Notice tone="warn" icon="⚠️" title="Couldn't start the game">
              {error}
            </Notice>
          )}
          </div>
        </section>
      </main>
    );
  }

  const last = game.history.at(-1);
  // While showing a result, keep the spotlight on the team that just sang.
  const showingResult = phase === "result" && !!last;
  const ti = showingResult ? last!.team : game.turn;
  const team = game.teams[ti];
  const color = TEAM_COLORS[ti % TEAM_COLORS.length];
  const lastSong = last?.verdict === "ok" ? last.line : null;
  const ringPct = phase === "listening" ? (clock.left / clock.total) * 100 : 100;
  const played = game.history.filter((h) => h.line).slice().reverse();

  return (
    <main className="game">
      <header className="topbar">
        <span className="brand serif">
          Antu <i>अंतु</i>
        </span>
        <span className="topbar-right">
          <button className="mute" onClick={toggleMute} aria-label={muted ? "Turn sound effects on" : "Turn sound effects off"} title={muted ? "Sound effects off" : "Sound effects on"}>
            {muted ? "🔇" : "🔊"}
          </button>
          <span className="round">
            Round {Math.min(game.round, game.rounds)} / {game.rounds}
          </span>
        </span>
      </header>

      <div className="layout">
        <section className="stage">
          <div className="chips">
            {game.teams.map((t, i) => {
              const c = TEAM_COLORS[i % TEAM_COLORS.length];
              const on = i === ti && phase !== "over";
              return (
                <span key={t.name} className="chip" style={on ? { background: c.solid, color: "#fff" } : { background: c.light, color: c.dark }}>
                  {t.name} {t.score}
                </span>
              );
            })}
          </div>

          {phase === "over" ? (
            <div className="winner">
              <div className="trophy">🏆</div>
              <span className="lbl">Tonight&apos;s winner</span>
              <h2 className="serif">
                <i>{winners(game).map((w) => w.name).join(" & ")}</i>
              </h2>
              <button className="cta" onClick={() => setPhase("setup")}>
                Play again
              </button>
            </div>
          ) : (
            <>
              <span className="lbl">{showingResult ? "Just sang" : "Now singing"}</span>
              <h2 className="team-title serif">
                <span className="dot" style={{ background: color.solid }} />
                Team <i>{team.name}</i>
              </h2>
              <div className="orbit">
                <span className="o1" />
                <span className="o2" />
                <span className="arc" style={{ background: `conic-gradient(var(--raspberry) ${ringPct}%, var(--cream-line) 0)` }} />
                <span className="hole" />
                <div className="tile">
                  <span className="lbl">{game.keys.length > 1 ? "Letters" : "Letter"}</span>
                  <span className="glyph">{game.keys.length ? game.keys.join(" / ") : "★"}</span>
                </div>
                {phase === "listening" && <span className="clock-pill">{Math.ceil(clock.left)}s</span>}
              </div>

              <div className="state">
                {phase === "speaking" && <p className="hint">🔊 Antu is speaking. The mic opens by itself next.</p>}

                {phase === "listening" && (
                  <>
                    <div className="meter" aria-hidden="true">
                      {METER_COLORS.map((c, i) => (
                        <span key={i} style={{ background: c, height: `${8 + level * (24 + ((i * 7) % 12))}px` }} />
                      ))}
                    </div>
                    <p className="big serif">{clock.singing ? <>Listening<i>…</i></> : <>Listening, <i>sing now</i></>}</p>
                    <p className="hint">{clock.singing ? "Stops by itself when you finish" : "Start singing any time"}</p>
                    <button className="ghost" onClick={() => listenRef.current?.stop()}>
                      Done singing
                    </button>
                  </>
                )}

                {phase === "thinking" && (
                  <>
                    <p className="big serif">
                      Antu <i>is checking…</i>
                    </p>
                    <p className="hint">Finding the song and the last letter</p>
                  </>
                )}

                {phase === "result" && last && <ResultCard verdict={last.verdict} teamName={game.teams[last.team].name} next={game.keys} song={lastSong} overruled={!!last.overruled} heard={heard} />}
                {phase === "result" && overruleLeft > 0 && (
                  <button className="ghost" onClick={doOverrule}>
                    ⚖️ Overrule ({overruleLeft}s)
                  </button>
                )}

                {(phase === "check" || phase === "typing") && (
                  <div className="card warn">
                    {phase === "check" && !editing && (
                      <>
                        <strong>⚠️ Heard a song starting with “{draft.firstWord || "…"}”</strong>
                        <p className="small">That doesn&apos;t start with {T().letterText(game.keys)}. Your call:</p>
                        {heard && (
                          <div className="sang">
                            <span className="lbl">You sang</span>
                            <br />
                            {sungSnippet(heard)}
                          </div>
                        )}
                      </>
                    )}
                    {(editing || phase === "typing") && (
                      <div className="fields">
                        {phase === "typing" && <p className="small">Type the first and last word of the song.</p>}
                        {heard && <p className="small">What we heard: {heard}</p>}
                        <label>
                          First word
                          <input value={draft.firstWord} onChange={(e) => setDraft({ ...draft, firstWord: e.target.value })} />
                        </label>
                        <label>
                          Last word
                          <input value={draft.lastWord} onChange={(e) => setDraft({ ...draft, lastWord: e.target.value })} />
                        </label>
                      </div>
                    )}
                    <div className="actions">
                      {editing || phase === "typing" ? (
                        <button className="primary" disabled={!draft.firstWord.trim() || !draft.lastWord.trim()} onClick={() => finishTurn(draft)}>
                          ✓ Confirm
                        </button>
                      ) : (
                        <button onClick={() => setEditing(true)}>Fix words</button>
                      )}
                      {phase === "check" && !editing && <button onClick={() => finishTurn(draft, true)}>Accept anyway</button>}
                      <button onClick={() => finishTurn(phase === "typing" ? null : draft)}>{phase === "typing" ? "Couldn't sing" : "Miss"}</button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </section>

        <aside className="side">
          <span className="lbl">Scoreboard</span>
          {game.teams.map((t, i) => {
            const c = TEAM_COLORS[i % TEAM_COLORS.length];
            const on = i === ti && phase !== "over";
            return (
              <div key={t.name} className="score" style={on ? { background: c.solid, color: "#fff" } : { background: c.light, color: c.dark }}>
                <span>
                  <span className="dot" style={{ background: on ? "#fff" : c.solid }} />
                  {t.name}
                </span>
                <strong>{t.score}</strong>
              </div>
            );
          })}
          <span className="lbl" style={{ marginTop: 18 }}>
            Songs so far
          </span>
          {played.length === 0 && <p className="hint">The playlist fills up as teams sing.</p>}
          <ul className="playlist">
            {played.map((h, i) => {
              const c = TEAM_COLORS[h.team % TEAM_COLORS.length];
              const meta = [h.line!.film, h.line!.year].filter(Boolean).join(" · ");
              return (
                <li key={i}>
                  <span className="dot" style={{ background: c.solid }} />
                  <span>
                    <span className="serif">{h.line!.title ?? `“${h.line!.firstWord} …”`}</span> <span className="hint">{VERDICT_LABEL[h.verdict]}</span>
                    <br />
                    <span className="hint small">
                      {meta || (h.line!.title ? "" : "not recognised")}
                      {" · "}
                      {game.teams[h.team].name}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </aside>
      </div>

      {antuSays && (
        <div className="antu">
          <span className="avatar">अं</span>
          <span>{antuSays}</span>
        </div>
      )}
      {micNote && (
        <Notice tone="warn" icon="🎤" title="The microphone is off" compact>
          {micNote}
        </Notice>
      )}
      {error && (
        <Notice tone="warn" icon="⚠️" title="Something went wrong" compact>
          {error}
        </Notice>
      )}
    </main>
  );
}

/** A friendly message card (limit reached, mic off, errors) instead of bare red text. */
function Notice({ tone, icon, title, compact, children }: { tone: "limit" | "warn"; icon: string; title: string; compact?: boolean; children: React.ReactNode }) {
  return (
    <div className={`notice ${tone}${compact ? " compact" : ""}`} role={tone === "warn" ? "alert" : "status"}>
      <span className="notice-ico" aria-hidden>
        {icon}
      </span>
      <div>
        <strong>{title}</strong>
        <p>{children}</p>
      </div>
    </div>
  );
}

function ResultCard({
  verdict,
  teamName,
  next,
  song,
  overruled,
  heard,
}: {
  verdict: SongVerdict;
  teamName: string;
  next: string[];
  song: SungLine | null;
  overruled: boolean;
  heard: string;
}) {
  if (verdict !== "ok")
    return (
      <div className="card miss">
        <strong>{VERDICT_LABEL[verdict]}</strong> · {teamName}
        {overruled && <span className="small"> (host&apos;s call)</span>}
      </div>
    );
  return (
    <div className="card ok">
      <div className="ok-head">
        <span>
          <span className="check">✓</span>Correct! {teamName} +1
        </span>
        <span className="next">next: {next.join(" / ")}</span>
      </div>
      {song?.title && (
        <div className="song">
          <span className="disc">💿</span>
          <span>
            <span className="title serif">{song.title}</span>
            <br />
            <span className="small">{[song.film, song.year].filter(Boolean).join(" · ") || "Antu's guess"}</span>
          </span>
        </div>
      )}
      {heard && (
        <div className="sang">
          <span className="lbl">You sang</span>
          <br />
          {sungSnippet(heard)}
        </div>
      )}
      {overruled && <p className="small">Host&apos;s call</p>}
    </div>
  );
}
