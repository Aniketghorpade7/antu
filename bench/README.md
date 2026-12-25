# STT benchmarks

Record each clip on your phone (any of wav/mp3/m4a/webm/ogg/flac), 3–10 s, one or two sung lines.
Add a row per clip to `sung/manifest.csv`: `file,last_word,note`, where `last_word` is the
last word you actually sang (Devanagari), and `note` is free text (male/female, tempo, noise).

Mix the conditions: slow and fast songs, quiet room and party noise, different singers.
Audio files are git-ignored by default (your voice); results.json is committed as evidence.

    node --env-file=.env.local node_modules/.bin/tsx scripts/bench-stt.mts bench/sung
