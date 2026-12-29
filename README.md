# Antu · अंतु

**Your AI Antakshari anchor.**

Teams sing on one shared screen. **Antu**, a neutral AI host with a female voice, in **Hindi or Marathi**, listens, judges the ending akshara, keeps score and talks with the room the way a human anchor would. She never plays and never takes sides; humans always have the final say. Built for the Sarvam AI Year-End Hackathon (Dec 2026).

**🎬 Demo video (2 min): [watch in the browser](https://cdn.jsdelivr.net/gh/Aniketghorpade7/antu@d24d451/docs/demo.mp4)** (file: [docs/demo.mp4](docs/demo.mp4)), recorded live on the app: real Sarvam calls, real sung clips played in as the microphone, Antu's calls unedited.

**▶ Live: https://antu-six.vercel.app** (works best in Chrome on a phone or laptop; allow the microphone)

Full concept and rules: [docs/CONCEPT.md](docs/CONCEPT.md).

> Team mode is the main page. The original word duel lives at `/duel` and becomes the word round.

## Languages

Pick **हिंदी** or **मराठी** on the setup screen. The choice applies to the whole game:

| | Hindi (`hi-IN`) | Marathi (`mr-IN`) |
|---|---|---|
| Hearing the team (Saaras STT) | ✅ | ✅ |
| Antu's voice (Bulbul, same voice `ritu_hi_social_lively`) | ✅ | ✅ (her Marathi round-trips word-perfect through `mr-IN` STT) |
| Antu's fixed lines (feminine first person, facts from the rules) | ✅ `मैं … पाई` | ✅ `मी … शकले` |
| Live reactions (Sarvam-105B, checked) | ✅ 9/10 pass | ✅ 10/10 pass |
| Akshara rules | ✅ | ✅ plus `ळ` as a hard ending (`वेळ → व`) |

A wrong-language check stops a Hindi line from slipping into a Marathi game (and vice versa). Code: `src/lib/game/language.ts`, `antuLines.ts` (`linesFor(lang)`), `voice.ts`.

## Sarvam AI usage (core loop, not a bolt-on)

| Step | Sarvam product | Model |
|---|---|---|
| A team's sung line → text | Saaras (Speech-to-Text) | `saaras:v4`, `hi-IN` / `mr-IN` |
| Antu speaks | Bulbul (Text-to-Speech) | `bulbul:v4-flash`, voice `ritu_hi_social_lively` |
| Antu's live reactions (flavour only; facts come from the rules) | Sarvam 105B (Chat Completions) | `sarvam-105b-conversations` |
| Which song was sung (title; film only when both agree) | Token Factory, two models in parallel | `glm5.3` + `deepseekv4.1-flash-1214` |

## Setup

```bash
npm install
cp .env.example .env.local   # add SARVAM_API_KEY; leave empty to run fully on offline mocks
npm test                     # rules engine unit tests
npm run dev                  # http://localhost:3000 (mic needs localhost or HTTPS)
```

## Architecture

```
browser (page.tsx, hands-free)              server (Next.js route handlers, stateless, guarded)
 mic → VAD (listen.ts) → clip ──► /api/stt   ──► Saaras (hi-IN / mr-IN) → first/last word
 transcript              ──► /api/song  ──► Token Factory panel → title (film only on agreement)
 team.ts judges the line (akshara rules, repeats) · host can overrule for 3 s
 verdict + scores        ──► /api/react ──► Sarvam-105B → one line, hard-checked, else fixed line
 Antu's line             ──► /api/tts   ──► Bulbul → audio
```

Every route has a same-site check, per-IP and global rate limits and size caps (`src/lib/server/guard.ts`), so the public demo can't burn the API key. Credit-spending routes also need a signed, httpOnly **game pass** issued when Start is tapped: **2 games per browser per 24 h** (`GAMES_PER_DAY`), no database (`src/lib/server/pass.ts`). Visitor counts are private, via Vercel Web Analytics.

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

## Word list (word round at `/duel`)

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
| Song recognition on 8 labelled sung clips (`npm run bench:song`) | glm5.3 + deepseek panel: **3 right, 0 wrong** on two runs (~1–3 s). A Sarvam-105B fallback named 5 wrong songs, so it was dropped |
| Live reactions passing every check (gender, "my turn", facts, language) | Hindi **9/10**, median ~0.2 s · Marathi **10/10**, median ~0.3 s |

## Status

- [x] Dec 25: akshara rule + tests, engine, provider seam, voice loop skeleton (mocks); concept locked
- [x] Dec 27: STT-on-singing benchmark (92%); team mode; deployed; mobile mic fixes; credit protection
- [x] Dec 28: hands-free turns; song cards; warm redesign; live checked reactions (Sarvam-105B); sound cues; **Marathi**
- [x] Dec 29: demo video ([docs/demo.mp4](docs/demo.mp4)); final submission
- Roadmap (not built): room-based karaoke across phones, theme rounds, *Antu Gaaye* (Antu sings)
