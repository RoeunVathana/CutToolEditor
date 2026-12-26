import fs from 'fs';
import path from 'path';
import { Router, type Request, type Response } from 'express';
import { isDbConnected, pool } from '../db/postgres';
import { getMediaUploadDir } from './mediaRoutes';
import {
  executePipelineStep,
  getDramaProjectsDir,
  getProjectPipelineManifest,
  type PipelineStepRequest,
} from '../services/khmerDramaPipelineService';
import {
  analyzeVideoScenesWithFfmpeg,
  checkAndPolishKhmerWords,
  clearDramaCache,
  detectDramaCapabilities,
  detectSceneSpeakerGendersMultimodal,
  extractBackingTrackAndWaveform,
  generateStoryRecapPlan,
  getCustomDramaSettings,
  getDramaCacheStats,
  getDramaExportsDir,
  isLiveGeminiKeyConfigured,
  probeMediaWithFfmpeg,
  regenerateSingleRecapBeat,
  removeChineseTextFromVideo,
  renderKhmerDramaMp4,
  renderKhmerDubbingMp4,
  resolveSafeFileInDir,
  saveAndVerifyGeminiApiKey,
  synthesizeKhmerVoice,
  testAiProviderConnection,
  transcribeMediaChineseAsr,
  translateSubtitlesZeroDrift,
  updateCustomDramaSettings,
  type ChineseTextRemovalConfig,
  type DramaGlossaryEntry,
  type RenderVisualStyle,
  type SourceAudioMixMode,
  type SubtitleSegmentInput,
} from '../services/khmerDramaService';

const router = Router();

const memoryGlossary: DramaGlossaryEntry[] = [
  {
    id: 'gloss-001',
    seriesName: 'The Hidden Heir',
    zh: '林凡',
    km: 'លីន ហ្វាន',
    gender: 'male',
    role: 'main_character',
    voice: 'km-KH-PisethNeural',
    notes: 'Protagonist — speaks calmly and confidently',
  },
  {
    id: 'gloss-002',
    seriesName: 'The Hidden Heir',
    zh: '陈总',
    km: 'ថៅកែ ឈិន',
    gender: 'male',
    role: 'boss',
    voice: 'km-KH-PisethNeural',
    notes: 'Corporate director',
  },
  {
    id: 'gloss-003',
    seriesName: 'The Hidden Heir',
    zh: '苏晴',
    km: 'ស៊ូ ឈីង',
    gender: 'female',
    role: 'female_lead',
    voice: 'km-KH-SreymomNeural',
    notes: 'Female lead',
  },
];

router.get('/settings', (_req: Request, res: Response) => {
  return res.json({ data: getCustomDramaSettings() });
});

router.post('/settings', async (req: Request, res: Response) => {
  try {
    const updated = await updateCustomDramaSettings(
      req.body as Parameters<typeof updateCustomDramaSettings>[0]
    );
    return res.json({ data: updated });
  } catch (err) {
    return res.status(400).json({
      error: {
        code: 'SETTINGS_SAVE_ERROR',
        message: err instanceof Error ? err.message : 'Failed to save custom AI settings.',
      },
    });
  }
});

router.post('/test-provider', async (req: Request, res: Response) => {
  const body = req.body as {
    provider?: 'gemini' | 'groq' | 'azure' | 'edge-tts';
    apiKey?: string;
    model?: string;
    region?: string;
  };
  const provider = body.provider || 'gemini';
  try {
    const result = await testAiProviderConnection({
      provider,
      ...(body.apiKey ? { apiKey: body.apiKey } : {}),
      ...(body.model ? { model: body.model } : {}),
      ...(body.region ? { region: body.region } : {}),
    });
    return res.json({ data: result });
  } catch (err) {
    return res.status(400).json({
      error: {
        code: 'PROVIDER_TEST_ERROR',
        message: err instanceof Error ? err.message : `Failed to verify ${provider}.`,
      },
    });
  }
});

router.get('/capabilities', async (_req: Request, res: Response) => {
  try {
    const caps = await detectDramaCapabilities();
    res.json({ data: caps });
  } catch (err) {
    res.status(500).json({
      error: {
        code: 'CAPABILITIES_ERROR',
        message: err instanceof Error ? err.message : 'Failed to probe capabilities',
      },
    });
  }
});

