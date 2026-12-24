import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import type { EditorState } from '../types/editor';
import type { VideoAspectRatio, VideoCanvasBgMode, VideoClip } from '../types/studio';
import {
  computeClipAnimationFrame,
  computeOverlayAnimationFrame,
  computeSourcePlaybackTime,
  interpolateClipKeyframes,
} from './videoCutEngine';
import { computeKenBurnsTransform } from './designerToolkit';
import { buildClipColorAdjustCss, combineCssFilters } from './studioProTools';
import { resolveStudioMediaUrl } from '../services/apiClient';
import { extractVaultKey, isVaultMediaUrl, loadBlobFromMediaVault } from './localMediaVault';
import type { VideoEffectOverlayStyle } from '../data/videoCreativeLibrary';
import {
  buildExportFileName,
  computeExportDimensions,
  computeVideoBitrateBps,
  getWebCodecsVideoCandidates,
  type VideoBitratePreset,
  type VideoCodecOption,
  type VideoContainerFormat,
  type VideoFpsOption,
  type VideoResolutionPreset,
} from './videoExportPresets';

async function resolveExportMediaUrl(rawUrl: string): Promise<string> {
  if (isVaultMediaUrl(rawUrl)) {
    const blob = await loadBlobFromMediaVault(extractVaultKey(rawUrl));
    return blob ? URL.createObjectURL(blob) : '';
  }
  return resolveStudioMediaUrl(rawUrl);
}

export interface ExportVideoProgressInfo {
  percent: number;
  currentFrame: number;
  totalFrames: number;
  stage: string;
  activeCodecLabel: string;
  etaSec?: number;
}

export interface ExportVideoResult {
  fileName: string;
  blob: Blob;
  blobUrl: string;
  sizeBytes: number;
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  format: VideoContainerFormat;
  codecLabel: string;
  engineUsed: 'webcodecs-mp4' | 'mediarecorder-mp4' | 'mediarecorder-webm';
}

export interface ExportCutVideoOptions {
  clips: VideoClip[];
  editorState: EditorState;
  aspectRatio: VideoAspectRatio;
  filterCss: string;
  canvasBgMode?: VideoCanvasBgMode;
  canvasBgValue?: string;
  effectOverlayStyle?: VideoEffectOverlayStyle;
  projectTitle: string;
  targetDurationSec?: number;
  resolution?: VideoResolutionPreset;
  codec?: VideoCodecOption;
  format?: VideoContainerFormat;
  fps?: VideoFpsOption;
  bitratePreset?: VideoBitratePreset;
  customBitrateMbps?: number;
  includeAudio?: boolean;
  includeCaptions?: boolean;
  signal?: AbortSignal;
  onProgress?: (pct: number) => void;
  onDetailedProgress?: (info: ExportVideoProgressInfo) => void;
}

export interface CodecSupportMap {
  webCodecsAvailable: boolean;
  h264: boolean;
  hevc: boolean;
  av1: boolean;
  vp9: boolean;
  mp4MediaRecorder: boolean;
}

export async function probeSupportedVideoCodecs(
  width = 1920,
  height = 1080
): Promise<CodecSupportMap> {
  const mp4MediaRecorder =
    typeof MediaRecorder !== 'undefined' &&
    (MediaRecorder.isTypeSupported('video/mp4;codecs=avc1.640028,mp4a.40.2') ||
      MediaRecorder.isTypeSupported('video/mp4;codecs=avc1') ||
      MediaRecorder.isTypeSupported('video/mp4'));

  const vp9 =
    typeof MediaRecorder !== 'undefined' &&
    (MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus') ||
      MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ||
      MediaRecorder.isTypeSupported('video/webm'));

  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    return {
      webCodecsAvailable: false,
      h264: mp4MediaRecorder,
      hevc:
        typeof MediaRecorder !== 'undefined' &&
        (MediaRecorder.isTypeSupported('video/mp4;codecs=hvc1.1.6.L123.B0') ||
          MediaRecorder.isTypeSupported('video/mp4;codecs=hev1.1.6.L123.B0')),
      av1: false,
      vp9,
      mp4MediaRecorder,
    };
  }

  const checkAny = async (requested: VideoCodecOption): Promise<boolean> => {
    const candidates = getWebCodecsVideoCandidates(requested, width, height).filter(
      (c) => c.requestedMatched
    );
    for (const cand of candidates) {
      try {
        const res = await VideoEncoder.isConfigSupported({
          codec: cand.codecString,
          width,
          height,
          bitrate: 12_000_000,
          framerate: 30,
          hardwareAcceleration: 'prefer-hardware',
        });
        if (res.supported) return true;
        const swRes = await VideoEncoder.isConfigSupported({
          codec: cand.codecString,
          width,
          height,
          bitrate: 12_000_000,
          framerate: 30,
        });
        if (swRes.supported) return true;
      } catch {
        // continue
      }
    }
    return false;
  };

  const [h264, hevc, av1] = await Promise.all([
    checkAny('h264'),
    checkAny('hevc'),
    checkAny('av1'),
  ]);

  return {
    webCodecsAvailable: true,
    h264: h264 || mp4MediaRecorder,
    hevc,
    av1,
    vp9,
    mp4MediaRecorder,
  };
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function loadVideo(src: string): Promise<HTMLVideoElement | null> {
  return new Promise((resolve) => {
    const vid = document.createElement('video');
    vid.crossOrigin = 'anonymous';
    vid.muted = true;
    vid.playsInline = true;
    vid.preload = 'auto';
    const done = (ok: boolean) => {
      vid.onloadeddata = null;
      vid.onerror = null;
      resolve(ok ? vid : null);
    };
    vid.onloadeddata = () => done(true);
    vid.onerror = () => done(false);
    vid.src = src;
    setTimeout(() => done(vid.readyState >= 2), 4500);
  });
}

function seekVideoTo(vid: HTMLVideoElement, targetSec: number): Promise<void> {
  return new Promise((resolve) => {
    const clamped = Math.max(0, Math.min(vid.duration || targetSec, targetSec));
    if (Math.abs(vid.currentTime - clamped) < 0.015) {
      resolve();
      return;
    }
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      vid.onseeked = null;
      resolve();
    };
    vid.onseeked = finish;
    try {
      vid.currentTime = clamped;
    } catch {
      finish();
    }
    setTimeout(finish, 260);
  });
}

