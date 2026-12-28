# Concept: Antu, your AI Antakshari anchor

_Locked 2026-12-25. Changes need a reason written here._

## One line

Teams sing on one shared screen. **Antu** (अंतु), a neutral AI anchor with a female voice, listens, judges the ending akshara, keeps score and **talks with the room the way a human anchor would**.

## Names

| Thing | Name | One-line pitch |
|---|---|---|
| Product & host | **Antu** (अंतु) | "Antu: your AI Antakshari anchor" |
| Classic mode: sing from the letter | **Akshar** | "Akshar round: Antu gives the letter, you sing" |
| Theme mode | **Rang** | "Rang: Shaadi / Baarish / 90s" |
| Word mode: speak words, not songs | **Shabd** | Fallback and variety round |
| Antu sings (beta) | **Antu Gaaye** | Original lines only |
| One hint per team | **Ishaara** | Antu whispers a song *title* |
| Challenge a call | **Chunauti** | "Chunauti!" → host decides |
| End-of-night recap | **Antu ka Hisaab** | Best song, most repeats, funniest miss |
| Repeat-song call (catchphrase) | **"Dohraaya!"** | |

## Antu's voice and grammar

- Female Hindi voice: **`ritu_hi_social_lively`** (bulbul:v4-flash), picked by ear from a 4-voice audition on 2026-12-25. Runners-up: `simran_hi_social_energetic`, `ishita_hi_ads`, `aparna_hi_customer`. Change with `TTS_SPEAKER`.
- Every Hindi line uses feminine first person: "मैं सुन रही हूँ", "मैं तैयार हूँ", never "रहा". The LLM system prompt enforces it, and fixed lines must be checked by hand.

## Why this, not a scorekeeper

Existing party apps (e.g. World of Antakshari) run turns, timers and scores, and deliberately **do not listen, judge or interact**. The room does all of that. Our difference is that Antu hears you and responds with personality, in Indian languages, on Sarvam's voice stack.

## Antu's role (non-negotiable)

- **Game manager + judge.** Never a player. Never on a team.
- **Neutral.** Banter is spread evenly; no team is favoured or targeted more often. The LLM prompt enforces this, and the engine passes Antu only facts (scores, verdicts), not opinions.
- **Humans have the final say.** Every Antu verdict can be overruled by the host with one tap.
- **No lyrics catalogue.** Antu never shows or recites real song lyrics. She shows only what the team just sang (its own transcript) plus song metadata (title / film / year).

## How a turn plays

1. Antu announces the team and the letter in voice: "Team Jhankaar, अब 'म' से गाना!"
2. A countdown starts. The team sings a line or two.
3. Antu transcribes the line (Sarvam STT), shows "what we heard", finds the **ending akshara** of the last sung word (shared code with the word game), and guesses the song title for repeat detection. The team confirms with one tap.
4. Antu reacts like an anchor: cheers, teases repeats, builds tension, announces the next letter.
5. Score updates. The host can overrule.

**Fallback if STT can't handle singing:** after singing, the team *says* the last word. Same flow, speech instead of song.

## Anchor interactions (priority order)

| P | Interaction | Notes |
|---|---|---|
| 1 | Voice announcements of turn, letter and result | Core loop |
| 1 | Reaction to each song: recognises it, comments, flags repeats | Title/film/year only |
| 1 | Countdown voice and sound cues (claps, dhol hit, gasp) | Pre-generated and cached to save credits and latency |
| 2 | Even-handed banter between teams, tension on close scores | Neutrality rule above |
| 2 | Challenge flow: "मुझे 'ण' सुनाई दिया… चैलेंज?" Host decides | |
| 2 | Theme rounds announced by Antu (wedding, rain, 90s…) | Antu generates prompts |
| 3 | Equal lifeline per team: Antu gives a song **title** hint for the letter | Same allowance for every team, so still neutral |
| 3 | Memory across games (device-local): "पिछली बार भी यही गाना!" | localStorage only |
| 3 | End-of-night recap in Antu's voice | Shareable moment |
| β | ***Antu Gaaye* (beta):** original lines only, via TTS pace/pitch tricks, behind a flag | Test how it sounds; keep or drop |

## Rules (defaults; can change after playtest)

- Teams: 2–4, one shared screen.
- Turn: **10 s to start singing**, then up to **20 s** to sing.
- Valid: the song's first word starts with the current akshara and the song wasn't sung this game.
- Next letter: the ending akshara of the **last word sung**. Same rules as `src/lib/akshara.ts`; sung vowel endings (जाए, हवाई) also accept य.
- Hard endings (ण ङ ञ ऋ…): fall back to the previous akshara.
- Scoring: +1 valid; a miss scores 0. Points after N rounds (default 7). Last-team-standing mode later.
- *Shabd* round (fallback / variety): teams speak words instead of songs; the dictionary judges them.

