# ARCHITECTURE.md — Creative Studio CutTool + KhmerDrama AI Studio

## High-Level System Architecture
```text
┌──────────────────────────────────────────────────────────────────────┐
│ Frontend (React 19 + TypeScript + Vite @ http://localhost:5173)      │
│  ├── Design Mode (StudioCanvas 120fps GPU + Properties + Layers)     │
│  ├── Video Mode (VideoTimeline + CapCutMediaHub + mp4-muxer)         │
│  ├── KhmerDrama AI Studio (Recap, Dubbing, Zero-Drift Subtitles)     │
│  └── Admin Console (PostgreSQL Telemetry, Templates, Songs, AI MCP)   │
└───────────────────────────────┬──────────────────────────────────────┘
                                │ REST JSON + Static Media (/uploads)
                                ▼
┌──────────────────────────────────────────────────────────────────────┐
│ Backend API (Node.js + Express + TypeScript @ http://localhost:5000) │
│  ├── /api/projects, /api/templates, /api/assets, /api/songs          │
│  ├── /api/mcp (Standards-compliant JSON-RPC 2.0 MCP Server)          │
│  └── /api/drama (Capabilities, Glossary, Translate, Recap, TTS)      │
└──────────────┬────────────────────────────────┬──────────────────────┘
               │ pg Pool                        │ child_process / CLI
               ▼                                ▼
┌──────────────────────────────┐  ┌────────────────────────────────────┐
│ PostgreSQL 18 (cuttool_studio)│ │ Python Engine (engine/pipeline_cli.py)│
│  ├── projects, versions      │  │  ├── Zero-drift SRT/VTT/ASS parser │
│  ├── studio_templates/songs  │  │  ├── Khmer Validation Gate          │
│  └── drama_glossary_entries  │  │  └── FFmpeg arg builder / WAV synth│
└──────────────────────────────┘  └────────────────────────────────────┘
```
