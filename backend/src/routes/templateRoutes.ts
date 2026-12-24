import { Router } from 'express';
import { createTemplate, deleteTemplate, listTemplates } from '../controllers/templateController';

const router = Router();

router.get('/', listTemplates);
router.post('/', createTemplate);
router.delete('/:id', deleteTemplate);

export default router;
