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

async function resolveExportMediaUrl(rawUrl: string): Promise<string> {
  if (isVaultMediaUrl(rawUrl)) {
    const blob = await loadBlobFromMediaVault(extractVaultKey(rawUrl));
    return blob ? URL.createObjectURL(blob) : '';
  }
  return resolveStudioMediaUrl(rawUrl);
}

export interface ExportCutVideoOptions {
  clips: VideoClip[];
  editorState: EditorState;
  aspectRatio: VideoAspectRatio;
  filterCss: string;
  canvasBgMode?: VideoCanvasBgMode;
  canvasBgValue?: string;
  effectOverlayStyle?:
    | 'none'
    | 'vignette'
    | 'star-frame'
    | 'scanlines'
    | 'prism'
    | 'neon-border'
    | 'warm-flare'
    | 'mist'
    | 'grain';
  projectTitle: string;
  targetDurationSec?: number;
  onProgress?: (pct: number) => void;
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
    setTimeout(() => done(vid.readyState >= 2), 3000);
  });
}

function seekVideoTo(vid: HTMLVideoElement, targetSec: number): Promise<void> {
  return new Promise((resolve) => {
    const clamped = Math.max(0, Math.min(vid.duration || targetSec, targetSec));
    if (Math.abs(vid.currentTime - clamped) < 0.04) {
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
    setTimeout(finish, 180);
  });
}

export async function exportCutTimelineToWebm(opts: ExportCutVideoOptions): Promise<string> {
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
    onProgress,
  } = opts;

  if (typeof MediaRecorder === 'undefined') {
    throw new Error('WebM MediaRecorder is not supported in this browser.');
  }

  const width =
    aspectRatio === '16:9' ? 960 : aspectRatio === '1:1' ? 720 : aspectRatio === '4:5' ? 600 : 540;
  const height =
    aspectRatio === '16:9' ? 540 : aspectRatio === '1:1' ? 720 : aspectRatio === '4:5' ? 750 : 960;

  const contentEnd = clips.reduce((max, c) => Math.max(max, c.startSec + c.durationSec), 0);
  const desiredSec = targetDurationSec && targetDurationSec >= 5 ? targetDurationSec : contentEnd || 6;
  const totalSec = Math.max(2, Math.min(180, desiredSec));

  // Preload unique media assets used on video track
  const videoMap = new Map<string, HTMLVideoElement>();
  const imageMap = new Map<string, HTMLImageElement>();
  const videoTrackClips = clips.filter((c) => c.track === 'video');
  const overlayClipsAll = clips.filter((c) => (c.track === 'text' || c.track === 'overlay') && c.overlaySrc);

  for (const c of videoTrackClips) {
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

  const fps = 24;
  const frameIntervalMs = Math.round(1000 / fps);
  const canvasStream = canvas.captureStream(fps);

  // Mix real audio track into the WebM MediaRecorder stream so downloaded videos play WITH SOUND!
  let exportAudioCtx: AudioContext | null = null;
  let combinedStream: MediaStream = canvasStream;
  const scheduledAudioSources: AudioScheduledSourceNode[] = [];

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

      const audioClips = clips.filter((c) => c.track === 'audio' && !c.muted);
      const uploadedAudioClips = audioClips.filter((c) => c.mediaUrl);
      const now = exportAudioCtx.currentTime;

      // Schedule any uploaded audio/voiceover clips into the WebM audio track
      for (const ac of uploadedAudioClips) {
        try {
          const resp = await fetch(ac.mediaUrl!);
          const arr = await resp.arrayBuffer();
          const decoded = await exportAudioCtx.decodeAudioData(arr);
          const src = exportAudioCtx.createBufferSource();
          src.buffer = decoded;
          const g = exportAudioCtx.createGain();
          const vol = editorState.backgroundMusicMuted
            ? 0
            : (editorState.backgroundMusicVolume / 100) * ((ac.volume ?? 100) / 100);
          g.gain.setValueAtTime(Math.max(0.0001, vol), now + ac.startSec);
          src.connect(g);
          g.connect(masterGain);
          src.start(now + ac.startSec, ac.sourceStartSec ?? 0, ac.durationSec);
          scheduledAudioSources.push(src);
        } catch {
          // Skip undecodable audio clip
        }
      }

      // If no uploaded audio file was scheduled but starter audio track exists & BGM is unmuted, render ambient BGM!
      if (scheduledAudioSources.length === 0 && audioClips.length > 0 && !editorState.backgroundMusicMuted && editorState.backgroundMusicVolume > 0) {
        const bgmGain = exportAudioCtx.createGain();
        const level = Math.min(0.2, (editorState.backgroundMusicVolume / 100) * 0.18);
        bgmGain.gain.setValueAtTime(0.001, now);
        bgmGain.gain.linearRampToValueAtTime(level, now + Math.max(0.1, editorState.fadeInSec));
        bgmGain.gain.setValueAtTime(level, now + Math.max(0.2, totalSec - Math.max(0.2, editorState.fadeOutSec)));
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

  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
    ? 'video/webm;codecs=vp9,opus'
    : MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';

  const recorder = new MediaRecorder(combinedStream, { mimeType, videoBitsPerSecond: 3_500_000 });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const stoppedPromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
  });

  recorder.start(200);

  const totalFrames = Math.ceil(totalSec * fps);
  for (let frame = 0; frame <= totalFrames; frame++) {
    const t = frame / fps;
    onProgress?.(Math.min(99, Math.round((frame / totalFrames) * 100)));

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
          ctx.filter = 'blur(22px) brightness(0.62)';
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
      if (anim.wipeRevealPercent < 99.5) {
        ctx.beginPath();
        ctx.rect(0, 0, (width * anim.wipeRevealPercent) / 100, height);
        ctx.clip();
      }
      ctx.globalAlpha = anim.opacity * kf.opacity;
      const clipGradeCss = buildClipColorAdjustCss(activeVideo.colorAdjust);
      ctx.filter = combineCssFilters(
        filterCss,
        clipGradeCss,
        anim.blurPx > 0.05 ? `blur(${anim.blurPx}px)` : undefined
      );
      ctx.translate(width / 2 + totalShiftX, height / 2 + totalShiftY);
      if (Math.abs(totalRot) > 0.01) {
        ctx.rotate((totalRot * Math.PI) / 180);
      }
      ctx.scale(totalScale * flipScaleX, totalScale * flipScaleY);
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
        ctx.font = '700 28px "Space Grotesk", sans-serif';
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
        ctx.fillStyle = `rgba(255, 255, 255, ${anim.flashOpacity})`;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }
    }

    // Live Video Effect Overlay (Vignette, Star Frame, Neon Edge, VHS Scanlines, Prism, Sun Flare)
    if (effectOverlayStyle && effectOverlayStyle !== 'none') {
      ctx.save();
      if (effectOverlayStyle === 'vignette') {
        const vg = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.25, width / 2, height / 2, Math.max(width, height) * 0.65);
        vg.addColorStop(0, 'rgba(0,0,0,0)');
        vg.addColorStop(1, 'rgba(0,0,0,0.68)');
        ctx.fillStyle = vg;
        ctx.fillRect(0, 0, width, height);
      } else if (effectOverlayStyle === 'star-frame') {
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.9)';
        ctx.lineWidth = 16;
        ctx.strokeRect(8, 8, width - 16, height - 16);
        ctx.strokeStyle = 'rgba(253, 230, 138, 0.92)';
        ctx.lineWidth = 4;
        ctx.strokeRect(18, 18, width - 36, height - 36);
      } else if (effectOverlayStyle === 'neon-border') {
        ctx.strokeStyle = 'rgba(154, 242, 193, 0.9)';
        ctx.lineWidth = 8;
        ctx.shadowColor = '#BCA6FF';
        ctx.shadowBlur = 22;
        ctx.strokeRect(4, 4, width - 8, height - 8);
      } else if (effectOverlayStyle === 'scanlines') {
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        for (let y = 0; y < height; y += 5) {
          ctx.fillRect(0, y, width, 2);
        }
      } else if (effectOverlayStyle === 'prism') {
        const pg = ctx.createLinearGradient(0, 0, width, height);
        pg.addColorStop(0, 'rgba(236, 72, 153, 0.22)');
        pg.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
        pg.addColorStop(1, 'rgba(56, 189, 248, 0.22)');
        ctx.fillStyle = pg;
        ctx.fillRect(0, 0, width, height);
      } else if (effectOverlayStyle === 'warm-flare') {
        const fg = ctx.createRadialGradient(width * 0.18, height * 0.18, 10, width * 0.18, height * 0.18, width * 0.65);
        fg.addColorStop(0, 'rgba(253, 224, 71, 0.38)');
        fg.addColorStop(0.4, 'rgba(249, 115, 22, 0.16)');
        fg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = fg;
        ctx.fillRect(0, 0, width, height);
      } else if (effectOverlayStyle === 'mist') {
        ctx.fillStyle = 'rgba(221, 214, 254, 0.14)';
        ctx.fillRect(0, 0, width, height);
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
        ctx.shadowBlur = 12;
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
          ctx.fillText(trimmed, width / 2, baseY + idx * lineStep, width - 64);
        });
        ctx.restore();
        continue;
      }

      const animShiftX = ((ovAnim.translateXPercent + ovKf.xPercent) / 100) * width;
      const animShiftY = ((ovAnim.translateYPercent + ovKf.yPercent) / 100) * height;
      const ovFinalOpacity = ovAnim.opacity * ovKf.opacity;
      if (ov.overlaySrc) {
        const imgEl = imageMap.get(ov.overlaySrc);
        if (imgEl) {
          const box = Math.round(Math.min(width, height) * 0.24 * sc * ovAnim.scale);
          const ox =
            (place === 'top-left' || place === 'bottom-left'
              ? 20
              : place === 'top-right' || place === 'bottom-right'
                ? width - box - 20
                : (width - box) / 2) + animShiftX;
          const oy =
            (place === 'bottom-left' || place === 'bottom-right' || place === 'bottom'
              ? height - box - 76
              : place === 'center'
                ? (height - box) / 2
                : 20) + animShiftY;
          ctx.save();
          ctx.globalAlpha = ovFinalOpacity;
          ctx.shadowColor = 'rgba(0,0,0,0.55)';
          ctx.shadowBlur = 14;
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
        ctx.shadowBlur = 12;
        const tx =
          (place === 'top-left' || place === 'bottom-left'
            ? 24
            : place === 'top-right' || place === 'bottom-right'
              ? width - 24
              : width / 2) + animShiftX;
        const ty =
          (place === 'bottom-left' || place === 'bottom-right' || place === 'bottom'
            ? height - 120
            : place === 'center'
              ? height / 2
              : 74) + animShiftY;
        ctx.fillText(ov.label, tx, ty, width - 48);
        ctx.restore();
      }
    }

    if (editorState.captionsEnabled) {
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
        const fontPx = Math.max(18, Math.min(36, editorState.captionFontSize));
        const capFont =
          editorState.captionFontFamily ||
          "'Khmer OS Siemreap', 'Siemreap', 'Plus Jakarta Sans', sans-serif";
        ctx.font = `600 ${fontPx}px ${capFont}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const capY =
          editorState.captionPosition === 'top'
            ? 110
            : editorState.captionPosition === 'center'
              ? height / 2
              : height - 88;
        const textW = Math.min(width - 64, ctx.measureText(capText).width + 36);
        const boxH = fontPx + 24;
        if (editorState.captionBackground !== 'transparent') {
          ctx.fillStyle = editorState.captionBackground || 'rgba(10, 14, 22, 0.78)';
          ctx.beginPath();
          ctx.roundRect((width - textW) / 2, capY - boxH / 2, textW, boxH, 14);
          ctx.fill();
        }
        ctx.fillStyle = editorState.captionColor || '#FFFFFF';
        ctx.fillText(capText, width / 2, capY, width - 84);
        ctx.restore();
      }
    }

    await new Promise((r) => setTimeout(r, Math.max(12, Math.round(frameIntervalMs * 0.75))));
  }

  recorder.stop();
  const blob = await stoppedPromise;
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
  onProgress?.(100);

  const fileName = `${projectTitle.replace(/\s+/g, '-').toLowerCase()}-cut.webm`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return fileName;
}
