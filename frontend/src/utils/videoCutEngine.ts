import type {
  ClipKeyframe,
  ClipTransition,
  OverlayAnimation,
  TransitionEasing,
  VideoClip,
} from '../types/studio';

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
 * same track left so there is zero empty gap (handles overlapping clips cleanly too).
 */
export function rippleDeleteClip(clips: VideoClip[], clipId: string): VideoClip[] {
  const target = clips.find((c) => c.id === clipId);
  if (!target) return clips;

  const targetStart = round2(target.startSec);
  const targetEnd = round2(target.startSec + target.durationSec);
  return clips
    .filter((c) => c.id !== clipId)
    .map((c) => {
      if (c.track !== target.track) return c;
      if (c.startSec >= targetEnd - 0.05) {
        return { ...c, startSec: round2(Math.max(0, c.startSec - target.durationSec)) };
      }
      if (c.startSec > targetStart + 0.05 && c.startSec < targetEnd - 0.05) {
        return { ...c, startSec: targetStart };
      }
      return c;
    });
}

/**
 * Resolves the target clip to delete when clicking Delete / Ripple Del or pressing Del:
 * 1) Selected clip if valid,
 * 2) Clip directly under the playhead (video -> text/overlay -> caption -> audio/sfx),
 * 3) null if playhead is on a blank gap and nothing is selected.
 */
export function resolveTargetClipForDelete(
  clips: VideoClip[],
  selectedClipId: string | null,
  playheadSec: number
): VideoClip | null {
  if (clips.length === 0) return null;
  if (selectedClipId) {
    const exact = clips.find((c) => c.id === selectedClipId);
    if (exact) return exact;
  }

  const priority: VideoClip['track'][] = ['video', 'text', 'overlay', 'caption', 'audio', 'sfx'];
  for (const tr of priority) {
    const atPlayhead = clips.find(
      (c) =>
        c.track === tr &&
        playheadSec >= c.startSec - 0.05 &&
        playheadSec <= c.startSec + c.durationSec + 0.05
    );
    if (atPlayhead) return atPlayhead;
  }

  return null;
}

/**
 * Deletes a timeline clip (standard or ripple) and selects the best neighboring remaining clip
 * so repeated Delete / Ripple Del actions work continuously without disabling the button.
 */
export function deleteClipFromTimeline(
  clips: VideoClip[],
  clipId: string,
  mode: 'delete' | 'ripple' = 'delete'
): { clips: VideoClip[]; removed: VideoClip | null; nextSelectedId: string | null } {
  const removed = clips.find((c) => c.id === clipId) || null;
  if (!removed) return { clips, removed: null, nextSelectedId: null };

  const nextClips =
    mode === 'ripple' ? rippleDeleteClip(clips, clipId) : clips.filter((c) => c.id !== clipId);

  const sameTrack = nextClips
    .filter((c) => c.track === removed.track)
    .sort((a, b) => a.startSec - b.startSec);

  const nextClip =
    sameTrack.find((c) => c.startSec >= removed.startSec - 0.05) ||
    sameTrack[sameTrack.length - 1] ||
    nextClips[0] ||
    null;

  return {
    clips: nextClips,
    removed,
    nextSelectedId: nextClip ? nextClip.id : null,
  };
}