router.post('/ping-gemini', async (_req: Request, res: Response) => {
  if (!isLiveGeminiKeyConfigured()) {
    return res.status(400).json({
      error: { code: 'GEMINI_NOT_CONFIGURED', message: 'GEMINI_API_KEY is not configured.' },
    });
  }
  const started = Date.now();
  try {
    const { GoogleGenAI } = await import('@google/genai');
    const model = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY!.trim() });
    const resp = await ai.models.generateContent({ model, contents: 'Reply with OK' });
    return res.json({
      data: {
        ok: true,
        model,
        latencyMs: Date.now() - started,
        reply: (resp.text || '').trim().slice(0, 24),
      },
    });
  } catch (err) {
    return res.status(502).json({
      error: {
        code: 'GEMINI_PING_FAILED',
        message: err instanceof Error ? err.message : 'Live Gemini ping failed.',
      },
    });
  }
});

router.post('/configure-gemini', async (req: Request, res: Response) => {
  const body = req.body as { apiKey?: string };
  try {
    const result = await saveAndVerifyGeminiApiKey(String(body.apiKey || ''));
    return res.json({ data: result });
  } catch (err) {
    return res.status(400).json({
      error: {
        code: 'GEMINI_KEY_ERROR',
        message: err instanceof Error ? err.message : 'Failed to configure Gemini API key.',
      },
    });
  }
});

router.get('/glossary', async (req: Request, res: Response) => {
  const series = typeof req.query.series === 'string' ? req.query.series.trim() : '';
  if (isDbConnected() && pool) {
    try {
      const sql = series
        ? 'SELECT id, series_name AS "seriesName", zh, km, gender, role, voice, notes FROM drama_glossary_entries WHERE series_name = $1 ORDER BY created_at ASC'
        : 'SELECT id, series_name AS "seriesName", zh, km, gender, role, voice, notes FROM drama_glossary_entries ORDER BY created_at ASC';
      const result = series ? await pool.query(sql, [series]) : await pool.query(sql);
      if (result.rows.length > 0) {
        return res.json({ data: { entries: result.rows, source: 'postgresql' } });
      }
    } catch {
      // Fallback to in-memory seed
    }
  }
  const filtered = series
    ? memoryGlossary.filter((g) => g.seriesName === series)
    : memoryGlossary;
  return res.json({ data: { entries: filtered, source: 'memory' } });
});

router.post('/glossary', async (req: Request, res: Response) => {
  const body = req.body as Partial<DramaGlossaryEntry>;
  const zh = String(body.zh || '').trim();
  const km = String(body.km || '').trim();
  if (!zh || !km) {
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'Both Chinese (zh) and Khmer (km) terms are required.' },
    });
  }

  const entry: DramaGlossaryEntry = {
    id: body.id || `gloss-${Date.now()}`,
    seriesName: String(body.seriesName || 'Default Series').trim(),
    zh,
    km,
    gender: body.gender === 'female' || body.gender === 'male' ? body.gender : 'neutral',
    role: String(body.role || 'character').trim(),
    voice: String(body.voice || 'km-KH-PisethNeural').trim(),
    notes: String(body.notes || '').trim(),
  };

  if (isDbConnected() && pool) {
    try {
      await pool.query(
        `INSERT INTO drama_glossary_entries (id, series_name, zh, km, gender, role, voice, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (id) DO UPDATE SET
           series_name = EXCLUDED.series_name,
           zh = EXCLUDED.zh,
           km = EXCLUDED.km,
           gender = EXCLUDED.gender,
           role = EXCLUDED.role,
           voice = EXCLUDED.voice,
           notes = EXCLUDED.notes`,
        [entry.id, entry.seriesName, entry.zh, entry.km, entry.gender, entry.role, entry.voice, entry.notes || '']
      );
      return res.status(201).json({ data: { entry } });
    } catch {
      // Fallback below
    }
  }

  const idx = memoryGlossary.findIndex((g) => g.id === entry.id);
  if (idx >= 0) memoryGlossary[idx] = entry;
  else memoryGlossary.push(entry);
  return res.status(201).json({ data: { entry } });
});

