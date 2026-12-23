import type { NextFunction, Request, Response } from 'express';
import {
  generateCaptions,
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
