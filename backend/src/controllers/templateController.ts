import type { NextFunction, Request, Response } from 'express';
import { isDbConnected, pool } from '../db/postgres';

export interface StoredStudioTemplate {
  id: string;
  name: string;
  kind: 'slide-deck' | 'design';
  category: string;
  style: string;
  description: string;
  badge: string;
  accentColor: string;
  width: number;
  height: number;
  formatLabel: string;
  pages: unknown[];
  uploadedBy: string;
  createdAt: string;
}

const memoryTemplates: StoredStudioTemplate[] = [];

function normalizeRow(row: Record<string, unknown>): StoredStudioTemplate {
  const rawPages = row.pages ?? row.pages_json;
  const pages = Array.isArray(rawPages) ? rawPages : [];
  return {
    id: String(row.id || ''),
    name: String(row.name || 'Untitled Template'),
    kind: row.kind === 'design' ? 'design' : 'slide-deck',
    category: String(row.category || 'Business'),
    style: String(row.style || 'Studio'),
    description: String(row.description || ''),
    badge: String(row.badge || 'ADMIN'),
    accentColor: String(row.accentColor ?? row.accent_color ?? '#9AF2C1'),
    width: Number(row.width || 1280),
    height: Number(row.height || 720),
    formatLabel: String(row.formatLabel ?? row.format_label ?? '1280 × 720 px'),
    pages,
    uploadedBy: String(row.uploadedBy ?? row.uploaded_by ?? 'admin'),
    createdAt: String(row.createdAt ?? row.created_at ?? new Date().toISOString()),
  };
}

export async function listTemplates(req: Request, res: Response, next: NextFunction) {
  const q = String(req.query.q || '').trim().toLowerCase();
  const category = String(req.query.category || 'all').trim().toLowerCase();
  const kind = String(req.query.kind || 'all').trim().toLowerCase();

  if (!pool || !isDbConnected()) {
    const filtered = memoryTemplates.filter((tpl) => {
      if (kind !== 'all' && tpl.kind.toLowerCase() !== kind) return false;
      if (category !== 'all' && tpl.category.toLowerCase() !== category) return false;
      if (
        q &&
        !tpl.name.toLowerCase().includes(q) &&
        !tpl.category.toLowerCase().includes(q) &&
        !tpl.description.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
    return res.json({ templates: filtered, source: 'memory' });
  }

  try {
    const params: string[] = [];
    const where: string[] = [];

    if (kind && kind !== 'all') {
      params.push(kind);
      where.push(`LOWER(kind) = $${params.length}`);
    }
    if (category && category !== 'all') {
      params.push(category);
      where.push(`LOWER(category) = $${params.length}`);
    }
    if (q) {
      params.push(`%${q}%`);
      where.push(
        `(LOWER(name) LIKE $${params.length} OR LOWER(category) LIKE $${params.length} OR LOWER(description) LIKE $${params.length})`
      );
    }

    const sql = `
      SELECT id, name, kind, category, style, description, badge,
             accent_color AS "accentColor", width, height,
             format_label AS "formatLabel", pages_json AS "pages",
             uploaded_by AS "uploadedBy", created_at AS "createdAt"
      FROM studio_templates
      ${where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY created_at DESC
    `;

    const result = await pool.query(sql, params);
    const templates = result.rows.map((r) => normalizeRow(r as Record<string, unknown>));
    return res.json({ templates, source: 'postgresql' });
  } catch (err) {
    return next(err);
  }
}

export async function createTemplate(req: Request, res: Response, next: NextFunction) {
  try {
    const body = req.body ?? {};
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const kind: 'slide-deck' | 'design' = body.kind === 'design' ? 'design' : 'slide-deck';
    const category =
      typeof body.category === 'string' && body.category.trim()
        ? body.category.trim().slice(0, 64)
        : kind === 'slide-deck'
          ? 'Business'
          : 'Product Card';
    const style =
      typeof body.style === 'string' && body.style.trim()
        ? body.style.trim().slice(0, 32)
        : 'Studio';
    const description =
      typeof body.description === 'string' ? body.description.trim().slice(0, 320) : '';
    const badge =
      typeof body.badge === 'string' && body.badge.trim()
        ? body.badge.trim().toUpperCase().slice(0, 16)
        : 'ADMIN';
    const accentColor =
      typeof body.accentColor === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(body.accentColor.trim())
        ? body.accentColor.trim()
        : '#9AF2C1';
    const width = Math.round(Number(body.width || 1280));
    const height = Math.round(Number(body.height || 720));
    const pages = Array.isArray(body.pages) ? body.pages : [];

    if (!name || name.length > 120) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Template name is required (1 to 120 characters).',
        },
      });
    }

    if (!Number.isFinite(width) || !Number.isFinite(height) || width < 100 || height < 100 || width > 8000 || height > 8000) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Template width and height must be between 100 and 8000 px.',
        },
      });
    }

    if (pages.length === 0 || pages.length > 50) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Template must contain between 1 and 50 pages/slides.',
        },
      });
    }

    const formatLabel =
      typeof body.formatLabel === 'string' && body.formatLabel.trim()
        ? body.formatLabel.trim().slice(0, 80)
        : `${width} × ${height} px${kind === 'slide-deck' ? ' · Slides' : ''}`;

    const id = `tpl-admin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    if (!pool || !isDbConnected()) {
      const item: StoredStudioTemplate = {
        id,
        name,
        kind,
        category,
        style,
        description,
        badge,
        accentColor,
        width,
        height,
        formatLabel,
        pages,
        uploadedBy: 'admin',
        createdAt: new Date().toISOString(),
      };
      memoryTemplates.unshift(item);
      return res.status(201).json({ template: item, message: 'Template published (in-memory mode)' });
    }

    const result = await pool.query(
      `INSERT INTO studio_templates
        (id, name, kind, category, style, description, badge, accent_color, width, height, format_label, pages_json, uploaded_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,'admin')
       RETURNING id, name, kind, category, style, description, badge,
                 accent_color AS "accentColor", width, height,
                 format_label AS "formatLabel", pages_json AS "pages",
                 uploaded_by AS "uploadedBy", created_at AS "createdAt"`,
      [
        id,
        name,
        kind,
        category,
        style,
        description,
        badge,
        accentColor,
        width,
        height,
        formatLabel,
        JSON.stringify(pages),
      ]
    );

    return res.status(201).json({
      template: normalizeRow(result.rows[0] as Record<string, unknown>),
      message: 'Template published to PostgreSQL',
    });
  } catch (err) {
    return next(err);
  }
}

export async function deleteTemplate(req: Request, res: Response, next: NextFunction) {
  const { id } = req.params;
  if (!id) {
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'Template ID is required.' },
    });
  }

  if (!pool || !isDbConnected()) {
    const idx = memoryTemplates.findIndex((t) => t.id === id);
    if (idx !== -1) memoryTemplates.splice(idx, 1);
    return res.json({ message: 'Template deleted' });
  }

  try {
    await pool.query('DELETE FROM studio_templates WHERE id = $1', [id]);
    return res.json({ message: 'Template deleted from PostgreSQL' });
  } catch (err) {
    return next(err);
  }
}
