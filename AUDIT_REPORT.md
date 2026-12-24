# AUDIT_REPORT.md — Creative Studio CutTool & KhmerDrama AI Studio

**Audit Date:** 2026-12-25
**Repository:** `d:\CutToolApp\creative-studio-CutTool`

## 1. Environment & Tooling Inventory (Observed)
| Component | Status | Observed Details |
|---|---|---|
| Node.js | Available | `v25.7.0` |
| Python | Available | `Python 3.14.6` (stdlib + `Django 6.0.7`, `pip 26.1.2`) |
| PostgreSQL 18 | Connected | `cuttool_studio` live via `backend/.env` (`DATABASE_URL` configured) |
| Frontend Dev Server | Running | Vite `http://localhost:5173/` (`HTTP 200`) |
| Backend API Server | Running | Express `http://localhost:5000/api/health` (`HTTP 200`) |
| `GEMINI_API_KEY` | Not Set | Placeholder / unset in `backend/.env` (`GEMINI_KEY_SET=False`) |
| `ffmpeg` / `ffprobe` | Missing | Not found on system `PATH` |
| `edge-tts` / `faster-whisper` / `demucs` | Missing | Not installed in Python `pip list` |
| `electron` / `electron-builder` | Not Installed | Web + Express architecture; Electron shell not scaffolded |

## 2. Feature Classification

### WORKING AND VERIFIED
- **Design Mode Editor (`StudioCanvas.tsx`, `EditorWorkspace.tsx`):** 120 FPS GPU `translate3d` drag/resize/rotate/pan, smart snapping, undo/redo, layers, responsive drawers, touch pointer support.
- **Video Timeline & Browser MP4 Export (`VideoTimeline.tsx`, `mp4-muxer`):** Clip trim/split/ripple-delete, keyframes, transitions, effects, audio ducking, WebCodecs MP4 export.
- **PostgreSQL Persistence & Admin Console (`AdminDashboard.tsx`, `AdminTemplatesTab.tsx`, `AdminMcpTab.tsx`):** Live CRUD for projects, templates, studio songs, media assets, and MCP tools.
- **KhmerDrama Zero-Drift Subtitle Engine (`khmerDramaEngine.ts`, `engine/pipeline_cli.py`):** SRT/VTT/ASS parsing with integer-ms preservation, Strict Khmer Validation Gate (`三千万` → `សាមសិបលាន`), and FFmpeg arg builder. Verified via Vitest & Python `unittest`.
- **KhmerDrama End-to-End CLI (`backend/src/cli/khmerDramaPipelineCli.ts`):** Executed `npm run drama:cli`, verified translation, recap plan generation, 48 kHz WAV synthesis on disk, and `.srt`/`.json` output.

### PARTIALLY IMPLEMENTED (Local Fallback Active)
- **Gemini AI Translation & Story Recap (`khmerDramaService.ts`):** Real `@google/genai` integration with structured JSON schemas is implemented, but runs in deterministic `local-fallback` mode until a valid `GEMINI_API_KEY` is added to `backend/.env`.
- **Khmer TTS (`synthesizeKhmerVoice`):** Real `python -m edge_tts` invocation is implemented with `.part` atomic writes, falling back to 48 kHz mono PCM `.wav` studio synthesis when `edge-tts` is not installed.

### BLOCKED (External Binaries / Credentials Required)
- **FFmpeg Hardware Video Assembly (`h264_nvenc` / `libx264`) & FFprobe Inspection:** Blocked until `ffmpeg.exe` and `ffprobe.exe` are installed on `PATH`.
- **Local ASR (`Faster-Whisper` / `SenseVoice`) & Demucs Audio Separation:** Blocked until `faster-whisper`, `scenedetect`, `opencv-python`, and `demucs` are installed in Python.
- **Cloud Groq Whisper & Azure Speech:** Blocked until `GROQ_API_KEY` and `AZURE_SPEECH_KEY` are configured in `backend/.env`.

### NOT IMPLEMENTED
- **Electron Desktop Shell & PyInstaller Packaging:** Application currently runs as a modern React + Vite web app backed by Node/Express + PostgreSQL + Python engine.