router.delete('/glossary/:id', async (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  if (!id) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Missing glossary ID' } });
  }
  if (isDbConnected() && pool) {
    try {
      await pool.query('DELETE FROM drama_glossary_entries WHERE id = $1', [id]);
    } catch {
      // continue
    }
  }
  const idx = memoryGlossary.findIndex((g) => g.id === id);
  if (idx >= 0) memoryGlossary.splice(idx, 1);
  return res.json({ data: { deletedId: id } });
});

router.post('/translate-subtitles', async (req: Request, res: Response) => {
  const body = req.body as {
    segments?: SubtitleSegmentInput[];
    glossary?: DramaGlossaryEntry[];
    style?: string;
  };
  if (!Array.isArray(body.segments) || body.segments.length === 0) {
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'segments array is required.' },
    });
  }

  try {
    const result = await translateSubtitlesZeroDrift({
      segments: body.segments,
      glossary: Array.isArray(body.glossary) ? body.glossary : memoryGlossary,
      ...(body.style ? { style: body.style } : {}),
    });
    return res.json({ data: result });
  } catch (err) {
    return res.status(500).json({
      error: {
        code: 'TRANSLATE_ERROR',
        message: err instanceof Error ? err.message : 'Subtitle translation failed',
      },
    });
  }
});

router.post('/generate-recap', async (req: Request, res: Response) => {
  const body = req.body as {
    title?: string;
    style?: string;
    targetDurationSec?: number;
    mediaDurationMs?: number;
    segments?: SubtitleSegmentInput[];
    glossary?: DramaGlossaryEntry[];
  };
  const title = String(body.title || 'Chinese Drama Episode').trim();
  const style = String(body.style || 'Cinematic').trim();
  const targetDurationSec = Math.max(30, Math.min(1800, Number(body.targetDurationSec) || 180));
  const mediaDurationMs = Math.max(15000, Number(body.mediaDurationMs) || 180000);

  try {
    const result = await generateStoryRecapPlan({
      title,
      style,
      targetDurationSec,
      mediaDurationMs,
      segments: Array.isArray(body.segments) ? body.segments : [],
      glossary: Array.isArray(body.glossary) ? body.glossary : memoryGlossary,
    });
    return res.json({ data: result });
  } catch (err) {
    return res.status(500).json({
      error: {
        code: 'RECAP_ERROR',
        message: err instanceof Error ? err.message : 'Story recap generation failed',
      },
    });
  }
});

router.post('/tts', async (req: Request, res: Response) => {
  const body = req.body as { text?: string; voice?: string; rate?: string; pitch?: string };
  const text = String(body.text || '').trim();
  if (!text) {
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'Text is required for voice synthesis.' },
    });
  }
  try {
    const result = await synthesizeKhmerVoice({
      text,
      voice: String(body.voice || 'km-KH-PisethNeural'),
      ...(body.rate ? { rate: body.rate } : {}),
      ...(body.pitch ? { pitch: body.pitch } : {}),
    });
    return res.json({ data: result });
  } catch (err) {
    return res.status(500).json({
      error: {
        code: 'TTS_ERROR',
        message: err instanceof Error ? err.message : 'Voice synthesis failed',
      },
    });
  }
});

router.post('/check-khmer-words', async (req: Request, res: Response) => {
  const body = req.body as {
    text?: string;
    customRules?: Array<{ pattern: string; spoken: string }>;
  };
  const text = String(body.text || '').trim();
  if (!text) {
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'text is required to check Khmer words.' },
    });
  }
  try {
    const result = await checkAndPolishKhmerWords({
      text,
      ...(Array.isArray(body.customRules) ? { customRules: body.customRules } : {}),
    });
    return res.json({ data: result });
  } catch (err) {
    return res.status(500).json({
      error: {
        code: 'WORD_CHECK_ERROR',
        message: err instanceof Error ? err.message : 'Khmer word check failed.',
      },
    });
  }
});

