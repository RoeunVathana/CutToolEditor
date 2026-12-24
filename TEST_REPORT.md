# TEST_REPORT.md — Verified Execution Results

**Executed:** 2026-12-25

## 1. Frontend Unit & Engine Tests (`vitest run`)
- **Command:** `Set-Location frontend; npm test`
- **Result:** **36 / 36 test files passed (122 / 122 tests passed)**

## 2. Frontend Linter & Production Build
- **Linter (`npm run lint` / `oxlint`):** **0 warnings, 0 errors** across 117 files.
- **Build (`npm run build` / `tsc -b && vite build`):** **Passed cleanly**.

## 3. Backend TypeScript Check (`npx tsc --noEmit`)
- **Command:** `Set-Location backend; npx tsc --noEmit`
- **Result:** **0 errors** (with `exactOptionalPropertyTypes: true`).

## 4. End-to-End Real ASR + Scene Detection + Khmer Neural TTS + FFmpeg MP4 Pipeline (`npm run drama:cli`)
- **Command:** `Set-Location backend; npm run drama:cli`
- **Result:** **Exited 0**
  - **Capabilities Probed:** Python `3.14.6`, **FFmpeg 9.0.2 = `true`**, **Edge-TTS 7.4.2 = `true`**, **Faster-Whisper 1.2.1 = `true`**, `geminiConfigured = false`.
  - **Real Media Probe (`probeMediaWithFfmpeg`):** `cli-e2e-source-drama.mp4` (`1280x720`, `30fps`, `5.09s`, `h264/aac`).
  - **Real Chinese ASR (`transcribeMediaChineseAsr` / `faster-whisper`):** Extracted 16 kHz mono WAV via FFmpeg and transcribed spoken Chinese (`lang=zh`, `segments=3`, `first="零反"`).
  - **Real Scene Detection & Keyframes (`analyzeVideoScenesWithFfmpeg`):** Extracted 3 real JPEG keyframes (`scene-7906f9eda2-1.jpg`, `scene-7906f9eda2-2.jpg`, `scene-7906f9eda2-3.jpg`).
  - **Real Khmer Neural Voice (`edge-tts`):** Synthesized 4 real `.mp3` files (`km-KH-PisethNeural`).
  - **Real FFmpeg H.264 MP4 Render (`renderKhmerDramaMp4`):** Rendered playable `backend/uploads/drama-exports/the-hidden-heir-ep01-recap-1798135961483.mp4` (`490,929 bytes`, `720x1280`, `5.07s`, `h264/aac`, `+faststart`).

## 5. Python Engine Unit Tests
- **Command:** `python -m unittest discover -s tests -v`
- **Result:** **3 / 3 tests passed (`OK`)**.
