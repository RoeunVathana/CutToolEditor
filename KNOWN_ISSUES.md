# KNOWN_ISSUES.md — Remaining Blockers & Limitations

1. **Missing Native `ffmpeg` / `ffprobe` on PATH:** Server-side hardware encoding (`h264_nvenc`, `h264_qsv`, `h264_amf`, `libx264`) and FFprobe media probing cannot execute natively until FFmpeg is installed on Windows `PATH`. Browser MP4 assembly via CutTool Video Editor (`mp4-muxer`) works as a fallback.
2. **Unconfigured `GEMINI_API_KEY`:** `backend/.env` does not currently have a live `GEMINI_API_KEY`, so translation and story recap routes execute in deterministic `local-fallback` mode until a valid key is configured.
3. **Missing Python ML/TTS Packages:** `edge-tts`, `faster-whisper`, `scenedetect`, `opencv-python`, and `demucs` are not installed in the local Python 3.14.6 environment yet. TTS falls back cleanly to 48 kHz mono PCM WAV synthesis until `edge-tts` or Azure Speech is configured.
4. **Electron Desktop Packaging:** The application currently runs as a responsive React + Vite web application backed by Express + PostgreSQL + Python CLI rather than a packaged `.exe` Electron installer.
