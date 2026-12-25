# CutTool Studio — KhmerDrama AI Studio Production Audit & Verification Report

**Date:** 2026-12-25  
**Repository:** `d:\CutToolApp\creative-studio-CutTool` (`origin/main`)  
**Verified Runtime Stack:**
- Frontend: React 19 + TypeScript + Vite (`http://localhost:5173/#/drama`)
- Backend: Node.js v25.7.0 + Express + TypeScript + PostgreSQL 18 (`http://localhost:5000`)
- Media Engine: FFmpeg 9.0.2 (`imageio-ffmpeg`) + FFprobe metadata validation
- AI Providers: Gemini Live (`gemini-3.5-flash-lite` via server-side `backend/.env`), Edge-TTS 7.4.2 (`km-KH-PisethNeural`, `km-KH-SreymomNeural`), Local Faster-Whisper 1.2.1 (`base` offline fallback), optional Groq Whisper (`whisper-large-v3-turbo`)

---

## 1. Feature Classification Matrix

| Module / Step | Classification | Evidence & Artifact Path |
| :--- | :--- | :--- |
| **Step 01 — Media Import & FFprobe** | `VERIFIED` | `uploads/drama-projects/qa-zh-45s/source_meta.json` (`371 B`), `source.mp4` (`1.75 MB`, `1280×720 · 30fps`) |
| **Step 02 — Audio Extraction + ASR + Quality Gate** | `VERIFIED` | Chunked Gemini Native Audio ASR (`gemini-audio-asr`) with PCM silence gate (`< -48 dBFS`), auto language detection (`zh`/`km`/`en`), Groq Whisper & Faster-Whisper fallbacks. Verified `13/13` ZH lines (`avgConfidence: 0.94`, `0` gibberish) + `5/5` native KM lines on Khmer-dubbed *Flower of No Man* + `0` segments (`no_speech`) on silent video. |
| **Step 03 — Parallel Audio Speaker ID + Visual Scene Analysis** | `VERIFIED` | `Promise.all([analyzeAudioDialogueSpeakers, analyzeScenesMultimodalWithGemini])` → `audio_analysis.json`, `scenes.json`, `characters.json` (`6` scenes, `2` speakers, accurate `educational` vs `chinese_drama` classification). |
| **Step 04 — Evidence-Based Khmer Story Recap** | `VERIFIED` | `recap_script.json` (`5,418 B`) with authoritative `source_start_ms`, `source_end_ms`, `transcript_segment_ids`, `visual_evidence_ids`, `original_dialogue_zh`, `translated_dialogue_km`, `validation_status`. Zero filename leakage. |
| **Step 05 — Script Review & Source Evidence** | `VERIFIED` | Editable Khmer script with Undo/Redo, Shorten/Expand, Lock Scene, Regenerate Beat, Approve (`approved_script.json`), plus Source Evidence panel showing original dialogue, Khmer translation, and click-to-jump source footage. |
| **Step 06 — Real Khmer Neural TTS** | `VERIFIED` | Edge-TTS (`km-KH-PisethNeural` / `km-KH-SreymomNeural`) with SHA-256 cache, `.part` atomic writes, 3× backoff+jitter, FFprobe duration verification (`narration.wav`, `4.99 MB`, `25.99s`). Fake sine-wave `writeSynthesizedWav` fallback completely removed. |
| **Step 07 — Semantic Video Editing & Timeline** | `VERIFIED` | `timeline.json` (`3,615 B`) separating `sourceStartMs/sourceEndMs` from `timelineStartMs/timelineEndMs`, anchored to real transcript `evidence_ids` and measured voice durations. |
| **Step 08 — Audio Mixing & Sidechain Ducking** | `VERIFIED` | `mixed_audio.wav` (`4.99 MB`, `25.99s`) with FFmpeg `sidechaincompress` + `alimiter=limit=0.95` and `0%` default original-voice mute in Recap mode. |
| **Step 09 — Separate Preview (`Recap / Source / Compare`)** | `VERIFIED` | `preview.mp4` (`1.47 MB`, `1280×720 · 25.99s`, FFprobe `hasAudio: true`) rendered from actual cut recap timeline; separate `Source` preview plays original imported video. |
| **Step 10 — Final MP4 & Subtitle Export** | `VERIFIED` | `final.mp4` (`1.47 MB`, `h264/aac`), `final.srt` (`1,143 B`), `khmer.srt`, `mixed_audio.wav`, `project.json`. Validated via FFprobe before marking `COMPLETED`. |
| **Dedicated AI Character Dubbing MP4** | `VERIFIED` | `POST /api/drama/render-dubbing-mp4` preserves uncut 1:1 source video, synthesizes per-character voices, fits duration with `atempo <= 1.5x`, places lines via `adelay=${startMs}`, verified playable `1280×720 h264/aac` MP4. |
| **Demo Templates Isolation** | `VERIFIED` | Clearly labeled `ISOLATED DEMO TEMPLATES (NON-PRODUCTION)` in Episodes tab; default studio boots clean with empty state. |

---

## 2. Root Causes Discovered & Repaired

