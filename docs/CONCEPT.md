# Concept: Antakshari Dost, an AI anchor for your Antakshari night

_Locked 2026-12-25. Changes need a reason written here._

## One line

Teams sing on one shared screen. **Dost**, a neutral AI anchor, listens, judges the ending akshara, keeps score and **talks with the room the way a human anchor would**.

## Why this, not a scorekeeper

Existing party apps (e.g. World of Antakshari) run turns, timers and scores, and deliberately **do not listen, judge or interact**. The room does all of that. Our difference is that Dost hears you and responds with personality, in Indian languages, on Sarvam's voice stack.

## Dost's role (non-negotiable)

- **Game manager + judge.** Never a player. Never on a team.
- **Neutral.** Banter is spread evenly; no team is favoured or targeted more often. The LLM prompt enforces this, and the engine passes Dost only facts (scores, verdicts), not opinions.
- **Humans have the final say.** Every Dost verdict can be overruled by the host with one tap.
- **No lyrics catalogue.** Dost never shows or recites real song lyrics. It shows only what the team just sang (its own transcript) plus song metadata (title / film / year).

## How a turn plays

1. Dost announces the team and the letter in voice: "Team Jhankaar, अब 'म' से गाना!"
2. A countdown starts. The team sings a line or two.
3. Dost transcribes the line (Sarvam STT), shows "what we heard", finds the **ending akshara** of the last sung word (shared code with the word game), and guesses the song title for repeat detection. The team confirms with one tap.
4. Dost reacts like an anchor: cheers, teases repeats, builds tension, announces the next letter.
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
| 2 | Theme rounds announced by Dost (wedding, rain, 90s…) | Dost generates prompts |
| 3 | Equal lifeline per team: Dost gives a song **title** hint for the letter | Same allowance for every team, so still neutral |
| 3 | Memory across games (device-local): "पिछली बार भी यही गाना!" | localStorage only |
| 3 | End-of-night recap in Dost's voice | Shareable moment |
| β | **Dost sings (beta):** original lines only, via TTS pace/pitch tricks, behind a flag | Test how it sounds; keep or drop |

## Rules (defaults; can change after playtest)

- Teams: 2–4, one shared screen.
- Turn: **10 s to start singing**, then up to **20 s** to sing.
- Valid: the song's first word starts with the current akshara and the song wasn't sung this game.
- Next letter: the ending akshara of the **last word sung**. Same rules as `src/lib/akshara.ts`.
- Hard endings (ण ङ ञ ऋ…): fall back to the previous akshara.
- Scoring: +1 valid; a miss scores 0. Points after N rounds (default 7). Last-team-standing mode later.
- Word round (fallback / variety): teams speak words instead of songs; the dictionary judges them.

## Out of scope this week

Online multi-device rooms (need a realtime service), accounts, real lyrics, audio fingerprinting, Dost as a player. The Day 1 solo word duel is shelved as a mode; its engine is reused for the word round.
