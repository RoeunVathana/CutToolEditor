import {
  computeAudioDurationFit,
  validateKhmerSegment,
  verifyZeroDriftTimecodeMap,
  type DramaRecapSegment,
  type DramaSubtitleSegment,
} from './khmerDramaEngine';

export type DramaJobState =
  | 'PENDING'
  | 'QUEUED'
  | 'RUNNING'
  | 'PAUSED'
  | 'RETRYING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED'
  | 'BLOCKED';

export interface PronunciationRule {
  id: string;
  source: string;
  spokenKhmer: string;
}

export interface NarrationDirectorSettings {
  style: string;
  ratePercent: string;
  pauseMs: number;
  emphasis: 'subtle' | 'moderate' | 'strong';
  intensity: number; // 1..10
  rhythmNote: string;
}

export interface TriTextRepresentation {
  displaySubtitle: string;
  narrationScript: string;
  ttsPronunciationText: string;
}

export interface SceneMatchCandidate {
  sceneId: string;
  start_ms: number;
  end_ms: number;
  confidence: number; // 0..1
  needsReview: boolean;
  reason: string;
}

export type QaSeverity = 'PASS' | 'WARNING' | 'FAILED';

export interface QaCheckItem {
  code: string;
  label: string;
  severity: QaSeverity;
  detail: string;
}

export interface QaGateReport {
  overall: QaSeverity;
  canExport: boolean;
  passCount: number;
  warningCount: number;
  failedCount: number;
  items: QaCheckItem[];
}

export const DEFAULT_PRONUNCIATION_RULES: PronunciationRule[] = [
  { id: 'pr-1', source: 'CEO', spokenKhmer: 'ស៊ីអ៊ីអូ' },
  { id: 'pr-2', source: 'VIP', spokenKhmer: 'វីអាយភី' },
  { id: 'pr-3', source: '30,000,000', spokenKhmer: 'សាមសិបលាន' },
  { id: 'pr-4', source: '1,000,000', spokenKhmer: 'មួយលាន' },
];

/**
 * Deterministic fast FNV-1a 32-bit hash for Smart Cache keys (Section 16).
 */
