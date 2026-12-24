import type { EditorState } from '../types/editor';
import type { VideoClip } from '../types/studio';
import { computeSourcePlaybackTime, computeTransitionVisual } from './videoCutEngine';
import { computeKenBurnsTransform } from './designerToolkit';

export interface ExportCutVideoOptions {
  clips: VideoClip[];
  editorState: EditorState;
  aspectRatio: '9:16' | '16:9' | '1:1';
  filterCss: string;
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
  const { clips, editorState, aspectRatio, filterCss, projectTitle, targetDurationSec, onProgress } = opts;

  if (typeof MediaRecorder === 'undefined') {
    throw new Error('WebM MediaRecorder is not supported in this browser.');
  }

  const width = aspectRatio === '16:9' ? 960 : aspectRatio === '1:1' ? 720 : 540;
  const height = aspectRatio === '16:9' ? 540 : aspectRatio === '1:1' ? 720 : 960;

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
      const vid = await loadVideo(c.mediaUrl);
      if (vid) videoMap.set(c.mediaUrl, vid);
    }
    if (c.thumbnailSrc && !imageMap.has(c.thumbnailSrc)) {
      const img = await loadImage(c.thumbnailSrc);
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
      const tr = computeTransitionVisual(activeVideo.transition, t - activeVideo.startSec);
      const kb = computeKenBurnsTransform(
        activeVideo.motion,
        (t - activeVideo.startSec) / Math.max(0.1, activeVideo.durationSec)
      );
      const userZoom = activeVideo.videoScale || 1;
      const totalScale = tr.scale * kb.scale * userZoom;
      const totalShiftX = ((tr.translateXPercent + kb.translateXPercent) / 100) * width;
      ctx.save();
      ctx.globalAlpha = tr.opacity;
      ctx.filter = filterCss && filterCss !== 'none' ? filterCss : 'none';
      ctx.translate(width / 2 + totalShiftX, height / 2);
      ctx.scale(totalScale, totalScale);
      ctx.translate(-width / 2, -height / 2);

      const vidEl = activeVideo.mediaUrl ? videoMap.get(activeVideo.mediaUrl) : null;
      const imgEl = activeVideo.thumbnailSrc ? imageMap.get(activeVideo.thumbnailSrc) : null;

      if (vidEl && vidEl.videoWidth > 0 && !activeVideo.isFrozen) {
        const srcTime = computeSourcePlaybackTime(activeVideo, t);
        await seekVideoTo(vidEl, srcTime);
        const scale = Math.min(width / vidEl.videoWidth, height / vidEl.videoHeight);
        const dw = vidEl.videoWidth * scale;
        const dh = vidEl.videoHeight * scale;
        ctx.drawImage(vidEl, (width - dw) / 2, (height - dh) / 2, dw, dh);
      } else if (imgEl) {
        const scale = Math.min((width * 0.86) / imgEl.width, (height * 0.68) / imgEl.height);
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
    }

    for (const ov of activeOverlays) {
      const place = ov.overlayPlacement || (ov.overlaySrc ? 'top-right' : 'top');
      const sc = ov.overlayScale || 1;
      if (ov.overlaySrc) {
        const imgEl = imageMap.get(ov.overlaySrc);
        if (imgEl) {
          const box = Math.round(Math.min(width, height) * 0.24 * sc);
          const ox =
            place === 'top-left' || place === 'bottom-left'
              ? 20
              : place === 'top-right' || place === 'bottom-right'
                ? width - box - 20
                : (width - box) / 2;
          const oy =
            place === 'bottom-left' || place === 'bottom-right' || place === 'bottom'
              ? height - box - 76
              : place === 'center'
                ? (height - box) / 2
                : 20;
          ctx.save();
          ctx.shadowColor = 'rgba(0,0,0,0.55)';
          ctx.shadowBlur = 14;
          ctx.drawImage(imgEl, ox, oy, box, box);
          ctx.restore();
        }
      } else {
        ctx.save();
        const fontPx = Math.max(22, Math.round(height * 0.052 * sc));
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
          place === 'top-left' || place === 'bottom-left'
            ? 24
            : place === 'top-right' || place === 'bottom-right'
              ? width - 24
              : width / 2;
        const ty =
          place === 'bottom-left' || place === 'bottom-right' || place === 'bottom'
            ? height - 120
            : place === 'center'
              ? height / 2
              : 74;
        ctx.fillText(ov.label, tx, ty, width - 48);
        ctx.restore();
      }
    }

    if (editorState.captionsEnabled) {
      const capText = activeCaption?.label || editorState.captionText;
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