async function renderTimelineFrame(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  t: number;
  clips: VideoClip[];
  editorState: EditorState;
  includeCaptions: boolean;
  filterCss: string;
  canvasBgMode: VideoCanvasBgMode;
  canvasBgValue: string;
  effectOverlayStyle: NonNullable<ExportCutVideoOptions['effectOverlayStyle']>;
  videoMap: Map<string, HTMLVideoElement>;
  imageMap: Map<string, HTMLImageElement>;
}): Promise<void> {
  const {
    ctx,
    width,
    height,
    t,
    clips,
    editorState,
    includeCaptions,
    filterCss,
    canvasBgMode,
    canvasBgValue,
    effectOverlayStyle,
    videoMap,
    imageMap,
  } = params;

  // Proportional scale factor relative to 540p reference so 1080p/2K/4K captions & strokes stay razor-sharp!
  const uiScale = Math.max(0.85, Math.min(width, height) / 540);

  // Dark obsidian studio backdrop
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#131B2B');
  grad.addColorStop(1, '#080C15');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  const activeVideo = clips.find(
    (c) => c.track === 'video' && t >= c.startSec && t < c.startSec + c.durationSec
  );
  const activeOverlays = clips.filter(
    (c) => (c.track === 'text' || c.track === 'overlay') && t >= c.startSec && t < c.startSec + c.durationSec
  );
  const activeCaption = clips.find(
    (c) => c.track === 'caption' && t >= c.startSec && t < c.startSec + c.durationSec
  );

  if (activeVideo) {
    const vidEl = activeVideo.mediaUrl ? videoMap.get(activeVideo.mediaUrl) : null;
    const imgEl = activeVideo.thumbnailSrc ? imageMap.get(activeVideo.thumbnailSrc) : null;
    if (vidEl && vidEl.videoWidth > 0 && !activeVideo.isFrozen) {
      const srcTime = computeSourcePlaybackTime(activeVideo, t);
      await seekVideoTo(vidEl, srcTime);
    }

    // CapCut Canvas Background Fill (Solid / Gradient / Blur Video BG)
    if (canvasBgMode === 'solid' && canvasBgValue) {
      ctx.fillStyle = canvasBgValue;
      ctx.fillRect(0, 0, width, height);
    } else if (canvasBgMode === 'blur') {
      const blurSource = vidEl && vidEl.videoWidth > 0 ? vidEl : imgEl;
      if (blurSource) {
        ctx.save();
        ctx.filter = `blur(${Math.round(22 * uiScale)}px) brightness(0.62)`;
        const sw = blurSource instanceof HTMLVideoElement ? blurSource.videoWidth : blurSource.width;
        const sh = blurSource instanceof HTMLVideoElement ? blurSource.videoHeight : blurSource.height;
        const coverScale = Math.max(width / Math.max(1, sw), height / Math.max(1, sh)) * 1.15;
        const bw = sw * coverScale;
        const bh = sh * coverScale;
        ctx.drawImage(blurSource, (width - bw) / 2, (height - bh) / 2, bw, bh);
        ctx.restore();
      }
    }

    const anim = computeClipAnimationFrame(
      activeVideo,
      t - activeVideo.startSec,
      activeVideo.durationSec
    );
    const kf = interpolateClipKeyframes(activeVideo.keyframes, t - activeVideo.startSec);
    const kb = computeKenBurnsTransform(
      activeVideo.motion,
      (t - activeVideo.startSec) / Math.max(0.1, activeVideo.durationSec)
    );
    const userZoom = activeVideo.videoScale || 1;
    const totalScale = anim.scale * kb.scale * userZoom * kf.scale;
    const flipScaleX = activeVideo.flipX ? -1 : 1;
    const flipScaleY = activeVideo.flipY ? -1 : 1;
    const totalShiftX = ((anim.translateXPercent + kb.translateXPercent + kf.xPercent) / 100) * width;
    const totalShiftY = ((anim.translateYPercent + kb.translateYPercent + kf.yPercent) / 100) * height;
    const totalRot = anim.rotateDeg + kf.rotationDeg + (activeVideo.rotateDeg || 0);

    ctx.save();
    if (anim.clipPathCss) {
      if (anim.clipPathCss.startsWith('circle(')) {
        const radPct = parseFloat(anim.clipPathCss.slice(7)) || 50;
        const rPx = (Math.hypot(width, height) * radPct) / 100;
        ctx.beginPath();
        ctx.arc(width / 2, height / 2, rPx, 0, Math.PI * 2);
        ctx.clip();
      } else if (anim.clipPathCss.startsWith('polygon(')) {
        const nums = anim.clipPathCss.match(/-?\d+(\.\d+)?/g)?.map(Number) || [];
        if (nums.length >= 8) {
          ctx.beginPath();
          ctx.moveTo((nums[0] / 100) * width, (nums[1] / 100) * height);
          for (let i = 2; i < nums.length - 1; i += 2) {
            ctx.lineTo((nums[i] / 100) * width, (nums[i + 1] / 100) * height);
          }
          ctx.closePath();
          ctx.clip();
        }
      } else if (anim.clipPathCss.startsWith('inset(')) {
        const nums = anim.clipPathCss.match(/\d+(\.\d+)?/g)?.map(Number) || [];
        const topPct = nums[0] ?? 0;
        const rightPct = nums[1] ?? 0;
        const botPct = nums[2] ?? 0;
        const leftPct = nums[3] ?? 0;
        ctx.beginPath();
        ctx.rect(
          (leftPct / 100) * width,
          (topPct / 100) * height,
          ((100 - leftPct - rightPct) / 100) * width,
          ((100 - topPct - botPct) / 100) * height
        );
        ctx.clip();
      }
    } else if (anim.wipeRevealPercent < 99.5) {
      ctx.beginPath();
      ctx.rect(0, 0, (width * anim.wipeRevealPercent) / 100, height);
      ctx.clip();
    }
    ctx.globalAlpha = anim.opacity * kf.opacity;
    const clipGradeCss = buildClipColorAdjustCss(activeVideo.colorAdjust);
    ctx.filter = combineCssFilters(
      filterCss,
      clipGradeCss,
      anim.blurPx > 0.05 ? `blur(${Number((anim.blurPx * uiScale).toFixed(1))}px)` : undefined
    );
    ctx.translate(width / 2 + totalShiftX, height / 2 + totalShiftY);
    if (Math.abs(totalRot) > 0.01) {
      ctx.rotate((totalRot * Math.PI) / 180);
    }
    ctx.scale(
      totalScale * flipScaleX * (anim.scaleX ?? 1),
      totalScale * flipScaleY * (anim.scaleY ?? 1)
    );
    ctx.translate(-width / 2, -height / 2);

    if (vidEl && vidEl.videoWidth > 0 && !activeVideo.isFrozen) {
      const scale =
        activeVideo.videoFit === 'cover'
          ? Math.max(width / vidEl.videoWidth, height / vidEl.videoHeight)
          : Math.min(width / vidEl.videoWidth, height / vidEl.videoHeight);
      const dw = vidEl.videoWidth * scale;
      const dh = vidEl.videoHeight * scale;
      ctx.drawImage(vidEl, (width - dw) / 2, (height - dh) / 2, dw, dh);
    } else if (imgEl) {
      const scale =
        activeVideo.videoFit === 'cover'
          ? Math.max(width / imgEl.width, height / imgEl.height)
          : Math.min((width * 0.86) / imgEl.width, (height * 0.68) / imgEl.height);
      const dw = imgEl.width * scale;
      const dh = imgEl.height * scale;
      ctx.drawImage(imgEl, (width - dw) / 2, (height - dh) / 2, dw, dh);
    } else {
      ctx.fillStyle = '#E2E8F0';
      ctx.font = `700 ${Math.round(28 * uiScale)}px "Space Grotesk", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(activeVideo.label, width / 2, height / 2);
    }
    ctx.restore();

    const vig = activeVideo.colorAdjust?.vignette || 0;
    if (vig > 0) {
      ctx.save();
      const vg = ctx.createRadialGradient(
        width / 2,
        height / 2,
        Math.min(width, height) * 0.25,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.68
      );
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, `rgba(0,0,0,${Math.min(0.85, vig / 100)})`);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }

    if (anim.flashOpacity > 0.01) {
      ctx.save();
      ctx.globalAlpha = anim.flashOpacity;
      ctx.fillStyle = anim.flashColor || '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
  }

  // Live Video Effect Overlay (Vignette, Star Frame, Neon Edge, VHS Scanlines, Prism, Sun Flare)
  if (effectOverlayStyle && effectOverlayStyle !== 'none') {
    ctx.save();
    if (effectOverlayStyle === 'vignette') {
      const vg = ctx.createRadialGradient(
        width / 2,
        height / 2,
        Math.min(width, height) * 0.25,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.65
      );
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.68)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, width, height);
    } else if (effectOverlayStyle === 'star-frame') {
      const lw1 = Math.round(16 * uiScale);
      const lw2 = Math.round(4 * uiScale);
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.9)';
      ctx.lineWidth = lw1;
      ctx.strokeRect(lw1 / 2, lw1 / 2, width - lw1, height - lw1);
      ctx.strokeStyle = 'rgba(253, 230, 138, 0.92)';
      ctx.lineWidth = lw2;
      ctx.strokeRect(lw1 + lw2, lw1 + lw2, width - 2 * (lw1 + lw2), height - 2 * (lw1 + lw2));
    } else if (effectOverlayStyle === 'neon-border') {
      const lw = Math.round(8 * uiScale);
      ctx.strokeStyle = 'rgba(154, 242, 193, 0.9)';
      ctx.lineWidth = lw;
      ctx.shadowColor = '#BCA6FF';
      ctx.shadowBlur = Math.round(22 * uiScale);
      ctx.strokeRect(lw / 2, lw / 2, width - lw, height - lw);
    } else if (effectOverlayStyle === 'scanlines') {
      const step = Math.max(4, Math.round(5 * uiScale));
      const barH = Math.max(2, Math.round(2 * uiScale));
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      for (let y = 0; y < height; y += step) {
        ctx.fillRect(0, y, width, barH);
      }
    } else if (effectOverlayStyle === 'prism') {
      const pg = ctx.createLinearGradient(0, 0, width, height);
      pg.addColorStop(0, 'rgba(236, 72, 153, 0.22)');
      pg.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
      pg.addColorStop(1, 'rgba(56, 189, 248, 0.22)');
      ctx.fillStyle = pg;
      ctx.fillRect(0, 0, width, height);
    } else if (effectOverlayStyle === 'warm-flare') {
      const fg = ctx.createRadialGradient(
        width * 0.18,
        height * 0.18,
        10 * uiScale,
        width * 0.18,
        height * 0.18,
        width * 0.65
      );
      fg.addColorStop(0, 'rgba(253, 224, 71, 0.38)');
      fg.addColorStop(0.4, 'rgba(249, 115, 22, 0.16)');
      fg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = fg;
      ctx.fillRect(0, 0, width, height);
    } else if (effectOverlayStyle === 'mist') {
      ctx.fillStyle = 'rgba(221, 214, 254, 0.14)';
      ctx.fillRect(0, 0, width, height);
    } else if (effectOverlayStyle === 'letterbox') {
      const barH = Math.round(height * 0.11);
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, width, barH);
      ctx.fillRect(0, height - barH, width, barH);
    } else if (effectOverlayStyle === 'aurora-glow') {
      const ag1 = ctx.createRadialGradient(width * 0.15, height * 0.15, 0, width * 0.15, height * 0.15, width * 0.52);
      ag1.addColorStop(0, 'rgba(154, 242, 193, 0.32)');
      ag1.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = ag1;
      ctx.fillRect(0, 0, width, height);
      const ag2 = ctx.createRadialGradient(width * 0.85, height * 0.85, 0, width * 0.85, height * 0.85, width * 0.55);
      ag2.addColorStop(0, 'rgba(188, 166, 255, 0.34)');
      ag2.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = ag2;
      ctx.fillRect(0, 0, width, height);
    } else if (effectOverlayStyle === 'anamorphic-flare') {
      const af = ctx.createLinearGradient(0, height * 0.42, 0, height * 0.58);
      af.addColorStop(0, 'rgba(0,0,0,0)');
      af.addColorStop(0.5, 'rgba(186, 230, 253, 0.45)');
      af.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = af;
      ctx.fillRect(0, height * 0.42, width, height * 0.16);
    } else if (effectOverlayStyle === 'gold-frame') {
      const pad = Math.round(14 * uiScale);
      ctx.strokeStyle = 'rgba(253, 230, 138, 0.9)';
      ctx.lineWidth = Math.max(2, Math.round(3 * uiScale));
      ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2);
    } else if (effectOverlayStyle === 'polaroid-frame') {
      const side = Math.round(16 * uiScale);
      const bot = Math.round(44 * uiScale);
      ctx.fillStyle = 'rgba(248, 250, 252, 0.94)';
      ctx.fillRect(0, 0, width, side);
      ctx.fillRect(0, height - bot, width, bot);
      ctx.fillRect(0, 0, side, height);
      ctx.fillRect(width - side, 0, side, height);
    } else if (effectOverlayStyle === 'spotlight') {
      const sp = ctx.createRadialGradient(width * 0.5, height * 0.44, Math.min(width, height) * 0.18, width * 0.5, height * 0.44, Math.max(width, height) * 0.65);
      sp.addColorStop(0, 'rgba(254, 249, 195, 0.12)');
      sp.addColorStop(0.45, 'rgba(0, 0, 0, 0)');
      sp.addColorStop(1, 'rgba(0, 0, 0, 0.82)');
      ctx.fillStyle = sp;
      ctx.fillRect(0, 0, width, height);
    } else if (effectOverlayStyle === 'camcorder') {
      const step = Math.max(4, Math.round(5 * uiScale));
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      for (let y = 0; y < height; y += step) {
        ctx.fillRect(0, y, width, Math.max(1, Math.round(2 * uiScale)));
      }
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.65)';
      ctx.lineWidth = Math.max(2, Math.round(3 * uiScale));
      ctx.strokeRect(4, 4, width - 8, height - 8);
    } else if (effectOverlayStyle === 'chromatic-ring') {
      const edge = Math.round(26 * uiScale);
      const leftG = ctx.createLinearGradient(0, 0, edge, 0);
      leftG.addColorStop(0, 'rgba(236, 72, 153, 0.45)');
      leftG.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = leftG;
      ctx.fillRect(0, 0, edge, height);
      const rightG = ctx.createLinearGradient(width - edge, 0, width, 0);
      rightG.addColorStop(0, 'rgba(0,0,0,0)');
      rightG.addColorStop(1, 'rgba(34, 211, 238, 0.45)');
      ctx.fillStyle = rightG;
      ctx.fillRect(width - edge, 0, edge, height);
    } else if (effectOverlayStyle === 'sparkle-dust') {
      ctx.fillStyle = 'rgba(254, 240, 138, 0.82)';
      const step = Math.round(64 * uiScale);
      for (let y = Math.round(step / 2); y < height; y += step) {
        for (let x = Math.round(step / 2); x < width; x += step) {
          const jx = x + Math.sin(y * 0.17 + t * 2) * 14 * uiScale;
          const jy = y + Math.cos(x * 0.13 + t * 2) * 12 * uiScale;
          ctx.beginPath();
          ctx.arc(jx, jy, Math.max(1.5, 2.2 * uiScale), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  for (const ov of activeOverlays) {
    const ovAnim = computeOverlayAnimationFrame(ov.overlayAnimation, t - ov.startSec, ov.durationSec);
    const ovKf = interpolateClipKeyframes(ov.keyframes, t - ov.startSec);
    const place = ov.overlayPlacement || (ov.overlaySrc ? 'top-right' : 'top');
    const sc = (ov.overlayScale || 1) * ovKf.scale;

    if (ov.overlayAnimation === 'credits-roll') {
      const lines =
        ov.creditsLines && ov.creditsLines.length > 0 ? ov.creditsLines : ov.label.split('\n');
      ctx.save();
      ctx.globalAlpha = ovAnim.opacity;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.88)';
      ctx.shadowBlur = Math.round(12 * uiScale);
      const lineStep = Math.max(26, Math.round(height * 0.065 * sc));
      const blockH = lines.length * lineStep;
      const baseY = height / 2 + (ovAnim.translateYPercent / 100) * height - blockH / 2;
      lines.forEach((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return;
        const isHeading = trimmed === trimmed.toUpperCase() && trimmed.length <= 36;
        const fontPx = isHeading
          ? Math.max(15, Math.round(height * 0.032 * sc))
          : Math.max(22, Math.round(height * 0.05 * sc));
        ctx.font = `${isHeading ? 700 : 800} ${fontPx}px ${ov.overlayFontFamily || '"Space Grotesk", "Khmer OS Siemreap", sans-serif'}`;
        ctx.fillStyle = isHeading ? '#9AF2C1' : ov.overlayColor || '#FFFFFF';
        ctx.fillText(trimmed, width / 2, baseY + idx * lineStep, width - Math.round(64 * uiScale));
      });
      ctx.restore();
      continue;
    }

    const animShiftX = ((ovAnim.translateXPercent + ovKf.xPercent) / 100) * width;
    const animShiftY = ((ovAnim.translateYPercent + ovKf.yPercent) / 100) * height;
    const ovFinalOpacity = ovAnim.opacity * ovKf.opacity;
    const pad = Math.round(22 * uiScale);
    if (ov.overlaySrc) {
      const imgEl = imageMap.get(ov.overlaySrc);
      if (imgEl) {
        const box = Math.round(Math.min(width, height) * 0.24 * sc * ovAnim.scale);
        const ox =
          (place === 'top-left' || place === 'bottom-left'
            ? pad
            : place === 'top-right' || place === 'bottom-right'
              ? width - box - pad
              : (width - box) / 2) + animShiftX;
        const oy =
          (place === 'bottom-left' || place === 'bottom-right' || place === 'bottom'
            ? height - box - Math.round(76 * uiScale)
            : place === 'center'
              ? (height - box) / 2
              : pad) + animShiftY;
        ctx.save();
        ctx.globalAlpha = ovFinalOpacity;
        ctx.shadowColor = 'rgba(0,0,0,0.55)';
        ctx.shadowBlur = Math.round(14 * uiScale);
        ctx.drawImage(imgEl, ox, oy, box, box);
        ctx.restore();
      }
    } else {
      ctx.save();
      ctx.globalAlpha = ovFinalOpacity;
      const fontPx = Math.max(22, Math.round(height * 0.052 * sc * ovAnim.scale));
      ctx.fillStyle = ov.overlayColor || '#FFFFFF';
      ctx.font = `800 ${fontPx}px ${ov.overlayFontFamily || '"Space Grotesk", "Khmer OS Siemreap", sans-serif'}`;
      ctx.textAlign =
        place === 'top-left' || place === 'bottom-left'
          ? 'left'
          : place === 'top-right' || place === 'bottom-right'
            ? 'right'
            : 'center';
      ctx.shadowColor = 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = Math.round(12 * uiScale);
      const tx =
        (place === 'top-left' || place === 'bottom-left'
          ? pad
          : place === 'top-right' || place === 'bottom-right'
            ? width - pad
            : width / 2) + animShiftX;
      const ty =
        (place === 'bottom-left' || place === 'bottom-right' || place === 'bottom'
          ? height - Math.round(120 * uiScale)
          : place === 'center'
            ? height / 2
            : Math.round(74 * uiScale)) + animShiftY;
      ctx.fillText(ov.label, tx, ty, width - Math.round(48 * uiScale));
      ctx.restore();
    }
  }

  if (includeCaptions && editorState.captionsEnabled) {
    const hasAnyCaptionClips = clips.some((c) => c.track === 'caption');
    const fallbackCaption = (editorState.captionText || '').trim();
    const capText = activeCaption?.label?.trim()
      ? activeCaption.label
      : !hasAnyCaptionClips &&
          fallbackCaption &&
          !fallbackCaption.startsWith('Welcome to Oakridge Academy')
        ? fallbackCaption
        : '';
    if (capText) {
      ctx.save();
      const fontPx = Math.round(Math.max(18, Math.min(36, editorState.captionFontSize)) * uiScale);
      const capFont =
        editorState.captionFontFamily ||
        "'Khmer OS Siemreap', 'Siemreap', 'Plus Jakarta Sans', sans-serif";
      ctx.font = `600 ${fontPx}px ${capFont}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const capY =
        editorState.captionPosition === 'top'
          ? Math.round(110 * uiScale)
          : editorState.captionPosition === 'center'
            ? height / 2
            : height - Math.round(88 * uiScale);
      const textW = Math.min(
        width - Math.round(64 * uiScale),
        ctx.measureText(capText).width + Math.round(36 * uiScale)
      );
      const boxH = fontPx + Math.round(24 * uiScale);
      if (editorState.captionBackground !== 'transparent') {
        ctx.fillStyle = editorState.captionBackground || 'rgba(10, 14, 22, 0.78)';
        ctx.beginPath();
        ctx.roundRect((width - textW) / 2, capY - boxH / 2, textW, boxH, Math.round(14 * uiScale));
        ctx.fill();
      }
      ctx.fillStyle = editorState.captionColor || '#FFFFFF';
      ctx.fillText(capText, width / 2, capY, width - Math.round(84 * uiScale));
      ctx.restore();
    }
  }
}