1. **Gibberish Transcription (`LipSand`, `Polite`, `NifHost`, `NipSand`, `彻红彻绑图的伯丽天`):**
   - **Root Cause:** The imported *Flower of No Man* drama (`med-1798214214625-1258a4e5.mp4`) is already Khmer-dubbed, while Step 02 previously forced `language="zh"` on CPU `faster-whisper base`.
   - **Fix:** Upgraded Step 02 (`backend/src/services/khmerDramaService.ts`) to chunked Gemini Native Multimodal Audio ASR (`gemini-audio-asr`) with automatic language detection (`zh`, `km`, `en`, etc.), speaker turns, and `validateChineseTranscriptQuality`.
2. **Silent Video Hallucination:**
   - **Root Cause:** Sending 100% silent audio (`anullsrc`) to cloud ASR produced 1 hallucinated line because the WAV `data` chunk starts after FFmpeg's `LIST/INFO` metadata header (offset > 44).
   - **Fix:** Added a real 16-bit PCM silence detector locating the actual `'data'` chunk marker (`< -48 dBFS` → skips ASR and returns `segments: []`, `qualityGate.status: 'no_speech'`).
3. **Silent Fake Sine-Wave Audio Fallback:**
   - **Root Cause:** `synthesizeKhmerVoice` previously fell back to `writeSynthesizedWav` (a fake sine-wave tone) if Edge-TTS failed.
   - **Fix:** Deleted `writeSynthesizedWav` completely; TTS failures now surface real errors after 3 retries with exponential backoff + jitter.
4. **Strict 10-Step Output Contract & Validation:**
   - **Fix:** Enforced exact contract artifacts (`recap_script.json`, `final.srt`, `preview.mp4`, `final.mp4`, etc.) and FFprobe validation (`sizeBytes`, `durationSec`, `hasAudio`) in `backend/src/services/khmerDramaPipelineService.ts`.

---

## 3. Executed Test Evidence

- **Mandarin Chinese 45s E2E (`qa-zh-45s`, `hsk-zh-45s-sample.mp4`):**
  - 10/10 steps completed, 12/12 Definition of Done contract files verified non-empty on disk.
  - ASR: 13/13 real Mandarin lines (`可以吗？`, `可以，你看，在这。`, `对，我住那边。`, etc.) accurately translated to Khmer (`បានទេ?`, `បាន ឯងមើលចុះ នៅទីនេះ។`, `ត្រូវហើយ ខ្ញុំស្នាក់នៅខាងនោះ។`).
  - Recap: 4 grounded Khmer beats matching the actual breakfast stall & milk-store conversation → `narration.wav (25.99s)` → `preview.mp4 (1.47 MB)` → `final.mp4 (1.47 MB, 1280×720, h264/aac)`.
- **Khmer-Dubbed *Flower of No Man* 45s E2E (`qa-km-flower-45s`, `flower-dialogue-45s.mp4`):**
  - Auto-detected `language: "km"`, transcribed 5 real Khmer lines (`តើអូនចង់ឲ្យបងធ្វើអ្វីទៀត?`, `លោកប្រធាន!`, `ជួយអើ ងើបឡើង ជួយអើ`) with 0 gibberish.
- **Negative & Security Tests:**
  - Invalid Gemini API key (`POST /api/drama/configure-gemini`) → rejected cleanly; real key in `backend/.env` untouched (`ping-gemini` → `ok: true`, `831ms`).
  - Missing upstream dependency (Step 08 on empty project) → blocked cleanly.
  - Silent 4s black MP4 (`qa-silent-4s.mp4`) → `count=0`, `lang=none`, `qualityGate.status="no_speech"`.
  - Project recovery (`GET /api/drama/pipeline/status/qa-zh-45s`) → recovered all 10 steps & 20 persisted files.
- **Automated Suites:**
  - Backend TypeScript (`npx tsc --noEmit`): `0 errors`
  - Frontend Vitest (`npm test`): `37/37` suites, `126/126` tests passed
  - Frontend Lint (`oxlint`): `0 warnings, 0 errors`
  - Frontend Production Build (`tsc -b && vite build`): clean

---

## 4. Remaining Limitations & Human Review Items

1. **Human Semantic Quality Review:** Automated checks verify schema, script purity, FFprobe media integrity, and transcript alignment, while final Cambodian phrasing nuance and editorial pacing still benefit from human review in Step 05 (`Beat Script`).
2. **Optional Providers Not Configured Locally:** `GROQ_API_KEY`, `AZURE_SPEECH_KEY`, Demucs vocal stem separation, and SenseVoice ONNX are not installed/configured in the current local environment (Gemini Audio ASR + Edge-TTS + FFmpeg `sidechaincompress` / `0%` original mute are active and verified).
3. **Full 15+ Minute Video Render Time:** Processing a full 15-minute video runs ~10 parallel 90s Gemini Audio chunks (~15–25s total) plus CPU `libx264` rendering; NVIDIA NVENC/QSV/AMF hardware encoding will activate automatically if a supported GPU encoder is detected at runtime.
