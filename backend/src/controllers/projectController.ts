import type { NextFunction, Request, Response } from 'express';
import { isDbConnected, pool } from '../db/postgres';

function ensureDb(res: Response): boolean {
  if (!pool || !isDbConnected()) {
    res.status(503).json({
      error: {
        code: 'DATABASE_UNAVAILABLE',
        message:
          'PostgreSQL is not connected. Set DATABASE_URL in backend/.env and create database "cuttool_studio" in pgAdmin.',
      },
    });
    return false;
  }
  return true;
}

export async function listProjects(_req: Request, res: Response, next: NextFunction) {
  if (!ensureDb(res)) return;
  try {
    const result = await pool!.query(
      'SELECT data_json FROM projects ORDER BY updated_at DESC'
    );
    return res.json({ projects: result.rows.map((r) => r.data_json) });
  } catch (err) {
    return next(err);
  }
}

export async function getProjectById(req: Request, res: Response, next: NextFunction) {
  if (!ensureDb(res)) return;
  try {
    const { id } = req.params;
    const result = await pool!.query('SELECT data_json FROM projects WHERE id = $1', [id]);
    if (result.rowCount === 0) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Project not found' } });
    }
    return res.json({ project: result.rows[0].data_json });
  } catch (err) {
    return next(err);
  }
}

export async function upsertProject(req: Request, res: Response, next: NextFunction) {
  if (!ensureDb(res)) return;
  const proj = req.body;
  if (!proj || typeof proj.id !== 'string' || typeof proj.name !== 'string') {
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'Project id and name are required' },
    });
  }

  const safeId = proj.id.trim().slice(0, 128);
  const safeName = proj.name.trim().slice(0, 200) || 'Untitled design';
  const safeWidth = Math.max(50, Math.min(8192, Math.round(Number(proj.width) || 800)));
  const safeHeight = Math.max(50, Math.min(8192, Math.round(Number(proj.height) || 800)));

  const client = await pool!.connect();
  try {
    await client.query('BEGIN');

    await client.query(
      `INSERT INTO projects (
        id, name, mode, status, folder, width, height, unit, category, format_label, data_json, deleted_at, created_at, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        mode = EXCLUDED.mode,
        status = EXCLUDED.status,
        folder = EXCLUDED.folder,
        width = EXCLUDED.width,
        height = EXCLUDED.height,
        unit = EXCLUDED.unit,
        category = EXCLUDED.category,
        format_label = EXCLUDED.format_label,
        data_json = EXCLUDED.data_json,
        deleted_at = EXCLUDED.deleted_at,
        updated_at = EXCLUDED.updated_at`,
      [
        safeId,
        safeName,
        proj.mode || 'design',
        proj.status || 'draft',
        proj.folder || null,
        safeWidth,
        safeHeight,
        proj.unit || 'px',
        proj.category || 'Custom',
        proj.formatLabel || `${safeWidth} x ${safeHeight} ${proj.unit || 'px'}`,
        JSON.stringify(proj),
        proj.deletedAt || null,
        proj.createdAt || new Date().toISOString(),
        proj.updatedAt || new Date().toISOString(),
      ]
    );

    // Sync immutable export snapshots (append-only via ON CONFLICT DO NOTHING)
    if (Array.isArray(proj.exportHistory)) {
      for (const exp of proj.exportHistory) {
        if (!exp?.id) continue;
        await client.query(
          `INSERT INTO export_snapshots (id, project_id, version, file_name, status, editor_state_json, created_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7)
           ON CONFLICT (id) DO NOTHING`,
          [
            exp.id,
            safeId,
            Number(exp.version) || 1,
            exp.fileName || `export-v${exp.version || 1}.mp4`,
            exp.status || 'completed',
            JSON.stringify(exp.editorState || {}),
            exp.createdAt || new Date().toISOString(),
          ]
        );
      }
    }

    // Sync version checkpoints (append-only)
    if (Array.isArray(proj.checkpoints)) {
      for (const chk of proj.checkpoints) {
        if (!chk?.id) continue;
        await client.query(
          `INSERT INTO project_versions (id, project_id, label, pages_json, created_at)
           VALUES ($1,$2,$3,$4,$5)
           ON CONFLICT (id) DO NOTHING`,
          [
            chk.id,
            safeId,
            chk.label || 'Checkpoint',
            JSON.stringify(chk.pages || []),
            chk.timestamp || new Date().toISOString(),
          ]
        );
      }
    }

    await client.query('COMMIT');
    return res.status(200).json({ project: proj, message: 'Project saved to PostgreSQL' });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    return next(err);
  } finally {
    client.release();
  }
}

export async function deleteProject(req: Request, res: Response, next: NextFunction) {
  if (!ensureDb(res)) return;
  try {
    const { id } = req.params;
    const permanent = req.query.permanent === 'true';
    if (permanent) {
      await pool!.query('DELETE FROM projects WHERE id = $1', [id]);
      return res.json({ message: 'Project permanently deleted' });
    }
    await pool!.query(
      `UPDATE projects
       SET status = 'deleted', deleted_at = NOW(), updated_at = NOW(),
           data_json = jsonb_set(data_json, '{status}', '"deleted"')
       WHERE id = $1`,
      [id]
    );
    return res.json({ message: 'Project moved to Trash' });
  } catch (err) {
    return next(err);
  }
}

export async function restoreProject(req: Request, res: Response, next: NextFunction) {
  if (!ensureDb(res)) return;
  try {
    const { id } = req.params;
    await pool!.query(
      `UPDATE projects
       SET status = 'draft', deleted_at = NULL, updated_at = NOW(),
           data_json = jsonb_set(data_json, '{status}', '"draft"')
       WHERE id = $1`,
      [id]
    );
    return res.json({ message: 'Project restored from Trash' });
  } catch (err) {
    return next(err);
  }
}

export async function listProjectExports(req: Request, res: Response, next: NextFunction) {
  if (!ensureDb(res)) return;
  try {
    const { id } = req.params;
    const result = await pool!.query(
      'SELECT id, version, file_name AS "fileName", status, editor_state_json AS "editorState", created_at AS "createdAt" FROM export_snapshots WHERE project_id = $1 ORDER BY version DESC',
      [id]
    );
    return res.json({ exports: result.rows });
  } catch (err) {
    return next(err);
  }
}

export async function listProjectVersions(req: Request, res: Response, next: NextFunction) {
  if (!ensureDb(res)) return;
  try {
    const { id } = req.params;
    const result = await pool!.query(
      'SELECT id, label, pages_json AS "pages", created_at AS "timestamp" FROM project_versions WHERE project_id = $1 ORDER BY created_at DESC',
      [id]
    );
    return res.json({ versions: result.rows });
  } catch (err) {
    return next(err);
  }
}