export function clearTrackClips(clips: VideoClip[], track: VideoClip['track']): VideoClip[] {
  return clips.filter((c) => c.track !== track);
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

export interface ClipAnimationVisual {
  opacity: number;
  scale: number;
  scaleX?: number;
  scaleY?: number;
  translateXPercent: number;
  translateYPercent: number;
  rotateDeg: number;
  blurPx: number;
  flashOpacity: number;
  flashColor?: string;
  /** 0..100 visible percentage from left (100 = fully visible, used for 'wipe' curtain) */
  wipeRevealPercent: number;
  /** Optional custom CSS clip-path for geometric reveals (iris-open, diamond-wipe, split-open, wipe-up) */
  clipPathCss?: string;
}

export interface OverlayAnimationVisual {
  opacity: number;
  scale: number;
  translateXPercent: number;
  translateYPercent: number;
}

export interface VideoCutJunction {
  cutSec: number;
  prevClipId: string;
  nextClipId: string;
  transition: ClipTransition;
  transitionDurationSec: number;
}

const IDENTITY_ANIM: ClipAnimationVisual = {
  opacity: 1,
  scale: 1,
  scaleX: 1,
  scaleY: 1,
  translateXPercent: 0,
  translateYPercent: 0,
  rotateDeg: 0,
  blurPx: 0,
  flashOpacity: 0,
  flashColor: '#FFFFFF',
  wipeRevealPercent: 100,
  clipPathCss: undefined,
};

export function applyTransitionEasing(p: number, easing: TransitionEasing = 'smooth'): number {
  const t = Math.max(0, Math.min(1, p));
  switch (easing) {
    case 'linear':
      return t;
    case 'snappy':
      return 1 - Math.pow(1 - t, 4);
    case 'bounce': {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return Math.min(1.12, 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2));
    }
    case 'smooth':
    default:
      return 1 - Math.pow(1 - t, 3);
  }
}

