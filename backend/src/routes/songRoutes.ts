import { Router } from 'express';
import { createSong, deleteSong, listSongs } from '../controllers/songController';

const router = Router();

router.get('/', listSongs);
router.post('/', createSong);
router.delete('/:id', deleteSong);

export default router;
