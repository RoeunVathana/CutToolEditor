import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { getMediaUploadDir } from '../routes/mediaRoutes';
import {
  analyzeAudioDialogueSpeakers,
  analyzeScenesMultimodalWithGemini,
  buildSourceAudioMixFilter,
  detectSceneSpeakerGendersMultimodal,
  generateStoryRecapPlan,
  getDramaTtsDir,
  probeMediaWithFfmpeg,
  renderKhmerDramaMp4,
  resolveFfmpegBinary,
  resolveSafeFileInDir,
  synthesizeKhmerVoice,
  transcribeMediaChineseAsr,
  translateSubtitlesZeroDrift,
  type ChineseTextRemovalConfig,
  type DetectedVideoScene,
  type DramaGlossaryEntry,
  type RecapSegmentPlan,
  type SourceAudioMixMode,
  type SubtitleSegmentInput,
  type VideoContentType,
} from './khmerDramaService';

const execFileAsync = promisify(execFile);

const DRAMA_PROJECTS_DIR = path.resolve(process.cwd(), 'uploads', 'drama-projects');

export function getDramaProjectsDir(): string {
  if (!fs.existsSync(DRAMA_PROJECTS_DIR)) {
    fs.mkdirSync(DRAMA_PROJECTS_DIR, { recursive: true });
  }
  return DRAMA_PROJECTS_DIR;
}

export function sanitizeProjectId(raw: string): string {
  const cleaned = String(raw || 'default-project')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || 'default-project';
}