function evaluateSingleTransition(
  transition: ClipTransition | undefined,
  rawP: number,
  easing: TransitionEasing
): ClipAnimationVisual {
  if (!transition || transition === 'none' || rawP >= 1) {
    return { ...IDENTITY_ANIM };
  }
  const p = Math.max(0, Math.min(1, rawP));
  const ease = applyTransitionEasing(p, easing);
  const clamped = Math.max(0, Math.min(1, ease));

  switch (transition) {
    case 'fade':
      return { ...IDENTITY_ANIM, opacity: clamped };
    case 'dissolve':
      return { ...IDENTITY_ANIM, opacity: 0.2 + 0.8 * clamped, scale: 1.05 - 0.05 * clamped };
    case 'zoom':
      return { ...IDENTITY_ANIM, opacity: Math.min(1, clamped * 1.3), scale: 0.78 + 0.22 * ease };
    case 'zoom-out':
      return { ...IDENTITY_ANIM, opacity: Math.min(1, clamped * 1.3), scale: 1.32 - 0.32 * ease };
    case 'slide':
      return { ...IDENTITY_ANIM, opacity: Math.min(1, clamped * 1.35), translateXPercent: (1 - ease) * 26 };
    case 'slide-right':
      return { ...IDENTITY_ANIM, opacity: Math.min(1, clamped * 1.35), translateXPercent: -(1 - ease) * 26 };
    case 'slide-up':
      return { ...IDENTITY_ANIM, opacity: Math.min(1, clamped * 1.35), translateYPercent: (1 - ease) * 26 };
    case 'slide-down':
      return { ...IDENTITY_ANIM, opacity: Math.min(1, clamped * 1.35), translateYPercent: -(1 - ease) * 26 };
    case 'wipe':
      return { ...IDENTITY_ANIM, wipeRevealPercent: Math.max(0, Math.min(100, clamped * 100)) };
    case 'spin':
      return {
        ...IDENTITY_ANIM,
        opacity: Math.min(1, clamped * 1.3),
        scale: 0.84 + 0.16 * ease,
        rotateDeg: -(1 - ease) * 14,
      };
    case 'blur':
      return {
        ...IDENTITY_ANIM,
        opacity: 0.35 + 0.65 * clamped,
        scale: 1.08 - 0.08 * clamped,
        blurPx: Number(((1 - clamped) * 14).toFixed(2)),
      };
    case 'flash':
      return {
        ...IDENTITY_ANIM,
        opacity: Math.min(1, 0.65 + 0.35 * clamped),
        flashOpacity: Number(((1 - clamped) * 0.92).toFixed(3)),
        flashColor: '#FFFFFF',
      };
    case 'black-flash':
      return {
        ...IDENTITY_ANIM,
        opacity: Math.min(1, 0.45 + 0.55 * clamped),
        scale: 1.04 - 0.04 * clamped,
        flashOpacity: Number(((1 - clamped) * 0.96).toFixed(3)),
        flashColor: '#04060B',
      };
    case 'light-leak':
      return {
        ...IDENTITY_ANIM,
        opacity: Math.min(1, 0.5 + 0.5 * clamped),
        scale: 1.07 - 0.07 * clamped,
        blurPx: Number(((1 - clamped) * 5).toFixed(2)),
        flashOpacity: Number(((1 - clamped) * 0.72).toFixed(3)),
        flashColor: '#FF9E3D',
      };
    case 'zoom-blur':
      return {
        ...IDENTITY_ANIM,
        opacity: Math.min(1, clamped * 1.4),
        scale: 0.58 + 0.42 * ease,
        blurPx: Number(((1 - clamped) * 16).toFixed(2)),
      };
    case 'whip-pan-l':
      return {
        ...IDENTITY_ANIM,
        opacity: Math.min(1, clamped * 1.45),
        translateXPercent: Number(((1 - ease) * 42).toFixed(2)),
        blurPx: Number(((1 - clamped) * 14).toFixed(2)),
      };
    case 'whip-pan-r':
      return {
        ...IDENTITY_ANIM,
        opacity: Math.min(1, clamped * 1.45),
        translateXPercent: Number((-(1 - ease) * 42).toFixed(2)),
        blurPx: Number(((1 - clamped) * 14).toFixed(2)),
      };
    case 'camera-shake': {
      const intensity = 1 - clamped;
      return {
        ...IDENTITY_ANIM,
        opacity: Math.min(1, 0.6 + 0.4 * clamped),
        scale: Number((1 + intensity * 0.1).toFixed(4)),
        translateXPercent: Number((Math.sin(p * 44) * intensity * 7.5).toFixed(2)),
        translateYPercent: Number((Math.cos(p * 37) * intensity * 5.2).toFixed(2)),
        rotateDeg: Number((Math.sin(p * 31) * intensity * 4.5).toFixed(2)),
      };
    }
    case 'wipe-up': {
      const topHidden = Math.max(0, Math.min(100, (1 - clamped) * 100));
      return {
        ...IDENTITY_ANIM,
        clipPathCss: `inset(${topHidden.toFixed(1)}% 0 0 0)`,
      };
    }
    case 'split-open': {
      const side = Math.max(0, Math.min(50, (1 - clamped) * 50));
      return {
        ...IDENTITY_ANIM,
        clipPathCss: `inset(0 ${side.toFixed(1)}% 0 ${side.toFixed(1)}%)`,
      };
    }
    case 'iris-open': {
      const rad = Math.max(4, Math.min(82, clamped * 82));
      return {
        ...IDENTITY_ANIM,
        scale: 1.06 - 0.06 * clamped,
        clipPathCss: `circle(${rad.toFixed(1)}% at 50% 50%)`,
      };
    }
    case 'diamond-wipe': {
      const r = Math.max(2, Math.min(105, clamped * 105));
      return {
        ...IDENTITY_ANIM,
        clipPathCss: `polygon(50% ${(50 - r).toFixed(1)}%, ${(50 + r).toFixed(1)}% 50%, 50% ${(50 + r).toFixed(1)}%, ${(50 - r).toFixed(1)}% 50%)`,
      };
    }
    case 'swirl-in':
      return {
        ...IDENTITY_ANIM,
        opacity: Math.min(1, clamped * 1.4),
        scale: Number((0.45 + 0.55 * ease).toFixed(4)),
        rotateDeg: Number((-(1 - ease) * 48).toFixed(2)),
        blurPx: Number(((1 - clamped) * 8).toFixed(2)),
      };
    case 'flip-x':
      return {
        ...IDENTITY_ANIM,
        opacity: Math.min(1, 0.35 + 0.65 * clamped),
        scaleX: Number(Math.max(0.06, clamped).toFixed(4)),
      };
    case 'flip-y':
      return {
        ...IDENTITY_ANIM,
        opacity: Math.min(1, 0.35 + 0.65 * clamped),
        scaleY: Number(Math.max(0.06, clamped).toFixed(4)),
      };
    case 'tilt-drop':
      return {
        ...IDENTITY_ANIM,
        opacity: Math.min(1, clamped * 1.35),
        translateYPercent: Number((-(1 - ease) * 24).toFixed(2)),
        rotateDeg: Number(((1 - ease) * 12).toFixed(2)),
        scale: Number((0.92 + 0.08 * ease).toFixed(4)),
      };
    case 'bounce-pop': {
      const overshoot = 1 + Math.sin(p * Math.PI * 1.5) * (1 - p) * 0.24;
      return {
        ...IDENTITY_ANIM,
        opacity: Math.min(1, clamped * 1.6),
        scale: Number((0.68 + 0.32 * clamped * overshoot).toFixed(4)),
      };
    }
    case 'film-burn':
      return {
        ...IDENTITY_ANIM,
        opacity: Math.min(1, 0.55 + 0.45 * clamped),
        scale: Number((1.05 - 0.05 * clamped).toFixed(4)),
        flashOpacity: Number(((1 - clamped) * 0.82).toFixed(3)),
        flashColor: '#F97316',
      };
    case 'rgb-split': {
      const intensity = 1 - clamped;
      return {
        ...IDENTITY_ANIM,
        opacity: Math.min(1, 0.72 + 0.28 * clamped),
        scale: Number((1 + intensity * 0.09).toFixed(4)),
        translateXPercent: Number((Math.sin(p * 52) * intensity * 6.5).toFixed(2)),
        flashOpacity: Number((Math.abs(Math.cos(p * 30)) * intensity * 0.34).toFixed(3)),
        flashColor: '#22D3EE',
      };
    }
    case 'glitch': {
      const intensity = 1 - clamped;
      const jitterX = Math.sin(p * 38) * intensity * 5.5;
      const jitterY = Math.cos(p * 29) * intensity * 2.4;
      return {
        ...IDENTITY_ANIM,
        opacity: Math.min(1, 0.72 + 0.28 * clamped),
        scale: 1 + intensity * 0.045,
        translateXPercent: Number(jitterX.toFixed(2)),
        translateYPercent: Number(jitterY.toFixed(2)),
        flashOpacity: Number((Math.abs(Math.sin(p * 24)) * intensity * 0.35).toFixed(3)),
      };
    }
    default:
      return { ...IDENTITY_ANIM };
  }
}

