import { describe, expect, it } from 'vitest';
import { SAMPLE_DRAMA_RECAP, SAMPLE_DRAMA_SEGMENTS } from './khmerDramaEngine';
import {
  buildDramaCacheKey,
  buildNarrationDirectorPlan,
  buildTriTextRepresentation,
  computeRetryBackoffMs,
  deduplicateRecapSceneClips,
  estimateKhmerSpeechMs,
  matchRecapBeatsToScenes,
  mergeMultiEpisodeSegments,
  runDramaQaGate,
} from './khmerDramaV2Engine';

describe('khmerDramaV2Engine', () => {
  it('generates deterministic cache keys invariant to key order', () => {
    const k1 = buildDramaCacheKey({ voice: 'km-KH-PisethNeural', text: 'សួស្ដី', rev: 1 });
    const k2 = buildDramaCacheKey({ rev: 1, text: 'សួស្ដី', voice: 'km-KH-PisethNeural' });
    const k3 = buildDramaCacheKey({ rev: 2, text: 'សួស្ដី', voice: 'km-KH-PisethNeural' });
    expect(k1).toBe(k2);
    expect(k1).not.toBe(k3);
  });

  it('produces separate display, narration, and pronunciation texts & director pacing', () => {
    const tri = buildTriTextRepresentation('CEO បានចុះកិច្ចសន្យា 30,000,000 [pause:400ms] ថ្ងៃនេះ។');
    expect(tri.displaySubtitle).not.toContain('[pause:400ms]');
    expect(tri.ttsPronunciationText).toContain('ស៊ីអ៊ីអូ');
    expect(tri.ttsPronunciationText).toContain('សាមសិបលាន');

    const dir = buildNarrationDirectorPlan('Emotional Drama');
    expect(dir.ratePercent).toBe('-8%');
    expect(dir.pauseMs).toBeGreaterThan(400);
  });

  it('runs evidence-based scene matching, retry backoff, and QA export gate', () => {
    const matches = matchRecapBeatsToScenes(SAMPLE_DRAMA_RECAP, SAMPLE_DRAMA_SEGMENTS, 22000);
    expect(matches).toHaveLength(SAMPLE_DRAMA_RECAP.length);
    expect(matches[0].confidence).toBeGreaterThanOrEqual(0.9);
    expect(matches[0].needsReview).toBe(false);

    expect(computeRetryBackoffMs(0, 500, 12000, 0)).toBe(500);
    expect(computeRetryBackoffMs(2, 500, 12000, 0.2)).toBe(2400);

    const passReport = runDramaQaGate({
      subtitles: SAMPLE_DRAMA_SEGMENTS,
      recapBeats: SAMPLE_DRAMA_RECAP,
      mediaDurationMs: 22000,
    });
    expect(passReport.canExport).toBe(true);
    expect(passReport.failedCount).toBe(0);
    expect(passReport.overall).toBe('PASS');
    expect(estimateKhmerSpeechMs('សួស្ដី')).toBeGreaterThanOrEqual(900);

    const failReport = runDramaQaGate({
      subtitles: [{ ...SAMPLE_DRAMA_SEGMENTS[0], start_ms: 5000, end_ms: 2000 }],
      recapBeats: [],
      mediaDurationMs: 22000,
    });
    expect(failReport.canExport).toBe(false);
    expect(failReport.overall).toBe('FAILED');

    const merged = mergeMultiEpisodeSegments([
      { episodeLabel: 'Ep.01', durationMs: 20000, segments: SAMPLE_DRAMA_SEGMENTS.slice(0, 2) },
      { episodeLabel: 'Ep.02', durationMs: 20000, segments: SAMPLE_DRAMA_SEGMENTS.slice(2, 4) },
    ]);
    expect(merged.combinedSegments).toHaveLength(4);
    expect(merged.combinedSegments[2].start_ms).toBeGreaterThanOrEqual(20000);
    expect(merged.totalDurationMs).toBe(40000);
  });

  it('deduplicates over-generated beats on short videos into clean PASS scene matches', () => {
    const shortSubs = SAMPLE_DRAMA_SEGMENTS.slice(0, 4);
    // Simulate 16 duplicate beats all pointing to the same first clip
    const duplicateBeats = Array.from({ length: 16 }, (_, idx) => ({
      ...SAMPLE_DRAMA_RECAP[0],
      segment_id: `recap_${String(idx + 1).padStart(3, '0')}`,
      evidence_ids: [shortSubs[0].id],
      source_clips: [{ start_ms: shortSubs[0].start_ms, end_ms: shortSubs[0].end_ms }],
    }));

    const beforeQa = runDramaQaGate({
      subtitles: shortSubs,
      recapBeats: duplicateBeats,
      mediaDurationMs: 22000,
    });
    expect(beforeQa.items.find((i) => i.code === 'SCENE_CONFIDENCE')?.severity).toBe('WARNING');

    const cleaned = deduplicateRecapSceneClips(duplicateBeats, shortSubs, 22000);
    expect(cleaned).toHaveLength(shortSubs.length);

    const afterQa = runDramaQaGate({
      subtitles: shortSubs,
      recapBeats: cleaned,
      mediaDurationMs: 22000,
    });
    expect(afterQa.items.find((i) => i.code === 'SCENE_CONFIDENCE')?.severity).toBe('PASS');
    expect(afterQa.overall).toBe('PASS');
  });
});
