# TEST_REPORT.md — Verified Execution Results

**Executed:** 2026-12-25

## 1. Frontend Unit & Engine Tests (`vitest run`)
- **Command:** `Set-Location frontend; npm test`
- **Result:** **37 / 37 test files passed (126 / 126 tests passed)**

## 2. Frontend Linter & Production Build
- **Linter (`npm run lint` / `oxlint`):** **0 warnings, 0 errors** across 119 files.
- **Build (`npm run build` / `tsc -b && vite build`):** **Passed cleanly**.

## 3. Backend TypeScript Check (`npx tsc --noEmit`)
- **Command:** `Set-Location backend; npx tsc --noEmit`
- **Result:** **0 errors** (with `exactOptionalPropertyTypes: true`).

## 4. Live Multimodal Accuracy & Regression Test (17m23s Real HSK Chinese Educational Video)
- **Source Video:** `1280×720`, `30fps`, `1043.49s` (`17m23s`), `h264/aac`
- **Step 02 (Faster-Whisper 1.2.1 + Auto Khmer Translation):** `25.9s` → **458 real Chinese segments** transcribed & translated to Khmer.
- **Step 03 (Gemini 3.5 Flash Lite Multimodal Keyframe Analysis):** `7.5s` → `visualProvider="gemini-multimodal"`, `6` evidence-based scenes, accurately classified `contentType="educational"` (`"animated instructional video style with pinyin subtitles"`).
- **Step 04 (Evidence-Grounded Khmer Recap):** `6.6s` → `provider="gemini"`, `6` pure Cambodian Khmer beats (`intro`, `lesson`, `example`, `summary`), **0 filename leakage**, **0 stray Chinese/Thai characters**, **0 fake drama/action labels**.
- **Step 07 (Semantic Evidence Matching):** `3ms` → ranked & matched `6` scenes by `evidence_ids` + timestamp overlap → `42.3s` recap timeline.
- **Step 09 (True Cut-Recap Preview):** `3.0s` → `preview.mp4` (`1280×720 · 42.27s cut recap`, `h264/aac`).
- **Step 10 (True Cut-Recap Final Export):** `3.3s` → `final.mp4` (`2.80 MB · 1280×720 · h264/aac · +faststart`) + `mixed_audio.wav` + `khmer.srt` + `project.json`.

## 5. Python Engine Unit Tests
- **Command:** `python -m unittest discover -s tests -v`
- **Result:** **3 / 3 tests passed (`OK`)**.
