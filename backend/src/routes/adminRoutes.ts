import { Router } from 'express';
import { getAdminOverview } from '../controllers/adminController';

const router = Router();

router.get('/overview', getAdminOverview);

export default router;
