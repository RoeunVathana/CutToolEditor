import { describe, expect, it } from 'vitest';
import type { VideoClip } from '../types/studio';
import {
  applyTransitionEasing,
  buildKeyframePreset,
  clampVideoDurationSec,
  clearTrackClips,
  computeClipAnimationFrame,
  computeFocalZoomScrollLeft,
  computeOverlayAnimationFrame,
  computeRulerStepSec,
  computeSourcePlaybackTime,
  computeTransitionVisual,
  deleteClipFromTimeline,
  findCutTargetClip,
  findKeyframeAtTime,
  findVideoCutJunctions,
  formatRulerMark,
  interpolateClipKeyframes,
  minutesSecondsToSec,
  resolveTargetClipForDelete,
  rippleDeleteClip,
  secToMinutesSeconds,
  sliderToTimelineZoom,
  snapTimeToTargets,
  splitClipAtTime,
  TIMELINE_MAX_PX_PER_SEC,
  TIMELINE_MIN_PX_PER_SEC,
  timelineZoomToSlider,
  trimClipLeft,
  trimClipRight,
  trimLeftToPlayhead,
  trimRightToPlayhead,
  upsertClipKeyframe,
} from './videoCutEngine';

const sampleClips: VideoClip[] = [
  {
    id: 'v1',
    name: 'Clip 1.mp4',
    track: 'video',
    startSec: 0,
    durationSec: 10,
    sourceStartSec: 0,
    sourceDurationSec: 12,
    speed: 1,
    color: '#6366f1',
    label: 'Intro',
  },
  {
    id: 'v2',
    name: 'Clip 2.mp4',
    track: 'video',
    startSec: 10,
    durationSec: 5,
    sourceStartSec: 0,
    sourceDurationSec: 5,
    speed: 1,
    color: '#4f46e5',
    label: 'Outro',
  },
];

