import type { NextFunction, Request, Response } from 'express';
import { getDbStatus, isDbConnected, pool } from '../db/postgres';
import { isGeminiConfigured } from '../services/geminiService';

export async function getAdminOverview(_req: Request, res: Response, next: NextFunction) {
  const dbStatus = getDbStatus();
  const basePayload = {
    system: {
      nodeVersion: process.version,
      uptimeSeconds: Math.round(process.uptime()),
      geminiConfigured: isGeminiConfigured,
      database: dbStatus,
      databaseName: process.env.PGDATABASE || 'cuttool_studio',
    },
    counts: {
      totalProjects: 0,
      activeProjects: 0,
      trashedProjects: 0,
      completedProjects: 0,
      totalExports: 0,
      totalVersions: 0,
      totalAssets: 0,
      totalSongs: 0,
      totalTemplates: 0,
    },
    projects: [] as Array<Record<string, unknown>>,
    exports: [] as Array<Record<string, unknown>>,
  };

  if (!pool || !isDbConnected()) {
    return res.json(basePayload);
  }

  try {
    const [projRes, expRes, verRes, assetRes, songRes, tplRes] = await Promise.all([
      pool.query(
        `SELECT id, name, mode, status, folder, width, height, unit, category, format_label AS "formatLabel",
                deleted_at AS "deletedAt", created_at AS "createdAt", updated_at AS "updatedAt"
         FROM projects
         ORDER BY updated_at DESC`
      ),
      pool.query(
        `SELECT e.id, e.project_id AS "projectId", p.name AS "projectName", e.version,
                e.file_name AS "fileName", e.status, e.editor_state_json AS "editorState", e.created_at AS "createdAt"
         FROM export_snapshots e
         LEFT JOIN projects p ON p.id = e.project_id
         ORDER BY e.created_at DESC
         LIMIT 50`
      ),
      pool.query('SELECT COUNT(*)::int AS count FROM project_versions'),
      pool.query('SELECT COUNT(*)::int AS count FROM media_assets'),
      pool.query('SELECT COUNT(*)::int AS count FROM studio_songs'),
      pool.query('SELECT COUNT(*)::int AS count FROM studio_templates'),
    ]);

    const rows = projRes.rows;
    const trashed = rows.filter((r) => r.status === 'deleted').length;
    const completed = rows.filter((r) => r.status === 'completed' || r.status === 'approved').length;

    return res.json({
      ...basePayload,
      counts: {
        totalProjects: rows.length,
        activeProjects: rows.length - trashed,
        trashedProjects: trashed,
        completedProjects: completed,
        totalExports: expRes.rowCount || 0,
        totalVersions: verRes.rows[0]?.count || 0,
        totalAssets: assetRes.rows[0]?.count || 0,
        totalSongs: songRes.rows[0]?.count || 0,
        totalTemplates: tplRes.rows[0]?.count || 0,
      },
      projects: rows,
      exports: expRes.rows,
    });
  } catch (err) {
    return next(err);
  }
}
