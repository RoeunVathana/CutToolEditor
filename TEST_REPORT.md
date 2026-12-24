# TEST_REPORT.md — Verified Execution Results

**Executed:** 2026-12-25

## 1. Frontend Unit & Engine Tests (`vitest run`)
- **Command:** `Set-Location frontend; npm test`
- **Result:** **37 / 37 test files passed (126 / 126 tests passed)**
- Includes `dramaPipelineWorkflow.test.ts` (4 tests verifying 10-step outputs, dependency validation, `STALE` downstream invalidation, and estimated remaining time).

## 2. Frontend Linter & Production Build
- **Linter (`npm run lint` / `oxlint`):** **0 warnings, 0 errors** across 119 files.
- **Build (`npm run build` / `tsc -b && vite build`):** **Passed cleanly**.

## 3. Backend TypeScript Check (`npx tsc --noEmit`)
- **Command:** `Set-Location backend; npx tsc --noEmit`
- **Result:** **0 errors** (with `exactOptionalPropertyTypes: true`).

## 4. Live 10-Step HTTP Pipeline E2E Verification (`POST /api/drama/pipeline/step`)
- **Step 01:** `completed` → `source.mp4`, `source_meta.json` (`1280×720 · 30fps · 5.09s · h264/aac`)
- **Step 02:** `completed` → `transcript.json`, `source.srt` (`Faster-Whisper 1.2.1`, `lang=zh`, `3` segments)
- **Step 03:** `completed` → `scenes.json`, `characters.json` (`3` real scenes + JPEG keyframes)
- **Step 04:** `completed` → `recap.json` (`4`-beat Khmer recap)
- **Step 05:** `completed` → `approved_script.json` (`4` approved beats + Undo/Redo/Shorten/Expand)
- **Step 06:** `completed` → `narration.wav` (`27.72s`, 4 real Edge-TTS Khmer Neural clips)
- **Step 07:** `completed` → `timeline.json` (`4` matched video scenes)
- **Step 08:** `completed` (`188ms`) → `mixed_audio.wav` (`27.72s`, FFmpeg `sidechaincompress=threshold=0.03:ratio=8:attack=20:release=250` + `alimiter`)
- **Step 09:** `completed` → `preview.mp4` (`480×854 · 5.07s`)
- **Step 10:** `completed` (`719ms`) → `final.mp4`, `mixed_audio.wav`, `khmer.srt`, `project.json` (`0.47 MB · 720×1280 · h264/aac · +faststart`)

## 5. Python Engine Unit Tests
- **Command:** `python -m unittest discover -s tests -v`
- **Result:** **3 / 3 tests passed (`OK`)**.
