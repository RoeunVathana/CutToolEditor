import type { ClipTransition, VideoClip } from '../types/studio';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export interface SplitResult {
  clips: VideoClip[];
  secondClipId: string | null;
  error: string | null;
}

/**
 * Find the best clip to cut at `playheadSec`:
 * 1. Selected clip if playhead is strictly inside it.
 * 2. Otherwise the video clip under the playhead.
 * 3. Otherwise any clip under the playhead.
 */
export function findCutTargetClip(
  clips: VideoClip[],
  selectedClipId: string | null,
  playheadSec: number
): VideoClip | null {
  const isInside = (c: VideoClip) =>
    playheadSec > c.startSec + 0.15 && playheadSec < c.startSec + c.durationSec - 0.15;

  if (selectedClipId) {
    const sel = clips.find((c) => c.id === selectedClipId);
    if (sel && isInside(sel)) return sel;
  }

  const videoUnder = clips.find((c) => c.track === 'video' && isInside(c));
  if (videoUnder) return videoUnder;

  return clips.find((c) => isInside(c)) || null;
}

/**
 * CapCut Split: Slices a clip into 2 sequential clips at `splitTimeSec`,
 * preserving exact `sourceStartSec` for real MP4/WebM/MP3 playback!
 */
export function splitClipAtTime(
  clips: VideoClip[],
  clipId: string,
  splitTimeSec: number
): SplitResult {
  const target = clips.find((c) => c.id === clipId);
  if (!target) {
    return { clips, secondClipId: null, error: 'Select a clip to split.' };
  }

  const offset = round2(splitTimeSec - target.startSec);
  if (offset < 0.15 || offset > target.durationSec - 0.15) {
    return {
      clips,
      secondClipId: null,
      error: 'Move the playhead inside the clip (not on its edge) to split.',
    };
  }

  const speed = target.speed ?? 1;
  const origSourceStart = target.sourceStartSec ?? 0;
  const secondSourceStart = round2(origSourceStart + offset * speed);
  const secondId = `clip-cut-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;

  const firstHalf: VideoClip = {
    ...target,
    durationSec: offset,
    sourceStartSec: origSourceStart,
  };

  const secondHalf: VideoClip = {
    ...target,
    id: secondId,
    name: target.name.includes('(Cut') ? target.name : `${target.name} (Part 2)`,
    startSec: round2(splitTimeSec),
    durationSec: round2(target.durationSec - offset),
    sourceStartSec: secondSourceStart,
  };

  return {
    clips: clips.flatMap((c) => (c.id === clipId ? [firstHalf, secondHalf] : [c])),
    secondClipId: secondId,
    error: null,
  };
}

/**
 * CapCut Left-Edge Trim: Drags the left edge of a clip while keeping its right edge anchored
 * and advancing `sourceStartSec` so the remaining video stays frame-accurate.
 */
export function trimClipLeft(
  clips: VideoClip[],
  clipId: string,
  desiredStartSec: number,
  minDuration = 0.25
): VideoClip[] {
  return clips.map((clip) => {
    if (clip.id !== clipId) return clip;
    const oldEnd = round2(clip.startSec + clip.durationSec);
    const speed = clip.speed ?? 1;
    const origSourceStart = clip.sourceStartSec ?? 0;

    // Prevent dragging left edge earlier than source 0s
    const minStartFromSource = round2(clip.startSec - origSourceStart / speed);
    const minAllowedStart = Math.max(0, minStartFromSource);
    const maxAllowedStart = round2(oldEnd - minDuration);
    const nextStart = round2(Math.max(minAllowedStart, Math.min(maxAllowedStart, desiredStartSec)));
    const delta = round2(nextStart - clip.startSec);

    return {
      ...clip,
      startSec: nextStart,
      durationSec: round2(oldEnd - nextStart),
      sourceStartSec: round2(Math.max(0, origSourceStart + delta * speed)),
    };
  });
}

/**
 * CapCut Right-Edge Trim: Drags the right edge of a clip to shorten or extend duration,
 * respecting real media file bounds if `sourceDurationSec` is known.
 */
export function trimClipRight(
  clips: VideoClip[],
  clipId: string,
  desiredDurationSec: number,
  minDuration = 0.25
): VideoClip[] {
  return clips.map((clip) => {
    if (clip.id !== clipId) return clip;
    const speed = clip.speed ?? 1;
    const origSourceStart = clip.sourceStartSec ?? 0;
    const maxDur =
      clip.sourceDurationSec && clip.sourceDurationSec > 0 && !clip.isFrozen
        ? round2(Math.max(minDuration, (clip.sourceDurationSec - origSourceStart) / speed))
        : 600;
    const nextDur = round2(Math.max(minDuration, Math.min(maxDur, desiredDurationSec)));
    return { ...clip, durationSec: nextDur };
  });
}

/**
 * CapCut Quick Trim Left (`Q`): Cuts everything before `playheadSec` inside the clip.
 * If `ripple` is true, pulls this clip & all later clips on the same track left to eliminate gap.
 */
export function trimLeftToPlayhead(
  clips: VideoClip[],
  clipId: string,
  playheadSec: number,
  ripple = true
): { clips: VideoClip[]; trimmedSec: number; error: string | null } {
  const target = clips.find((c) => c.id === clipId);
  if (!target) return { clips, trimmedSec: 0, error: 'Select a clip first.' };

  const cutAmount = round2(playheadSec - target.startSec);
  if (cutAmount < 0.15 || cutAmount > target.durationSec - 0.25) {
    return {
      clips,
      trimmedSec: 0,
      error: 'Place playhead inside the clip to Trim Left (Q).',
    };
  }

  const trimmed = trimClipLeft(clips, clipId, playheadSec);
  if (!ripple) {
    return { clips: trimmed, trimmedSec: cutAmount, error: null };
  }

  const rippled = trimmed.map((c) => {
    if (c.track !== target.track) return c;
    if (c.id === clipId || c.startSec >= target.startSec + target.durationSec - 0.05) {
      return { ...c, startSec: round2(Math.max(0, c.startSec - cutAmount)) };
    }
    return c;
  });

  return { clips: rippled, trimmedSec: cutAmount, error: null };
}

/**
 * CapCut Quick Trim Right (`W`): Cuts everything after `playheadSec` inside the clip.
 * If `ripple` is true, pulls all later clips on the same track left to eliminate gap.
 */
export function trimRightToPlayhead(
  clips: VideoClip[],
  clipId: string,
  playheadSec: number,
  ripple = true
): { clips: VideoClip[]; trimmedSec: number; error: string | null } {
  const target = clips.find((c) => c.id === clipId);
  if (!target) return { clips, trimmedSec: 0, error: 'Select a clip first.' };

  const newDur = round2(playheadSec - target.startSec);
  const removedAmount = round2(target.durationSec - newDur);
  if (newDur < 0.25 || removedAmount < 0.15) {
    return {
      clips,
      trimmedSec: 0,
      error: 'Place playhead inside the clip to Trim Right (W).',
    };
  }

  const trimmed = trimClipRight(clips, clipId, newDur);
  if (!ripple) {
    return { clips: trimmed, trimmedSec: removedAmount, error: null };
  }

  const oldEnd = round2(target.startSec + target.durationSec);
  const rippled = trimmed.map((c) => {
    if (c.track === target.track && c.id !== clipId && c.startSec >= oldEnd - 0.05) {
      return { ...c, startSec: round2(Math.max(0, c.startSec - removedAmount)) };
    }
    return c;
  });

  return { clips: rippled, trimmedSec: removedAmount, error: null };
}

/**
 * CapCut Ripple Delete (`Shift+Delete`): Removes a clip and slides all later clips on the
 * same track left so there is zero empty gap.
 */
export function rippleDeleteClip(clips: VideoClip[], clipId: string): VideoClip[] {
  const target = clips.find((c) => c.id === clipId);
  if (!target) return clips;

  const targetEnd = round2(target.startSec + target.durationSec);
  return clips
    .filter((c) => c.id !== clipId)
    .map((c) => {
      if (c.track === target.track && c.startSec >= targetEnd - 0.05) {
        return { ...c, startSec: round2(Math.max(0, c.startSec - target.durationSec)) };
      }
      return c;
    });
}

/**
 * Magnetic Timeline Snap: Snaps a dragged time to the closest playhead or clip edge within `thresholdSec`.
 */
export function snapTimeToTargets(
  timeSec: number,
  targets: number[],
  thresholdSec = 0.25
): { snappedSec: number; snappedTo: number | null } {
  let closest: number | null = null;
  let bestDist = thresholdSec;

  for (const t of targets) {
    const dist = Math.abs(timeSec - t);
    if (dist <= bestDist) {
      bestDist = dist;
      closest = t;
    }
  }

  if (closest !== null) {
    return { snappedSec: round2(closest), snappedTo: round2(closest) };
  }
  return { snappedSec: round2(Math.max(0, timeSec)), snappedTo: null };
}

/**
 * Exact source media timestamp (`video.currentTime` / `audio.currentTime`) for a clip at `playheadSec`.
 */
export function computeSourcePlaybackTime(clip: VideoClip, playheadSec: number): number {
  const speed = clip.speed ?? 1;
  const sourceStart = clip.sourceStartSec ?? 0;
  const elapsed = Math.max(0, Math.min(clip.durationSec, playheadSec - clip.startSec));

  if (clip.isFrozen) {
    return round2(sourceStart);
  }
  if (clip.isReversed) {
    const segmentEnd = sourceStart + clip.durationSec * speed;
    return round2(Math.max(0, segmentEnd - elapsed * speed));
  }
  return round2(sourceStart + elapsed * speed);
}

/**
 * Compute live transition visual state (opacity & CSS transform) for the first `transitionSec` of a clip.
 */
export function computeTransitionVisual(
  transition: ClipTransition | undefined,
  elapsedSec: number,
  transitionSec = 0.45
): { opacity: number; scale: number; translateXPercent: number } {
  if (!transition || transition === 'none' || elapsedSec >= transitionSec || elapsedSec < 0) {
    return { opacity: 1, scale: 1, translateXPercent: 0 };
  }
  const p = Math.max(0, Math.min(1, elapsedSec / transitionSec));
  // Smooth ease-out curve
  const ease = 1 - (1 - p) * (1 - p);

  switch (transition) {
    case 'fade':
      return { opacity: ease, scale: 1, translateXPercent: 0 };
    case 'dissolve':
      return { opacity: 0.25 + 0.75 * ease, scale: 1.04 - 0.04 * ease, translateXPercent: 0 };
    case 'zoom':
      return { opacity: Math.min(1, ease * 1.25), scale: 0.86 + 0.14 * ease, translateXPercent: 0 };
    case 'slide':
      return { opacity: Math.min(1, ease * 1.3), scale: 1, translateXPercent: (1 - ease) * 18 };
    default:
      return { opacity: 1, scale: 1, translateXPercent: 0 };
  }
}

export const VIDEO_DURATION_PRESETS: Array<{ label: string; sec: number }> = [
  { label: '15s', sec: 15 },
  { label: '30s', sec: 30 },
  { label: '1m', sec: 60 },
  { label: '2m', sec: 120 },
  { label: '3m', sec: 180 },
  { label: '5m', sec: 300 },
  { label: '10m', sec: 600 },
  { label: '15m', sec: 900 },
  { label: '30m', sec: 1800 },
];

export function clampVideoDurationSec(sec: number): number {
  if (!Number.isFinite(sec)) return 20;
  return Math.max(5, Math.min(3600, Math.round(sec)));
}

export function minutesSecondsToSec(minutes: number, seconds: number): number {
  const safeMin = Math.max(0, Math.floor(Number.isFinite(minutes) ? minutes : 0));
  const safeSec = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  return clampVideoDurationSec(safeMin * 60 + safeSec);
}

export function secToMinutesSeconds(totalSec: number): { minutes: number; seconds: number } {
  const clamped = clampVideoDurationSec(totalSec);
  return {
    minutes: Math.floor(clamped / 60),
    seconds: clamped % 60,
  };
}

export function formatRulerMark(sec: number): string {
  const total = Math.max(0, Math.round(sec));
  const m = Math.floor(total / 60);
  const s = String(total % 60).padStart(2, '0');
  return `${m}:${s}`;
}

/**
 * Choose clean major tick spacing (in seconds) based on timeline zoom so multi-minute
 * timelines (1m, 5m, 10m, 30m) stay legible and fast to render.
 */
export function computeRulerStepSec(pxPerSec: number): { majorSec: number; minorSec: number } {
  if (pxPerSec >= 42) return { majorSec: 2, minorSec: 1 };
  if (pxPerSec >= 18) return { majorSec: 5, minorSec: 1 };
  if (pxPerSec >= 8) return { majorSec: 10, minorSec: 5 };
  if (pxPerSec >= 4) return { majorSec: 30, minorSec: 10 };
  return { majorSec: 60, minorSec: 15 };
}
