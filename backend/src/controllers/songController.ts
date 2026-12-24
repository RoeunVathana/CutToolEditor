import fs from 'fs';
import path from 'path';
import type { NextFunction, Request, Response } from 'express';
import { isDbConnected, pool } from '../db/postgres';
import {
  ensureStarterAudioFiles,
  getAudioUploadDir,
  STARTER_STUDIO_SONGS,
} from '../data/starterSongs';

const AUDIO_MIME_TO_EXT: Record<string, string> = {
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/wave': 'wav',
  'audio/ogg': 'ogg',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/aac': 'aac',
  'audio/webm': 'webm',
  'audio/flac': 'flac',
};

const MAX_AUDIO_BYTES = 22 * 1024 * 1024; // 22MB

export async function listSongs(req: Request, res: Response, next: NextFunction) {
  const q = String(req.query.q || '').trim().toLowerCase();
  const category = String(req.query.category || 'all').trim().toLowerCase();

  if (!pool || !isDbConnected()) {
    ensureStarterAudioFiles();
    const filtered = STARTER_STUDIO_SONGS.filter((s) => {
      if (category !== 'all' && s.category !== category) return false;
      if (
        q &&
        !s.title.toLowerCase().includes(q) &&
        !s.artist.toLowerCase().includes(q) &&
        !s.tags.toLowerCase().includes(q) &&
        !s.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    }).map((s) => ({
      id: s.id,
      title: s.title,
      artist: s.artist,
      category: s.category,
      tags: s.tags,
      durationSec: s.durationSec,
      mimeType: s.mimeType,
      audioUrl: `/uploads/audio/${s.fileName}`,
      coverUrl: s.coverUrl,
      isSfx: s.isSfx,
      uploadedBy: 'admin',
    }));
    return res.json({ songs: filtered, source: 'fallback' });
  }

  try {
    const params: string[] = [];
    const where: string[] = [];

    if (category && category !== 'all') {
      params.push(category);
      where.push(`LOWER(category) = $${params.length}`);
    }
    if (q) {
      params.push(`%${q}%`);
      where.push(
        `(LOWER(title) LIKE $${params.length} OR LOWER(artist) LIKE $${params.length} OR LOWER(tags) LIKE $${params.length} OR LOWER(category) LIKE $${params.length})`
      );
    }

    const sql = `
      SELECT id, title, artist, category, tags,
             duration_sec AS "durationSec",
             mime_type AS "mimeType",
             audio_url AS "audioUrl",
             cover_url AS "coverUrl",
             is_sfx AS "isSfx",
             uploaded_by AS "uploadedBy",
             created_at AS "createdAt"
      FROM studio_songs
      ${where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY created_at DESC
    `;

    const result = await pool.query(sql, params);
    return res.json({ songs: result.rows, source: 'postgresql' });
  } catch (err) {
    return next(err);
  }
}

export async function createSong(req: Request, res: Response, next: NextFunction) {
  if (!pool || !isDbConnected()) {
    return res.status(503).json({
      error: { code: 'DATABASE_UNAVAILABLE', message: 'PostgreSQL is not connected.' },
    });
  }

  try {
    const {
      title,
      artist = 'CutTool Studio',
      category = 'vlog',
      tags = '',
      durationSec = 15,
      mimeType = 'audio/mpeg',
      audioDataUrl,
      coverUrl = '',
      isSfx = false,
    } = req.body ?? {};

    if (typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'Song title is required.' },
      });
    }

    if (typeof audioDataUrl !== 'string' || !audioDataUrl.startsWith('data:audio/')) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Please select a valid audio file (MP3, WAV, OGG, M4A, AAC, FLAC).',
        },
      });
    }

    const match = /^data:(audio\/[a-z0-9.+-]+);base64,(.+)$/i.exec(audioDataUrl);
    if (!match) {
      return res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'Invalid base64 audio payload.' },
      });
    }

    const detectedMime = (match[1] ?? 'audio/mpeg').toLowerCase();
    const base64Body = match[2] ?? '';
    const ext = AUDIO_MIME_TO_EXT[detectedMime] || AUDIO_MIME_TO_EXT[String(mimeType).toLowerCase()] || 'mp3';
    const rawBuffer = Buffer.from(base64Body, 'base64');

    if (rawBuffer.length === 0 || rawBuffer.length > MAX_AUDIO_BYTES) {
      return res.status(400).json({
        error: {
          code: 'FILE_TOO_LARGE',
          message: 'Audio file must be between 1 KB and 22 MB.',
        },
      });
    }

    const id = `song-admin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const safeFileName = `${id}.${ext}`;
    const uploadDir = getAudioUploadDir();
    const diskPath = path.join(uploadDir, safeFileName);
    fs.writeFileSync(diskPath, rawBuffer);

    const safeCover =
      typeof coverUrl === 'string' && coverUrl.startsWith('data:image/') ? coverUrl : '';
    const safeDuration = Number.isFinite(Number(durationSec))
      ? Math.max(0.5, Math.min(3600, Number(Number(durationSec).toFixed(1))))
      : 15;
    const normalizedCategory = String(category || 'vlog').trim().toLowerCase();
    const audioUrl = `/uploads/audio/${safeFileName}`;

    const result = await pool.query(
      `INSERT INTO studio_songs
        (id, title, artist, category, tags, duration_sec, mime_type, audio_url, cover_url, is_sfx, uploaded_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'admin')
       RETURNING id, title, artist, category, tags,
                 duration_sec AS "durationSec",
                 mime_type AS "mimeType",
                 audio_url AS "audioUrl",
                 cover_url AS "coverUrl",
                 is_sfx AS "isSfx",
                 uploaded_by AS "uploadedBy",
                 created_at AS "createdAt"`,
      [
        id,
        title.trim(),
        String(artist || 'CutTool Studio').trim(),
        normalizedCategory,
        String(tags || '').trim(),
        safeDuration,
        detectedMime,
        audioUrl,
        safeCover,
        Boolean(isSfx || normalizedCategory === 'sfx'),
      ]
    );

    return res.status(201).json({
      song: result.rows[0],
      message: 'Song published to PostgreSQL Studio Audio Library',
    });
  } catch (err) {
    return next(err);
  }
}

export async function deleteSong(req: Request, res: Response, next: NextFunction) {
  if (!pool || !isDbConnected()) {
    return res.status(503).json({
      error: { code: 'DATABASE_UNAVAILABLE', message: 'PostgreSQL is not connected.' },
    });
  }

  try {
    const { id } = req.params;
    const found = await pool.query('SELECT audio_url AS "audioUrl" FROM studio_songs WHERE id = $1', [id]);
    await pool.query('DELETE FROM studio_songs WHERE id = $1', [id]);

    const audioUrl = found.rows[0]?.audioUrl as string | undefined;
    if (audioUrl && audioUrl.startsWith('/uploads/audio/')) {
      const base = path.basename(audioUrl);
      const filePath = path.join(getAudioUploadDir(), base);
      if (fs.existsSync(filePath) && !base.startsWith('starter-')) {
        try {
          fs.unlinkSync(filePath);
        } catch {
          // ignore cleanup failure
        }
      }
    }

    return res.json({ message: 'Song deleted from library' });
  } catch (err) {
    return next(err);
  }
}
