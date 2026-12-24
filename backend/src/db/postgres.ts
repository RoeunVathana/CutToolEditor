import 'dotenv/config';
import { Pool } from 'pg';
import { STARTER_STUDIO_ASSETS } from '../data/starterAssets';
import { ensureStarterAudioFiles, STARTER_STUDIO_SONGS } from '../data/starterSongs';

const connectionString = process.env.DATABASE_URL?.trim();

const hasPgConfig = Boolean(
  connectionString ||
    (process.env.PGHOST && process.env.PGDATABASE && process.env.PGUSER)
);

export const pool = hasPgConfig
  ? new Pool(
      connectionString
        ? { connectionString }
        : {
            host: process.env.PGHOST || 'localhost',
            port: Number(process.env.PGPORT || 5432),
            database: process.env.PGDATABASE || 'cuttool_studio',
            user: process.env.PGUSER || 'postgres',
            password: process.env.PGPASSWORD || '',
          }
    )
  : null;

let dbReady = false;
let dbErrorMessage: string | null = hasPgConfig
  ? null
  : 'DATABASE_URL not configured in backend/.env';

export function isDbConnected(): boolean {
  return dbReady;
}

export function getDbStatus(): { connected: boolean; engine: string; error: string | null } {
  return {
    connected: dbReady,
    engine: 'postgresql',
    error: dbErrorMessage,
  };
}

const INIT_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'design',
  status TEXT NOT NULL DEFAULT 'draft',
  folder TEXT,
  width INTEGER NOT NULL DEFAULT 800,
  height INTEGER NOT NULL DEFAULT 800,
  unit TEXT NOT NULL DEFAULT 'px',
  category TEXT NOT NULL DEFAULT 'Custom',
  format_label TEXT NOT NULL DEFAULT '800 x 800 px',
  data_json JSONB NOT NULL,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS export_snapshots (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  file_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'completed',
  editor_state_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS project_versions (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  pages_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS media_assets (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'icon',
  tags TEXT NOT NULL DEFAULT '',
  mime_type TEXT NOT NULL DEFAULT 'image/svg+xml',
  data_url TEXT NOT NULL,
  uploaded_by TEXT NOT NULL DEFAULT 'admin',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS studio_songs (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  artist TEXT NOT NULL DEFAULT 'CutTool Studio',
  category TEXT NOT NULL DEFAULT 'vlog',
  tags TEXT NOT NULL DEFAULT '',
  duration_sec REAL NOT NULL DEFAULT 15,
  mime_type TEXT NOT NULL DEFAULT 'audio/mpeg',
  audio_url TEXT NOT NULL,
  cover_url TEXT NOT NULL DEFAULT '',
  is_sfx BOOLEAN NOT NULL DEFAULT FALSE,
  uploaded_by TEXT NOT NULL DEFAULT 'admin',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS studio_templates (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'slide-deck',
  category TEXT NOT NULL DEFAULT 'Business',
  style TEXT NOT NULL DEFAULT 'Studio',
  description TEXT NOT NULL DEFAULT '',
  badge TEXT NOT NULL DEFAULT 'ADMIN',
  accent_color TEXT NOT NULL DEFAULT '#9AF2C1',
  width INTEGER NOT NULL DEFAULT 1280,
  height INTEGER NOT NULL DEFAULT 720,
  format_label TEXT NOT NULL DEFAULT '1280 x 720 px · Slides',
  pages_json JSONB NOT NULL,
  uploaded_by TEXT NOT NULL DEFAULT 'admin',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS drama_glossary_entries (
  id TEXT PRIMARY KEY,
  series_name TEXT NOT NULL DEFAULT 'Default Series',
  zh TEXT NOT NULL,
  km TEXT NOT NULL,
  gender TEXT NOT NULL DEFAULT 'neutral',
  role TEXT NOT NULL DEFAULT 'character',
  voice TEXT NOT NULL DEFAULT 'km-KH-PisethNeural',
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS drama_jobs (
  id TEXT PRIMARY KEY,
  mode TEXT NOT NULL DEFAULT 'recap',
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  progress INTEGER NOT NULL DEFAULT 0,
  payload_json JSONB NOT NULL,
  result_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;

export async function initDatabase(): Promise<boolean> {
  if (!pool) {
    dbReady = false;
    return false;
  }
  try {
    await pool.query('SELECT 1');
    await pool.query(INIT_SCHEMA_SQL);

    // Seed starter studio icons/badges if media_assets is empty
    const countRes = await pool.query('SELECT COUNT(*)::int AS count FROM media_assets');
    if ((countRes.rows[0]?.count || 0) === 0) {
      for (const item of STARTER_STUDIO_ASSETS) {
        await pool.query(
          `INSERT INTO media_assets (id, name, category, tags, mime_type, data_url, uploaded_by)
           VALUES ($1,$2,$3,$4,$5,$6,'admin')
           ON CONFLICT (id) DO NOTHING`,
          [item.id, item.name, item.category, item.tags, item.mimeType, item.dataUrl]
        );
      }
    }

    // Ensure playable starter studio songs exist on disk and seed studio_songs if empty
    ensureStarterAudioFiles();
    const songCountRes = await pool.query('SELECT COUNT(*)::int AS count FROM studio_songs');
    if ((songCountRes.rows[0]?.count || 0) === 0) {
      for (const song of STARTER_STUDIO_SONGS) {
        await pool.query(
          `INSERT INTO studio_songs
            (id, title, artist, category, tags, duration_sec, mime_type, audio_url, cover_url, is_sfx, uploaded_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'admin')
           ON CONFLICT (id) DO NOTHING`,
          [
            song.id,
            song.title,
            song.artist,
            song.category,
            song.tags,
            song.durationSec,
            song.mimeType,
            `/uploads/audio/${song.fileName}`,
            song.coverUrl,
            song.isSfx,
          ]
        );
      }
    }

    dbReady = true;
    dbErrorMessage = null;
    console.log(
      'PostgreSQL connected and schema verified (tables: projects, export_snapshots, project_versions, media_assets, studio_songs, studio_templates)'
    );
    return true;
  } catch (err) {
    dbReady = false;
    dbErrorMessage = err instanceof Error ? err.message : 'PostgreSQL connection failed';
    console.warn('PostgreSQL unavailable (app will continue in local mode):', dbErrorMessage);
    return false;
  }
}