router.post('/regenerate-beat', async (req: Request, res: Response) => {
  const body = req.body as {
    segmentId?: string;
    currentNarration?: string;
    style?: string;
    voice?: string;
    rate?: string;
  };
  const segmentId = String(body.segmentId || '').trim();
  const currentNarration = String(body.currentNarration || '').trim();
  if (!segmentId || !currentNarration) {
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'segmentId and currentNarration are required.' },
    });
  }
  try {
    const result = await regenerateSingleRecapBeat({
      segmentId,
      currentNarration,
      style: String(body.style || 'Cinematic'),
      voice: String(body.voice || 'km-KH-PisethNeural'),
      ...(body.rate ? { rate: body.rate } : {}),
    });
    return res.json({ data: result });
  } catch (err) {
    return res.status(500).json({
      error: {
        code: 'REGENERATE_BEAT_ERROR',
        message: err instanceof Error ? err.message : 'Beat regeneration failed',
      },
    });
  }
});

router.get('/cache-stats', (_req: Request, res: Response) => {
  return res.json({ data: getDramaCacheStats() });
});

router.post('/cache-clear', (_req: Request, res: Response) => {
  return res.json({ data: clearDramaCache() });
});

router.post('/probe-media', async (req: Request, res: Response) => {
  const body = req.body as { mediaUrl?: string };
  const mediaUrl = String(body.mediaUrl || '').trim();
  const fullPath = resolveSafeFileInDir(getMediaUploadDir(), mediaUrl);
  if (!fullPath) {
    return res.status(404).json({
      error: {
        code: 'MEDIA_NOT_FOUND',
        message: 'Uploaded media file not found on server.',
      },
    });
  }
  try {
    const probe = await probeMediaWithFfmpeg(fullPath);
    return res.json({ data: probe });
  } catch (err) {
    return res.status(500).json({
      error: {
        code: 'PROBE_ERROR',
        message: err instanceof Error ? err.message : 'Failed to probe media with FFmpeg.',
      },
    });
  }
});

router.post('/analyze-scenes', async (req: Request, res: Response) => {
  const body = req.body as { mediaUrl?: string; threshold?: number; maxScenes?: number };
  const mediaUrl = String(body.mediaUrl || '').trim();
  if (!mediaUrl) {
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'mediaUrl is required for scene analysis.' },
    });
  }
  try {
    const result = await analyzeVideoScenesWithFfmpeg({
      mediaUrl,
      ...(typeof body.threshold === 'number' ? { threshold: body.threshold } : {}),
      ...(typeof body.maxScenes === 'number' ? { maxScenes: body.maxScenes } : {}),
    });
    return res.json({ data: result });
  } catch (err) {
    return res.status(500).json({
      error: {
        code: 'SCENE_ANALYSIS_ERROR',
        message: err instanceof Error ? err.message : 'Scene analysis failed.',
      },
    });
  }
});

router.post('/transcribe', async (req: Request, res: Response) => {
  const body = req.body as { mediaUrl?: string; language?: string; model?: 'tiny' | 'base' | 'small' };
  const mediaUrl = String(body.mediaUrl || '').trim();
  if (!mediaUrl) {
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'mediaUrl is required for Chinese ASR.' },
    });
  }
  try {
    const result = await transcribeMediaChineseAsr({
      mediaUrl,
      ...(body.language ? { language: body.language } : {}),
      ...(body.model ? { model: body.model } : {}),
    });
    return res.json({ data: result });
  } catch (err) {
    return res.status(500).json({
      error: {
        code: 'ASR_ERROR',
        message: err instanceof Error ? err.message : 'Chinese ASR transcription failed.',
      },
    });
  }
});

router.get('/pipeline/status/:projectId', (req: Request, res: Response) => {
  const projectId = String(req.params.projectId || 'default-project').trim();
  return res.json({ data: getProjectPipelineManifest(projectId) });
});

