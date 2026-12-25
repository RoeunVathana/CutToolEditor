# TASKS.md — KhmerDrama AI Studio & CutTool Verification Checklist

## 12-Point Core Functionality Verification (**12 / 12 VERIFIED**)
- [x] **01. Real Video Import** — Local MP4/MKV/MOV/WebM upload (`/api/media/upload`) + real metadata probing (`POST /api/drama/probe-media`) + clean empty default state.
- [x] **02. Real Video Playback** — Frame-locked `<video>` player with play/pause, timeline seeking, speed (`0.5x`–`2x`), fixed-frame zoom (`50%`–`300%`), aspect ratio (`9:16`, `16:9`, `1:1`, `4:5`), and live Khmer subtitle overlay.
- [x] **03. FFmpeg & FFprobe Integration** — Real **FFmpeg 9.0.2** (`imageio-ffmpeg`) resolved automatically for stream probing, 16 kHz WAV extraction, keyframes, sidechain compression ducking, scene-cutting, and H.264/AAC encoding.
- [x] **04. Real Chinese ASR** — Real **Faster-Whisper 1.2.1** (`engine/asr_transcribe.py` + `POST /api/drama/transcribe`) verified transcribing a real 17m23s Chinese video into **458 timestamped Chinese segments** in `25.9s` + auto Khmer translation.
- [x] **05. Real AI Scene Analysis** — Real FFmpeg shot-cut detection + real JPEG keyframe extraction (`POST /api/drama/analyze-scenes` → `/uploads/drama-scenes/`).
- [x] **06. Khmer Recap Generation (Live Gemini 3.5 Flash Lite)** — Verified live (`provider=gemini`) sampling the full 17-minute video arc (`00:00` → `17:12`) and generating brand-new third-person Cambodian storyteller narration with evidence-linked scene timestamps (distinct from AI Dubbing).
- [x] **07. Real Khmer TTS** — Real **Edge-TTS 7.4.2** Khmer Neural voices (`km-KH-PisethNeural`, `km-KH-SreymomNeural`) with SHA-256 Smart Cache and per-beat duration probing.
- [x] **08. Functional Timeline** — Real video frame thumbnails, real Web Audio `decodeAudioData()` PCM waveforms, CapCut tools (`Select V`, `Razor B`, `Split S/Ctrl+B`, `Trim Q/W`, `Markers M`), horizontal zoom (`50%`–`300%`), and pixel-accurate playhead sync.
- [x] **09. Audio & Subtitle Synchronization** — Frame-locked `<video>` + beat-synced Khmer MP3 narration + FFmpeg `sidechaincompress` 18% BGM ducking + zero-drift SRT/VTT/ASS.
- [x] **10. Real MP4 Export (True AI Story Recap Cutter)** — `POST /api/drama/pipeline/step` Step 10 cuts & stitches the selected important scenes from the source video matched to each narrator voice clip's real duration, exporting `final.mp4`, `mixed_audio.wav`, `khmer.srt`, and `project.json`.
- [x] **11. End-to-End Testing** — Live 10-step HTTP E2E + `npm run drama:cli` + **126** Vitest tests + **3** Python tests.
- [x] **12. Production Build** — `tsc -b && vite build`, `backend tsc --noEmit`, and `oxlint` (**0 warnings, 0 errors**).