/**
 * Compute full live animation visual state for a video clip combining its In Transition,
 * Out Transition, custom duration, and easing curve. Drives both live monitor & WebM export.
 */
export function computeClipAnimationFrame(
  clip: Pick<VideoClip, 'transition' | 'outTransition' | 'transitionDurationSec' | 'transitionEasing'>,
  elapsedSec: number,
  clipDurationSec: number
): ClipAnimationVisual {
  const safeDur = Math.max(0.1, clipDurationSec);
  if (elapsedSec < 0 || elapsedSec > safeDur) {
    return { ...IDENTITY_ANIM };
  }
  const requestedSec = Math.max(0.15, Math.min(3.0, clip.transitionDurationSec ?? 0.6));
  const effectiveSec = Math.min(requestedSec, safeDur * 0.48);
  const easing = clip.transitionEasing ?? 'smooth';

  let visual: ClipAnimationVisual = { ...IDENTITY_ANIM };

  // In Animation at start of clip / cut boundary
  if (clip.transition && clip.transition !== 'none' && elapsedSec < effectiveSec) {
    visual = evaluateSingleTransition(clip.transition, elapsedSec / effectiveSec, easing);
  }

  // Out Animation at end of clip
  const remainingSec = safeDur - elapsedSec;
  if (clip.outTransition && clip.outTransition !== 'none' && remainingSec < effectiveSec) {
    const outV = evaluateSingleTransition(clip.outTransition, remainingSec / effectiveSec, easing);
    visual = {
      opacity: Number((visual.opacity * outV.opacity).toFixed(4)),
      scale: Number((visual.scale * outV.scale).toFixed(4)),
      scaleX: Number(((visual.scaleX ?? 1) * (outV.scaleX ?? 1)).toFixed(4)),
      scaleY: Number(((visual.scaleY ?? 1) * (outV.scaleY ?? 1)).toFixed(4)),
      translateXPercent: Number((visual.translateXPercent - outV.translateXPercent).toFixed(2)),
      translateYPercent: Number((visual.translateYPercent - outV.translateYPercent).toFixed(2)),
      rotateDeg: Number((visual.rotateDeg - outV.rotateDeg).toFixed(2)),
      blurPx: Number((visual.blurPx + outV.blurPx).toFixed(2)),
      flashOpacity: Math.min(1, Number((visual.flashOpacity + outV.flashOpacity).toFixed(3))),
      flashColor: outV.flashOpacity > visual.flashOpacity ? outV.flashColor : visual.flashColor,
      wipeRevealPercent: Math.min(visual.wipeRevealPercent, outV.wipeRevealPercent),
      clipPathCss: outV.clipPathCss || visual.clipPathCss,
    };
  }

  return visual;
}