router.post('/pipeline/step', async (req: Request, res: Response) => {
  const body = req.body as Partial<PipelineStepRequest>;
  const step = Number(body.step);
  if (!Number.isInteger(step) || step < 1 || step > 10) {
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'step must be an integer between 1 and 10.' },
    });
  }
  try {
    const artifact = await executePipelineStep({
      projectId: String(body.projectId || 'default-project'),
      step,
      ...(body.title ? { title: body.title } : {}),
      ...(body.sourceVideoUrl ? { sourceVideoUrl: body.sourceVideoUrl } : {}),
      ...(body.narrationStyle ? { narrationStyle: body.narrationStyle } : {}),
      ...(body.selectedVoice ? { selectedVoice: body.selectedVoice } : {}),
      ...(typeof body.targetDurationSec === 'number'
        ? { targetDurationSec: body.targetDurationSec }
        : {}),
      ...(body.aspectRatio ? { aspectRatio: body.aspectRatio } : {}),
      ...(body.resolution ? { resolution: body.resolution } : {}),
      ...(typeof body.bgmDuckPercent === 'number' ? { bgmDuckPercent: body.bgmDuckPercent } : {}),
      ...(body.chineseTextRemoval ? { chineseTextRemoval: body.chineseTextRemoval } : {}),
      ...(Array.isArray(body.segments) ? { segments: body.segments } : {}),
      ...(Array.isArray(body.recapSegments) ? { recapSegments: body.recapSegments } : {}),
      ...(Array.isArray(body.glossary) ? { glossary: body.glossary } : {}),
    });
    return res.json({ data: artifact });
  } catch (err) {
    return res.status(500).json({
      error: {
        code: 'PIPELINE_STEP_ERROR',
        message: err instanceof Error ? err.message : `Pipeline step ${step} failed.`,
      },
    });
  }
});

router.post('/remove-chinese-text', async (req: Request, res: Response) => {
  const body = req.body as {
    sourceVideoUrl?: string;
    mode?: 'blur' | 'delogo' | 'crop' | 'bar';
    bottomPct?: number;
    topPct?: number;
  };
  if (!body.sourceVideoUrl) {
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'sourceVideoUrl is required to remove Chinese text.' },
    });
  }
  const mode = body.mode || 'blur';
  if (!['blur', 'delogo', 'crop', 'bar'].includes(mode)) {
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'mode must be blur, delogo, crop, or bar.' },
    });
  }
  try {
    const result = await removeChineseTextFromVideo({
      sourceVideoUrl: body.sourceVideoUrl,
      mode,
      ...(typeof body.bottomPct === 'number' ? { bottomPct: body.bottomPct } : {}),
      ...(typeof body.topPct === 'number' ? { topPct: body.topPct } : {}),
    });
    return res.json({ data: result });
  } catch (err) {
    return res.status(500).json({
      error: {
        code: 'REMOVE_TEXT_ERROR',
        message: err instanceof Error ? err.message : 'Failed to remove Chinese text from video.',
      },
    });
  }
});

router.post('/extract-backing', async (req: Request, res: Response) => {
  const body = req.body as {
    sourceVideoUrl?: string;
    mode?: SourceAudioMixMode;
    peakBars?: number;
  };
  const sourceVideoUrl = String(body.sourceVideoUrl || '').trim();
  if (!sourceVideoUrl) {
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'sourceVideoUrl is required.' },
    });
  }
  try {
    const result = await extractBackingTrackAndWaveform({
      sourceVideoUrl,
      ...(body.mode ? { mode: body.mode } : {}),
      ...(typeof body.peakBars === 'number' ? { peakBars: body.peakBars } : {}),
    });
    return res.json({ data: result });
  } catch (err) {
    return res.status(500).json({
      error: {
        code: 'EXTRACT_BACKING_ERROR',
        message: err instanceof Error ? err.message : 'Backing track extraction failed.',
      },
    });
  }
});

