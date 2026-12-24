# TEST_REPORT.md — Verified Execution Results

**Executed:** 2026-12-25

## 1. Frontend Unit & Engine Tests (`vitest run`)
- **Command:** `Set-Location frontend; npm test`
- **Result:** **36 / 36 test files passed (122 / 122 tests passed)**
- Includes `khmerDramaEngine.test.ts` (3 tests), `khmerDramaV2Engine.test.ts` (3 tests), `smoothMotion.test.ts` (3 tests), `responsiveLayout.test.ts` (3 tests), `videoCutEngine.test.ts` (10 tests), `aiSlideDeckBuilder.test.ts` (2 tests), `mcpHelpers.test.ts` (3 tests).

## 2. Frontend Linter & Production Build
- **Linter (`npm run lint` / `oxlint`):** **0 warnings, 0 errors** across 117 files.
- **Build (`npm run build` / `tsc -b && vite build`):** **Passed cleanly**.

## 3. Backend TypeScript Check (`npx tsc --noEmit`)
- **Command:** `Set-Location backend; npx tsc --noEmit`
- **Result:** **0 errors** (with `exactOptionalPropertyTypes: true`).

## 4. End-to-End Real FFmpeg MP4 & Khmer Neural TTS Pipeline (`npm run drama:cli`)
- **Command:** `Set-Location backend; npm run drama:cli`
- **Result:** **Exited 0**
  - **Capabilities Probed:** Python `3.14.6`, **FFmpeg 9.0.2 (`imageio-ffmpeg`) = `true`**, **Edge-TTS 7.4.2 = `true`**, `geminiConfigured = false`, 16 CPU cores, 15.8 GB RAM.
  - **Translation:** Translated 3 Chinese segments (`provider=local-fallback`, `repaired=0`).
  - **Recap Plan:** Generated 4-beat Khmer Story Recap (`beats=4`).
  - **Real Khmer Neural Voice (`edge-tts`):** Synthesized 4 real Khmer human-speech `.mp3` files (`km-KH-PisethNeural`) with SHA-256 caching.
  - **Real Media Probing (`probeMediaWithFfmpeg`):** Verified source `cli-e2e-source-drama.mp4` (`1280x720`, `30fps`, `6s`, `h264/aac`).
  - **Real FFmpeg H.264 MP4 Render (`renderKhmerDramaMp4`):** Rendered playable `backend/uploads/drama-exports/the-hidden-heir-ep01-recap-1798135704561.mp4` (`585,482 bytes`, `720x1280`, `6s`, `h264` + `aac` 192k, `+faststart`, 18% BGM ducking + concatenated Khmer Neural narration).
  - **Live HTTP API Probe (`POST /api/drama/probe-media`):** Verified `1280x720 h264/aac` over `http://localhost:5000`.
  - **Artifacts Exported:** `backend/uploads/drama-cli-out/translated_khmer.srt` and `recap_plan.json`.

## 5. Python Engine Unit Tests
- **Command:** `python -m unittest discover -s tests -v`
- **Result:** **3 / 3 tests passed (`OK` in `0.015s`)**.