/**
 * Renders an offline 48kHz stereo AudioBuffer combining video clips' original audio,
 * voiceover/music tracks, and optional starter ambient BGM for faster-than-realtime MP4 AAC muxing!
 */
async function mixTimelineAudioOffline(
  clips: VideoClip[],
  editorState: EditorState,
  totalSec: number
): Promise<AudioBuffer | null> {
  if (typeof OfflineAudioContext === 'undefined') return null;
  const sampleRate = 48_000;
  const frameCount = Math.max(1, Math.ceil(totalSec * sampleRate));

  try {
    const offlineCtx = new OfflineAudioContext(2, frameCount, sampleRate);
    const masterGain = offlineCtx.createGain();
    masterGain.gain.value = 0.92;
    masterGain.connect(offlineCtx.destination);

    let scheduledCount = 0;

    // 1) Decode audio from uploaded video clips (preserving original video sound!) + audio/sfx clips
    const mediaAudioCandidates = clips.filter(
      (c) =>
        (c.track === 'video' || c.track === 'audio' || c.track === 'sfx') &&
        Boolean(c.mediaUrl) &&
        !c.muted
    );

    const decodedCache = new Map<string, AudioBuffer | null>();
    for (const clip of mediaAudioCandidates) {
      if (!clip.mediaUrl) continue;
      let decoded = decodedCache.get(clip.mediaUrl);
      if (decoded === undefined) {
        try {
          const resolved = await resolveExportMediaUrl(clip.mediaUrl);
          if (resolved) {
            const resp = await fetch(resolved);
            const arr = await resp.arrayBuffer();
            decoded = await offlineCtx.decodeAudioData(arr);
          } else {
            decoded = null;
          }
        } catch {
          decoded = null;
        }
        decodedCache.set(clip.mediaUrl, decoded);
      }
      if (!decoded) continue;

      const isVideoTrack = clip.track === 'video';
      const masterTrackMuted = isVideoTrack
        ? editorState.voiceoverMuted
        : editorState.backgroundMusicMuted;
      const masterTrackVol = isVideoTrack
        ? editorState.voiceoverVolume
        : editorState.backgroundMusicVolume;
      const effVol = masterTrackMuted ? 0 : (masterTrackVol / 100) * ((clip.volume ?? 100) / 100);
      if (effVol <= 0.001) continue;

      const src = offlineCtx.createBufferSource();
      src.buffer = decoded;
      const rate = Math.max(0.25, Math.min(4, clip.speed ?? 1));
      src.playbackRate.value = rate;

      const g = offlineCtx.createGain();
      g.gain.setValueAtTime(Math.min(1.5, effVol), Math.max(0, clip.startSec));
      src.connect(g);
      g.connect(masterGain);

      const offset = Math.max(0, Math.min(decoded.duration, clip.sourceStartSec ?? 0));
      const playDur = Math.max(0.05, Math.min(clip.durationSec * rate, decoded.duration - offset));
      if (playDur > 0.05) {
        src.start(Math.max(0, clip.startSec), offset, playDur);
        scheduledCount += 1;
      }
    }

    // 2) Fallback ambient BGM if starter audio track exists without external audio file
    const hasAudioTrack = clips.some((c) => c.track === 'audio' && !c.muted);
    if (
      scheduledCount === 0 &&
      hasAudioTrack &&
      !editorState.backgroundMusicMuted &&
      editorState.backgroundMusicVolume > 0
    ) {
      const bgmGain = offlineCtx.createGain();
      const level = Math.min(0.18, (editorState.backgroundMusicVolume / 100) * 0.16);
      bgmGain.gain.setValueAtTime(0.001, 0);
      bgmGain.gain.linearRampToValueAtTime(level, Math.max(0.1, editorState.fadeInSec));
      bgmGain.gain.setValueAtTime(
        level,
        Math.max(0.2, totalSec - Math.max(0.2, editorState.fadeOutSec))
      );
      bgmGain.gain.linearRampToValueAtTime(0.001, totalSec);
      bgmGain.connect(masterGain);

      [261.63, 329.63, 392.0].forEach((freq) => {
        const osc = offlineCtx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, 0);
        osc.connect(bgmGain);
        osc.start(0);
        osc.stop(totalSec);
      });
      scheduledCount += 1;
    }

    if (scheduledCount === 0) return null;
    return await offlineCtx.startRendering();
  } catch {
    return null;
  }
}

