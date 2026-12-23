import type { NextFunction, Request, Response } from 'express';
import { isDbConnected, pool } from '../db/postgres';
import { STARTER_STUDIO_ASSETS } from '../data/starterAssets';

export async function listAssets(req: Request, res: Response, next: NextFunction) {
  const q = String(req.query.q || '').trim().toLowerCase();
  const category = String(req.query.category || 'all').trim().toLowerCase();

  if (!pool || !isDbConnected()) {
    const filtered = STARTER_STUDIO_ASSETS.filter((a) => {
      if (category !== 'all' && a.category !== category) return false;
      if (
        q &&
        !a.name.toLowerCase().includes(q) &&
        !a.tags.toLowerCase().includes(q) &&
        !a.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
    return res.json({ assets: filtered, source: 'fallback' });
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
        `(LOWER(name) LIKE $${params.length} OR LOWER(tags) LIKE $${params.length} OR LOWER(category) LIKE $${params.length})`
      );
    }

    const sql = `
      SELECT id, name, category, tags, mime_type AS "mimeType", data_url AS "dataUrl",
             uploaded_by AS "uploadedBy", created_at AS "createdAt"
      FROM media_assets
      ${where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY created_at DESC
    `;

    const result = await pool.query(sql, params);
    return res.json({ assets: result.rows, source: 'postgresql' });
  } catch (err) {
    return next(err);
  }
}

export async function createAsset(req: Request, res: Response, next: NextFunction) {
  if (!pool || !isDbConnected()) {
    return res.status(503).json({
      error: { code: 'DATABASE_UNAVAILABLE', message: 'PostgreSQL is not connected.' },
    });
  }

  try {
    const { name, category = 'icon', tags = '', mimeType = 'image/png', dataUrl } = req.body ?? {};
    if (typeof name !== 'string' || !name.trim() || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Asset name and a valid image dataUrl (PNG, JPG, WEBP, SVG) are required.',
        },
      });
    }

    const id = `asset-admin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const result = await pool.query(
      `INSERT INTO media_assets (id, name, category, tags, mime_type, data_url, uploaded_by)
       VALUES ($1,$2,$3,$4,$5,$6,'admin')
       RETURNING id, name, category, tags, mime_type AS "mimeType", data_url AS "dataUrl",
                 uploaded_by AS "uploadedBy", created_at AS "createdAt"`,
      [id, name.trim(), String(category).toLowerCase(), String(tags).trim(), mimeType, dataUrl]
    );

    return res.status(201).json({ asset: result.rows[0], message: 'Asset saved to PostgreSQL' });
  } catch (err) {
    return next(err);
  }
}

export async function deleteAsset(req: Request, res: Response, next: NextFunction) {
  if (!pool || !isDbConnected()) {
    return res.status(503).json({
      error: { code: 'DATABASE_UNAVAILABLE', message: 'PostgreSQL is not connected.' },
    });
  }
  try {
    const { id } = req.params;
    await pool.query('DELETE FROM media_assets WHERE id = $1', [id]);
    return res.json({ message: 'Asset deleted from library' });
  } catch (err) {
    return next(err);
  }
}