/**
 * Compute live transition visual state (opacity & CSS transform) for the first `transitionSec` of a clip.
 * Kept backwards-compatible for existing callers & unit tests.
 */
export function computeTransitionVisual(
  transition: ClipTransition | undefined,
  elapsedSec: number,
  transitionSec = 0.45
): { opacity: number; scale: number; translateXPercent: number } {
  if (!transition || transition === 'none' || elapsedSec >= transitionSec || elapsedSec < 0) {
    return { opacity: 1, scale: 1, translateXPercent: 0 };
  }
  const v = evaluateSingleTransition(transition, elapsedSec / Math.max(0.05, transitionSec), 'smooth');
  return {
    opacity: v.opacity,
    scale: v.scale,
    translateXPercent: v.translateXPercent,
  };
}

/**
 * Compute animation frame for Text, Sticker, QR, and Cinema Credits Roll overlays.
 */
export function computeOverlayAnimationFrame(
  animation: OverlayAnimation | undefined,
  elapsedSec: number,
  clipDurationSec: number,
  inSec = 0.5
): OverlayAnimationVisual {
  const safeDur = Math.max(0.2, clipDurationSec);
  if (!animation || animation === 'none') {
    return { opacity: 1, scale: 1, translateXPercent: 0, translateYPercent: 0 };
  }

  if (animation === 'credits-roll') {
    const p = Math.max(0, Math.min(1, elapsedSec / safeDur));
    const fadeEdge = p < 0.08 ? p / 0.08 : p > 0.92 ? (1 - p) / 0.08 : 1;
    // Scroll cleanly from bottom (+100%) all the way past top (-100%)
    const translateYPercent = Number((100 - p * 200).toFixed(2));
    return {
      opacity: Math.max(0, Math.min(1, Number(fadeEdge.toFixed(3)))),
      scale: 1,
      translateXPercent: 0,
      translateYPercent,
    };
  }

  const effIn = Math.min(inSec, safeDur * 0.4);
  const remaining = safeDur - elapsedSec;
  const outFade = remaining < Math.min(0.28, safeDur * 0.2) ? Math.max(0, remaining / Math.min(0.28, safeDur * 0.2)) : 1;

  if (elapsedSec >= effIn) {
    return { opacity: Number(outFade.toFixed(3)), scale: 1, translateXPercent: 0, translateYPercent: 0 };
  }

  const p = Math.max(0, Math.min(1, elapsedSec / Math.max(0.05, effIn)));
  const ease = applyTransitionEasing(p, animation === 'pop' ? 'bounce' : 'smooth');
  const clamped = Math.max(0, Math.min(1, ease));

  switch (animation) {
    case 'fade':
      return { opacity: Number((clamped * outFade).toFixed(3)), scale: 1, translateXPercent: 0, translateYPercent: 0 };
    case 'pop':
      return {
        opacity: Number((Math.min(1, clamped * 1.3) * outFade).toFixed(3)),
        scale: Number((0.64 + 0.36 * ease).toFixed(3)),
        translateXPercent: 0,
        translateYPercent: 0,
      };
    case 'slide-up':
      return {
        opacity: Number((Math.min(1, clamped * 1.25) * outFade).toFixed(3)),
        scale: 1,
        translateXPercent: 0,
        translateYPercent: Number(((1 - ease) * 32).toFixed(2)),
      };
    case 'slide-left':
      return {
        opacity: Number((Math.min(1, clamped * 1.25) * outFade).toFixed(3)),
        scale: 1,
        translateXPercent: Number(((1 - ease) * 32).toFixed(2)),
        translateYPercent: 0,
      };
    default:
      return { opacity: 1, scale: 1, translateXPercent: 0, translateYPercent: 0 };
  }
}