export function getProjectWorkspaceDir(projectId: string): string {
  const safeId = sanitizeProjectId(projectId);
  const dir = path.join(getDramaProjectsDir(), safeId);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

export interface PipelineStepArtifact {
  step: number;
  status: 'completed' | 'failed';
  artifactVersionId: string;
  provider: string;
  model: string;
  outputFiles: string[];
  outputUrls: string[];
  summary: string;
  durationMs: number;
  updatedAt: string;
  data?: Record<string, unknown>;
}

export interface PipelineStepRequest {
  projectId: string;
  step: number;
  title?: string;
  sourceVideoUrl?: string;
  narrationStyle?: string;
  selectedVoice?: string;
  targetDurationSec?: number;
  aspectRatio?: '9:16' | '16:9' | '1:1' | '4:5';
  resolution?: '720p' | '1080p' | '4k';
  bgmDuckPercent?: number;
  sourceAudioMode?: SourceAudioMixMode;
  chineseTextRemoval?: ChineseTextRemovalConfig;
  showSubtitles?: boolean;
  subtitlePosition?: 'top' | 'center' | 'bottom';
  subtitleFontSize?: number;
  segments?: SubtitleSegmentInput[];
  recapSegments?: RecapSegmentPlan[];
  glossary?: DramaGlossaryEntry[];
}

function toSrtTimestamp(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const h = String(Math.floor(safe / 3600000)).padStart(2, '0');
  const m = String(Math.floor((safe % 3600000) / 60000)).padStart(2, '0');
  const s = String(Math.floor((safe % 60000) / 1000)).padStart(2, '0');
  const r = String(safe % 1000).padStart(3, '0');
  return `${h}:${m}:${s},${r}`;
}

function writeJsonAtomic(filePath: string, payload: unknown): void {
  const part = `${filePath}.part`;
  fs.writeFileSync(part, JSON.stringify(payload, null, 2), 'utf8');
  fs.renameSync(part, filePath);
}

export function getProjectPipelineManifest(projectId: string): {
  projectId: string;
  existingFiles: string[];
  manifest: Record<string, PipelineStepArtifact>;
} {
  const safeId = sanitizeProjectId(projectId);
  const dir = getProjectWorkspaceDir(safeId);
  const manifestPath = path.join(dir, 'pipeline_manifest.json');
  let manifest: Record<string, PipelineStepArtifact> = {};
  if (fs.existsSync(manifestPath)) {
    try {
      manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as Record<
        string,
        PipelineStepArtifact
      >;
    } catch {
      manifest = {};
    }
  }
  const existingFiles = fs.readdirSync(dir).filter((f) => !f.endsWith('.part'));
  return { projectId: safeId, existingFiles, manifest };
}

function saveManifestStep(projectId: string, artifact: PipelineStepArtifact): void {
  const dir = getProjectWorkspaceDir(projectId);
  const manifestPath = path.join(dir, 'pipeline_manifest.json');
  const { manifest } = getProjectPipelineManifest(projectId);
  manifest[String(artifact.step)] = artifact;
  writeJsonAtomic(manifestPath, manifest);
}

/**
 * Executes one real step (01..10) of the KhmerDrama 10-Step Processing Pipeline,
 * validates dependencies, writes real artifacts to uploads/drama-projects/<projectId>/,
 * and updates pipeline_manifest.json for project resume.
 */
export async function executePipelineStep(req: PipelineStepRequest): Promise<PipelineStepArtifact> {
  const startedAt = Date.now();
  const safeId = sanitizeProjectId(req.projectId);
  const dir = getProjectWorkspaceDir(safeId);
  const urlBase = `/uploads/drama-projects/${safeId}`;
  const now = new Date().toISOString();
  const elapsedMs = () => Math.max(1, Date.now() - startedAt);
  const makeVersionId = (stepNum: number, seed: string) =>
    `v${stepNum}-${crypto.createHash('sha1').update(`${safeId}|${stepNum}|${seed}|${now}`).digest('hex').slice(0, 8)}`;
  const geminiModelName = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';

  // Helper: map every transcript segment id -> exact start_ms/end_ms so scene cuts align to real spoken moments!
  const loadTranscriptMap = (): Map<number, { start_ms: number; end_ms: number }> => {
    const map = new Map<number, { start_ms: number; end_ms: number }>();
    const trPath = path.join(dir, 'transcript.json');
    if (fs.existsSync(trPath)) {
      try {
        const tr = JSON.parse(fs.readFileSync(trPath, 'utf8')) as {
          segments?: Array<{ id: number; start_ms: number; end_ms: number }>;
        };
        for (const s of tr.segments || []) {
          map.set(s.id, { start_ms: s.start_ms, end_ms: s.end_ms });
        }
      } catch {
        // ignore
      }
    }
    return map;
  };

  const resolveExactBeatSourceStartMs = (
    beat: RecapSegmentPlan,
    idx: number,
    trMap: Map<number, { start_ms: number; end_ms: number }>
  ): number => {
    for (const evId of beat.evidence_ids || []) {
      const seg = trMap.get(evId);
      if (seg && Number.isFinite(seg.start_ms)) {
        return Math.max(0, seg.start_ms);
      }
    }
    return Math.max(0, beat.source_clips[0]?.start_ms ?? idx * 10000);
  };

  // Helper: ensure every current beat has a fresh, matching real Edge-TTS audio clip (never stale or mismatched!)
  const ensureMatchingBeatAudios = async (
    beats: RecapSegmentPlan[],
    voice: string
  ): Promise<
    Array<{
      segment_id: string;
      audioUrl: string;
      fileName: string;
      provider: string;
      durationSec: number;
    }>
  > => {
    const { manifest } = getProjectPipelineManifest(safeId);
    const existing = (
      (manifest['6']?.data as
        | {
            beatAudioUrls?: Array<{
              segment_id: string;
              audioUrl: string;
              fileName: string;
              provider: string;
              durationSec: number;
            }>;
          }
        | undefined)?.beatAudioUrls || []
    );
    const byId = new Map(existing.map((e) => [e.segment_id, e]));

    const resolved: Array<{
      segment_id: string;
      audioUrl: string;
      fileName: string;
      provider: string;
      durationSec: number;
      voice?: string;
      gender?: 'male' | 'female';
      voiceReason?: string;
    }> = [];

    for (const b of beats) {
      const hit = byId.get(b.segment_id);
      if (
        hit &&
        hit.provider === 'edge-tts' &&
        hit.fileName.endsWith('.mp3') &&
        fs.existsSync(path.join(getDramaTtsDir(), hit.fileName))
      ) {
        resolved.push(hit);
        continue;
      }
      const beatVoice =
        b.voice || (voice === 'auto-gender' ? 'km-KH-PisethNeural' : voice);
      const tts = await synthesizeKhmerVoice({ text: b.narration_km, voice: beatVoice });
      const fullPath = path.join(getDramaTtsDir(), tts.fileName);
      let dur = Math.max(2, (b.estimated_duration_ms || 4500) / 1000);
      try {
        const p = await probeMediaWithFfmpeg(fullPath);
        if (p.durationSec > 0.3) dur = p.durationSec;
      } catch {
        // keep est
      }
      resolved.push({
        segment_id: b.segment_id,
        audioUrl: tts.audioUrl,
        fileName: tts.fileName,
        provider: tts.provider,
        durationSec: Number(dur.toFixed(2)),
        voice: beatVoice,
        gender: beatVoice.includes('Sreymom') ? 'female' : 'male',
      });
    }
    return resolved;
  };

  // Helper to resolve uploaded video
  const resolveSourceVideo = (): string | null => {
    if (req.sourceVideoUrl) {
      const p = resolveSafeFileInDir(getMediaUploadDir(), req.sourceVideoUrl);
      if (p) return p;
    }
    const localCopy = path.join(dir, 'source.mp4');
    if (fs.existsSync(localCopy)) return localCopy;
    return null;
  };

  if (req.step === 1) {
    // 01. Import Chinese Drama -> source.mp4 + source_meta.json
    const srcPath = resolveSourceVideo();
    if (!srcPath) {
      throw new Error('Step 01 requires an imported video file (MP4/MKV/MOV/WebM).');
    }
    const probe = await probeMediaWithFfmpeg(srcPath);
    const targetCopy = path.join(dir, 'source.mp4');
    if (path.resolve(srcPath) !== path.resolve(targetCopy)) {
      fs.copyFileSync(srcPath, targetCopy);
    }
    writeJsonAtomic(path.join(dir, 'source_meta.json'), {
      sourceVideoUrl: req.sourceVideoUrl || `${urlBase}/source.mp4`,
      probe,
      importedAt: now,
    });
    const art: PipelineStepArtifact = {
      step: 1,
      status: 'completed',
      artifactVersionId: makeVersionId(1, `${probe.fileName}|${probe.sizeBytes}`),
      provider: 'ffmpeg',
      model: 'ffmpeg-9.0.2',
      outputFiles: ['source.mp4', 'source_meta.json'],
      outputUrls: [`${urlBase}/source.mp4`, `${urlBase}/source_meta.json`],
      summary: `Imported ${probe.width}×${probe.height} · ${probe.fps || 30}fps · ${probe.durationSec}s (${probe.videoCodec || 'video'}/${probe.audioCodec || 'no-audio'})`,
      durationMs: elapsedMs(),
      updatedAt: now,
      data: { probe },
    };
    saveManifestStep(safeId, art);
    return art;
  }

  if (req.step === 2) {
    // 02. AI Transcription (Auto-Detect Language: zh / km / en) + Auto Khmer Translation -> transcript.json + source.srt + khmer_subtitles.srt
    const srcUrl = req.sourceVideoUrl || '';
    if (!srcUrl) {
      throw new Error('Step 02 depends on Step 01: import a video first.');
    }
    const asr = await transcribeMediaChineseAsr({
      mediaUrl: srcUrl,
      language: 'auto',
      model: 'base',
    });

    // If the video's spoken language is ALREADY Khmer ('km'), preserve the native Khmer transcript directly!
    // Otherwise translate every line into natural Khmer (Zero-Drift).
    let translatedSegments: Array<{
      id: number;
      start_ms: number;
      end_ms: number;
      source_text: string;
      translated_text: string;
      speaker: string;
      status: 'valid' | 'needs_review';
      warnings: string[];
    }>;
    let translationProvider: string;

    if (asr.language === 'km') {
      translationProvider = 'native-khmer-audio';
      translatedSegments = asr.segments.map((s) => ({
        id: s.id,
        start_ms: s.start_ms,
        end_ms: s.end_ms,
        source_text: s.source_text,
        translated_text: s.source_text,
        speaker: s.speaker || 'Speaker 1',
        status: 'valid',
        warnings: [],
      }));
    } else {
      const tr = await translateSubtitlesZeroDrift({
        segments: asr.segments,
        glossary: Array.isArray(req.glossary) ? req.glossary : [],
        style: req.narrationStyle || 'natural spoken Khmer',
      });
      translationProvider = tr.provider;
      translatedSegments = tr.translations;
    }

    const enrichedAsr = {
      ...asr,
      translationProvider,
      segments: translatedSegments,
    };

    writeJsonAtomic(path.join(dir, 'transcript.json'), enrichedAsr);
    const srtContent = translatedSegments
      .map(
        (s, idx) =>
          `${idx + 1}\n${toSrtTimestamp(s.start_ms)} --> ${toSrtTimestamp(s.end_ms)}\n${s.source_text}`
      )
      .join('\n\n');
    const khmerSrtContent = translatedSegments
      .map(
        (s, idx) =>
          `${idx + 1}\n${toSrtTimestamp(s.start_ms)} --> ${toSrtTimestamp(s.end_ms)}\n${s.translated_text}`
      )
      .join('\n\n');
    fs.writeFileSync(path.join(dir, 'source.srt'), srtContent, 'utf8');
    fs.writeFileSync(path.join(dir, 'khmer_subtitles.srt'), khmerSrtContent, 'utf8');
    const art: PipelineStepArtifact = {
      step: 2,
      status: 'completed',
      artifactVersionId: makeVersionId(2, `${asr.wavFileName}|${translatedSegments.length}|${asr.provider}|${asr.language}`),
      provider: `${asr.provider} + ${translationProvider}`,
      model: `${asr.model} (${asr.language})`,
      outputFiles: ['transcript.json', 'source.srt', 'khmer_subtitles.srt'],
      outputUrls: [`${urlBase}/transcript.json`, `${urlBase}/source.srt`, `${urlBase}/khmer_subtitles.srt`],
      summary: `Transcribed ${asr.segments.length} ${asr.language.toUpperCase()} lines via ${asr.provider} → Khmer (${translationProvider})`,
      durationMs: elapsedMs(),
      updatedAt: now,
      data: { asr: enrichedAsr },
    };
    saveManifestStep(safeId, art);
    return art;
  }

  if (req.step === 3) {
    // 03. Parallel Dual-Branch Analysis:
    //   Branch A: Audio Analysis (Dialogue + Speaker ID + Khmer Character Voices)
    //   Branch B: Visual Analysis (Frames + Scene Detection + Gemini Context Understanding)
    const srcUrl = req.sourceVideoUrl || '';
    if (!srcUrl) {
      throw new Error('Step 03 depends on Step 01: import a video first.');
    }
    let transcriptSegs: SubtitleSegmentInput[] = Array.isArray(req.segments) ? req.segments : [];
    const transcriptPath = path.join(dir, 'transcript.json');
    let rawTranscriptDoc: Record<string, unknown> | null = null;
    if (fs.existsSync(transcriptPath)) {
      try {
        rawTranscriptDoc = JSON.parse(fs.readFileSync(transcriptPath, 'utf8')) as Record<
          string,
          unknown
        >;
        if (transcriptSegs.length === 0 && Array.isArray(rawTranscriptDoc.segments)) {
          transcriptSegs = rawTranscriptDoc.segments as SubtitleSegmentInput[];
        }
      } catch {
        rawTranscriptDoc = null;
      }
    }

    const [audioAnalysis, sceneRes] = await Promise.all([
      analyzeAudioDialogueSpeakers({
        segments: transcriptSegs,
        glossary: Array.isArray(req.glossary) ? req.glossary : [],
      }),
      analyzeScenesMultimodalWithGemini({
        mediaUrl: srcUrl,
        segments: transcriptSegs,
        maxScenes: 6,
      }),
    ]);

    // Persist speaker-attributed segments back into transcript.json so AI Dubbing uses per-character voices
    if (audioAnalysis.segments.length > 0 && rawTranscriptDoc) {
      writeJsonAtomic(transcriptPath, {
        ...rawTranscriptDoc,
        speakers: audioAnalysis.speakers,
        speakerProvider: audioAnalysis.provider,
        segments: audioAnalysis.segments,
      });
    }

    const mergedChars = [
      ...sceneRes.characters,
      ...audioAnalysis.speakers.map((sp) => ({
        name: sp.label,
        role: `${sp.gender} (${sp.lineCount} lines)`,
        description: `Assigned Khmer Voice: ${sp.voice}`,
      })),
      ...(Array.isArray(req.glossary)
        ? req.glossary.map((g) => ({ name: g.km || g.zh, role: g.role, description: g.notes || '' }))
        : []),
    ];
    writeJsonAtomic(path.join(dir, 'audio_analysis.json'), audioAnalysis);
    writeJsonAtomic(path.join(dir, 'scenes.json'), sceneRes);
    writeJsonAtomic(path.join(dir, 'characters.json'), {
      contentType: sceneRes.contentType,
      recommendedStyle: sceneRes.recommendedStyle,
      speakers: audioAnalysis.speakers,
      characters: mergedChars,
      updatedAt: now,
    });
    const art: PipelineStepArtifact = {
      step: 3,
      status: 'completed',
      artifactVersionId: makeVersionId(
        3,
        `${sceneRes.contentType}|${sceneRes.scenes.length}|${audioAnalysis.speakers.length}`
      ),
      provider: `${audioAnalysis.provider} + ${sceneRes.visualProvider}`,
      model: sceneRes.visualProvider === 'gemini-multimodal' ? geminiModelName : 'ffmpeg-scene',
      outputFiles: ['audio_analysis.json', 'scenes.json', 'characters.json'],
      outputUrls: [
        `${urlBase}/audio_analysis.json`,
        `${urlBase}/scenes.json`,
        `${urlBase}/characters.json`,
      ],
      summary: `${audioAnalysis.speakers.length} speakers (${audioAnalysis.provider}) + ${sceneRes.scenes.length} visual scenes (${sceneRes.visualProvider}) · type="${sceneRes.contentType}"`,
      durationMs: elapsedMs(),
      updatedAt: now,
      data: {
        scenes: sceneRes.scenes,
        speakers: audioAnalysis.speakers,
        segmentsWithSpeakers: audioAnalysis.segments,
        method: sceneRes.method,
        contentType: sceneRes.contentType,
        recommendedStyle: sceneRes.recommendedStyle,
        visualProvider: sceneRes.visualProvider,
        globalStorySummary: sceneRes.globalStorySummary,
      },
    };
    saveManifestStep(safeId, art);
    return art;
  }

  if (req.step === 4) {
    // 04. Evidence-Grounded AI Story Recap -> recap.json
    let segments: SubtitleSegmentInput[] = Array.isArray(req.segments) ? req.segments : [];
    if (segments.length === 0 && fs.existsSync(path.join(dir, 'transcript.json'))) {
      const tr = JSON.parse(fs.readFileSync(path.join(dir, 'transcript.json'), 'utf8')) as {
        segments?: SubtitleSegmentInput[];
      };
      if (Array.isArray(tr.segments)) segments = tr.segments;
    }
    const metaPath = path.join(dir, 'source_meta.json');
    let mediaDurationMs = 22000;
    if (fs.existsSync(metaPath)) {
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as {
        probe?: { durationSec?: number };
      };
      if (meta.probe?.durationSec) mediaDurationMs = Math.round(meta.probe.durationSec * 1000);
    }

    let detectedContentType: VideoContentType = 'other';
    let analyzedScenes: DetectedVideoScene[] = [];
    if (fs.existsSync(path.join(dir, 'scenes.json'))) {
      const sc = JSON.parse(fs.readFileSync(path.join(dir, 'scenes.json'), 'utf8')) as {
        contentType?: VideoContentType;
        scenes?: DetectedVideoScene[];
      };
      if (sc.contentType) detectedContentType = sc.contentType;
      if (Array.isArray(sc.scenes)) analyzedScenes = sc.scenes;
    }

    const recap = await generateStoryRecapPlan({
      title: req.title || 'Video',
      style: req.narrationStyle || 'Cinematic',
      targetDurationSec: req.targetDurationSec || 120,
      mediaDurationMs,
      segments,
      glossary: Array.isArray(req.glossary) ? req.glossary : [],
      contentType: detectedContentType,
      analyzedScenes,
    });
    if (!recap.recapSegments || recap.recapSegments.length === 0) {
      throw new Error('Step 04 failed output validation: generated recap_script.json has 0 beats.');
    }
    writeJsonAtomic(path.join(dir, 'recap_script.json'), recap);
    writeJsonAtomic(path.join(dir, 'recap.json'), recap);
    const art: PipelineStepArtifact = {
      step: 4,
      status: 'completed',
      artifactVersionId: makeVersionId(4, `${recap.provider}|${recap.recapSegments.length}|${recap.contentType}`),
      provider: recap.provider,
      model: recap.provider === 'gemini' ? geminiModelName : recap.provider,
      outputFiles: ['recap_script.json', 'recap.json'],
      outputUrls: [`${urlBase}/recap_script.json`, `${urlBase}/recap.json`],
      summary: `Generated ${recap.recapSegments.length}-beat Khmer recap (${recap.provider}, type="${recap.contentType}")`,
      durationMs: elapsedMs(),
      updatedAt: now,
      data: {
        recapSegments: recap.recapSegments,
        provider: recap.provider,
        contentType: recap.contentType,
      },
    };
    saveManifestStep(safeId, art);
    return art;
  }

  if (req.step === 5) {
    // 05. Script Review (Manual Override Approval) -> approved_script.json
    let beats: RecapSegmentPlan[] = Array.isArray(req.recapSegments) ? req.recapSegments : [];
    const recapScriptPath = fs.existsSync(path.join(dir, 'recap_script.json'))
      ? path.join(dir, 'recap_script.json')
      : path.join(dir, 'recap.json');
    if (beats.length === 0 && fs.existsSync(recapScriptPath)) {
      const rec = JSON.parse(fs.readFileSync(recapScriptPath, 'utf8')) as {
        recapSegments?: RecapSegmentPlan[];
      };
      if (Array.isArray(rec.recapSegments)) beats = rec.recapSegments;
    }
    if (beats.length === 0) {
      throw new Error('Step 05 depends on Step 04: generate or add at least one Khmer recap beat first.');
    }
    writeJsonAtomic(path.join(dir, 'approved_script.json'), {
      approvedAt: now,
      title: req.title || 'Chinese Drama Episode',
      narrationStyle: req.narrationStyle || 'Cinematic',
      recapSegments: beats,
    });
    const art: PipelineStepArtifact = {
      step: 5,
      status: 'completed',
      artifactVersionId: makeVersionId(5, `${beats.length}|${beats[0]?.narration_km.slice(0, 24) || ''}`),
      provider: 'manual-review',
      model: 'approved-script',
      outputFiles: ['approved_script.json'],
      outputUrls: [`${urlBase}/approved_script.json`],
      summary: `Approved ${beats.length} Khmer narration beats for voice generation`,
      durationMs: elapsedMs(),
      updatedAt: now,
      data: { recapSegments: beats },
    };
    saveManifestStep(safeId, art);
    return art;
  }

  if (req.step === 6) {
    // 06. Generate Khmer Voice -> narration.wav (real Edge-TTS MP3s concatenated to 48kHz WAV)
    const approvedPath = path.join(dir, 'approved_script.json');
    let beats: RecapSegmentPlan[] = Array.isArray(req.recapSegments) ? req.recapSegments : [];
    if (beats.length === 0 && fs.existsSync(approvedPath)) {
      const app = JSON.parse(fs.readFileSync(approvedPath, 'utf8')) as {
        recapSegments?: RecapSegmentPlan[];
      };
      if (Array.isArray(app.recapSegments)) beats = app.recapSegments;
    }
    if (beats.length === 0) {
      throw new Error('Step 06 depends on Step 05: approve the Khmer recap script first.');
    }

    const requestedVoice = req.selectedVoice || 'auto-gender';
    const isAutoGender = requestedVoice === 'auto-gender';
    const trMap = loadTranscriptMap();

    // When Auto Male/Female is enabled, run REAL Multimodal Audio + Scene Frame gender detection per beat!
    const beatVoicePlan: Array<{
      voice: 'km-KH-PisethNeural' | 'km-KH-SreymomNeural';
      gender: 'male' | 'female';
      reason: string;
    }> = beats.map((b) => {
      if (!isAutoGender) {
        const v: 'km-KH-PisethNeural' | 'km-KH-SreymomNeural' = requestedVoice.includes('Sreymom')
          ? 'km-KH-SreymomNeural'
          : 'km-KH-PisethNeural';
        return {
          voice: v,
          gender: v.includes('Sreymom') ? 'female' : 'male',
          reason: 'Selected narrator voice',
        };
      }
      if (b.voice) {
        return {
          voice: b.voice,
          gender: b.voice.includes('Sreymom') ? 'female' : 'male',
          reason: b.voiceReason || 'Beat voice assignment',
        };
      }
      return {
        voice: 'km-KH-PisethNeural',
        gender: 'male',
        reason: 'Default male narrator',
      };
    });

    if (isAutoGender) {
      try {
        const probeSegs = beats.map((b, idx) => {
          const st = resolveExactBeatSourceStartMs(b, idx, trMap);
          const en = Math.max(st + 2000, b.source_end_ms ?? b.source_clips[0]?.end_ms ?? st + 6000);
          return {
            id: idx + 1,
            start_ms: st,
            end_ms: en,
            source_text: b.original_dialogue_zh || b.narration_km.slice(0, 140),
          };
        });
        const detected = await detectSceneSpeakerGendersMultimodal({
          ...(req.sourceVideoUrl ? { sourceVideoUrl: req.sourceVideoUrl } : {}),
          segments: probeSegs,
          glossary: Array.isArray(req.glossary) ? req.glossary : [],
        });
        const detById = new Map(detected.items.map((it) => [it.id, it]));
        beats.forEach((b, idx) => {
          const hit = detById.get(idx + 1);
          if (hit) {
            beatVoicePlan[idx] = {
              voice: hit.voice,
              gender: hit.gender,
              reason: hit.evidence,
            };
            b.voice = hit.voice;
            b.gender = hit.gender;
            b.voiceReason = hit.evidence;
          }
        });
        // Persist auto-assigned Male/Female voices into approved_script.json for Step 09 / 10 & reload
        writeJsonAtomic(approvedPath, {
          recapSegments: beats,
          approvedAt: now,
          autoGenderDetected: true,
        });
      } catch {
        // Keep defaults if multimodal check fails
      }
    }

    const beatAudioUrls: Array<{
      segment_id: string;
      audioUrl: string;
      fileName: string;
      provider: string;
      durationSec: number;
      voice: 'km-KH-PisethNeural' | 'km-KH-SreymomNeural';
      gender: 'male' | 'female';
      voiceReason: string;
    }> = new Array(beats.length);
    const beatFilePaths: string[] = new Array(beats.length);

    // Bounded parallel worker pool (concurrency = 4) for fast long-form multi-minute Khmer TTS
    const ttsConcurrency = 4;
    for (let i = 0; i < beats.length; i += ttsConcurrency) {
      const batch = beats.slice(i, i + ttsConcurrency);
      await Promise.all(
        batch.map(async (b, bi) => {
          const idx = i + bi;
          const plan = beatVoicePlan[idx]!;
          const tts = await synthesizeKhmerVoice({
            text: b.narration_km,
            voice: plan.voice,
          });
          const fullAudioPath = path.join(getDramaTtsDir(), tts.fileName);
          let clipDurSec = Math.max(2, (b.estimated_duration_ms || 4500) / 1000);
          try {
            const p = await probeMediaWithFfmpeg(fullAudioPath);
            if (p.durationSec > 0.3) clipDurSec = p.durationSec;
          } catch {
            // keep estimated duration
          }
          beatAudioUrls[idx] = {
            segment_id: b.segment_id,
            audioUrl: tts.audioUrl,
            fileName: tts.fileName,
            provider: tts.provider,
            durationSec: Number(clipDurSec.toFixed(2)),
            voice: plan.voice,
            gender: plan.gender,
            voiceReason: plan.reason,
          };
          beatFilePaths[idx] = fullAudioPath;
        })
      );
    }

    const maleBeats = beatAudioUrls.filter((x) => x.gender === 'male').length;
    const femaleBeats = beatAudioUrls.filter((x) => x.gender === 'female').length;
    const voice = isAutoGender ? `auto-gender (${maleBeats}♂/${femaleBeats}♀)` : requestedVoice;

    const ffmpegExe = await resolveFfmpegBinary();
    if (!ffmpegExe) throw new Error('FFmpeg is required to assemble narration.wav.');
    const narrationWavPath = path.join(dir, 'narration.wav');
    const ttsListPath = path.join(dir, 'narration_concat.txt');
    fs.writeFileSync(
      ttsListPath,
      beatFilePaths.map((fp) => `file '${fp.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n'),
      'utf8'
    );
    try {
      await execFileAsync(
        ffmpegExe,
        [
          '-y',
          '-hide_banner',
          '-loglevel',
          'error',
          '-f',
          'concat',
          '-safe',
          '0',
          '-i',
          ttsListPath,
          '-acodec',
          'pcm_s16le',
          '-ar',
          '48000',
          '-ac',
          '2',
          narrationWavPath,
        ],
        { timeout: 180000 }
      );
    } finally {
      if (fs.existsSync(ttsListPath)) {
        try {
          fs.unlinkSync(ttsListPath);
        } catch {
          // ignore
        }
      }
    }
    const wavProbe = await probeMediaWithFfmpeg(narrationWavPath);
    if (!fs.existsSync(narrationWavPath) || wavProbe.sizeBytes < 4000 || wavProbe.durationSec < 0.3) {
      throw new Error('Step 06 failed output validation: narration.wav is empty or unreadable.');
    }

    const art: PipelineStepArtifact = {
      step: 6,
      status: 'completed',
      artifactVersionId: makeVersionId(6, `${voice}|${beatAudioUrls.length}|${wavProbe.durationSec}`),
      provider: beatAudioUrls[0]?.provider || 'edge-tts',
      model: voice,
      outputFiles: ['narration.wav'],
      outputUrls: [`${urlBase}/narration.wav`],
      summary: isAutoGender
        ? `Auto Male/Female (${maleBeats}♂ Piseth · ${femaleBeats}♀ Sreymom) → narration.wav (${wavProbe.durationSec}s)`
        : `Synthesized ${beatAudioUrls.length} Khmer Neural clips → narration.wav (${wavProbe.durationSec}s)`,
      durationMs: elapsedMs(),
      updatedAt: now,
      data: { beatAudioUrls, narrationDurationSec: wavProbe.durationSec },
    };
    saveManifestStep(safeId, art);
    return art;
  }

  if (req.step === 7) {
    // 07. Evidence-Based Semantic Video Editing -> timeline.json (separate source vs output timestamps)
    const approvedPath = path.join(dir, 'approved_script.json');
    const scenesPath = path.join(dir, 'scenes.json');
    let beats: RecapSegmentPlan[] = Array.isArray(req.recapSegments) ? req.recapSegments : [];
    if (beats.length === 0 && fs.existsSync(approvedPath)) {
      const app = JSON.parse(fs.readFileSync(approvedPath, 'utf8')) as {
        recapSegments?: RecapSegmentPlan[];
      };
      if (Array.isArray(app.recapSegments)) beats = app.recapSegments;
    }
    if (beats.length === 0) {
      throw new Error('Step 07 depends on Step 05/06: approved script beats are required.');
    }
    let detectedScenes: DetectedVideoScene[] = [];
    if (fs.existsSync(scenesPath)) {
      const sc = JSON.parse(fs.readFileSync(scenesPath, 'utf8')) as {
        scenes?: DetectedVideoScene[];
      };
      if (Array.isArray(sc.scenes)) detectedScenes = sc.scenes;
    }
    const { manifest } = getProjectPipelineManifest(safeId);
    const step6 = manifest['6']?.data as
      | { beatAudioUrls?: Array<{ durationSec?: number }> }
      | undefined;
    const beatAudios = step6?.beatAudioUrls || [];

    const trMap = loadTranscriptMap();
    let cursorMs = 0;
    const timelineClips = beats.map((b, idx) => {
      const beatStart = resolveExactBeatSourceStartMs(b, idx, trMap);
      const beatEnd = Math.max(beatStart + 4000, b.source_clips[0]?.end_ms ?? beatStart + 6000);
      const evSet = new Set(b.evidence_ids || []);

      // Rank candidate scenes by evidence_id overlap + timestamp overlap (zero blind modulo!)
      let bestScene: DetectedVideoScene | null = null;
      let bestScore = -1;
      for (const sc of detectedScenes) {
        let score = 0;
        const scIds = sc.transcript_segment_ids || [];
        let evMatches = 0;
        for (const id of scIds) {
          if (evSet.has(id)) evMatches += 1;
        }
        if (evSet.size > 0) score += (evMatches / evSet.size) * 0.65;
        const overlapMs = Math.max(0, Math.min(beatEnd, sc.end_ms) - Math.max(beatStart, sc.start_ms));
        if (overlapMs > 0) {
          score += Math.min(0.35, (overlapMs / Math.max(1000, beatEnd - beatStart)) * 0.35);
        }
        if (score > bestScore) {
          bestScore = score;
          bestScene = sc;
        }
      }

      const audioDurSec = beatAudios[idx]?.durationSec;
      const durMs =
        audioDurSec && audioDurSec > 0.5
          ? Math.round(audioDurSec * 1000)
          : Math.max(2500, b.estimated_duration_ms || 4500);
      const clip = {
        clipIndex: idx + 1,
        segment_id: b.segment_id,
        matchedSceneId: bestScene?.scene_id || `scene_${String(idx + 1).padStart(3, '0')}`,
        matchScore: Number(Math.max(0.25, Math.min(1, bestScore > 0 ? bestScore : 0.6)).toFixed(2)),
        timelineStartMs: cursorMs,
        timelineEndMs: cursorMs + durMs,
        sourceStartMs: beatStart,
        sourceEndMs: beatStart + durMs,
        keyframeUrl: bestScene?.keyframeUrl || null,
        visualDescription: bestScene?.visual_description || '',
        evidenceIds: b.evidence_ids || [],
        narration_km: b.narration_km,
        emotion: b.emotion,
      };
      cursorMs += durMs;
      return clip;
    });

    writeJsonAtomic(path.join(dir, 'timeline.json'), {
      aspectRatio: req.aspectRatio || '16:9',
      totalDurationMs: cursorMs,
      clips: timelineClips,
      builtAt: now,
    });

    const art: PipelineStepArtifact = {
      step: 7,
      status: 'completed',
      artifactVersionId: makeVersionId(7, `${timelineClips.length}|${cursorMs}`),
      provider: 'semantic-matcher',
      model: 'evidence+overlap-v2',
      outputFiles: ['timeline.json'],
      outputUrls: [`${urlBase}/timeline.json`],
      summary: `Semantically matched ${timelineClips.length} scenes → ${(cursorMs / 1000).toFixed(1)}s recap timeline`,
      durationMs: elapsedMs(),
      updatedAt: now,
      data: { clips: timelineClips, totalDurationMs: cursorMs },
    };
    saveManifestStep(safeId, art);
    return art;
  }

  if (req.step === 8) {
    // 08. Audio Mixing -> mixed_audio.wav
    const narrationWavPath = path.join(dir, 'narration.wav');
    if (!fs.existsSync(narrationWavPath)) {
      throw new Error('Step 08 depends on Step 06: generate Khmer voice (narration.wav) first.');
    }
    const ffmpegExe = await resolveFfmpegBinary();
    if (!ffmpegExe) throw new Error('FFmpeg is required for audio mixing.');
    const srcVideoPath = resolveSourceVideo();
    const srcProbe = srcVideoPath ? await probeMediaWithFfmpeg(srcVideoPath) : null;
    const mixedWavPath = path.join(dir, 'mixed_audio.wav');
    const sourceAudioMode: SourceAudioMixMode = req.sourceAudioMode || 'sfx_vocal_cut';
    const bgmGain =
      sourceAudioMode === 'muted'
        ? 0
        : Math.max(0, Math.min(1, (req.bgmDuckPercent ?? 30) / 100));

    if (srcVideoPath && srcProbe?.hasAudio && bgmGain > 0.005) {
      // Real FFmpeg SFX/BGM vocal-cut + gentle cinema sidechain ducking + limiter
      const sfxFilter = buildSourceAudioMixFilter('[src_a]', '[bgm]', bgmGain, sourceAudioMode);
      await execFileAsync(
        ffmpegExe,
        [
          '-y',
          '-hide_banner',
          '-loglevel',
          'error',
          '-i',
          srcVideoPath,
          '-i',
          narrationWavPath,
          '-filter_complex',
          `[0:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo[src_a];${sfxFilter};[1:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,asplit=2[nar_sc][nar_mix];[bgm][nar_sc]sidechaincompress=threshold=0.05:ratio=2.8:attack=25:release=220[bgm_ducked];[bgm_ducked][nar_mix]amix=inputs=2:duration=longest:dropout_transition=2:normalize=0,alimiter=limit=0.95[mix]`,
          '-map',
          '[mix]',
          '-acodec',
          'pcm_s16le',
          '-ar',
          '48000',
          mixedWavPath,
        ],
        { timeout: 60000 }
      );
    } else {
      fs.copyFileSync(narrationWavPath, mixedWavPath);
    }
    const mixProbe = await probeMediaWithFfmpeg(mixedWavPath);
    if (!fs.existsSync(mixedWavPath) || mixProbe.sizeBytes < 4000 || mixProbe.durationSec < 0.3) {
      throw new Error('Step 08 failed output validation: mixed_audio.wav is empty or unreadable.');
    }
    const art: PipelineStepArtifact = {
      step: 8,
      status: 'completed',
      artifactVersionId: makeVersionId(8, `${mixProbe.durationSec}|${req.bgmDuckPercent ?? 30}|${sourceAudioMode}`),
      provider: 'ffmpeg-sidechain',
      model: sourceAudioMode === 'sfx_vocal_cut' ? 'vocal-cut-sfx+sidechain' : 'sidechaincompress+alimiter',
      outputFiles: ['mixed_audio.wav'],
      outputUrls: [`${urlBase}/mixed_audio.wav`],
      summary:
        bgmGain <= 0.005
          ? `Original video voice muted (0%) → pure Khmer narration mixed_audio.wav (${mixProbe.durationSec}s)`
          : sourceAudioMode === 'sfx_vocal_cut'
            ? `SFX + BGM preserved (${Math.round(bgmGain * 100)}%, Chinese voice cut) + Khmer narration (${mixProbe.durationSec}s)`
            : `Sidechain-ducked (${Math.round(bgmGain * 100)}%) + limiter → mixed_audio.wav (${mixProbe.durationSec}s)`,
      durationMs: elapsedMs(),
      updatedAt: now,
      data: { durationSec: mixProbe.durationSec, sidechainCompress: Boolean(srcVideoPath && srcProbe?.hasAudio) },
    };
    saveManifestStep(safeId, art);
    return art;
  }

  if (req.step === 9) {
    // 09. Preview & Review -> preview.mp4 (TRUE cut & stitched recap synced to exact evidence_ids & fresh Khmer voices!)
    const approvedPath = path.join(dir, 'approved_script.json');
    let beats: RecapSegmentPlan[] = Array.isArray(req.recapSegments) ? req.recapSegments : [];
    if (beats.length === 0 && fs.existsSync(approvedPath)) {
      const app = JSON.parse(fs.readFileSync(approvedPath, 'utf8')) as {
        recapSegments?: RecapSegmentPlan[];
      };
      if (Array.isArray(app.recapSegments)) beats = app.recapSegments;
    }

    const beatAudios = await ensureMatchingBeatAudios(beats, req.selectedVoice || 'km-KH-PisethNeural');
    const narrationAudioUrls = beatAudios.map((b) => b.audioUrl);
    const trMap = loadTranscriptMap();

    let capCursorSec = 0;
    const burnCaptions: Array<{ startSec: number; endSec: number; text: string }> = [];
    const recapCutClips = beats.map((b, idx) => {
      const durSec =
        beatAudios[idx]?.durationSec && beatAudios[idx]!.durationSec > 0.5
          ? beatAudios[idx]!.durationSec
          : Math.max(2.5, (b.estimated_duration_ms || 4500) / 1000);
      const startSec = resolveExactBeatSourceStartMs(b, idx, trMap) / 1000;
      const windowEndSec = Math.max(
        startSec + durSec,
        (b.source_end_ms ?? b.source_clips[0]?.end_ms ?? Math.round((startSec + durSec) * 1000)) / 1000
      );
      burnCaptions.push({
        startSec: Number(capCursorSec.toFixed(2)),
        endSec: Number((capCursorSec + durSec).toFixed(2)),
        text: b.narration_km,
      });
      capCursorSec += durSec;
      return { startSec, durationSec: durSec, windowEndSec };
    });

    const renderAspect = req.aspectRatio || '16:9';
    const renderBgm = req.bgmDuckPercent ?? 30;
    const renderAudioMode: SourceAudioMixMode = req.sourceAudioMode || 'sfx_vocal_cut';
    const includeCaptions = req.showSubtitles !== false;
    const renderSignature = crypto
      .createHash('sha1')
      .update(
        JSON.stringify({
          aspectRatio: renderAspect,
          resolution: '720p',
          bgmDuckPercent: renderBgm,
          sourceAudioMode: renderAudioMode,
          chineseTextRemoval: req.chineseTextRemoval || { mode: 'off' },
          showSubtitles: includeCaptions,
          subtitlePosition: req.subtitlePosition || 'bottom',
          subtitleFontSize: req.subtitleFontSize || 12,
          beats: beats.map((b) => [b.segment_id, b.narration_km, b.source_start_ms]),
          audios: narrationAudioUrls,
        })
      )
      .digest('hex')
      .slice(0, 16);

    const rendered = await renderKhmerDramaMp4({
      title: `${safeId}-preview`,
      ...(req.sourceVideoUrl ? { sourceVideoUrl: req.sourceVideoUrl } : {}),
      narrationAudioUrls,
      ...(recapCutClips.length > 0 ? { recapCutClips } : {}),
      ...(includeCaptions && burnCaptions.length > 0 ? { burnCaptions } : {}),
      ...(req.subtitlePosition ? { subtitlePosition: req.subtitlePosition } : {}),
      ...(typeof req.subtitleFontSize === 'number' ? { subtitleFontSize: req.subtitleFontSize } : {}),
      ...(req.chineseTextRemoval ? { chineseTextRemoval: req.chineseTextRemoval } : {}),
      aspectRatio: renderAspect,
      resolution: '720p',
      bgmDuckPercent: renderBgm,
      sourceAudioMode: renderAudioMode,
      qualityMode: 'preview',
    });
    const previewPath = path.join(dir, 'preview.mp4');
    fs.copyFileSync(rendered.outputPath, previewPath);
    const prevProbe = await probeMediaWithFfmpeg(previewPath);
    if (prevProbe.sizeBytes < 10000 || prevProbe.durationSec < 0.5 || !prevProbe.hasAudio) {
      throw new Error('Step 09 failed preview validation: preview.mp4 is missing valid video or audio streams.');
    }

    const art: PipelineStepArtifact = {
      step: 9,
      status: 'completed',
      artifactVersionId: makeVersionId(9, `${prevProbe.sizeBytes}|${prevProbe.durationSec}`),
      provider: 'ffmpeg-recap-cut',
      model: 'libx264+aac',
      outputFiles: ['preview.mp4'],
      outputUrls: [`${urlBase}/preview.mp4`],
      summary: `Recap preview ready: preview.mp4 (${prevProbe.width}×${prevProbe.height} · ${prevProbe.durationSec}s cut recap)`,
      durationMs: elapsedMs(),
      updatedAt: now,
      data: { previewUrl: `${urlBase}/preview.mp4`, probe: prevProbe, renderSignature },
    };
    saveManifestStep(safeId, art);
    return art;
  }

  if (req.step === 10) {
    // 10. Export Final Video -> final.mp4 (reuses verified Step 09 preview.mp4 in <1s when render settings match!)
    const approvedPath = path.join(dir, 'approved_script.json');
    let beats: RecapSegmentPlan[] = Array.isArray(req.recapSegments) ? req.recapSegments : [];
    if (beats.length === 0 && fs.existsSync(approvedPath)) {
      const app = JSON.parse(fs.readFileSync(approvedPath, 'utf8')) as {
        recapSegments?: RecapSegmentPlan[];
      };
      if (Array.isArray(app.recapSegments)) beats = app.recapSegments;
    }

    const beatAudios = await ensureMatchingBeatAudios(beats, req.selectedVoice || 'km-KH-PisethNeural');
    const narrationAudioUrls = beatAudios.map((b) => b.audioUrl);
    const trMap = loadTranscriptMap();

    const exportAspect = req.aspectRatio || '16:9';
    const exportRes = req.resolution || '720p';
    const exportBgm = req.bgmDuckPercent ?? 30;
    const exportAudioMode: SourceAudioMixMode = req.sourceAudioMode || 'sfx_vocal_cut';
    const includeExportCaptions = req.showSubtitles !== false;
    const exportSignature = crypto
      .createHash('sha1')
      .update(
        JSON.stringify({
          aspectRatio: exportAspect,
          resolution: exportRes,
          bgmDuckPercent: exportBgm,
          sourceAudioMode: exportAudioMode,
          chineseTextRemoval: req.chineseTextRemoval || { mode: 'off' },
          showSubtitles: includeExportCaptions,
          subtitlePosition: req.subtitlePosition || 'bottom',
          subtitleFontSize: req.subtitleFontSize || 12,
          beats: beats.map((b) => [b.segment_id, b.narration_km, b.source_start_ms]),
          audios: narrationAudioUrls,
        })
      )
      .digest('hex')
      .slice(0, 16);

    const previewPath = path.join(dir, 'preview.mp4');
    const finalMp4Path = path.join(dir, 'final.mp4');
    const { manifest: currentManifest } = getProjectPipelineManifest(safeId);
    const step9Sig = (currentManifest['9']?.data as { renderSignature?: string } | undefined)?.renderSignature;

    let videoCodecUsed = 'libx264';
    if (fs.existsSync(previewPath) && step9Sig && step9Sig === exportSignature) {
      // Instant zero-loss promotion of verified preview.mp4 -> final.mp4 (0.2s instead of re-rendering 200s!)
      fs.copyFileSync(previewPath, finalMp4Path);
    } else {
      let capCursor10 = 0;
      const burnCaptions10: Array<{ startSec: number; endSec: number; text: string }> = [];
      const recapCutClips = beats.map((b, idx) => {
        const audioInfo = beatAudios[idx];
        const durSec =
          audioInfo?.durationSec && audioInfo.durationSec > 0.5
            ? audioInfo.durationSec
            : Math.max(2.5, (b.estimated_duration_ms || 4500) / 1000);
        const startSec = resolveExactBeatSourceStartMs(b, idx, trMap) / 1000;
        const windowEndSec = Math.max(
          startSec + durSec,
          (b.source_end_ms ?? b.source_clips[0]?.end_ms ?? Math.round((startSec + durSec) * 1000)) / 1000
        );
        burnCaptions10.push({
          startSec: Number(capCursor10.toFixed(2)),
          endSec: Number((capCursor10 + durSec).toFixed(2)),
          text: b.narration_km,
        });
        capCursor10 += durSec;
        return { startSec, durationSec: durSec, windowEndSec };
      });

      const rendered = await renderKhmerDramaMp4({
        title: req.title || safeId,
        ...(req.sourceVideoUrl ? { sourceVideoUrl: req.sourceVideoUrl } : {}),
        narrationAudioUrls,
        ...(recapCutClips.length > 0 ? { recapCutClips } : {}),
        ...(includeExportCaptions && burnCaptions10.length > 0 ? { burnCaptions: burnCaptions10 } : {}),
        ...(req.subtitlePosition ? { subtitlePosition: req.subtitlePosition } : {}),
        ...(typeof req.subtitleFontSize === 'number' ? { subtitleFontSize: req.subtitleFontSize } : {}),
        ...(req.chineseTextRemoval ? { chineseTextRemoval: req.chineseTextRemoval } : {}),
        aspectRatio: exportAspect,
        resolution: exportRes,
        bgmDuckPercent: exportBgm,
        sourceAudioMode: exportAudioMode,
        qualityMode: 'final',
      });
      videoCodecUsed = rendered.videoCodecUsed;
      fs.copyFileSync(rendered.outputPath, finalMp4Path);
    }

    const finalProbe = await probeMediaWithFfmpeg(finalMp4Path);
    if (finalProbe.sizeBytes < 10000 || finalProbe.durationSec < 0.5 || !finalProbe.hasAudio) {
      throw new Error('Step 10 failed output validation: final.mp4 is corrupted or missing audio/video.');
    }

    let cursorMs = 0;
    const khmerSrt = beats
      .map((b, idx) => {
        const start = cursorMs;
        const durMs = Math.round(
          (beatAudios[idx]?.durationSec || Math.max(2, (b.estimated_duration_ms || 4500) / 1000)) *
            1000
        );
        const end = cursorMs + durMs;
        cursorMs = end;
        return `${idx + 1}\n${toSrtTimestamp(start)} --> ${toSrtTimestamp(end)}\n${b.narration_km}`;
      })
      .join('\n\n');
    fs.writeFileSync(path.join(dir, 'final.srt'), khmerSrt, 'utf8');
    fs.writeFileSync(path.join(dir, 'khmer.srt'), khmerSrt, 'utf8');
    writeJsonAtomic(path.join(dir, 'project.json'), {
      projectId: safeId,
      title: req.title || safeId,
      aspectRatio: req.aspectRatio || '9:16',
      resolution: req.resolution || '720p',
      bgmDuckPercent: req.bgmDuckPercent ?? 0,
      exportedAt: now,
      probe: finalProbe,
      recapSegments: beats,
    });

    const hasMixedWav = fs.existsSync(path.join(dir, 'mixed_audio.wav'));
    const outFiles = hasMixedWav
      ? ['final.mp4', 'final.srt', 'mixed_audio.wav', 'khmer.srt', 'project.json']
      : ['final.mp4', 'final.srt', 'khmer.srt', 'project.json'];
    const outUrls = outFiles.map((f) => `${urlBase}/${f}`);

    const art: PipelineStepArtifact = {
      step: 10,
      status: 'completed',
      artifactVersionId: makeVersionId(10, `${finalProbe.sizeBytes}|${finalProbe.durationSec}`),
      provider: 'ffmpeg-recap-export',
      model: `${videoCodecUsed}+aac`,
      outputFiles: outFiles,
      outputUrls: outUrls,
      summary: `Exported final.mp4 (${(finalProbe.sizeBytes / 1024 / 1024).toFixed(2)} MB · ${finalProbe.width}×${finalProbe.height} · ${finalProbe.videoCodec}/${finalProbe.audioCodec}) + final.srt / WAV / JSON`,
      durationMs: elapsedMs(),
      updatedAt: now,
      data: {
        finalMp4Url: `${urlBase}/final.mp4`,
        finalSrtUrl: `${urlBase}/final.srt`,
        khmerSrtUrl: `${urlBase}/khmer.srt`,
        projectJsonUrl: `${urlBase}/project.json`,
        sizeBytes: finalProbe.sizeBytes,
        probe: finalProbe,
      },
    };
    saveManifestStep(safeId, art);
    return art;
  }

  throw new Error(`Unsupported pipeline step: ${req.step} (expected 1..10).`);
}
