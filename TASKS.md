# TASKS.md — KhmerDrama AI Studio & CutTool Verification Checklist

## 12-Point Core Functionality Verification
- [x] **01. Real Video Import** — Local MP4/MKV/MOV/WebM upload (`/api/media/upload`) + real metadata probing (`POST /api/drama/probe-media`) + clean empty default state.
- [x] **02. Real Video Playback** — Frame-locked `<video>` player with play/pause, timeline seeking, speed (`0.5x`–`2x`), aspect ratio (`9:16`, `16:9`, `1:1`, `4:5`), and live Khmer subtitle overlay.
- [x] **03. FFmpeg & FFprobe Integration** — Real **FFmpeg 9.0.2** (`imageio-ffmpeg`) resolved automatically for stream probing (`probeMediaWithFfmpeg`), 16 kHz WAV extraction, keyframe extraction, and H.264/AAC MP4 encoding.
- [x] **04. Real Chinese ASR** — Real **Faster-Whisper 1.2.1** (`engine/asr_transcribe.py` + `POST /api/drama/transcribe`) with FFmpeg 16 kHz mono WAV extraction and direct `wave`/`numpy` decoding; verified transcribing real spoken Chinese (`zh`) audio into timestamped segments.
- [x] **05. Real AI Scene Analysis** — Real FFmpeg shot-cut detection (`select='gt(scene,threshold)',showinfo`) + real JPEG keyframe extraction (`POST /api/drama/analyze-scenes` → `/uploads/drama-scenes/`). *(Multimodal visual descriptions activate automatically once `GEMINI_API_KEY` is added.)*
- [ ] **06. Khmer Recap Generation (Live Gemini)** — Structured recap pipeline, scene locking, and beat regeneration verified in `local-fallback` mode; **blocked only on adding a valid `GEMINI_API_KEY` in `backend/.env`** for live Gemini 2.5 Flash story understanding & translation.
- [x] **07. Real Khmer TTS** — Real **Edge-TTS 7.4.2** Khmer Neural voices (`km-KH-PisethNeural`, `km-KH-SreymomNeural`) with SHA-256 Smart Cache and real playable `.mp3` files.
- [x] **08. Functional Timeline** — Real video frame thumbnails, real Web Audio `decodeAudioData()` PCM waveforms, pointer scrubbing, zoom, add/delete clips, and track mute.
- [x] **09. Audio & Subtitle Synchronization** — Frame-locked `<video>` + beat-synced Khmer MP3 narration + 18% BGM ducking + zero-drift SRT/VTT/ASS subtitle timing.
- [x] **10. Real MP4 Export** — `POST /api/drama/render-mp4` rendering real playable H.264 + AAC 192k (`+faststart`) MP4s with post-render FFmpeg stream verification.
- [x] **11. End-to-End Testing** — `npm run drama:cli` (Import → Probe → Faster-Whisper Chinese ASR → FFmpeg Scene Detection → Edge-TTS Khmer Voice → FFmpeg H.264 MP4 Render → Stream Validation) + 122 Vitest tests + 3 Python tests.
- [x] **12. Production Build** — `tsc -b && vite build`, `backend tsc --noEmit`, and `oxlint` (0 warnings, 0 errors).