export function buildDramaCacheKey(parts: Record<string, string | number | boolean | undefined>): string {
  const canonical = Object.keys(parts)
    .sort()
    .map((k) => `${k}=${String(parts[k] ?? '')}`)
    .join('|');
  let hash = 0x811c9dc5;
  for (let i = 0; i < canonical.length; i++) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `kd2_${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

/**
 * Khmer Language Quality Engine (Section 05):
 * Produces separate Display Subtitle, Narration Script, and TTS Pronunciation Text.
 */
export function buildTriTextRepresentation(
  narrationKm: string,
  rules: PronunciationRule[] = DEFAULT_PRONUNCIATION_RULES
): TriTextRepresentation {
  const cleanNarration = narrationKm.replace(/\s+/g, ' ').trim();
  // Display subtitle wraps cleanly without SSML/pause markers
  const displaySubtitle = cleanNarration.replace(/\[pause:\d+ms\]/gi, '').trim();

  // Apply pronunciation dictionary to TTS spoken representation
  let ttsText = displaySubtitle;
  for (const r of rules) {
    if (r.source && r.spokenKhmer) {
      ttsText = ttsText.split(r.source).join(r.spokenKhmer);
    }
  }

  return {
    displaySubtitle,
    narrationScript: cleanNarration,
    ttsPronunciationText: ttsText,
  };
}

/**
 * AI Narration Director (Section 06):
 * Maps narration style to explicit TTS pacing, pause, and intensity parameters.
 */
export function buildNarrationDirectorPlan(style: string): NarrationDirectorSettings {
  const map: Record<string, NarrationDirectorSettings> = {
    'Auto Detect': { style: 'Auto Detect', ratePercent: '+0%', pauseMs: 340, emphasis: 'subtle', intensity: 6, rhythmNote: 'Automatically adapts pacing to detected video content type' },
    Cinematic: { style: 'Cinematic', ratePercent: '-4%', pauseMs: 420, emphasis: 'strong', intensity: 8, rhythmNote: 'Measured dramatic beats with clear pauses' },
    'Emotional Drama': { style: 'Emotional Drama', ratePercent: '-8%', pauseMs: 520, emphasis: 'strong', intensity: 9, rhythmNote: 'Slower emotional phrasing with soft pauses' },
    Suspense: { style: 'Suspense', ratePercent: '-6%', pauseMs: 480, emphasis: 'moderate', intensity: 8, rhythmNote: 'Deliberate tension pauses before plot reveals' },
    Romance: { style: 'Romance', ratePercent: '-5%', pauseMs: 380, emphasis: 'subtle', intensity: 6, rhythmNote: 'Warm gentle cadence' },
    Action: { style: 'Action', ratePercent: '+8%', pauseMs: 220, emphasis: 'strong', intensity: 9, rhythmNote: 'Fast energetic pacing' },
    Comedy: { style: 'Comedy', ratePercent: '+6%', pauseMs: 260, emphasis: 'moderate', intensity: 7, rhythmNote: 'Light upbeat timing' },
    Historical: { style: 'Historical', ratePercent: '-7%', pauseMs: 450, emphasis: 'moderate', intensity: 7, rhythmNote: 'Formal dignified storytelling' },
    'Neutral Documentary': { style: 'Neutral Documentary', ratePercent: '+0%', pauseMs: 320, emphasis: 'subtle', intensity: 5, rhythmNote: 'Balanced informative narration' },
  };
  return map[style] || map.Cinematic;
}

/**
 * Evidence-Based Smart Scene Matching (Section 08):
 * Grounds each recap beat in source transcript evidence, avoids duplicate clips,
 * and flags low-confidence matches for manual review.
 */
export function matchRecapBeatsToScenes(
  beats: DramaRecapSegment[],
  subtitles: DramaSubtitleSegment[],
  mediaDurationMs: number
): SceneMatchCandidate[] {
  const usedRanges: Array<{ start: number; end: number }> = [];
  const safeMax = Math.max(5000, mediaDurationMs);

  return beats.map((beat, idx) => {
    const evidenceSegs = subtitles.filter((s) => beat.evidence_ids.includes(s.id));
    let startMs = beat.source_clips[0]?.start_ms ?? Math.round((idx / Math.max(1, beats.length)) * safeMax);
    let endMs = beat.source_clips[0]?.end_ms ?? Math.min(safeMax, startMs + 5000);
    let confidence = 0.45;
    let reason = 'Chronological fallback (no direct transcript evidence)';

    if (evidenceSegs.length > 0) {
      const evStart = Math.max(0, Math.min(...evidenceSegs.map((s) => s.start_ms)));
      const evEnd = Math.min(safeMax, Math.max(...evidenceSegs.map((s) => s.end_ms)));
      const clip0 = beat.source_clips[0];
      if (clip0 && clip0.end_ms > clip0.start_ms && clip0.start_ms >= evStart - 1500 && clip0.end_ms <= evEnd + 2000) {
        startMs = Math.max(0, clip0.start_ms);
        endMs = Math.min(safeMax, clip0.end_ms);
      } else {
        startMs = evStart;
        endMs = evEnd;
      }
      confidence = 0.92;
      reason = `Grounded in ${evidenceSegs.length} transcript evidence segment(s)`;
    }

    const beatLen = Math.max(1000, endMs - startMs);
    const significantOverlap = usedRanges.some((r) => {
      const overlapMs = Math.min(r.end, endMs) - Math.max(r.start, startMs);
      return overlapMs > 1500 && overlapMs / beatLen >= 0.6;
    });
    if (significantOverlap) {
      confidence = Math.max(0.35, confidence - 0.35);
      reason += ' · Duplicates earlier clip (>60% overlap)';
    }
    usedRanges.push({ start: startMs, end: Math.max(startMs + 1000, endMs) });

    return {
      sceneId: beat.segment_id,
      start_ms: startMs,
      end_ms: Math.max(startMs + 1000, Math.min(safeMax, endMs)),
      confidence: Number(confidence.toFixed(2)),
      needsReview: confidence < 0.6,
      reason,
    };
  });
}

/**
 * Repairs legacy or over-generated recap beats where multiple beats were mapped to the same
 * repeated source clip (e.g. 120 beats generated against a 7-line 49s video), collapsing duplicate
 * clips into clean, strictly disjoint, chronologically grounded beats.
 */
export function deduplicateRecapSceneClips(
  beats: DramaRecapSegment[],
  subtitles: DramaSubtitleSegment[],
  mediaDurationMs: number
): DramaRecapSegment[] {
  if (beats.length === 0) return [];
  const safeMax = Math.max(5000, mediaDurationMs);
  const sortedSubs = [...subtitles].sort((a, b) => a.start_ms - b.start_ms);

  // If there are more beats than unique transcript segments, merge consecutive beats sharing the same clip
  const targetCount = sortedSubs.length > 0 ? Math.min(beats.length, sortedSubs.length) : beats.length;
  const merged: DramaRecapSegment[] = [];
  let prevEndMs = 0;

  for (let i = 0; i < targetCount; i++) {
    const bStart = Math.floor((i * beats.length) / targetCount);
    const bEnd = Math.max(bStart + 1, Math.floor(((i + 1) * beats.length) / targetCount));
    const beatGroup = beats.slice(bStart, bEnd);
    const primary = beatGroup[0]!;
    const combinedNarration = beatGroup
      .map((b) => b.narration_km.trim())
      .filter(Boolean)
      .slice(0, 2)
      .join(' ');

    let clipStart = primary.source_clips[0]?.start_ms ?? Math.round((i * safeMax) / targetCount);
    let clipEnd = primary.source_clips[0]?.end_ms ?? Math.round(((i + 1) * safeMax) / targetCount);
    let evIds = primary.evidence_ids;

    if (sortedSubs.length > 0) {
      const sStart = Math.floor((i * sortedSubs.length) / targetCount);
      const sEnd = Math.max(sStart + 1, Math.floor(((i + 1) * sortedSubs.length) / targetCount));
      const subSlice = sortedSubs.slice(sStart, sEnd);
      if (subSlice.length > 0) {
        evIds = subSlice.map((s) => s.id);
        clipStart = Math.max(prevEndMs, Math.max(0, subSlice[0]!.start_ms));
        clipEnd = Math.max(clipStart + 1200, Math.min(safeMax, subSlice[subSlice.length - 1]!.end_ms));
      }
    } else {
      clipStart = Math.max(prevEndMs, Math.round((i * safeMax) / targetCount));
      clipEnd = Math.max(clipStart + 1200, Math.min(safeMax, Math.round(((i + 1) * safeMax) / targetCount)));
    }
    prevEndMs = clipEnd;

    merged.push({
      ...primary,
      segment_id: `recap_${String(i + 1).padStart(3, '0')}`,
      narration_km: combinedNarration || primary.narration_km,
      evidence_ids: evIds,
      source_clips: [{ start_ms: clipStart, end_ms: clipEnd }],
      estimated_duration_ms: Math.max(
        3500,
        Math.min(35000, estimateKhmerSpeechMs(combinedNarration || primary.narration_km))
      ),
    });
  }
  return merged;
}

/**
 * Retry with exponential backoff + bounded jitter (Section 15).
 */
export function computeRetryBackoffMs(attempt: number, baseMs = 500, maxMs = 12000, jitterSeed = 0.2): number {
  const safeAttempt = Math.max(0, attempt);
  const exp = Math.min(maxMs, baseMs * Math.pow(2, safeAttempt));
  const jitter = Math.round(exp * Math.max(0, Math.min(0.5, jitterSeed)));
  return Math.min(maxMs, exp + jitter);
}

/**
 * Estimates natural Khmer spoken duration in milliseconds by counting
 * base characters (excluding Khmer combining vowel/coeng marks U+17B6-U+17DD).
 */
export function estimateKhmerSpeechMs(text: string): number {
  const baseChars = (text || '').replace(/[\u17B6-\u17DD\s]/g, '').length;
  return Math.max(900, Math.round(baseChars * 78));
}

/**
 * Pre-Export Quality Assurance Gate (Section 20):
 * Blocks export on critical FAILED checks, warns on non-critical issues.
 */
export function runDramaQaGate(params: {
  subtitles: DramaSubtitleSegment[];
  recapBeats: DramaRecapSegment[];
  mediaDurationMs: number;
  maxSpeedUp?: number;
}): QaGateReport {
  const { subtitles, recapBeats, mediaDurationMs, maxSpeedUp = 1.6 } = params;
  const items: QaCheckItem[] = [];

  // 1. Recap Narration Presence
  const missingNarration = recapBeats.filter((b) => !b.narration_km.trim());
  items.push({
    code: 'NARRATION_PRESENCE',
    label: 'Recap Narration Scripts',
    severity: recapBeats.length === 0 || missingNarration.length > 0 ? 'FAILED' : 'PASS',
    detail:
      recapBeats.length === 0
        ? 'No recap beats generated.'
        : missingNarration.length > 0
          ? `${missingNarration.length} beat(s) have empty Khmer narration.`
          : `${recapBeats.length} narration beat(s) populated.`,
  });

  // 2. Subtitle Timestamps & Zero-Drift IDs
  const invalidTs = subtitles.filter((s) => s.start_ms < 0 || s.end_ms <= s.start_ms);
  const idCheck = verifyZeroDriftTimecodeMap(subtitles, subtitles.map((s) => s.id));
  items.push({
    code: 'TIMECODE_INTEGRITY',
    label: 'Zero-Drift Timestamps & IDs',
    severity: invalidTs.length > 0 || !idCheck.valid ? 'FAILED' : 'PASS',
    detail:
      invalidTs.length > 0
        ? `${invalidTs.length} subtitle(s) have invalid start/end timestamps.`
        : !idCheck.valid
          ? `Duplicate IDs detected: ${idCheck.duplicateIds.join(', ')}`
          : `${subtitles.length} subtitle timestamp(s) verified.`,
  });

  // 3. Strict Khmer Unicode & Untranslated Character Gate
  const badKhmer = subtitles.filter((s) => !validateKhmerSegment(s.source_text, s.translated_text).valid);
  items.push({
    code: 'KHMER_VALIDATION',
    label: 'Strict Khmer Language Gate',
    severity: badKhmer.length > 0 ? 'WARNING' : 'PASS',
    detail:
      badKhmer.length > 0
        ? `${badKhmer.length} subtitle(s) need Khmer review (untranslated/number/script warning).`
        : 'All subtitles pass Khmer Unicode & number validation.',
  });

  // 4. Clip Boundary Validation
  const outOfBounds = recapBeats.filter((b) =>
    b.source_clips.some((c) => c.start_ms < 0 || c.end_ms <= c.start_ms || c.end_ms > mediaDurationMs + 500)
  );
  items.push({
    code: 'CLIP_BOUNDS',
    label: 'Source Clip Boundaries',
    severity: outOfBounds.length > 0 ? 'FAILED' : 'PASS',
    detail:
      outOfBounds.length > 0
        ? `${outOfBounds.length} beat(s) reference clips outside media duration.`
        : `All source clips within [0, ${mediaDurationMs}ms].`,
  });

  // 5. Audio Duration Fit (Speed-up Check)
  const overSpeed = subtitles.filter((s) => {
    const estMs = estimateKhmerSpeechMs(s.translated_text);
    return computeAudioDurationFit(s.end_ms - s.start_ms, estMs, maxSpeedUp).mode === 'needs_review';
  });
  items.push({
    code: 'AUDIO_SPEED_FIT',
    label: 'Audio Timing & Speed Cap',
    severity: overSpeed.length > 0 ? 'WARNING' : 'PASS',
    detail:
      overSpeed.length > 0
        ? `${overSpeed.length} line(s) exceed ${maxSpeedUp}x atempo cap — consider shortening Khmer text.`
        : `All lines fit safely within ${maxSpeedUp}x speed limit.`,
  });

  // 6. Evidence-Based Scene Confidence
  const sceneMatches = matchRecapBeatsToScenes(recapBeats, subtitles, mediaDurationMs);
  const lowConf = sceneMatches.filter((m) => m.needsReview);
  items.push({
    code: 'SCENE_CONFIDENCE',
    label: 'Scene Evidence Matching',
    severity: lowConf.length > 0 ? 'WARNING' : 'PASS',
    detail:
      lowConf.length > 0
        ? `${lowConf.length} beat(s) have low scene confidence (<60%) — review before final render.`
        : 'All recap beats are grounded in source transcript evidence.',
  });

  const failedCount = items.filter((i) => i.severity === 'FAILED').length;
  const warningCount = items.filter((i) => i.severity === 'WARNING').length;
  const passCount = items.filter((i) => i.severity === 'PASS').length;
  const overall: QaSeverity = failedCount > 0 ? 'FAILED' : warningCount > 0 ? 'WARNING' : 'PASS';

  return {
    overall,
    canExport: failedCount === 0,
    passCount,
    warningCount,
    failedCount,
    items,
  };
}

/**
 * Multi-Episode Combined Story Recap Merger:
 * Merges multiple Chinese drama episodes into one chronological continuous timeline
 * with offset timestamps and preserved episode attribution.
 */
export function mergeMultiEpisodeSegments(
  episodes: Array<{ episodeLabel: string; durationMs: number; segments: DramaSubtitleSegment[] }>
): { combinedSegments: DramaSubtitleSegment[]; totalDurationMs: number } {
  const combinedSegments: DramaSubtitleSegment[] = [];
  let offsetMs = 0;
  let nextId = 1;

  for (const ep of episodes) {
    for (const seg of ep.segments) {
      combinedSegments.push({
        ...seg,
        id: nextId++,
        start_ms: seg.start_ms + offsetMs,
        end_ms: seg.end_ms + offsetMs,
        speaker: seg.speaker ? `[${ep.episodeLabel}] ${seg.speaker}` : ep.episodeLabel,
      });
    }
    const epMax = ep.segments.reduce((m, s) => Math.max(m, s.end_ms), 0);
    offsetMs += Math.max(ep.durationMs, epMax + 1000);
  }

  return { combinedSegments, totalDurationMs: offsetMs };
}
