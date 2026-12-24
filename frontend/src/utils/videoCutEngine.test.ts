import { describe, expect, it } from 'vitest';
import type { VideoClip } from '../types/studio';
import {
  clampVideoDurationSec,
  computeRulerStepSec,
  computeSourcePlaybackTime,
  computeTransitionVisual,
  findCutTargetClip,
  formatRulerMark,
  minutesSecondsToSec,
  rippleDeleteClip,
  secToMinutesSeconds,
  snapTimeToTargets,
  splitClipAtTime,
  trimClipLeft,
  trimClipRight,
  trimLeftToPlayhead,
  trimRightToPlayhead,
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
});