## Out of scope this week

Online multi-device rooms (need a realtime service), accounts, real lyrics, audio fingerprinting, Antu as a player. The Day 1 solo word duel is shelved as a mode; its engine is reused for the *Shabd* round.

## Findings log

- **2026-12-25 · LLM must not pick the letter.** Asked to announce the next letter after "दीवाना" (correct: न), `sarvam-105b*` said द or क in 2 of the 4 calls that returned a reply (2 more came back empty). The engine (`src/lib/akshara.ts`) owns every letter; the LLM only gets it as a fact to say.
- **2026-12-25 · Chat model.** `sarvam-105b` reasons by default and returned empty content after spending 600 tokens (~11 s). Default switched to `sarvam-105b-conversations` (no reasoning, 1–3 s).
- **2026-12-25 · Single letters are heard with their vowel.** TTS saying "अक्षर म" comes back from STT as "माँ" / "ना". Announce letters in a carrier phrase ("'म' से गाना") and never parse a lone letter from STT.
- **2026-12-26 · Singing benchmark.** 12 real sung clips (WhatsApp voice notes, up to the last 28 s). Saaras got the ending letter right in **8/12 (67%)**, median latency 0.9 s warm. Of the 4 misses, 3 were *our rule*: STT heard जाए / आए / हवाई correctly, but players hear those vowel endings as **य**, while the engine said ए / इ. Only 1 was a real STT miss (sung जाओ heard as जा). Accepting both the vowel and य for such endings would score 11/12 (92%).
- **2026-12-27 · Rule fix + checkpoint decision.** `endKeys()` now accepts य after a word ending in an independent इ/ई/ए/ऐ (जाए, आए, हवाई, नाई). Re-scored live: **11/12 (92%)**, median 0.65 s. Decision: **Antu judges the sung line directly**; tap-to-fix covers misses like जाओ→जा. The spoken-last-word fallback is not needed.
- **2026-12-27 · Real-phone test.** The full loop works on an Android phone (Brave). Three phone-only issues found and fixed: (1) the mic was requested only mid-turn, so it's now requested on Start; (2) Brave refuses the mic silently without Android's mic permission, so the app now explains which setting to change; (3) Sarvam STT rejects MIME parameters (`audio/webm;codecs=opus` → 400, `audio/webm` → 200), so the adapter strips them. None of these showed up on desktop or in saved-file benchmarks.
- **2026-12-28 · Song recognition model.** 6 real sung clips, transcript → title/film/year. `sarvam-105b-conversations`: 1 fully right, 5 confidently wrong (wrong films or songs, all "0.95 confidence"). `glm5.3` via Sarvam Token Factory: 3 fully right (title, film, year), 3 "don't know", 0 wrong. `deepseekv4.1-flash`: 2 right, 4 unknown. Decision: song cards use `glm5.3`; banter stays on `sarvam-105b`. Small sample; the room can always correct with "Not this song?".
- **2026-12-28 · Song recognition, round 2** (`npm run bench:song`, 8 labelled clips). glm5.3 alone: 2–3/8 right, 0 wrong, but films varied between runs (*Tere Sang Yaara* came back as *Rustom* and *Airlift*). A sarvam-105b fallback "checked" by requiring the title's words to appear in the transcript failed: it builds titles out of sung words, so 5 wrong answers got through. Adopted: glm5.3 ∥ deepseek in parallel, title from either (agreement preferred), film/year only when both name the same film → 3/8 right, 0 wrong on two runs, ~1–3 s. Remaining misses are lesser-known songs or mid-song clips; closing that gap needs audio fingerprinting, out of scope.
- **2026-12-28 · Live reactions.** Antu's verdict now opens with one line from sarvam-105b-conversations (median ~230 ms, max ~600 ms over 30 live calls), followed by the fixed facts (point, next letter), so the LLM can never announce a wrong letter or score. Only metadata is sent (team, verdict, song title, scores), never what was sung. Probing showed real failure modes, each now a hard check that falls back to the fixed line: assuming a team's gender ("प्यारी बहनें", "आप … करेंगी"), Antu claiming she sang ("गा चुकी हूँ"), talk of whose turn is next, English sentences. Last probe: 9/10 lines passed.
- **2026-12-28 · Marathi.** Picked per game on the setup screen; Antu keeps Ritu's voice (her Marathi TTS round-tripped word-perfect through mr-IN STT). Marathi line set written to the same rules (feminine मी … शकले; facts from the rules), plus a wrong-language check so a Hindi reaction can't slip into a Marathi game. ळ added to hard endings (वेळ → व). Live Marathi reactions: 10/10 passed checks, median ~300 ms. **To do:** a fluent Marathi speaker should read the fixed lines; no sung Marathi clips benchmarked yet.
