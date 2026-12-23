# creative-studio-CutTool

A visual & video creative editor for product templates, social posts, flyers, advertisements, and short video/audio exports.

## Tech Stack
- **Frontend:** React + TypeScript + Vite (`http://localhost:5173`)
- **Icons:** `lucide-react`
- **Backend:** Node.js + Express + TypeScript (`http://localhost:5000`)
- **AI:** Google Gemini SDK (`@google/genai`)
- **Future Engine:** C++ / Rust compiled to WebAssembly (`engine-wasm/`)

## Environment Setup
1. Copy `backend/.env.example` to `backend/.env`.
2. Set `GEMINI_API_KEY` in `backend/.env` (never commit `.env` or hardcode keys in the frontend).

## Running Locally
```powershell
# Terminal 1 — Backend
cd backend
npx tsx watch src/server.ts

# Terminal 2 — Frontend
cd frontend
npm run dev
```

## Running Tests & Checks
```powershell
# Frontend unit & Issue #816 acceptance tests
cd frontend
npm test
npm run lint
npm run build

# Backend TypeScript check
cd backend
npx tsc --noEmit
```
