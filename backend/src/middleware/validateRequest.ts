import type { NextFunction, Request, Response } from 'express';

export function validateGenerateBody(req: Request, res: Response, next: NextFunction) {
  const { prompt } = req.body ?? {};
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 4000) {
    return res.status(400).json({ error: 'Valid prompt (1-4000 characters) is required' });
  }
  return next();
}

export function validateEditSuggestBody(req: Request, res: Response, next: NextFunction) {
  const { target = 'person', mode = 'retouch', instruction = '', strength = 60 } = req.body ?? {};
  const allowedTargets = ['person', 'product', 'background', 'logo'];
  if (!allowedTargets.includes(String(target))) {
    return res.status(400).json({ error: 'Invalid target region' });
  }
  if (typeof mode !== 'string' || typeof instruction !== 'string' || instruction.length > 1000) {
    return res.status(400).json({ error: 'Invalid mode or instruction' });
  }
  if (typeof strength !== 'number' || Number.isNaN(strength) || strength < 0 || strength > 100) {
    return res.status(400).json({ error: 'Strength must be a number between 0 and 100' });
  }
  return next();
}

export function validateCaptionsBody(req: Request, res: Response, next: NextFunction) {
  const { topic, script, durationSec } = req.body ?? {};
  const subject = topic ?? script;
  if (typeof subject !== 'string' || !subject.trim() || subject.length > 2000) {
    return res.status(400).json({ error: 'Valid topic or script (1-2000 characters) is required' });
  }
  if (durationSec !== undefined && (typeof durationSec !== 'number' || durationSec <= 0)) {
    return res.status(400).json({ error: 'durationSec must be a positive number' });
  }
  return next();
}
