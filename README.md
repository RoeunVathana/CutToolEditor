# creative-studio-CutTool

A visual & video creative editor for product templates, social posts, flyers, advertisements, background removal, and short video/audio exports.

## Tech Stack
- **Frontend:** React + TypeScript + Vite (`http://localhost:5173`)
- **Icons:** `lucide-react`
- **Backend:** Node.js + Express + TypeScript (`http://localhost:5000`)
- **Database:** PostgreSQL (`pg` driver, managed via **pgAdmin 4**) with local offline fallback
- **AI:** Google Gemini SDK (`@google/genai`)
- **Future Engine:** C++ / Rust compiled to WebAssembly (`engine-wasm/`)

## PostgreSQL / pgAdmin 4 Setup
1. Open **pgAdmin 4** and connect to your local PostgreSQL server (`localhost:5432`).
2. Right-click **Databases → Create → Database…** and name it `cuttool_studio`.
3. Copy `backend/.env.example` to `backend/.env` and set `DATABASE_URL`:
   ```env
   DATABASE_URL=postgresql://postgres:YOUR_PGADMIN_PASSWORD@localhost:5432/cuttool_studio
   ```
4. Start the backend (`cd backend && npm run dev`). It automatically creates the `projects`, `export_snapshots`, and `project_versions` tables (or you can run `backend/sql/schema.sql` directly in pgAdmin Query Tool).
5. Refresh `cuttool_studio → Schemas → public → Tables` in pgAdmin 4 to browse your projects and immutable exports.

## Running Locally
```powershell
# Terminal 1 — Backend
cd backend
npm run dev

# Terminal 2 — Frontend
cd frontend
npm run dev
```

## Running Tests & Checks
```powershell
# Frontend unit & acceptance tests
cd frontend
npm test
npm run lint
npm run build

# Backend TypeScript build
cd backend
npm run build
```
