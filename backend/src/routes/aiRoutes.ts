import { Router } from 'express';
import {
  handleCaptions,
  handleEditSuggest,
  handleGenerate,
  handleGenerateSlides,
} from '../controllers/aiController';
import {
  validateCaptionsBody,
  validateEditSuggestBody,
  validateGenerateBody,
} from '../middleware/validateRequest';

const router = Router();

router.post('/generate', validateGenerateBody, handleGenerate);
router.post('/generate-slides', handleGenerateSlides);
router.post('/edit-suggest', validateEditSuggestBody, handleEditSuggest);
router.post('/captions', validateCaptionsBody, handleCaptions);

export default router;
