# DECISIONS.md — Architectural & Engineering Decisions

1. **Unified CutTool + KhmerDrama Monorepo:** Integrated KhmerDrama AI Studio inside `creative-studio-CutTool` so users share the same PostgreSQL 18 database, Gemini backend, media vault, and browser MP4 Video Editor without duplicating infrastructure.
2. **Zero-Drift Integer-Millisecond Timecode Map:** Subtitle timestamps are stored as integer milliseconds (`start_ms`, `end_ms`) and never delegated to the LLM during translation; IDs are verified 1-to-1 on return.
3. **Deterministic SHA-256 TTS Smart Cache:** Audio synthesis hashes `(voice | rate | pronunciationText)` into deterministic filenames (`tts-<hash>.mp3/.wav`) with `.part` atomic rename, avoiding duplicate synthesis when editing individual beats.
4. **Tri-Text Khmer Representation:** Separated Display Subtitles, Narration Script, and TTS Pronunciation Text (`khmerDramaV2Engine.ts`) so abbreviations and large numbers (`CEO`, `30,000,000`) pronounce naturally in Khmer without breaking clean display captions.
5. **Pre-Export QA Gate:** Automated 6-check gate (`PASS` / `WARNING` / `FAILED`) blocks exports on critical technical failures (empty narration, invalid timestamps, out-of-bounds clips) while allowing informed review on non-critical warnings.
6. **Subprocess & Credential Security:** All external binaries (`python`, `ffmpeg`, `ffprobe`) are invoked via `execFile` argument arrays (zero shell interpolation), and `GEMINI_API_KEY` stays strictly in gitignored `backend/.env`.
