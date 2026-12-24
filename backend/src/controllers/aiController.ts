import type { NextFunction, Request, Response } from 'express';
import {
  generateCaptions,
  generateSlideDeckOutline,
  generateText,
  suggestObjectEdit,
} from '../services/geminiService';

export async function handleGenerate(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await generateText(req.body.prompt.trim());
    return res.json(result);
  } catch (err) {
    return next(err);
  }
}

export async function handleEditSuggest(req: Request, res: Response, next: NextFunction) {
  try {
    const { target = 'person', mode = 'retouch', instruction = '', strength = 60 } = req.body ?? {};
    const result = await suggestObjectEdit({ target, mode, instruction, strength });
    return res.json(result);
  } catch (err) {
    return next(err);
  }
}

export async function handleCaptions(req: Request, res: Response, next: NextFunction) {
  try {
    const subject = (req.body.topic ?? req.body.script).trim();
    const durationSec = req.body.durationSec ?? 20;
    const result = await generateCaptions(subject, durationSec);
    return res.json(result);
  } catch (err) {
    return next(err);
  }
}

export async function handleGenerateSlides(req: Request, res: Response, next: NextFunction) {
  try {
    const { prompt, slideCount = 5, language = 'auto', themeId = 'auto' } = req.body ?? {};
    if (typeof prompt !== 'string' || !prompt.trim() || prompt.trim().length > 1500) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Please enter a slide prompt (1 to 1500 characters).',
        },
      });
    }
    const result = await generateSlideDeckOutline({
      prompt: prompt.trim(),
      slideCount: Number(slideCount) || 5,
      language: String(language || 'auto'),
      themeId: String(themeId || 'auto'),
    });
    return res.json(result);
  } catch (err) {
    return next(err);
  }
}