router.post('/auto-voices', async (req: Request, res: Response) => {
  const body = req.body as {
    sourceVideoUrl?: string;
    segments?: Array<{
      id: number;
      start_ms: number;
      end_ms: number;
      source_text: string;
      translated_text?: string;
      speaker?: string;
      voice?: string;
    }>;
    glossary?: DramaGlossaryEntry[];
    rate?: string;
    assignSpeakers?: boolean;
  };
  const rawSegments = Array.isArray(body.segments) ? body.segments : [];
  if (rawSegments.length === 0) {
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'segments array is required.' },
    });
  }
  try {
    let working = rawSegments.map((s) => ({
      ...s,
      gender: ((s.voice || '').toLowerCase().includes('sreymom') ? 'female' : 'male') as 'male' | 'female',
      confidence: 0.9,
      suggested: false,
      evidence: 'Manual voice assignment',
    }));
    let speakerProvider = 'manual';
    let maleCount = 0;
    let femaleCount = 0;
    let suggestedCount = 0;

    if (body.assignSpeakers !== false) {
      const genderRes = await detectSceneSpeakerGendersMultimodal({
        ...(body.sourceVideoUrl ? { sourceVideoUrl: body.sourceVideoUrl } : {}),
        segments: rawSegments.map((s) => ({
          id: s.id,
          start_ms: s.start_ms,
          end_ms: s.end_ms,
          source_text: s.source_text,
          ...(s.speaker ? { speaker: s.speaker } : {}),
        })),
        glossary: Array.isArray(body.glossary) ? body.glossary : [],
      });
      speakerProvider = genderRes.provider;
      maleCount = genderRes.maleCount;
      femaleCount = genderRes.femaleCount;
      suggestedCount = genderRes.suggestedCount;
      const byId = new Map(genderRes.items.map((it) => [it.id, it]));
      working = working.map((s) => {
        const matched = byId.get(s.id);
        return matched
          ? {
              ...s,
              speaker: matched.speaker,
              voice: matched.voice,
              gender: matched.gender,
              confidence: matched.confidence,
              suggested: matched.suggested,
              evidence: matched.evidence,
            }
          : s;
      });
    } else {
      maleCount = working.filter((w) => w.gender === 'male').length;
      femaleCount = working.filter((w) => w.gender === 'female').length;
    }

    // Synthesize Edge-TTS MP3 for every translated line with bounded 4x concurrency
    const results: Array<{
      id: number;
      speaker: string;
      voice: string;
      gender: 'male' | 'female';
      confidence: number;
      suggested: boolean;
      evidence: string;
      audioUrl?: string;
      cached?: boolean;
    }> = new Array(working.length);
    let cursor = 0;
    const workerCount = Math.min(4, working.length);
    await Promise.all(
      Array.from({ length: workerCount }, async () => {
        while (cursor < working.length) {
          const idx = cursor++;
          const seg = working[idx]!;
          const voice = seg.voice || 'km-KH-PisethNeural';
          const speaker = seg.speaker || (voice.includes('Sreymom') ? 'Sreymom' : 'Piseth');
          const text = String(seg.translated_text || '').trim();
          const baseItem = {
            id: seg.id,
            speaker,
            voice,
            gender: seg.gender,
            confidence: seg.confidence,
            suggested: seg.suggested,
            evidence: seg.evidence,
          };
          if (!text) {
            results[idx] = baseItem;
            continue;
          }
          try {
            const tts = await synthesizeKhmerVoice({
              text,
              voice,
              ...(body.rate ? { rate: body.rate } : {}),
            });
            results[idx] = { ...baseItem, audioUrl: tts.audioUrl, cached: tts.cached };
          } catch {
            results[idx] = baseItem;
          }
        }
      })
    );

    return res.json({
      data: {
        provider: speakerProvider,
        synthesizedCount: results.filter((r) => Boolean(r.audioUrl)).length,
        totalCount: results.length,
        maleCount,
        femaleCount,
        suggestedCount,
        items: results,
      },
    });
  } catch (err) {
    return res.status(500).json({
      error: {
        code: 'AUTO_VOICES_ERROR',
        message: err instanceof Error ? err.message : 'Auto voice generation failed.',
      },
    });
  }
});