describe('videoCutEngine — CapCut-style splitting, trimming, ripple delete & playback sync', () => {
  it('splits a clip at the playhead and advances sourceStartSec accurately for Part 2', () => {
    const res = splitClipAtTime(sampleClips, 'v1', 3.5);
    expect(res.error).toBeNull();
    expect(res.clips).toHaveLength(3);
    expect(res.clips[0].durationSec).toBe(3.5);
    expect(res.clips[0].sourceStartSec).toBe(0);
    expect(res.clips[1].startSec).toBe(3.5);
    expect(res.clips[1].durationSec).toBe(6.5);
    expect(res.clips[1].sourceStartSec).toBe(3.5);
    expect(computeSourcePlaybackTime(res.clips[1], 5.5)).toBe(5.5);
  });

  it('trims left & right edges while clamping to source bounds and preserving frame offset', () => {
    const trimmedLeft = trimClipLeft(sampleClips, 'v1', 2.5);
    expect(trimmedLeft[0].startSec).toBe(2.5);
    expect(trimmedLeft[0].durationSec).toBe(7.5);
    expect(trimmedLeft[0].sourceStartSec).toBe(2.5);

    const trimmedRight = trimClipRight(trimmedLeft, 'v1', 20);
    // Max remaining source is 12 - 2.5 = 9.5s
    expect(trimmedRight[0].durationSec).toBe(9.5);
  });

  it('performs CapCut Quick Trim Left (Q), Quick Trim Right (W), and Ripple Delete closing gaps', () => {
    const qRes = trimLeftToPlayhead(sampleClips, 'v1', 2, true);
    expect(qRes.error).toBeNull();
    expect(qRes.clips[0].startSec).toBe(0);
    expect(qRes.clips[0].durationSec).toBe(8);
    expect(qRes.clips[0].sourceStartSec).toBe(2);
    // Clip 2 rippled left from 10s -> 8s
    expect(qRes.clips[1].startSec).toBe(8);

    const wRes = trimRightToPlayhead(qRes.clips, 'v1', 5, true);
    expect(wRes.clips[0].durationSec).toBe(5);
    // Clip 2 rippled left from 8s -> 5s
    expect(wRes.clips[1].startSec).toBe(5);

    const afterRippleDel = rippleDeleteClip(wRes.clips, 'v1');
    expect(afterRippleDel).toHaveLength(1);
    expect(afterRippleDel[0].id).toBe('v2');
    expect(afterRippleDel[0].startSec).toBe(0);
  });

  it('snaps magnetically to clip edges / playhead and computes transition visuals + cut targets', () => {
    expect(snapTimeToTargets(4.88, [0, 5, 10], 0.25)).toEqual({ snappedSec: 5, snappedTo: 5 });
    expect(snapTimeToTargets(3.1, [0, 5, 10], 0.25)).toEqual({ snappedSec: 3.1, snappedTo: null });

    const target = findCutTargetClip(sampleClips, null, 11.5);
    expect(target?.id).toBe('v2');

    const fadeStart = computeTransitionVisual('fade', 0);
    const fadeEnd = computeTransitionVisual('fade', 0.5);
    expect(fadeStart.opacity).toBe(0);
    expect(fadeEnd.opacity).toBe(1);
  });

  it('converts custom video minutes/seconds cleanly and adapts ruler ticks for long videos', () => {
    expect(minutesSecondsToSec(2, 30)).toBe(150);
    expect(minutesSecondsToSec(0, 1)).toBe(5);
    expect(clampVideoDurationSec(9999)).toBe(3600);
    expect(secToMinutesSeconds(325)).toEqual({ minutes: 5, seconds: 25 });
    expect(formatRulerMark(0)).toBe('0:00');
    expect(formatRulerMark(125)).toBe('2:05');

    expect(computeRulerStepSec(54)).toEqual({ majorSec: 2, minorSec: 1 });
    expect(computeRulerStepSec(10)).toEqual({ majorSec: 10, minorSec: 5 });
    expect(computeRulerStepSec(2)).toEqual({ majorSec: 60, minorSec: 15 });
  });

  it('computes cinematic In/Out clip animations, easing curves, credits-roll scroll, and cut junctions', () => {
    expect(applyTransitionEasing(0, 'smooth')).toBe(0);
    expect(applyTransitionEasing(1, 'smooth')).toBe(1);
    expect(applyTransitionEasing(0.5, 'linear')).toBe(0.5);
    expect(applyTransitionEasing(0.6, 'bounce')).toBeGreaterThan(0.6);

    const flashMid = computeClipAnimationFrame(
      { transition: 'flash', transitionDurationSec: 0.8, transitionEasing: 'smooth' },
      0.1,
      5
    );
    expect(flashMid.flashOpacity).toBeGreaterThan(0.3);

    const wipeStart = computeClipAnimationFrame(
      { transition: 'wipe', transitionDurationSec: 1.0, transitionEasing: 'linear' },
      0.25,
      5
    );
    expect(wipeStart.wipeRevealPercent).toBeCloseTo(25, 0);

    const blurStart = computeClipAnimationFrame(
      { transition: 'blur', transitionDurationSec: 1.0, transitionEasing: 'linear' },
      0,
      5
    );
    expect(blurStart.blurPx).toBeGreaterThan(10);

    const exitFade = computeClipAnimationFrame(
      { transition: 'none', outTransition: 'fade', transitionDurationSec: 1.0, transitionEasing: 'linear' },
      4.5,
      5
    );
    expect(exitFade.opacity).toBeCloseTo(0.5, 1);

    const creditsStart = computeOverlayAnimationFrame('credits-roll', 0, 8);
    const creditsMid = computeOverlayAnimationFrame('credits-roll', 4, 8);
    const creditsEnd = computeOverlayAnimationFrame('credits-roll', 8, 8);
    expect(creditsStart.translateYPercent).toBe(100);
    expect(creditsMid.translateYPercent).toBe(0);
    expect(creditsEnd.translateYPercent).toBe(-100);

    const junctions = findVideoCutJunctions(sampleClips);
    expect(junctions).toHaveLength(1);
    expect(junctions[0]).toMatchObject({ cutSec: 10, prevClipId: 'v1', nextClipId: 'v2' });
  });

  it('computes logarithmic CapCut timeline zoom, focal-point anchoring, and sub-second ruler ticks', () => {
    expect(sliderToTimelineZoom(0)).toBe(TIMELINE_MIN_PX_PER_SEC);
    expect(sliderToTimelineZoom(100)).toBe(TIMELINE_MAX_PX_PER_SEC);
    const midPx = sliderToTimelineZoom(50);
    expect(midPx).toBeGreaterThan(20);
    expect(midPx).toBeLessThan(35);
    expect(timelineZoomToSlider(midPx)).toBeCloseTo(50, 0);

    // Anchoring 4.5s at 240px from left viewport edge at 200px/s -> scrollLeft = 900 - 240 = 660
    expect(computeFocalZoomScrollLeft(200, 4.5, 240)).toBe(660);
    expect(computeFocalZoomScrollLeft(20, 1, 200)).toBe(0);

    expect(computeRulerStepSec(200)).toEqual({ majorSec: 0.5, minorSec: 0.1 });
    expect(computeRulerStepSec(100)).toEqual({ majorSec: 1, minorSec: 0.25 });
    expect(formatRulerMark(4.5, true)).toBe('0:04.5');
  });

  it('interpolates CapCut Keyframes for Scale, Position, Rotation & Opacity and supports upsert/presets', () => {
    const kfs = buildKeyframePreset('zoom-in', 4);
    expect(kfs).toHaveLength(2);

    const startVal = interpolateClipKeyframes(kfs, 0);
    const midVal = interpolateClipKeyframes(kfs, 2);
    const endVal = interpolateClipKeyframes(kfs, 4);
    expect(startVal.scale).toBe(1);
    expect(midVal.scale).toBeGreaterThan(1.2);
    expect(midVal.scale).toBeLessThan(1.45);
    expect(endVal.scale).toBe(1.45);

    // Upsert near existing 0s updates instead of duplicating
    const updated = upsertClipKeyframe(
      kfs,
      { id: 'new-id', timeSec: 0.05, scale: 1.15, xPercent: 5, yPercent: 0, rotationDeg: 0, opacity: 1 },
      4
    );
    expect(updated).toHaveLength(2);
    expect(updated[0].scale).toBe(1.15);
    expect(findKeyframeAtTime(updated, 0.05)?.scale).toBe(1.15);

    const pulse = buildKeyframePreset('beat-pulse', 4);
    expect(pulse).toHaveLength(5);
  });

  it('evaluates new CapCut Pro geometric, 3D flip, camera shake, and light-leak transitions', () => {
    const iris = computeClipAnimationFrame(
      { transition: 'iris-open', transitionDurationSec: 1.0, transitionEasing: 'linear' },
      0.5,
      5
    );
    expect(iris.clipPathCss).toContain('circle(');

    const diamond = computeClipAnimationFrame(
      { transition: 'diamond-wipe', transitionDurationSec: 1.0, transitionEasing: 'linear' },
      0.4,
      5
    );
    expect(diamond.clipPathCss).toContain('polygon(');

    const flipH = computeClipAnimationFrame(
      { transition: 'flip-x', transitionDurationSec: 1.0, transitionEasing: 'linear' },
      0.2,
      5
    );
    expect(flipH.scaleX).toBeLessThan(0.5);

    const leak = computeClipAnimationFrame(
      { transition: 'light-leak', transitionDurationSec: 1.0, transitionEasing: 'linear' },
      0.2,
      5
    );
    expect(leak.flashOpacity).toBeGreaterThan(0.4);
    expect(leak.flashColor).toBe('#FF9E3D');

    const shake = computeClipAnimationFrame(
      { transition: 'camera-shake', transitionDurationSec: 1.0, transitionEasing: 'linear' },
      0.25,
      5
    );
    expect(shake.scale).toBeGreaterThan(1);
  });

  it('resolves playhead target clips, deletes overlapping clips cleanly, and clears tracks', () => {
    const overlapping: VideoClip[] = [
      { ...sampleClips[0], id: 'v1', startSec: 0, durationSec: 5 },
      { ...sampleClips[1], id: 'v2', startSec: 4.6, durationSec: 6 },
      { id: 'a1', name: 'BGM', track: 'audio', startSec: 0, durationSec: 8, color: '#10b981', label: 'BGM' },
    ];

    // Even when nothing is selected, resolves clip under playhead
    const found = resolveTargetClipForDelete(overlapping, null, 2.2);
    expect(found?.id).toBe('v1');

    // Ripple deleting v1 slides overlapping v2 cleanly to 0s and selects v2 next
    const res = deleteClipFromTimeline(overlapping, 'v1', 'ripple');
    expect(res.removed?.id).toBe('v1');
    expect(res.clips.find((c) => c.id === 'v2')?.startSec).toBe(0);
    expect(res.nextSelectedId).toBe('v2');

    // Deleting last clip on a track or clearing track empties cleanly
    const noVideo = clearTrackClips(res.clips, 'video');
    expect(noVideo).toHaveLength(1);
    expect(noVideo[0].track).toBe('audio');
  });
});
