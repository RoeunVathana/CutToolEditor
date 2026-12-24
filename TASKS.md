# TASKS.md — KhmerDrama AI Studio & CutTool Roadmap

## Completed & Verified
- [x] Core Design, Video, Audio, Template & Admin Studio (`Creative Studio CutTool`)
- [x] 120 FPS GPU `translate3d` positioning & `requestAnimationFrame` coalescing (`smoothMotion.ts`)
- [x] Full Desktop / Tablet / Mobile responsive layouts & touch Pointer Events (`responsiveLayout.ts`)
- [x] PostgreSQL schema (`drama_glossary_entries`, `drama_jobs`, `studio_templates`, `projects`)
- [x] Zero-drift SRT/VTT/ASS parser & serializer + Strict Khmer Validation Gate (`khmerDramaEngine.ts`)
- [x] Bounded 3-worker parallel TTS synthesis + beat-synced playback (`KhmerDramaStudio.tsx`)
- [x] Independent End-to-End CLI Runner (`backend/src/cli/khmerDramaPipelineCli.ts` -> `npm run drama:cli`)
- [x] Python Processing Engine + `unittest` suite (`engine/pipeline_cli.py`, `tests/test_khmer_drama_engine.py`)

## Pending (Requires Environment Binaries / API Keys)
- [ ] Install `ffmpeg` + `ffprobe` on Windows `PATH` and verify NVENC/libx264 MP4 rendering
- [ ] Add valid `GEMINI_API_KEY` in `backend/.env` to activate live Gemini 2.5 Flash translation & multimodal story recap
- [ ] Install Python AI dependencies (`pip install edge-tts faster-whisper scenedetect opencv-python demucs pytest`)
- [ ] Optional: Wrap `frontend/` + `backend/` + `engine/` into Electron Builder + PyInstaller Windows `.exe` installer
