# PROGRESS.md — Implementation Progress (V2.0)

## Completed & Verified
- **Core Studio:** Design Mode (120 FPS GPU `translate3d`), Video Mode (`VideoTimeline` + `mp4-muxer`), Audio & Captions, Template Gallery, Admin PostgreSQL Console, and JSON-RPC 2.0 AI MCP Server.
- **Responsive + Touch UI:** Desktop, Laptop, Tablet, and Mobile layouts with slide-over drawers and unified Pointer Events.
- **KhmerDrama AI Studio V2.0 (Real Media, Real Khmer Voice & Real FFmpeg MP4 Export):**
  - Clean empty default workspace (no fake sample content on fresh startup; explicit `Load Demo Script` button).
  - Real local video import uploaded to `/api/media/upload` (persists across F5), probed with **FFmpeg 9.0.2** (`POST /api/drama/probe-media` → real resolution, FPS, duration, video/audio codecs), with real `<canvas>` frame thumbnails on the timeline.
  - Real **Edge-TTS 7.4.2** Khmer Neural Voices (`km-KH-PisethNeural` & `km-KH-SreymomNeural`) generating real playable `.mp3` files with SHA-256 Smart Cache.
  - Real Web Audio `AudioContext.decodeAudioData()` PCM waveforms on Narration clips (no decorative CSS stripe fakes).
  - Real **FFmpeg H.264 MP4 Rendering** (`POST /api/drama/render-mp4`) combining uploaded source video + concatenated Khmer Neural MP3 narration + BGM audio ducking + aspect-ratio framing (`9:16`, `16:9`, `1:1`, `4:5`, `720p`/`1080p`, `yuv420p`, AAC 192k, `+faststart`) with post-render FFmpeg stream validation.
  - Zero-drift SRT/VTT/ASS parser & serializer + Strict Khmer Validation Gate + Tri-Text Pronunciation Engine + AI Narration Director + Pre-Export QA Gate (`PASS` / `WARNING` / `FAILED`).
  - Honest AI provider notice in UI & API when `GEMINI_API_KEY` is unset.
  - Persistent PostgreSQL `drama_jobs` & `drama_glossary_entries` tables.
  - Independent CLI (`npm run drama:cli`) verifying full Import → Probe → Translate → Recap → Edge-TTS → FFmpeg MP4 Render → Stream Validation.

## Remaining External Dependencies (See `KNOWN_ISSUES.md`)
- Configure `GEMINI_API_KEY` in `backend/.env` for live Gemini AI story analysis and translation.
- Optional Python ML packages (`faster-whisper`, `scenedetect`, `opencv-python`, `demucs`) for local Chinese ASR, shot detection, and stem separation.
- Optional Electron Builder + PyInstaller Windows `.exe` desktop wrapper.