/**
 * Find every adjacent cut boundary between sequential Video clips on the timeline
 * so the UI can display interactive CapCut-style transition junction buttons `[⇄]`.
 */
export function findVideoCutJunctions(clips: VideoClip[]): VideoCutJunction[] {
  const videoClips = clips
    .filter((c) => c.track === 'video')
    .sort((a, b) => a.startSec - b.startSec);

  const junctions: VideoCutJunction[] = [];
  for (let i = 0; i < videoClips.length - 1; i += 1) {
    const prev = videoClips[i];
    const next = videoClips[i + 1];
    const gap = Math.abs(prev.startSec + prev.durationSec - next.startSec);
    if (gap <= 0.35) {
      junctions.push({
        cutSec: round2(next.startSec),
        prevClipId: prev.id,
        nextClipId: next.id,
        transition: next.transition ?? 'none',
        transitionDurationSec: next.transitionDurationSec ?? 0.6,
      });
    }
  }
  return junctions;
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

export const TIMELINE_MIN_PX_PER_SEC = 2;
export const TIMELINE_DEFAULT_PX_PER_SEC = 54;
export const TIMELINE_MAX_PX_PER_SEC = 360;

export function clampTimelinePxPerSec(px: number): number {
  if (!Number.isFinite(px)) return TIMELINE_DEFAULT_PX_PER_SEC;
  return Number(Math.max(TIMELINE_MIN_PX_PER_SEC, Math.min(TIMELINE_MAX_PX_PER_SEC, px)).toFixed(2));
}

/**
 * Logarithmic mapping between slider [0..100] and pxPerSec [2..360] so zooming feels
 * smooth & constant-rate across the entire range — just like CapCut & Premiere Pro.
 */
export function sliderToTimelineZoom(sliderVal: number): number {
  const t = Math.max(0, Math.min(100, sliderVal)) / 100;
  const minLog = Math.log(TIMELINE_MIN_PX_PER_SEC);
  const maxLog = Math.log(TIMELINE_MAX_PX_PER_SEC);
  return clampTimelinePxPerSec(Math.exp(minLog + t * (maxLog - minLog)));
}

export function timelineZoomToSlider(pxPerSec: number): number {
  const clamped = clampTimelinePxPerSec(pxPerSec);
  const minLog = Math.log(TIMELINE_MIN_PX_PER_SEC);
  const maxLog = Math.log(TIMELINE_MAX_PX_PER_SEC);
  return Number((((Math.log(clamped) - minLog) / (maxLog - minLog)) * 100).toFixed(1));
}

/**
 * Compute new `scrollLeft` so the focal point `anchorSec` stays locked at the exact
 * same horizontal viewport offset (`anchorOffsetPx`) after changing `pxPerSec`.
 */
export function computeFocalZoomScrollLeft(
  newPxPerSec: number,
  anchorSec: number,
  anchorOffsetPx: number
): number {
  return Math.max(0, Math.round(anchorSec * newPxPerSec - anchorOffsetPx));
}

export function formatRulerMark(sec: number, showTenths = false): string {
  const safe = Math.max(0, sec);
  if (showTenths) {
    const m = Math.floor(safe / 60);
    const rem = safe - m * 60;
    const whole = Math.floor(rem);
    const tenths = Math.round((rem - whole) * 10);
    if (tenths === 10) {
      return `${m}:${String(whole + 1).padStart(2, '0')}.0`;
    }
    return `${m}:${String(whole).padStart(2, '0')}.${tenths}`;
  }
  const total = Math.round(safe);
  const m = Math.floor(total / 60);
  const s = String(total % 60).padStart(2, '0');
  return `${m}:${s}`;
}

/**
 * Choose clean major & minor tick spacing (in seconds) based on timeline zoom —
 * from 60-minute overview all the way down to 0.1s frame-level precision.
 */
export function computeRulerStepSec(pxPerSec: number): { majorSec: number; minorSec: number } {
  if (pxPerSec >= 180) return { majorSec: 0.5, minorSec: 0.1 };
  if (pxPerSec >= 85) return { majorSec: 1, minorSec: 0.25 };
  if (pxPerSec >= 42) return { majorSec: 2, minorSec: 1 };
  if (pxPerSec >= 18) return { majorSec: 5, minorSec: 1 };
  if (pxPerSec >= 8) return { majorSec: 10, minorSec: 5 };
  if (pxPerSec >= 4) return { majorSec: 30, minorSec: 10 };
  return { majorSec: 60, minorSec: 15 };
}

export interface KeyframeTransformValues {
  scale: number;
  xPercent: number;
  yPercent: number;
  rotationDeg: number;
  opacity: number;
}

export const DEFAULT_KEYFRAME_VALUES: KeyframeTransformValues = {
  scale: 1,
  xPercent: 0,
  yPercent: 0,
  rotationDeg: 0,
  opacity: 1,
};

/**
 * CapCut Pro Keyframe Interpolation:
 * Smoothly interpolates Scale, X/Y Position, Rotation, and Opacity across any number of
 * timeline keyframes at `elapsedSec` (seconds from clip.startSec).
 */
export function interpolateClipKeyframes(
  keyframes: ClipKeyframe[] | undefined,
  elapsedSec: number
): KeyframeTransformValues {
  if (!keyframes || keyframes.length === 0) {
    return { ...DEFAULT_KEYFRAME_VALUES };
  }
  const sorted = [...keyframes].sort((a, b) => a.timeSec - b.timeSec);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];

  if (elapsedSec <= first.timeSec) {
    return {
      scale: first.scale,
      xPercent: first.xPercent,
      yPercent: first.yPercent,
      rotationDeg: first.rotationDeg,
      opacity: first.opacity,
    };
  }
  if (elapsedSec >= last.timeSec) {
    return {
      scale: last.scale,
      xPercent: last.xPercent,
      yPercent: last.yPercent,
      rotationDeg: last.rotationDeg,
      opacity: last.opacity,
    };
  }

  for (let i = 0; i < sorted.length - 1; i += 1) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (elapsedSec >= a.timeSec && elapsedSec <= b.timeSec) {
      const span = Math.max(0.001, b.timeSec - a.timeSec);
      const rawP = (elapsedSec - a.timeSec) / span;
      const t = applyTransitionEasing(rawP, b.easing ?? 'smooth');
      const clampedT = Math.max(0, Math.min(1, t));
      return {
        scale: Number((a.scale + (b.scale - a.scale) * t).toFixed(4)),
        xPercent: Number((a.xPercent + (b.xPercent - a.xPercent) * t).toFixed(2)),
        yPercent: Number((a.yPercent + (b.yPercent - a.yPercent) * t).toFixed(2)),
        rotationDeg: Number((a.rotationDeg + (b.rotationDeg - a.rotationDeg) * t).toFixed(2)),
        opacity: Number(Math.max(0, Math.min(1, a.opacity + (b.opacity - a.opacity) * clampedT)).toFixed(3)),
      };
    }
  }

  return { ...DEFAULT_KEYFRAME_VALUES };
}