async function encodeAudioBufferToMp4Muxer(
  audioBuffer: AudioBuffer,
  audioEncoder: AudioEncoder,
  signal?: AbortSignal
): Promise<void> {
  const sampleRate = audioBuffer.sampleRate;
  const numChannels = Math.min(2, audioBuffer.numberOfChannels);
  const totalSamples = audioBuffer.length;
  const chunkSize = 1024;
  const left = audioBuffer.getChannelData(0);
  const right = numChannels > 1 ? audioBuffer.getChannelData(1) : left;

  for (let offset = 0; offset < totalSamples; offset += chunkSize) {
    if (signal?.aborted) throw new DOMException('Video export cancelled', 'AbortError');
    const frames = Math.min(chunkSize, totalSamples - offset);
    const planar = new Float32Array(frames * numChannels);
    planar.set(left.subarray(offset, offset + frames), 0);
    if (numChannels > 1) {
      planar.set(right.subarray(offset, offset + frames), frames);
    }
    const audioData = new AudioData({
      format: 'f32-planar',
      sampleRate,
      numberOfFrames: frames,
      numberOfChannels: numChannels,
      timestamp: Math.round((offset / sampleRate) * 1_000_000),
      data: planar,
    });
    audioEncoder.encode(audioData);
    audioData.close();

    if (audioEncoder.encodeQueueSize > 24) {
      await new Promise((r) => setTimeout(r, 8));
    }
  }
}

