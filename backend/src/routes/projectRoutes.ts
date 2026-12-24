import { Router } from 'express';
import {
  deleteProject,
  getProjectById,
  listProjectExports,
  listProjectVersions,
  listProjects,
  restoreProject,
  upsertProject,
} from '../controllers/projectController';

const router = Router();

router.get('/', listProjects);
router.post('/', upsertProject);
router.get('/:id', getProjectById);
router.patch('/:id', upsertProject);
router.delete('/:id', deleteProject);
router.post('/:id/restore', restoreProject);
router.get('/:id/exports', listProjectExports);
router.get('/:id/versions', listProjectVersions);

export default router;