/**
 * Insert a new keyframe or update an existing keyframe within `toleranceSec` of `nextKf.timeSec`.
 */
export function upsertClipKeyframe(
  keyframes: ClipKeyframe[] | undefined,
  nextKf: ClipKeyframe,
  clipDurationSec: number,
  toleranceSec = 0.12
): ClipKeyframe[] {
  const clampedTime = round2(Math.max(0, Math.min(clipDurationSec, nextKf.timeSec)));
  const normalized: ClipKeyframe = {
    ...nextKf,
    timeSec: clampedTime,
    scale: Number(Math.max(0.25, Math.min(3.5, nextKf.scale)).toFixed(2)),
    xPercent: Number(Math.max(-60, Math.min(60, nextKf.xPercent)).toFixed(1)),
    yPercent: Number(Math.max(-60, Math.min(60, nextKf.yPercent)).toFixed(1)),
    rotationDeg: Number(Math.max(-180, Math.min(180, nextKf.rotationDeg)).toFixed(1)),
    opacity: Number(Math.max(0, Math.min(1, nextKf.opacity)).toFixed(2)),
  };

  const list = [...(keyframes || [])];
  const existingIdx = list.findIndex((k) => Math.abs(k.timeSec - clampedTime) <= toleranceSec);
  if (existingIdx >= 0) {
    list[existingIdx] = { ...normalized, id: list[existingIdx].id };
  } else {
    list.push(normalized);
  }
  return list.sort((a, b) => a.timeSec - b.timeSec);
}