function triggerFileDownload(blob: Blob, fileName: string): string {
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = fileName;
  a.click();
  return blobUrl;
}

/**
 * CapCut Pro Studio Export Engine:
 * - Supports 480p / 720p / 1080p / 2K / 4K UHD (3840x2160) & 24/25/30/50/60 FPS
 * - Tier 1: Hardware-accelerated WebCodecs GPU VideoEncoder (H.265/HEVC, H.264 AVC, AV1) + AAC AudioEncoder + mp4-muxer -> REAL .mp4 / .mov!
 * - Tier 2: Native browser MediaRecorder MP4 (H.265/H.264) fallback
 * - Tier 3: MediaRecorder WebM (VP9 + Opus) when WebM is chosen or MP4 is unavailable
 */
export async function exportStudioVideo(opts: ExportCutVideoOptions): Promise<ExportVideoResult> {
  const {
    clips,
    editorState,
    aspectRatio,
    filterCss,
    canvasBgMode = 'default',
    canvasBgValue = '#0B101B',
    effectOverlayStyle = 'none',
    projectTitle,
    targetDurationSec,
    resolution = '1080p',
    codec = 'h264',
    format = 'mp4',
    fps = 30,
    bitratePreset = 'recommended',
    customBitrateMbps = 24,
    includeAudio = true,
    includeCaptions = true,
    signal,
    onProgress,
    onDetailedProgress,
  } = opts;

  if (signal?.aborted) {
    throw new DOMException('Video export cancelled', 'AbortError');
  }

  const { width, height } = computeExportDimensions(resolution, aspectRatio);
  const videoBitrateBps = computeVideoBitrateBps(resolution, bitratePreset, fps, customBitrateMbps);
  const contentEnd = clips.reduce((max, c) => Math.max(max, c.startSec + c.durationSec), 0);
  const desiredSec = targetDurationSec && targetDurationSec >= 5 ? targetDurationSec : contentEnd || 6;
  const totalSec = Math.max(2, Math.min(180, desiredSec));
  const totalFrames = Math.max(1, Math.ceil(totalSec * fps));
  const startWallMs = Date.now();

  const report = (percent: number, currentFrame: number, stage: string, activeCodecLabel: string) => {
    const clamped = Math.max(0, Math.min(100, Math.round(percent)));
    onProgress?.(clamped);
    let etaSec: number | undefined;
    if (currentFrame > 6 && currentFrame < totalFrames) {
      const elapsedSec = (Date.now() - startWallMs) / 1000;
      const rate = currentFrame / Math.max(0.1, elapsedSec);
      etaSec = Math.max(1, Math.ceil((totalFrames - currentFrame) / Math.max(0.1, rate)));
    }
    onDetailedProgress?.({
      percent: clamped,
      currentFrame,
      totalFrames,
      stage,
      activeCodecLabel,
      etaSec,
    });
  };

  report(2, 0, 'Loading video & image assets…', `${resolution.toUpperCase()} ${format.toUpperCase()}`);

  // Preload unique media assets used on video & overlay tracks
  const videoMap = new Map<string, HTMLVideoElement>();
  const imageMap = new Map<string, HTMLImageElement>();
  const videoTrackClips = clips.filter((c) => c.track === 'video');
  const overlayClipsAll = clips.filter(
    (c) => (c.track === 'text' || c.track === 'overlay') && c.overlaySrc
  );

  for (const c of videoTrackClips) {
    if (signal?.aborted) throw new DOMException('Video export cancelled', 'AbortError');
    if (c.mediaUrl && !videoMap.has(c.mediaUrl)) {
      const resolved = await resolveExportMediaUrl(c.mediaUrl);
      const vid = resolved ? await loadVideo(resolved) : null;
      if (vid) videoMap.set(c.mediaUrl, vid);
    }
    if (c.thumbnailSrc && !imageMap.has(c.thumbnailSrc)) {
      const resolvedImg = await resolveExportMediaUrl(c.thumbnailSrc);
      const img = resolvedImg ? await loadImage(resolvedImg) : null;
      if (img) imageMap.set(c.thumbnailSrc, img);
    }
  }
  for (const ov of overlayClipsAll) {
    if (ov.overlaySrc && !imageMap.has(ov.overlaySrc)) {
      const img = await loadImage(ov.overlaySrc);
      if (img) imageMap.set(ov.overlaySrc, img);
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  // =========================================================================
  // TIER 1: True Frame-Accurate WebCodecs GPU MP4 / MOV (H.265 HEVC / H.264 / AV1 + AAC!)
  // =========================================================================
  const wantsMp4Container = format === 'mp4' || format === 'mov';
  if (
    wantsMp4Container &&
    typeof VideoEncoder !== 'undefined' &&
    typeof VideoFrame !== 'undefined'
  ) {
    const candidates = getWebCodecsVideoCandidates(codec, width, height);
    let chosen: {
      muxerCodec: 'avc' | 'hevc' | 'av1';
      codecString: string;
      label: string;
      hwAccel: HardwareAcceleration;
    } | null = null;

    for (const cand of candidates) {
      for (const hwAccel of ['prefer-hardware', 'no-preference'] as HardwareAcceleration[]) {
        try {
          const check = await VideoEncoder.isConfigSupported({
            codec: cand.codecString,
            width,
            height,
            bitrate: videoBitrateBps,
            framerate: fps,
            hardwareAcceleration: hwAccel,
          });
          if (check.supported) {
            chosen = {
              muxerCodec: cand.muxerCodec,
              codecString: cand.codecString,
              label: cand.label,
              hwAccel,
            };
            break;
          }
        } catch {
          // try next candidate
        }
      }
      if (chosen) break;
    }

    if (chosen) {
      const codecSummary = `${chosen.label} · ${resolution.toUpperCase()} ${fps}fps`;
      report(5, 0, 'Mixing studio audio track…', codecSummary);

      // Prepare offline mixed audio + probe AAC / Opus AudioEncoder
      let mixedAudio: AudioBuffer | null = null;
      let audioCodecChoice: { muxerAudioCodec: 'aac' | 'opus'; config: AudioEncoderConfig } | null =
        null;

      if (includeAudio && typeof AudioEncoder !== 'undefined' && typeof AudioData !== 'undefined') {
        mixedAudio = await mixTimelineAudioOffline(clips, editorState, totalSec);
        if (mixedAudio) {
          const numChannels = Math.min(2, mixedAudio.numberOfChannels);
          const aacConfig: AudioEncoderConfig = {
            codec: 'mp4a.40.2',
            numberOfChannels: numChannels,
            sampleRate: mixedAudio.sampleRate,
            bitrate: 192_000,
          };
          const opusConfig: AudioEncoderConfig = {
            codec: 'opus',
            numberOfChannels: numChannels,
            sampleRate: mixedAudio.sampleRate,
            bitrate: 160_000,
          };
          try {
            if ((await AudioEncoder.isConfigSupported(aacConfig)).supported) {
              audioCodecChoice = { muxerAudioCodec: 'aac', config: aacConfig };
            } else if ((await AudioEncoder.isConfigSupported(opusConfig)).supported) {
              audioCodecChoice = { muxerAudioCodec: 'opus', config: opusConfig };
            }
          } catch {
            audioCodecChoice = null;
          }
        }
      }

      const target = new ArrayBufferTarget();
      const muxer = new Muxer({
        target,
        video: {
          codec: chosen.muxerCodec,
          width,
          height,
          frameRate: fps,
        },
        audio:
          mixedAudio && audioCodecChoice
            ? {
                codec: audioCodecChoice.muxerAudioCodec,
                numberOfChannels: Math.min(2, mixedAudio.numberOfChannels),
                sampleRate: mixedAudio.sampleRate,
              }
            : undefined,
        fastStart: 'in-memory',
        firstTimestampBehavior: 'offset',
      });

      let encoderFatalError: Error | null = null;
      const videoEncoder = new VideoEncoder({
        output: (chunk, meta) => {
          muxer.addVideoChunk(chunk, meta);
        },
        error: (err) => {
          encoderFatalError = err instanceof Error ? err : new Error(String(err));
        },
      });

      const videoEncConfig: VideoEncoderConfig = {
        codec: chosen.codecString,
        width,
        height,
        bitrate: videoBitrateBps,
        framerate: fps,
        hardwareAcceleration: chosen.hwAccel,
      };
      if (chosen.muxerCodec === 'avc') {
        videoEncConfig.avc = { format: 'avc' };
      }
      videoEncoder.configure(videoEncConfig);

      let audioEncoder: AudioEncoder | null = null;
      if (mixedAudio && audioCodecChoice) {
        audioEncoder = new AudioEncoder({
          output: (chunk, meta) => {
            muxer.addAudioChunk(chunk, meta);
          },
          error: () => {
            // Non-fatal audio chunk error
          },
        });
        audioEncoder.configure(audioCodecChoice.config);
      }

      try {
        const frameDurationUs = Math.round(1_000_000 / fps);
        const keyFrameInterval = Math.max(15, fps * 2);

        for (let frame = 0; frame < totalFrames; frame += 1) {
          if (signal?.aborted) {
            throw new DOMException('Video export cancelled', 'AbortError');
          }
          if (encoderFatalError) throw encoderFatalError;

          const t = frame / fps;
          await renderTimelineFrame({
            ctx,
            width,
            height,
            t,
            clips,
            editorState,
            includeCaptions,
            filterCss,
            canvasBgMode,
            canvasBgValue,
            effectOverlayStyle,
            videoMap,
            imageMap,
          });

          const vf = new VideoFrame(canvas, {
            timestamp: Math.round((frame * 1_000_000) / fps),
            duration: frameDurationUs,
          });
          videoEncoder.encode(vf, { keyFrame: frame % keyFrameInterval === 0 });
          vf.close();

          // Backpressure guard so 4K 3840x2160 never overflows GPU encoder memory
          while (videoEncoder.encodeQueueSize > 6) {
            if (signal?.aborted) throw new DOMException('Video export cancelled', 'AbortError');
            await new Promise((r) => setTimeout(r, 12));
          }

          if (frame % 2 === 0 || frame === totalFrames - 1) {
            const pct = 8 + Math.round(((frame + 1) / totalFrames) * 82);
            report(
              pct,
              frame + 1,
              `Encoding ${resolution.toUpperCase()} frames (${frame + 1}/${totalFrames})…`,
              codecSummary
            );
            // Yield a macrotask so UI progress bar & Cancel button stay responsive
            await new Promise((r) => setTimeout(r, 0));
          }
        }

        if (mixedAudio && audioEncoder) {
          report(93, totalFrames, 'Encoding AAC studio audio…', codecSummary);
          await encodeAudioBufferToMp4Muxer(mixedAudio, audioEncoder, signal);
          await audioEncoder.flush();
          audioEncoder.close();
          audioEncoder = null;
        }

        report(97, totalFrames, 'Finalizing MP4 container (Fast-Start)…', codecSummary);
        await videoEncoder.flush();
        videoEncoder.close();

        muxer.finalize();
        const mime = format === 'mov' ? 'video/quicktime' : 'video/mp4';
        const blob = new Blob([target.buffer], { type: mime });
        const finalCodecKey: VideoCodecOption =
          chosen.muxerCodec === 'hevc' ? 'hevc' : chosen.muxerCodec === 'av1' ? 'av1' : 'h264';
        const fileName = buildExportFileName(projectTitle, resolution, finalCodecKey, format);
        const blobUrl = triggerFileDownload(blob, fileName);

        report(100, totalFrames, 'Export completed!', codecSummary);
        return {
          fileName,
          blob,
          blobUrl,
          sizeBytes: blob.size,
          width,
          height,
          fps,
          durationSec: totalSec,
          format,
          codecLabel: chosen.label,
          engineUsed: 'webcodecs-mp4',
        };
      } catch (err) {
        try {
          videoEncoder.close();
        } catch {
          // ignore
        }
        if (audioEncoder) {
          try {
            audioEncoder.close();
          } catch {
            // ignore
          }
        }
        if (err instanceof DOMException && err.name === 'AbortError') {
          throw err;
        }
        // If WebCodecs failed mid-encode (e.g. driver refused 4K), fall through cleanly to MediaRecorder!
      }
    }
  }

  // =========================================================================
  // TIER 2 & 3: MediaRecorder MP4 (H.265/H.264) OR WebM (VP9/Opus)
  // =========================================================================
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video export is not supported in this browser.');
  }

  const canvasStream = canvas.captureStream(fps);
  let exportAudioCtx: AudioContext | null = null;
  let combinedStream: MediaStream = canvasStream;
  const scheduledAudioSources: AudioScheduledSourceNode[] = [];

  if (includeAudio) {
    try {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtor) {
        exportAudioCtx = new AudioCtor();
        const dest = exportAudioCtx.createMediaStreamDestination();
        const masterGain = exportAudioCtx.createGain();
        masterGain.gain.value = 0.9;
        masterGain.connect(dest);

        const audioClips = clips.filter(
          (c) => (c.track === 'audio' || c.track === 'video') && !c.muted && Boolean(c.mediaUrl)
        );
        const now = exportAudioCtx.currentTime;

        for (const ac of audioClips) {
          try {
            const resolved = await resolveExportMediaUrl(ac.mediaUrl!);
            if (!resolved) continue;
            const resp = await fetch(resolved);
            const arr = await resp.arrayBuffer();
            const decoded = await exportAudioCtx.decodeAudioData(arr);
            const src = exportAudioCtx.createBufferSource();
            src.buffer = decoded;
            const g = exportAudioCtx.createGain();
            const isVid = ac.track === 'video';
            const muted = isVid ? editorState.voiceoverMuted : editorState.backgroundMusicMuted;
            const volMaster = isVid ? editorState.voiceoverVolume : editorState.backgroundMusicVolume;
            const vol = muted ? 0 : (volMaster / 100) * ((ac.volume ?? 100) / 100);
            g.gain.setValueAtTime(Math.max(0.0001, vol), now + ac.startSec);
            src.connect(g);
            g.connect(masterGain);
            src.start(now + ac.startSec, ac.sourceStartSec ?? 0, ac.durationSec);
            scheduledAudioSources.push(src);
          } catch {
            // Skip undecodable audio clip
          }
        }

        const hasAudioTrack = clips.some((c) => c.track === 'audio' && !c.muted);
        if (
          scheduledAudioSources.length === 0 &&
          hasAudioTrack &&
          !editorState.backgroundMusicMuted &&
          editorState.backgroundMusicVolume > 0
        ) {
          const bgmGain = exportAudioCtx.createGain();
          const level = Math.min(0.2, (editorState.backgroundMusicVolume / 100) * 0.18);
          bgmGain.gain.setValueAtTime(0.001, now);
          bgmGain.gain.linearRampToValueAtTime(level, now + Math.max(0.1, editorState.fadeInSec));
          bgmGain.gain.setValueAtTime(
            level,
            now + Math.max(0.2, totalSec - Math.max(0.2, editorState.fadeOutSec))
          );
          bgmGain.gain.linearRampToValueAtTime(0.001, now + totalSec);
          bgmGain.connect(masterGain);

          [261.63, 329.63, 392.0].forEach((freq) => {
            const osc = exportAudioCtx!.createOscillator();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, now);
            osc.connect(bgmGain);
            osc.start(now);
            osc.stop(now + totalSec + 0.1);
            scheduledAudioSources.push(osc);
          });
        }

        combinedStream = new MediaStream([
          ...canvasStream.getVideoTracks(),
          ...dest.stream.getAudioTracks(),
        ]);
      }
    } catch {
      combinedStream = canvasStream;
    }
  }

  const mp4Candidates =
    codec === 'hevc'
      ? [
          'video/mp4;codecs=hvc1.1.6.L153.B0,mp4a.40.2',
          'video/mp4;codecs=hev1.1.6.L153.B0,mp4a.40.2',
          'video/mp4;codecs=avc1.640033,mp4a.40.2',
          'video/mp4;codecs=avc1.640028,mp4a.40.2',
          'video/mp4',
        ]
      : [
          'video/mp4;codecs=avc1.640033,mp4a.40.2',
          'video/mp4;codecs=avc1.640028,mp4a.40.2',
          'video/mp4;codecs=avc1',
          'video/mp4',
        ];

  const webmCandidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];

  let chosenMime = 'video/webm';
  let actualFormat: VideoContainerFormat = 'webm';
  let actualCodecLabel = 'VP9 (WebM)';
  let engineUsed: ExportVideoResult['engineUsed'] = 'mediarecorder-webm';

  if (wantsMp4Container) {
    const supportedMp4 = mp4Candidates.find((m) => MediaRecorder.isTypeSupported(m));
    if (supportedMp4) {
      chosenMime = supportedMp4;
      actualFormat = format;
      actualCodecLabel = supportedMp4.includes('hvc') || supportedMp4.includes('hev')
        ? 'H.265 (HEVC)'
        : 'H.264 (AVC)';
      engineUsed = 'mediarecorder-mp4';
    } else {
      chosenMime = webmCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';
      actualFormat = 'webm';
      actualCodecLabel = 'VP9 (Browser Fallback)';
    }
  } else {
    chosenMime = webmCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';
  }

  const recorder = new MediaRecorder(combinedStream, {
    mimeType: chosenMime,
    videoBitsPerSecond: videoBitrateBps,
  });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const stoppedPromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: chosenMime }));
  });

  recorder.start(200);
  const frameIntervalMs = Math.round(1000 / fps);

  try {
    for (let frame = 0; frame <= totalFrames; frame += 1) {
      if (signal?.aborted) {
        recorder.stop();
        throw new DOMException('Video export cancelled', 'AbortError');
      }
      const t = frame / fps;
      report(
        Math.min(98, 6 + Math.round((frame / totalFrames) * 92)),
        frame,
        `Recording ${resolution.toUpperCase()} frames (${frame}/${totalFrames})…`,
        `${actualCodecLabel} · ${resolution.toUpperCase()} ${fps}fps`
      );

      await renderTimelineFrame({
        ctx,
        width,
        height,
        t,
        clips,
        editorState,
        includeCaptions,
        filterCss,
        canvasBgMode,
        canvasBgValue,
        effectOverlayStyle,
        videoMap,
        imageMap,
      });

      await new Promise((r) => setTimeout(r, Math.max(10, Math.round(frameIntervalMs * 0.72))));
    }
  } finally {
    if (recorder.state !== 'inactive') recorder.stop();
    for (const s of scheduledAudioSources) {
      try {
        s.stop();
      } catch {
        // ignore
      }
    }
    if (exportAudioCtx) {
      void exportAudioCtx.close().catch(() => {});
    }
  }

  const blob = await stoppedPromise;
  const finalCodec: VideoCodecOption =
    actualFormat === 'webm'
      ? 'vp9'
      : actualCodecLabel.includes('H.265')
        ? 'hevc'
        : 'h264';
  const fileName = buildExportFileName(projectTitle, resolution, finalCodec, actualFormat);
  const blobUrl = triggerFileDownload(blob, fileName);

  report(100, totalFrames, 'Export completed!', `${actualCodecLabel} · ${resolution.toUpperCase()}`);
  return {
    fileName,
    blob,
    blobUrl,
    sizeBytes: blob.size,
    width,
    height,
    fps,
    durationSec: totalSec,
    format: actualFormat,
    codecLabel: actualCodecLabel,
    engineUsed,
  };
}

/**
 * Backward-compatible wrapper preserving previous `exportCutTimelineToWebm` call sites.
 */
export async function exportCutTimelineToWebm(opts: ExportCutVideoOptions): Promise<string> {
  const result = await exportStudioVideo({
    ...opts,
    format: opts.format ?? 'webm',
    codec: opts.codec ?? 'vp9',
    resolution: opts.resolution ?? '1080p',
    fps: opts.fps ?? 30,
  });
  return result.fileName;
}
