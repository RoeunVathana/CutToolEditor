# KNOWN_ISSUES.md — Remaining Blockers & Limitations

1. **Unconfigured `GEMINI_API_KEY` (Only Remaining Blocker for 12/12 Live AI):** `backend/.env` does not currently contain a live `GEMINI_API_KEY`. The UI and API clearly report `Local Mode` / `local-fallback` for Chinese-to-Khmer translation and multimodal story recap planning until a valid Gemini API key is configured.
2. **Optional Stem Separation (`demucs`):** Vocal/BGM AI stem separation via `demucs` is not installed yet; audio mixing currently uses FFmpeg BGM ducking (`amix` + `alimiter`).
3. **Electron Desktop Packaging:** The application runs as a responsive React + Vite web studio backed by Express + PostgreSQL + Python/FFmpeg rather than a packaged `.exe` Electron installer.