export function findKeyframeAtTime(
  keyframes: ClipKeyframe[] | undefined,
  elapsedSec: number,
  toleranceSec = 0.12
): ClipKeyframe | null {
  if (!keyframes || keyframes.length === 0) return null;
  return keyframes.find((k) => Math.abs(k.timeSec - elapsedSec) <= toleranceSec) || null;
}

export type KeyframePresetId = 'zoom-in' | 'zoom-out' | 'pan-scale' | 'beat-pulse' | 'spin-pop';

export function buildKeyframePreset(preset: KeyframePresetId, durationSec: number): ClipKeyframe[] {
  const dur = Math.max(0.5, round2(durationSec));
  const mid = round2(dur * 0.5);
  const q1 = round2(dur * 0.25);
  const q3 = round2(dur * 0.75);
  const now = Date.now();

  switch (preset) {
    case 'zoom-in':
      return [
        { id: `kf-${now}-1`, timeSec: 0, scale: 1, xPercent: 0, yPercent: 0, rotationDeg: 0, opacity: 1, easing: 'smooth' },
        { id: `kf-${now}-2`, timeSec: dur, scale: 1.45, xPercent: 0, yPercent: 0, rotationDeg: 0, opacity: 1, easing: 'smooth' },
      ];
    case 'zoom-out':
      return [
        { id: `kf-${now}-1`, timeSec: 0, scale: 1.5, xPercent: 0, yPercent: 0, rotationDeg: 0, opacity: 1, easing: 'smooth' },
        { id: `kf-${now}-2`, timeSec: dur, scale: 1, xPercent: 0, yPercent: 0, rotationDeg: 0, opacity: 1, easing: 'smooth' },
      ];
    case 'pan-scale':
      return [
        { id: `kf-${now}-1`, timeSec: 0, scale: 1.2, xPercent: -10, yPercent: 0, rotationDeg: 0, opacity: 1, easing: 'smooth' },
        { id: `kf-${now}-2`, timeSec: mid, scale: 1.38, xPercent: 0, yPercent: -4, rotationDeg: 0, opacity: 1, easing: 'smooth' },
        { id: `kf-${now}-3`, timeSec: dur, scale: 1.2, xPercent: 10, yPercent: 0, rotationDeg: 0, opacity: 1, easing: 'smooth' },
      ];
    case 'beat-pulse':
      return [
        { id: `kf-${now}-1`, timeSec: 0, scale: 1, xPercent: 0, yPercent: 0, rotationDeg: 0, opacity: 1, easing: 'snappy' },
        { id: `kf-${now}-2`, timeSec: q1, scale: 1.24, xPercent: 0, yPercent: 0, rotationDeg: 0, opacity: 1, easing: 'bounce' },
        { id: `kf-${now}-3`, timeSec: mid, scale: 1.02, xPercent: 0, yPercent: 0, rotationDeg: 0, opacity: 1, easing: 'smooth' },
        { id: `kf-${now}-4`, timeSec: q3, scale: 1.26, xPercent: 0, yPercent: 0, rotationDeg: 0, opacity: 1, easing: 'bounce' },
        { id: `kf-${now}-5`, timeSec: dur, scale: 1, xPercent: 0, yPercent: 0, rotationDeg: 0, opacity: 1, easing: 'smooth' },
      ];
    case 'spin-pop':
      return [
        { id: `kf-${now}-1`, timeSec: 0, scale: 0.65, xPercent: 0, yPercent: 0, rotationDeg: -16, opacity: 0.2, easing: 'bounce' },
        { id: `kf-${now}-2`, timeSec: round2(Math.min(0.8, dur * 0.35)), scale: 1.15, xPercent: 0, yPercent: 0, rotationDeg: 0, opacity: 1, easing: 'bounce' },
        { id: `kf-${now}-3`, timeSec: dur, scale: 1, xPercent: 0, yPercent: 0, rotationDeg: 0, opacity: 1, easing: 'smooth' },
      ];
  }
}