router.post('/render-dubbing-mp4', async (req: Request, res: Response) => {
  const body = req.body as {
    title?: string;
    sourceVideoUrl?: string;
    dubSegments?: Array<{
      id: number;
      start_ms: number;
      end_ms: number;
      translated_text: string;
      voice?: string;
    }>;
    burnCaptions?: Array<{ startSec: number; endSec: number; text: string }>;
    subtitlePosition?: 'top' | 'center' | 'bottom';
    subtitleFontSize?: number;
    chineseTextRemoval?: ChineseTextRemovalConfig;
    renderStyle?: RenderVisualStyle;
    aspectRatio?: '9:16' | '16:9' | '1:1' | '4:5';
    resolution?: '720p' | '1080p' | '4k';
    bgmDuckPercent?: number;
    sourceAudioMode?: SourceAudioMixMode;
  };
  if (!body.sourceVideoUrl) {
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'sourceVideoUrl is required for AI Dubbing MP4.' },
    });
  }
  try {
    const result = await renderKhmerDubbingMp4({
      title: String(body.title || 'khmer-dubbed'),
      sourceVideoUrl: body.sourceVideoUrl,
      dubSegments: Array.isArray(body.dubSegments) ? body.dubSegments : [],
      ...(Array.isArray(body.burnCaptions) ? { burnCaptions: body.burnCaptions } : {}),
      ...(body.subtitlePosition ? { subtitlePosition: body.subtitlePosition } : {}),
      ...(typeof body.subtitleFontSize === 'number' ? { subtitleFontSize: body.subtitleFontSize } : {}),
      ...(body.chineseTextRemoval ? { chineseTextRemoval: body.chineseTextRemoval } : {}),
      ...(body.renderStyle ? { renderStyle: body.renderStyle } : {}),
      aspectRatio: body.aspectRatio || '16:9',
      resolution: body.resolution || '720p',
      bgmDuckPercent: typeof body.bgmDuckPercent === 'number' ? body.bgmDuckPercent : 35,
      ...(body.sourceAudioMode ? { sourceAudioMode: body.sourceAudioMode } : {}),
    });
    return res.json({ data: result });
  } catch (err) {
    return res.status(500).json({
      error: {
        code: 'RENDER_DUBBING_ERROR',
        message: err instanceof Error ? err.message : 'FFmpeg AI Dubbing render failed.',
      },
    });
  }
});

router.get('/download-export', (req: Request, res: Response) => {
  const rawUrl = String(req.query.url || '').trim();
  const requestedName = String(req.query.name || '').trim();
  if (!rawUrl) {
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'Query parameter "url" is required.' },
    });
  }

  let pathname = rawUrl;
  try {
    if (/^https?:\/\//i.test(rawUrl)) {
      pathname = new URL(rawUrl).pathname;
    }
  } catch {
    pathname = rawUrl;
  }
  pathname = decodeURIComponent(pathname.split('?')[0] || '');

  let baseDir: string | null = null;
  let relativePart = '';
  if (pathname.startsWith('/uploads/drama-exports/')) {
    baseDir = path.resolve(getDramaExportsDir());
    relativePart = pathname.slice('/uploads/drama-exports/'.length);
  } else if (pathname.startsWith('/uploads/drama-projects/')) {
    baseDir = path.resolve(getDramaProjectsDir());
    relativePart = pathname.slice('/uploads/drama-projects/'.length);
  }

  if (!baseDir || !relativePart) {
    return res.status(400).json({
      error: { code: 'INVALID_EXPORT_PATH', message: 'Invalid export download path.' },
    });
  }

  const resolvedPath = path.resolve(baseDir, relativePart);
  if (!resolvedPath.startsWith(baseDir + path.sep) || !fs.existsSync(resolvedPath) || !fs.statSync(resolvedPath).isFile()) {
    return res.status(404).json({
      error: { code: 'EXPORT_NOT_FOUND', message: 'Exported file was not found on server.' },
    });
  }

  const rawFileName = requestedName || path.basename(resolvedPath);
  const safeFileName = rawFileName.replace(/[^a-zA-Z0-9._-]+/g, '_') || 'khmer-drama-export.mp4';
  res.setHeader('Access-Control-Allow-Origin', req.headers.origin || '*');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, Content-Length');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('Content-Type', safeFileName.endsWith('.mp4') ? 'video/mp4' : 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);
  res.setHeader('Cache-Control', 'no-store');
  return res.sendFile(resolvedPath);
});

