# PROGRESS.md — Implementation Progress

## Current Milestone: Core Engine + KhmerDrama AI Studio Complete (Web + Express + PostgreSQL + Python CLI)
- **Overall App Stability:** All 119 frontend Vitest tests, 3 Python engine `unittest` tests, `oxlint` (0 warnings), `tsc`, and `vite build` pass.
- **Completed Phases:**
  - Core Design/Video/Audio/Template Studio + Admin Console + AI MCP Server
  - 120 FPS GPU `translate3d` positioning & responsive mobile/tablet drawers
  - KhmerDrama AI Studio UI (Projects, Import, AI Story Recap, AI Dubbing, Subtitles, Characters Glossary, Voice Studio, Batch Queue, Settings)
  - Real End-to-End CLI (`npm run drama:cli`) + Python Engine (`engine/pipeline_cli.py`)
- **Explicit Remaining Limitations:**
  1. `ffmpeg` and `ffprobe` are not installed on global `PATH` yet (browser MP4 export via `mp4-muxer` works; native FFmpeg NVENC/libx264 CLI rendering awaits binary install).
  2. `GEMINI_API_KEY` is not set in `backend/.env` (`local-fallback` active until key is added).
  3. Python AI packages (`edge-tts`, `faster-whisper`, `demucs`, `scenedetect`) are not installed yet (`pip`).
  4. Electron desktop wrapper is not yet scaffolded.
