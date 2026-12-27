# Antu · अंतु

**Your AI Antakshari anchor.**

Teams sing on one shared screen. **Antu**, a neutral AI host with a female Hindi voice, listens, judges the ending akshara, keeps score and talks with the room the way a human anchor would. She never plays and never takes sides; humans always have the final say. Built for the Sarvam AI Year-End Hackathon (Dec 2026).

**▶ Live: https://antu-six.vercel.app** (works best in Chrome on a phone or laptop; allow the microphone)

Full concept and rules: [docs/CONCEPT.md](docs/CONCEPT.md).

> Team mode is the main page. The original word duel lives at `/duel` and becomes the word round.

## Sarvam AI usage (core loop, not a bolt-on)

| Step | Sarvam product | Model (verified on docs.sarvam.ai, 2026-12-25) |
|---|---|---|
| A team's sung (or spoken) line → text | Speech-to-Text | `saaras:v4` |
| Antu's reactions, song recognition, banter | Chat Completions (OpenAI-compatible) | `sarvam-105b-conversations` |
| Antu speaks (and sings, beta) | Text-to-Speech | `bulbul:v4-flash` |

## Setup

```bash
npm install
cp .env.example .env.local   # add SARVAM_API_KEY; leave empty to run fully on offline mocks
npm test                     # rules engine unit tests
npm run dev                  # http://localhost:3000 (mic needs localhost or HTTPS)
```

## Architecture

```
browser (page.tsx)                         server (Next.js route handlers, stateless)
 ─ MediaRecorder webm ──► /api/stt  ──► SpeechToText ─► Sarvam saaras
 ─ {state, word}     ──► /api/turn ──► engine.applyMove (dictionary judges)
                                     └► opponent: engine.candidates → ChatModel picks one + banter
 ◄─ new state, Antu's line
 ─ line              ──► /api/tts  ──► TextToSpeech ─► Sarvam bulbul
```

- `src/lib/akshara.ts`: Devanagari akshara segmentation and the chain rule (pure, fully unit-tested).
- `src/lib/game/engine.ts`: pure rules: judging, lives, adaptive difficulty, thinking delay.
- `src/lib/game/opponent.ts`: **the dictionary decides legality; the LLM only chooses among legal candidates** and writes the reaction. An invented word can never be played. If the LLM times out (4 s) or returns junk, a random legal word and a canned line are used.
- `src/lib/providers/`: the vendor seam. Game code imports only the interfaces in `types.ts`.

### Swapping keys or vendors

- **New Sarvam key:** change `SARVAM_API_KEY`. Nothing else.
- **Different LLM vendor:** any OpenAI-compatible endpoint works through env (`CHAT_BASE_URL`, `CHAT_API_KEY`, `CHAT_MODEL`, `CHAT_AUTH_HEADER=authorization`).
- **Different STT/TTS vendor:** add one class implementing `SpeechToText` / `TextToSpeech` and one branch in `providers/index.ts`.
- **No key at all:** mocks run the whole game (type your word instead of speaking).

## Rules as implemented

- **Required key** = last consonant of the final akshara; vowel signs, anusvara, chandrabindu, visarga and halant are ignored (`कमला → ल`, `सिंह → ह`, `विद्या → य`).
- The alphabet conjuncts **क्ष त्र ज्ञ श्र** count as letters (`पत्र → त्र`). A word starting with a conjunct can satisfy either the conjunct or its first consonant (`त्रिशूल` follows `पत्र` *or* a word ending in `त`).
- Independent-vowel endings use the vowel; long and short pairs are merged (`नाई → इ`, so `इमली` or `ईमान` follow).
- Nukta is ignored for matching (`ज़मीन` = `जमीन`), because STT output is inconsistent about it.
- An invalid move costs a life and passes the turn; the required letter stays the same.
- Timer: the 8 s clock stops when you stop recording; STT latency and tap-to-correct don't count.

## Word list

Day 1 uses a ~90-word **hand-written seed list** (`data/hi/seed-words.txt`) only to prove the loop. It will be replaced on Day 2 by an open-licensed Hindi list. Licence and source will be recorded here.

## Measured results

| Metric | Result |
|---|---|
| Ending-letter accuracy on **sung** lines (`saaras:v4`, `hi-IN`, 12 real clips, `npm run bench:stt`) | **11/12 (92%)** after the vowel-ending rule fix (was 8/12 = 67% before; 3 of 4 misses were our rule, not STT) |
| STT latency on sung clips (13–28 s, warm) | median **0.65–0.9 s** across two runs |
| Single-word STT accuracy on spoken words (30 utterances) | _TBD_ |
| Median turn latency (stop-speaking → Antu starts talking) | _TBD_ |
| Warm API latency, 2026-12-25 smoke test | STT 0.25–0.5 s · TTS (short line) 0.4–0.8 s · chat 1.2–3 s |
| LLM asked to pick the next letter itself | wrong in 2 of 4 replies (2 more calls returned nothing), so the engine computes the letter and the LLM only reacts |

## Status

- [x] Dec 25: akshara rule + tests, engine, provider seam, voice loop skeleton (mocks); concept locked
- [ ] Dec 26 (checkpoint): STT-on-singing benchmark → sung vs spoken-last-word; team engine; real word list; deploy
- [ ] Dec 27: anchor personality (reactions, song recognition, repeats, banter, sound cues, challenge/overrule)
- [ ] Dec 28 (freeze): theme rounds, recap, memory; *Antu Gaaye* (Antu sings) beta behind a flag
- [ ] Dec 29–30: polish, measured results, demo video, submit