router.post('/render-mp4', async (req: Request, res: Response) => {
  const body = req.body as {
    title?: string;
    sourceVideoUrl?: string;
    narrationAudioUrls?: string[];
    recapCutClips?: Array<{ startSec: number; durationSec: number; windowEndSec?: number }>;
    burnCaptions?: Array<{ startSec: number; endSec: number; text: string }>;
    subtitlePosition?: 'top' | 'center' | 'bottom';
    subtitleFontSize?: number;
    chineseTextRemoval?: ChineseTextRemovalConfig;
    renderStyle?: RenderVisualStyle;
    aspectRatio?: '9:16' | '16:9' | '1:1' | '4:5';
    resolution?: '720p' | '1080p' | '4k';
    bgmDuckPercent?: number;
    sourceAudioMode?: SourceAudioMixMode;
    fallbackDurationSec?: number;
  };
  try {
    const result = await renderKhmerDramaMp4({
      title: String(body.title || 'khmer-drama-recap'),
      ...(body.sourceVideoUrl ? { sourceVideoUrl: body.sourceVideoUrl } : {}),
      narrationAudioUrls: Array.isArray(body.narrationAudioUrls) ? body.narrationAudioUrls : [],
      ...(Array.isArray(body.recapCutClips) ? { recapCutClips: body.recapCutClips } : {}),
      ...(Array.isArray(body.burnCaptions) ? { burnCaptions: body.burnCaptions } : {}),
      ...(body.subtitlePosition ? { subtitlePosition: body.subtitlePosition } : {}),
      ...(typeof body.subtitleFontSize === 'number' ? { subtitleFontSize: body.subtitleFontSize } : {}),
      ...(body.chineseTextRemoval ? { chineseTextRemoval: body.chineseTextRemoval } : {}),
      ...(body.renderStyle ? { renderStyle: body.renderStyle } : {}),
      aspectRatio: body.aspectRatio || '9:16',
      resolution: body.resolution || '720p',
      bgmDuckPercent: typeof body.bgmDuckPercent === 'number' ? body.bgmDuckPercent : 30,
      ...(body.sourceAudioMode ? { sourceAudioMode: body.sourceAudioMode } : {}),
      ...(typeof body.fallbackDurationSec === 'number'
        ? { fallbackDurationSec: body.fallbackDurationSec }
        : {}),
    });
    return res.json({ data: result });
  } catch (err) {
    return res.status(500).json({
      error: {
        code: 'RENDER_MP4_ERROR',
        message: err instanceof Error ? err.message : 'FFmpeg MP4 render failed.',
      },
    });
  }
});

router.get('/jobs', async (_req: Request, res: Response) => {
  if (isDbConnected() && pool) {
    try {
      const r = await pool.query(
        'SELECT id, mode, title, status, progress, payload_json AS payload, updated_at AS "updatedAt" FROM drama_jobs ORDER BY updated_at DESC LIMIT 50'
      );
      return res.json({ data: { jobs: r.rows, source: 'postgresql' } });
    } catch {
      // fall through
    }
  }
  return res.json({ data: { jobs: [], source: 'memory' } });
});

router.post('/jobs', async (req: Request, res: Response) => {
  const body = req.body as {
    id?: string;
    mode?: string;
    title?: string;
    status?: string;
    progress?: number;
    payload?: Record<string, unknown>;
  };
  const id = String(body.id || `job-${Date.now()}`);
  const title = String(body.title || 'Untitled Episode').trim();
  const mode = String(body.mode || 'recap');
  const status = String(body.status || 'QUEUED');
  const progress = Math.max(0, Math.min(100, Number(body.progress) || 0));

  if (isDbConnected() && pool) {
    try {
      await pool.query(
        `INSERT INTO drama_jobs (id, mode, title, status, progress, payload_json, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, NOW())
         ON CONFLICT (id) DO UPDATE SET
           status = EXCLUDED.status,
           progress = EXCLUDED.progress,
           payload_json = EXCLUDED.payload_json,
           updated_at = NOW()`,
        [id, mode, title, status, progress, JSON.stringify(body.payload || {})]
      );
    } catch {
      // ignore fallback
    }
  }
  return res.status(201).json({ data: { id, mode, title, status, progress } });
});

export default router;
