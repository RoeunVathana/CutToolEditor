# PROGRESS.md — Implementation Progress (V2.0)

## Completed & Verified
- **Core Studio:** Design Mode (120 FPS GPU `translate3d`), Video Mode (`VideoTimeline` + `mp4-muxer`), Audio & Captions, Template Gallery, Admin PostgreSQL Console, and JSON-RPC 2.0 AI MCP Server.
- **Responsive + Touch UI:** Desktop, Laptop, Tablet, and Mobile layouts with slide-over drawers and unified Pointer Events.
- **KhmerDrama AI Studio V2.0:**
  - Zero-drift SRT/VTT/ASS parser & serializer + Strict Khmer Validation Gate.
  - Tri-Text Representation (Display / Narration / TTS Pronunciation) + Pronunciation Rules.
  - AI Narration Director (10 pacing/intensity presets).
  - Evidence-based Smart Scene Matching with overlap & low-confidence review flags.
  - Pre-Export QA Gate (`PASS` / `WARNING` / `FAILED`) integrated into Export Modal.
  - Deterministic SHA-256 Smart TTS Cache + `/api/drama/cache-stats` & `/api/drama/cache-clear`.
  - Single-Beat Regeneration (`POST /api/drama/regenerate-beat`) + Scene Locking.
  - Persistent PostgreSQL `drama_jobs` & `drama_glossary_entries` tables.
  - Independent CLI (`npm run drama:cli`) + Python Engine (`engine/pipeline_cli.py`).

## Remaining External Dependencies (See `KNOWN_ISSUES.md`)
- Install `ffmpeg` / `ffprobe` on Windows `PATH`
- Configure `GEMINI_API_KEY` in `backend/.env`
- Install Python AI packages (`edge-tts`, `faster-whisper`, `scenedetect`, `opencv-python`, `demucs`)
- Optional Electron Builder + PyInstaller Windows `.exe` wrapper
