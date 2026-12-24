import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Captions,
  Check,
  CheckCircle2,
  Clapperboard,
  Clock,
  Copy,
  Cpu,
  Download,
  FileCode2,
  Film,
  HardDrive,
  Image as ImageIcon,
  Layers,
  Music,
  RefreshCw,
  Share2,
  Sliders,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import type {
  DesignPage,
  PreflightIssue,
  StudioProject,
  VideoAspectRatio,
  VideoCanvasBgMode,
} from '../../types/studio';
import { DEFAULT_SCHOOL_PROMO_EDITOR_STATE } from '../../types/editor';
import { buildFilterCss } from '../../utils/canvasHelpers';
import { applyCanvasMaskClip, mapBlendModeToCanvasOp } from '../../utils/editorCutterHelpers';
import { buildWavMixBuffer, exportClipsToSrt } from '../../utils/subtitleParser';
import {
  exportStudioVideo,
  probeSupportedVideoCodecs,
  type CodecSupportMap,
  type ExportCutVideoOptions,
  type ExportVideoProgressInfo,
  type ExportVideoResult,
} from '../../utils/exportCutVideo';
import {
  buildExportFileName,
  CAPCUT_QUICK_EXPORT_PRESETS,
  computeExportDimensions,
  computeVideoBitrateBps,
  estimateExportFileSizeBytes,
  getCodecDisplayName,
  reconcileCodecAndFormat,
  VIDEO_CODEC_OPTIONS,
  VIDEO_FPS_OPTIONS,
  VIDEO_RESOLUTION_OPTIONS,
  type VideoBitratePreset,
  type VideoCodecOption,
  type VideoContainerFormat,
  type VideoFpsOption,
  type VideoResolutionPreset,
} from '../../utils/videoExportPresets';
import { formatMediaFileSize, formatVideoDurationBadge } from '../../utils/videoLoadingProcess';
import { ProjectMiniPreview } from '../Dashboard/ProjectMiniPreview';

export type ExportFormat = 'mp4' | 'mov' | 'webm' | 'png' | 'jpg' | 'pdf' | 'wav' | 'json';

export interface VideoExportStageContext {
  aspectRatio?: VideoAspectRatio;
  filterCss?: string;
  canvasBgMode?: VideoCanvasBgMode;
  canvasBgValue?: string;
  effectOverlayStyle?: ExportCutVideoOptions['effectOverlayStyle'];
}

interface ExportShareModalProps {
  mode: 'export' | 'share';
  project: StudioProject;
  activePageId: string;
  preflightIssues: PreflightIssue[];
  initialTab?: 'video' | 'audio' | 'design' | 'json';
  videoStageContext?: VideoExportStageContext;
  onClose: () => void;
  onAutoFixIssues?: () => void;
  onBeforeExportFlush?: () => Promise<boolean>;
  onExportCompleted?: (format: ExportFormat, pageCount?: number) => void;
}

type ExportStudioTab = 'video' | 'audio' | 'design' | 'json';

const ASPECT_OPTIONS: VideoAspectRatio[] = ['16:9', '9:16', '1:1', '4:5'];

export const ExportShareModal: React.FC<ExportShareModalProps> = ({
  mode,
  project,
  activePageId,
  preflightIssues,
  initialTab,
  videoStageContext,
  onClose,
  onAutoFixIssues,
  onBeforeExportFlush,
  onExportCompleted,
}) => {
  const defaultTab: ExportStudioTab =
    initialTab ||
    (project.mode === 'audio'
      ? 'audio'
      : project.mode === 'video'
        ? 'video'
        : 'design');

  const detectedAspect: VideoAspectRatio =
    videoStageContext?.aspectRatio ||
    (project.width > project.height
      ? '16:9'
      : project.height > project.width
        ? '9:16'
        : '1:1');

  const [activeTab, setActiveTab] = useState<ExportStudioTab>(defaultTab);
  const [exportTitle, setExportTitle] = useState<string>(project.name || 'CutTool Export');

  // CapCut Pro Video Export Controls
  const [resolution, setResolution] = useState<VideoResolutionPreset>('4k');
  const [aspectRatio, setAspectRatio] = useState<VideoAspectRatio>(detectedAspect);
  const [codec, setCodec] = useState<VideoCodecOption>('hevc');
  const [containerFormat, setContainerFormat] = useState<VideoContainerFormat>('mp4');
  const [fps, setFps] = useState<VideoFpsOption>(30);
  const [bitratePreset, setBitratePreset] = useState<VideoBitratePreset>('recommended');
  const [customBitrateMbps, setCustomBitrateMbps] = useState<number>(36);
  const [includeAudio, setIncludeAudio] = useState<boolean>(true);
  const [exportSeparateWav, setExportSeparateWav] = useState<boolean>(false);
  const [includeCaptions, setIncludeCaptions] = useState<boolean>(true);
  const [exportSrtFile, setExportSrtFile] = useState<boolean>(false);

  // Design Export Controls
  const [designFormat, setDesignFormat] = useState<'png' | 'jpg' | 'pdf'>('png');
  const [pageScope, setPageScope] = useState<'current' | 'all'>('current');
  const [scale, setScale] = useState<1 | 2 | 4>(2);
  const [quality, setQuality] = useState(94);

  // Cover thumbnail selector across video clips
  const videoThumbs = useMemo(
    () =>
      project.videoClips
        .filter((c) => c.track === 'video' && Boolean(c.thumbnailSrc))
        .map((c) => ({ id: c.id, name: c.name, src: c.thumbnailSrc! })),
    [project.videoClips]
  );
  const [coverIdx, setCoverIdx] = useState(0);

  // Live GPU WebCodecs capability map
  const [codecSupport, setCodecSupport] = useState<CodecSupportMap | null>(null);

  // Export Runtime State
  const [exporting, setExporting] = useState(false);
  const [progressInfo, setProgressInfo] = useState<ExportVideoProgressInfo | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [completedVideo, setCompletedVideo] = useState<ExportVideoResult | null>(null);
  const [exportedDoneMsg, setExportedDoneMsg] = useState<string | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);

  // Share State
  const [shareAccess, setShareAccess] = useState<'view' | 'edit'>('view');
  const [copiedLink, setCopiedLink] = useState(false);

  const dims = useMemo(
    () => computeExportDimensions(resolution, aspectRatio),
    [resolution, aspectRatio]
  );

  useEffect(() => {
    let active = true;
    void probeSupportedVideoCodecs(dims.width, dims.height).then((map) => {
      if (active) setCodecSupport(map);
    });
    return () => {
      active = false;
    };
  }, [dims.width, dims.height]);

  useEffect(() => {
    return () => {
      exportAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    const urlToCleanup = completedVideo?.blobUrl;
    return () => {
      if (urlToCleanup) URL.revokeObjectURL(urlToCleanup);
    };
  }, [completedVideo]);

  const activePage = project.pages.find((p) => p.id === activePageId) || project.pages[0];
  const blockingErrors = preflightIssues.filter((i) => i.severity === 'error');

  const contentEndSec = project.videoClips.reduce(
    (max, c) => Math.max(max, c.startSec + c.durationSec),
    0
  );
  const videoDurationSec = Math.max(
    2,
    project.targetDurationSec && project.targetDurationSec >= 5
      ? project.targetDurationSec
      : contentEndSec || 6
  );

  const bitrateBps = useMemo(
    () => computeVideoBitrateBps(resolution, bitratePreset, fps, customBitrateMbps),
    [resolution, bitratePreset, fps, customBitrateMbps]
  );
  const bitrateMbpsLabel = `${(bitrateBps / 1_000_000).toFixed(bitrateBps >= 10_000_000 ? 0 : 1)} Mbps`;
  const estimatedBytes = useMemo(
    () => estimateExportFileSizeBytes(videoDurationSec, bitrateBps, includeAudio, codec),
    [videoDurationSec, bitrateBps, includeAudio, codec]
  );
  const previewFileName = useMemo(
    () => buildExportFileName(exportTitle, resolution, codec, containerFormat),
    [exportTitle, resolution, codec, containerFormat]
  );

  const handleSelectFormat = (nextFmt: VideoContainerFormat) => {
    const reconciled = reconcileCodecAndFormat(codec, nextFmt);
    setContainerFormat(reconciled.format);
    setCodec(reconciled.codec);
  };

  const handleSelectCodec = (nextCodec: VideoCodecOption) => {
    if (nextCodec === 'vp9') {
      setCodec('vp9');
      setContainerFormat('webm');
      return;
    }
    if (containerFormat === 'webm' && (nextCodec === 'h264' || nextCodec === 'hevc')) {
      setCodec(nextCodec);
      setContainerFormat('mp4');
      return;
    }
    if (containerFormat === 'mov' && nextCodec === 'av1') {
      setCodec('av1');
      setContainerFormat('mp4');
      return;
    }
    setCodec(nextCodec);
  };

  const applyQuickPreset = (patch: Partial<{
    resolution: VideoResolutionPreset;
    aspectRatio: VideoAspectRatio;
    codec: VideoCodecOption;
    format: VideoContainerFormat;
    fps: VideoFpsOption;
    bitratePreset: VideoBitratePreset;
  }>) => {
    if (patch.resolution) setResolution(patch.resolution);
    if (patch.aspectRatio) setAspectRatio(patch.aspectRatio);
    if (patch.codec) setCodec(patch.codec);
    if (patch.format) setContainerFormat(patch.format);
    if (patch.fps) setFps(patch.fps);
    if (patch.bitratePreset) setBitratePreset(patch.bitratePreset);
    setActiveTab('video');
  };

  const renderPageToCanvas = async (
    page: DesignPage,
    targetFormat: 'png' | 'jpg'
  ): Promise<HTMLCanvasElement> => {
    const canvas = document.createElement('canvas');
    canvas.width = project.width * scale;
    canvas.height = project.height * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;

    ctx.scale(scale, scale);
    if (page.background !== 'transparent' || targetFormat === 'jpg') {
      const bgVal = page.background || '#ffffff';
      if (bgVal.startsWith('linear-gradient')) {
        const hexes = bgVal.match(/#[0-9a-fA-F]{3,6}/g) || ['#ffffff', '#eef2ff'];
        const grad = ctx.createLinearGradient(0, 0, project.width, project.height);
        hexes.forEach((hex, idx) => {
          grad.addColorStop(hexes.length === 1 ? 0 : idx / (hexes.length - 1), hex);
        });
        ctx.fillStyle = grad;
      } else {
        ctx.fillStyle = bgVal !== 'transparent' ? bgVal : '#ffffff';
      }
      ctx.fillRect(0, 0, project.width, project.height);
    }

    for (const layer of page.layers) {
      if (!layer.visible) continue;
      ctx.save();
      ctx.globalAlpha = layer.opacity ?? 1;
      ctx.globalCompositeOperation = mapBlendModeToCanvasOp(layer.blendMode);
      if (layer.rotation || layer.flipX || layer.flipY) {
        const cx = layer.x + layer.width / 2;
        const cy = layer.y + layer.height / 2;
        ctx.translate(cx, cy);
        if (layer.rotation) ctx.rotate((layer.rotation * Math.PI) / 180);
        if (layer.flipX || layer.flipY) {
          ctx.scale(layer.flipX ? -1 : 1, layer.flipY ? -1 : 1);
        }
        ctx.translate(-cx, -cy);
      }
      if (layer.shadow && layer.shadow !== 'none') {
        ctx.shadowColor =
          layer.shadow === 'glow' ? 'rgba(154, 242, 193, 0.55)' : 'rgba(0, 0, 0, 0.36)';
        ctx.shadowBlur = layer.shadow === 'elevated' ? 32 : 18;
        ctx.shadowOffsetY = layer.shadow === 'glow' ? 0 : 10;
      }
      if (layer.type === 'shape') {
        if (layer.blurPx && layer.blurPx > 0) ctx.filter = `blur(${layer.blurPx}px)`;
        if (layer.shapeKind === 'path' && layer.pathData) {
          ctx.save();
          ctx.translate(layer.x, layer.y);
          ctx.strokeStyle = layer.stroke || layer.fill || '#9AF2C1';
          ctx.lineWidth = layer.strokeWidth || 5;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.stroke(new Path2D(layer.pathData));
          ctx.restore();
        } else if (layer.shapeKind === 'triangle') {
          ctx.fillStyle = layer.fill || '#9AF2C1';
          ctx.beginPath();
          ctx.moveTo(layer.x + layer.width / 2, layer.y);
          ctx.lineTo(layer.x + layer.width, layer.y + layer.height);
          ctx.lineTo(layer.x, layer.y + layer.height);
          ctx.closePath();
          ctx.fill();
        } else if (layer.shapeKind === 'star') {
          ctx.fillStyle = layer.fill || '#F4C56B';
          const cx = layer.x + layer.width / 2;
          const cy = layer.y + layer.height / 2;
          const rx = layer.width * 0.48;
          const ry = layer.height * 0.48;
          ctx.beginPath();
          for (let i = 0; i < 10; i++) {
            const angle = (i * Math.PI) / 5 - Math.PI / 2;
            const mult = i % 2 === 0 ? 1 : 0.44;
            const px = cx + Math.cos(angle) * rx * mult;
            const py = cy + Math.sin(angle) * ry * mult;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
        } else if (layer.shapeKind === 'line') {
          const cy = layer.y + layer.height / 2;
          ctx.strokeStyle = layer.fill || '#9AF2C1';
          ctx.fillStyle = layer.fill || '#9AF2C1';
          ctx.lineWidth = Math.max(3, layer.strokeWidth || 5);
          ctx.beginPath();
          ctx.moveTo(layer.x, cy);
          ctx.lineTo(layer.x + layer.width - 14, cy);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(layer.x + layer.width, cy);
          ctx.lineTo(layer.x + layer.width - 16, cy - 8);
          ctx.lineTo(layer.x + layer.width - 16, cy + 8);
          ctx.closePath();
          ctx.fill();
        } else {
          if (layer.fillGradient) {
            const hexes = layer.fillGradient.match(/#[0-9a-fA-F]{3,6}/g) || ['#9AF2C1', '#BCA6FF'];
            const grad = ctx.createLinearGradient(
              layer.x,
              layer.y,
              layer.x + layer.width,
              layer.y + layer.height
            );
            hexes.forEach((hex, idx) => {
              grad.addColorStop(hexes.length === 1 ? 0 : idx / (hexes.length - 1), hex);
            });
            ctx.fillStyle = grad;
          } else {
            ctx.fillStyle = layer.fill || '#9AF2C1';
          }
          ctx.beginPath();
          const r =
            layer.shapeKind === 'circle' || layer.shapeKind === 'pill'
              ? Math.min(layer.width, layer.height) / 2
              : layer.cornerRadius ?? 0;
          ctx.roundRect(layer.x, layer.y, layer.width, layer.height, r);
          ctx.fill();
          if (layer.strokeWidth && layer.strokeWidth > 0) {
            ctx.strokeStyle = layer.stroke || '#111827';
            ctx.lineWidth = layer.strokeWidth;
            ctx.stroke();
          }
        }
      } else if (layer.type === 'text' && layer.text) {
        const fs = layer.fontSize || 24;
        const lh = (layer.lineHeight || 1.25) * fs;
        const effect = layer.textEffect || (layer.textShadow ? 'shadow' : 'none');
        if (effect === 'pill') {
          ctx.fillStyle = layer.textBgColor || '#111827';
          ctx.beginPath();
          ctx.roundRect(layer.x, layer.y, layer.width, layer.height, 999);
          ctx.fill();
        }
        if (effect === 'shadow' || effect === 'neon' || effect === 'retro') {
          ctx.shadowColor =
            effect === 'neon' ? layer.color || '#9AF2C1' : 'rgba(0,0,0,0.38)';
          ctx.shadowBlur = effect === 'neon' ? 22 : effect === 'retro' ? 0 : 14;
          ctx.shadowOffsetX = effect === 'retro' ? 4 : 0;
          ctx.shadowOffsetY = effect === 'retro' ? 4 : effect === 'shadow' ? 4 : 0;
        }
        ctx.fillStyle = layer.color || '#111827';
        ctx.font = `${layer.fontStyle === 'italic' ? 'italic ' : ''}${layer.fontWeight || 600} ${fs}px ${layer.fontFamily || 'sans-serif'}`;
        ctx.textAlign = layer.textAlign || 'left';
        const textX =
          layer.textAlign === 'center'
            ? layer.x + layer.width / 2
            : layer.textAlign === 'right'
              ? layer.x + layer.width
              : layer.x;
        const rawText =
          layer.textTransform === 'uppercase'
            ? layer.text.toUpperCase()
            : layer.text;
        rawText.split('\n').forEach((line, idx) => {
          const yPos = layer.y + fs + idx * lh;
          if (effect === 'outline') {
            ctx.strokeStyle = layer.textStrokeColor || '#0F172A';
            ctx.lineWidth = 3;
            ctx.strokeText(line, textX, yPos, layer.width);
          }
          ctx.fillText(line, textX, yPos, layer.width);
        });
      } else if (layer.type === 'image' && layer.src) {
        try {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          await new Promise<void>((resolve) => {
            img.onload = () => resolve();
            img.onerror = () => resolve();
            img.src = layer.src!;
          });
          const baseFilter = buildFilterCss(layer.filters);
          const blurPart = layer.blurPx && layer.blurPx > 0 ? ` blur(${layer.blurPx}px)` : '';
          ctx.filter = `${baseFilter === 'none' ? '' : baseFilter}${blurPart}`.trim() || 'none';
          applyCanvasMaskClip(
            ctx,
            layer.maskShape,
            layer.x,
            layer.y,
            layer.width,
            layer.height,
            layer.cornerRadius ?? 0
          );
          ctx.drawImage(img, layer.x, layer.y, layer.width, layer.height);
          if (layer.borderWidth && layer.borderWidth > 0) {
            ctx.strokeStyle = layer.borderColor || '#ffffff';
            ctx.lineWidth = layer.borderWidth;
            ctx.strokeRect(layer.x, layer.y, layer.width, layer.height);
          }
        } catch {
          // Skip tainted image if cross-origin
        }
      }
      ctx.restore();
    }
    return canvas;
  };

  const handleCancelExport = () => {
    exportAbortRef.current?.abort();
    exportAbortRef.current = null;
    setExporting(false);
    setProgressInfo(null);
  };

  const handleExport = async () => {
    if (blockingErrors.length > 0 || exporting) return;
    setExporting(true);
    setExportError(null);
    setCompletedVideo(null);
    setExportedDoneMsg(null);
    const slug = (exportTitle || project.name || 'cuttool-export')
      .trim()
      .replace(/[<>:"/\\|?*]+/g, '')
      .replace(/\s+/g, '-')
      .toLowerCase();

    try {
      if (onBeforeExportFlush) {
        await onBeforeExportFlush();
      }

      if (activeTab === 'video') {
        const abortController = new AbortController();
        exportAbortRef.current = abortController;
        setProgressInfo({
          percent: 2,
          currentFrame: 0,
          totalFrames: Math.ceil(videoDurationSec * fps),
          stage: `Initializing ${resolution.toUpperCase()} ${getCodecDisplayName(codec)} encoder…`,
          activeCodecLabel: `${getCodecDisplayName(codec)} · ${resolution.toUpperCase()} ${fps}fps`,
        });

        const result = await exportStudioVideo({
          clips: project.videoClips,
          editorState: project.editorState || DEFAULT_SCHOOL_PROMO_EDITOR_STATE,
          aspectRatio,
          filterCss: videoStageContext?.filterCss || 'none',
          canvasBgMode: videoStageContext?.canvasBgMode || 'default',
          canvasBgValue: videoStageContext?.canvasBgValue || '#0B101B',
          effectOverlayStyle: videoStageContext?.effectOverlayStyle || 'none',
          projectTitle: exportTitle || project.name,
          targetDurationSec: project.targetDurationSec,
          resolution,
          codec,
          format: containerFormat,
          fps,
          bitratePreset,
          customBitrateMbps,
          includeAudio,
          includeCaptions,
          signal: abortController.signal,
          onDetailedProgress: (info) => setProgressInfo(info),
        });

        // Optional companion WAV audio download
        if (exportSeparateWav) {
          const state = project.editorState || DEFAULT_SCHOOL_PROMO_EDITOR_STATE;
          const wavBytes = buildWavMixBuffer(state, Math.min(20, videoDurationSec));
          const wavBlob = new Blob([wavBytes.buffer as ArrayBuffer], { type: 'audio/wav' });
          const wavUrl = URL.createObjectURL(wavBlob);
          const a = document.createElement('a');
          a.href = wavUrl;
          a.download = `${slug}-audio.wav`;
          a.click();
          window.setTimeout(() => URL.revokeObjectURL(wavUrl), 3000);
        }

        // Optional companion SRT caption download
        if (exportSrtFile) {
          const srtContent = exportClipsToSrt(project.videoClips);
          if (srtContent.trim()) {
            const srtBlob = new Blob([srtContent], { type: 'text/plain;charset=utf-8' });
            const srtUrl = URL.createObjectURL(srtBlob);
            const a = document.createElement('a');
            a.href = srtUrl;
            a.download = `${slug}-captions.srt`;
            a.click();
            window.setTimeout(() => URL.revokeObjectURL(srtUrl), 3000);
          }
        }

        setCompletedVideo(result);
        setExporting(false);
        setProgressInfo(null);
        onExportCompleted?.(result.format, 1);
        return;
      }

      if (activeTab === 'audio') {
        setProgressInfo({
          percent: 45,
          currentFrame: 1,
          totalFrames: 2,
          stage: 'Rendering 16-bit PCM WAV studio mix…',
          activeCodecLabel: 'WAV 16-bit PCM',
        });
        const state = project.editorState || DEFAULT_SCHOOL_PROMO_EDITOR_STATE;
        const wavBytes = buildWavMixBuffer(state, Math.min(20, videoDurationSec));
        const blob = new Blob([wavBytes.buffer as ArrayBuffer], { type: 'audio/wav' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${slug}-audio.wav`;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 3000);
        setExporting(false);
        setProgressInfo(null);
        setExportedDoneMsg(`Exported "${slug}-audio.wav" (${formatMediaFileSize(blob.size)})`);
        onExportCompleted?.('wav', 1);
        return;
      }

      if (activeTab === 'json') {
        const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${slug}.cuttool.json`;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 3000);
        setExporting(false);
        setExportedDoneMsg(`Exported editable backup "${slug}.cuttool.json"`);
        onExportCompleted?.('json', 1);
        return;
      }

      // Design Tab (PNG / JPG / PDF)
      if (designFormat === 'pdf') {
        window.print();
        setExporting(false);
        setExportedDoneMsg(`Opened print-ready PDF export for ${project.pages.length} page(s).`);
        onExportCompleted?.('pdf', project.pages.length);
        return;
      }

      const pagesToExport =
        pageScope === 'all' && project.pages.length > 1
          ? project.pages
          : activePage
            ? [activePage]
            : [];
      const mime = designFormat === 'jpg' ? 'image/jpeg' : 'image/png';

      for (let i = 0; i < pagesToExport.length; i += 1) {
        const pg = pagesToExport[i];
        setProgressInfo({
          percent: Math.round(((i + 0.5) / pagesToExport.length) * 100),
          currentFrame: i + 1,
          totalFrames: pagesToExport.length,
          stage: `Rendering ${pg.name} (${scale}x ${designFormat.toUpperCase()})…`,
          activeCodecLabel: `${designFormat.toUpperCase()} ${scale}x`,
        });
        const canvas = await renderPageToCanvas(pg, designFormat);
        const dataUrl = canvas.toDataURL(mime, quality / 100);
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download =
          pagesToExport.length > 1 ? `${slug}-page-${i + 1}.${designFormat}` : `${slug}.${designFormat}`;
        a.click();
        if (pagesToExport.length > 1) {
          await new Promise((r) => setTimeout(r, 180));
        }
      }

      setExporting(false);
      setProgressInfo(null);
      setExportedDoneMsg(
        `Exported ${pagesToExport.length} ${designFormat.toUpperCase()} file(s) at ${project.width * scale} × ${project.height * scale} px.`
      );
      onExportCompleted?.(designFormat, pagesToExport.length);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setExporting(false);
        setProgressInfo(null);
        return;
      }
      setExportError(err instanceof Error ? err.message : 'Export failed.');
      setExporting(false);
      setProgressInfo(null);
    } finally {
      exportAbortRef.current = null;
    }
  };

  const shareUrl = `${window.location.origin}/#/editor/${encodeURIComponent(project.id)}/${project.mode}/${encodeURIComponent(activePage?.id || 'page-1')}`;
  const activeCoverThumb = videoThumbs[coverIdx % Math.max(1, videoThumbs.length)];

  // Share Mode keeps clean compact modal
  if (mode === 'share') {
    return (
      <div className="modal-backdrop" onClick={onClose}>
        <div
          className="modal-card modal-card-spring"
          style={{ width: 500, maxWidth: '95vw' }}
          onClick={(e) => e.stopPropagation()}
        >
          <div
            style={{
              padding: '15px 18px',
              borderBottom: '1px solid var(--border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 15 }}>
              <Share2 size={17} color="var(--accent)" />
              <span className="display-title">Share Deep Link</span>
            </div>
            <button className="icon-btn" style={{ width: 28, height: 28 }} onClick={onClose} aria-label="Close">
              <X size={16} />
            </button>
          </div>
          <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6 }}>
                Link permissions
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <button
                  className={shareAccess === 'view' ? 'btn btn-primary' : 'btn btn-secondary'}
                  onClick={() => setShareAccess('view')}
                >
                  View-only link
                </button>
                <button
                  className={shareAccess === 'edit' ? 'btn btn-primary' : 'btn btn-secondary'}
                  onClick={() => setShareAccess('edit')}
                >
                  Editable link
                </button>
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6 }}>
                Shareable link
              </label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input className="input" readOnly value={shareUrl} />
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    navigator.clipboard?.writeText(shareUrl);
                    setCopiedLink(true);
                  }}
                >
                  <Copy size={14} /> {copiedLink ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
          </div>
          <div style={{ padding: '12px 18px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end' }}>
            <button className="btn btn-secondary" onClick={onClose}>Close</button>
          </div>
        </div>
      </div>
    );
  }

  const primaryExportLabel =
    activeTab === 'video'
      ? `Export ${resolution.toUpperCase()} ${containerFormat.toUpperCase()}`
      : activeTab === 'audio'
        ? 'Export WAV Audio'
        : activeTab === 'json'
          ? 'Export JSON Backup'
          : `Export ${designFormat.toUpperCase()}`;

  return (
    <div className="modal-backdrop" onClick={() => !exporting && onClose()}>
      <div
        className="capcut-export-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Export Video & Studio Deliverable"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top CapCut Studio Header Bar */}
        <div className="capcut-export-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="capcut-export-logo-pill">
                <Clapperboard size={15} color="#06120B" />
              </span>
              <span className="display-title" style={{ fontSize: 16, fontWeight: 800 }}>
                Export
              </span>
            </div>

            <div className="capcut-export-tabs" role="tablist">
              {(
                [
                  { id: 'video', label: 'Video', icon: <Film size={13} /> },
                  { id: 'audio', label: 'Audio', icon: <Music size={13} /> },
                  { id: 'design', label: 'Cover / Design', icon: <ImageIcon size={13} /> },
                  { id: 'json', label: 'Project', icon: <FileCode2 size={13} /> },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  disabled={exporting}
                  className={`capcut-export-tab${activeTab === tab.id ? ' active' : ''}`}
                  onClick={() => {
                    setActiveTab(tab.id);
                    setExportError(null);
                    setExportedDoneMsg(null);
                  }}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {activeTab === 'video' && (
              <span className="capcut-export-hw-badge">
                <Cpu size={11} color="#9AF2C1" />
                {codecSupport?.webCodecsAvailable
                  ? 'GPU WebCodecs MP4'
                  : codecSupport?.mp4MediaRecorder
                    ? 'Native MP4 Engine'
                    : 'Studio Video Engine'}
              </span>
            )}
            <button
              type="button"
              className="icon-btn"
              style={{ width: 30, height: 30 }}
              disabled={exporting}
              onClick={onClose}
              aria-label="Close Export"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Main 2-Column CapCut Desktop Body */}
        <div className="capcut-export-body">
          {/* LEFT COLUMN: Cover Thumbnail, Title, 1-Click 4K Presets & Telemetry */}
          <div className="capcut-export-left">
            <div className="capcut-export-cover-stage">
              {activeTab === 'design' || !activeCoverThumb ? (
                <div style={{ display: 'grid', placeItems: 'center', width: '100%', height: '100%' }}>
                  <ProjectMiniPreview width={project.width} height={project.height} page={activePage} />
                </div>
              ) : (
                <img
                  src={activeCoverThumb.src}
                  alt={exportTitle}
                  className="capcut-export-cover-img"
                />
              )}

              {exporting && <div className="video-popup-scanline" aria-hidden="true" />}

              <div className="capcut-export-cover-badges-top">
                <span className={`capcut-export-res-badge${resolution === '4k' ? ' uhd' : ''}`}>
                  {activeTab === 'video'
                    ? `${resolution.toUpperCase()}${resolution === '4k' ? ' UHD' : ''}`
                    : activeTab === 'design'
                      ? `${designFormat.toUpperCase()} ${scale}x`
                      : activeTab === 'audio'
                        ? 'WAV 48kHz'
                        : 'JSON'}
                </span>
                {activeTab === 'video' && (
                  <span className="capcut-export-pill-dark">{aspectRatio}</span>
                )}
              </div>

              <div className="capcut-export-cover-badges-bottom">
                <span className="capcut-export-pill-dark">
                  <Clock size={10} /> {formatVideoDurationBadge(videoDurationSec)}
                </span>
                {videoThumbs.length > 1 && activeTab === 'video' && !exporting && (
                  <button
                    type="button"
                    className="capcut-export-cover-btn"
                    onClick={() => setCoverIdx((i) => (i + 1) % videoThumbs.length)}
                  >
                    <RefreshCw size={10} /> Edit cover
                  </button>
                )}
              </div>
            </div>

            {/* Editable Title (Filename) */}
            <div className="capcut-export-field">
              <label htmlFor="capcut-export-title">Title</label>
              <input
                id="capcut-export-title"
                className="input"
                value={exportTitle}
                disabled={exporting}
                onChange={(e) => setExportTitle(e.target.value)}
                placeholder="Enter export filename…"
                style={{ fontSize: 13, fontWeight: 600 }}
              />
              {activeTab === 'video' && (
                <div className="capcut-export-filename-hint" title={previewFileName}>
                  {previewFileName}
                </div>
              )}
            </div>

            {/* 1-Click CapCut Quality Presets */}
            {activeTab === 'video' && (
              <div className="capcut-export-field">
                <label>Quick Presets</label>
                <div className="capcut-export-preset-grid">
                  {CAPCUT_QUICK_EXPORT_PRESETS.map((preset) => {
                    const isActive =
                      resolution === preset.patch.resolution &&
                      codec === preset.patch.codec &&
                      fps === preset.patch.fps &&
                      (!preset.patch.aspectRatio || aspectRatio === preset.patch.aspectRatio);
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        disabled={exporting}
                        className={`capcut-export-preset-btn${isActive ? ' active' : ''}`}
                        onClick={() => applyQuickPreset(preset.patch)}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
                          <span style={{ fontWeight: 700, fontSize: 11.5 }}>{preset.label}</span>
                          {preset.badge && (
                            <span className="capcut-export-mini-tag">{preset.badge}</span>
                          )}
                        </div>
                        <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                          {preset.sublabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Live Specs Telemetry Card */}
            <div className="capcut-export-telemetry">
              <div className="capcut-export-telemetry-row">
                <span>Dimensions</span>
                <strong>
                  {activeTab === 'video'
                    ? `${dims.width} × ${dims.height}`
                    : `${project.width * scale} × ${project.height * scale}`}
                </strong>
              </div>
              <div className="capcut-export-telemetry-row">
                <span>{activeTab === 'video' ? 'Codec / Container' : 'Format'}</span>
                <strong>
                  {activeTab === 'video'
                    ? `${getCodecDisplayName(codec)} · ${containerFormat.toUpperCase()}`
                    : activeTab === 'audio'
                      ? '16-bit PCM WAV'
                      : activeTab === 'json'
                        ? 'CutTool JSON'
                        : designFormat.toUpperCase()}
                </strong>
              </div>
              {activeTab === 'video' && (
                <>
                  <div className="capcut-export-telemetry-row">
                    <span>Bit rate / FPS</span>
                    <strong>
                      {bitrateMbpsLabel} · {fps}fps
                    </strong>
                  </div>
                  <div className="capcut-export-telemetry-row">
                    <span>Estimated Size</span>
                    <strong style={{ color: 'var(--accent)' }}>
                      ~{formatMediaFileSize(estimatedBytes)}
                    </strong>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN: CapCut Video/Audio/Design Settings OR Live Rendering / Done State */}
          <div className="capcut-export-right">
            {preflightIssues.length > 0 && !exporting && !completedVideo && (
              <div
                style={{
                  padding: '9px 12px',
                  borderRadius: 11,
                  background:
                    blockingErrors.length > 0
                      ? 'rgba(248, 113, 113, 0.14)'
                      : 'rgba(244, 197, 107, 0.12)',
                  border: `1px solid ${blockingErrors.length > 0 ? 'rgba(248, 113, 113, 0.42)' : 'rgba(244, 197, 107, 0.35)'}`,
                  fontSize: 12,
                  color: blockingErrors.length > 0 ? '#FCA5A5' : '#F4C56B',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <AlertTriangle size={14} />
                  {blockingErrors.length > 0
                    ? `${blockingErrors.length} blocking preflight error(s) found.`
                    : `${preflightIssues.length} preflight notice(s) found.`}
                </span>
                {onAutoFixIssues && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ flexShrink: 0, padding: '4px 10px', fontSize: 11 }}
                    onClick={onAutoFixIssues}
                  >
                    <Sparkles size={11} /> Auto-Fix
                  </button>
                )}
              </div>
            )}

            {exportError && (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 10,
                  background: 'rgba(243, 140, 140, 0.14)',
                  border: '1px solid rgba(243, 140, 140, 0.38)',
                  color: '#FCA5A5',
                  fontSize: 12,
                }}
              >
                {exportError}
              </div>
            )}

            {/* LIVE RENDERING PROGRESS PANEL */}
            {exporting && progressInfo ? (
              <div className="capcut-export-progress-panel">
                <div className="capcut-export-ring-wrap">
                  <svg viewBox="0 0 120 120" width="112" height="112">
                    <circle
                      cx="60"
                      cy="60"
                      r="50"
                      fill="none"
                      stroke="rgba(255,255,255,0.08)"
                      strokeWidth="8"
                    />
                    <circle
                      cx="60"
                      cy="60"
                      r="50"
                      fill="none"
                      stroke="url(#capcutExportGrad)"
                      strokeWidth="8"
                      strokeLinecap="round"
                      strokeDasharray={314.16}
                      strokeDashoffset={314.16 * (1 - progressInfo.percent / 100)}
                      transform="rotate(-90 60 60)"
                      style={{ transition: 'stroke-dashoffset 0.16s ease' }}
                    />
                    <defs>
                      <linearGradient id="capcutExportGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#9AF2C1" />
                        <stop offset="100%" stopColor="#BCA6FF" />
                      </linearGradient>
                    </defs>
                  </svg>
                  <div className="capcut-export-ring-pct">{progressInfo.percent}%</div>
                </div>

                <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ fontSize: 15.5, fontWeight: 800, color: '#F8FAFC' }}>
                    {progressInfo.stage}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', fontFamily: 'var(--mono)' }}>
                    {progressInfo.activeCodecLabel}
                    {progressInfo.etaSec ? `  •  ~${progressInfo.etaSec}s remaining` : ''}
                  </div>
                </div>

                <div className="studio-loader-progress-track" style={{ width: '100%' }}>
                  <div
                    className="studio-loader-progress-fill"
                    style={{ width: `${progressInfo.percent}%` }}
                  />
                </div>

                <div className="video-popup-meta-row">
                  <span className="video-popup-meta-chip">
                    <Film size={10} color="#9AF2C1" />
                    Frame {progressInfo.currentFrame} / {progressInfo.totalFrames}
                  </span>
                  <span className="video-popup-meta-chip">
                    <HardDrive size={10} color="#BCA6FF" />
                    {dims.width} × {dims.height}
                  </span>
                </div>

                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleCancelExport}
                >
                  Cancel Export
                </button>
              </div>
            ) : completedVideo ? (
              /* EXPORT COMPLETE CELEBRATION PANEL */
              <div className="capcut-export-done-panel">
                <div className="capcut-export-done-icon">
                  <CheckCircle2 size={30} color="#06120B" strokeWidth={2.5} />
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 18, fontWeight: 800, color: '#F8FAFC' }}>
                    Video Exported Successfully!
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 4 }}>
                    Saved <strong style={{ color: '#9AF2C1' }}>{completedVideo.fileName}</strong> and recorded an immutable snapshot in Export History.
                  </div>
                </div>

                <div className="video-popup-meta-row">
                  <span className="video-popup-meta-chip">
                    <Film size={11} color="#9AF2C1" />
                    {completedVideo.width} × {completedVideo.height} · {completedVideo.fps}fps
                  </span>
                  <span className="video-popup-meta-chip">
                    <Cpu size={11} color="#BCA6FF" />
                    {completedVideo.codecLabel} · {completedVideo.format.toUpperCase()}
                  </span>
                  <span className="video-popup-meta-chip">
                    <HardDrive size={11} color="#5EEAD4" />
                    {formatMediaFileSize(completedVideo.sizeBytes)}
                  </span>
                </div>

                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
                  <a
                    href={completedVideo.blobUrl}
                    download={completedVideo.fileName}
                    className="btn btn-primary"
                    style={{ textDecoration: 'none' }}
                  >
                    <Download size={14} /> Download Again
                  </a>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setCompletedVideo(null)}
                  >
                    Export Another Setting
                  </button>
                </div>
              </div>
            ) : activeTab === 'video' ? (
              /* CAPCUT VIDEO EXPORT SETTINGS */
              <>
                <div className="capcut-export-section">
                  <div className="capcut-export-section-title">
                    <Film size={14} color="#9AF2C1" />
                    <span>Video Exporting</span>
                  </div>

                  {/* Resolution Row */}
                  <div className="capcut-export-row">
                    <span className="capcut-export-row-label">Resolution</span>
                    <div className="capcut-export-seg-group">
                      {VIDEO_RESOLUTION_OPTIONS.map((res) => (
                        <button
                          key={res.id}
                          type="button"
                          className={`capcut-export-seg-btn${resolution === res.id ? ' active' : ''}${res.id === '4k' ? ' is-4k' : ''}`}
                          onClick={() => setResolution(res.id)}
                        >
                          <span>{res.label}</span>
                          {res.badge && (
                            <span className="capcut-export-seg-badge">{res.badge}</span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Aspect Ratio Row */}
                  <div className="capcut-export-row">
                    <span className="capcut-export-row-label">Aspect Ratio</span>
                    <div className="capcut-export-seg-group">
                      {ASPECT_OPTIONS.map((ar) => (
                        <button
                          key={ar}
                          type="button"
                          className={`capcut-export-seg-btn${aspectRatio === ar ? ' active' : ''}`}
                          onClick={() => setAspectRatio(ar)}
                        >
                          {ar}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Codec Selector Cards (H.264, H.265/HEVC, AV1, VP9) */}
                  <div className="capcut-export-row align-top">
                    <span className="capcut-export-row-label">Codec</span>
                    <div className="capcut-export-codec-grid">
                      {VIDEO_CODEC_OPTIONS.map((cOpt) => {
                        const isSelected = codec === cOpt.id;
                        const hwSupported = codecSupport ? codecSupport[cOpt.id] : true;
                        return (
                          <button
                            key={cOpt.id}
                            type="button"
                            className={`capcut-export-codec-card${isSelected ? ' active' : ''}`}
                            onClick={() => handleSelectCodec(cOpt.id)}
                            title={cOpt.description}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: 6 }}>
                              <span style={{ fontWeight: 800, fontSize: 12.5 }}>{cOpt.label}</span>
                              <span
                                className={`capcut-export-codec-dot${hwSupported ? ' ready' : ' fallback'}`}
                                title={
                                  hwSupported
                                    ? 'Supported natively in your browser/GPU'
                                    : 'Will auto-fallback to H.264 MP4 if GPU lacks native encode'
                                }
                              >
                                {hwSupported ? 'GPU' : 'Auto'}
                              </span>
                            </div>
                            <span style={{ fontSize: 10.5, color: 'var(--text-muted)', textAlign: 'left', lineHeight: 1.3 }}>
                              {cOpt.badge ? `${cOpt.badge} · ` : ''}
                              {cOpt.containers.map((f) => f.toUpperCase()).join(' / ')}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Container Format Row (MP4 / MOV / WebM) */}
                  <div className="capcut-export-row">
                    <span className="capcut-export-row-label">Format</span>
                    <div className="capcut-export-seg-group">
                      {(['mp4', 'mov', 'webm'] as const).map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          className={`capcut-export-seg-btn${containerFormat === fmt ? ' active' : ''}`}
                          onClick={() => handleSelectFormat(fmt)}
                        >
                          {fmt.toUpperCase()}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Frame Rate Row */}
                  <div className="capcut-export-row">
                    <span className="capcut-export-row-label">Frame Rate</span>
                    <div className="capcut-export-seg-group">
                      {VIDEO_FPS_OPTIONS.map((rate) => (
                        <button
                          key={rate}
                          type="button"
                          className={`capcut-export-seg-btn${fps === rate ? ' active' : ''}`}
                          onClick={() => setFps(rate)}
                        >
                          {rate}fps
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Bit Rate Row */}
                  <div className="capcut-export-row align-top">
                    <span className="capcut-export-row-label">Bit Rate</span>
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div className="capcut-export-seg-group">
                        {(
                          [
                            { id: 'lower', label: 'Lower' },
                            { id: 'recommended', label: 'Recommended' },
                            { id: 'higher', label: 'Higher' },
                            { id: 'custom', label: 'Custom' },
                          ] as const
                        ).map((tier) => (
                          <button
                            key={tier.id}
                            type="button"
                            className={`capcut-export-seg-btn${bitratePreset === tier.id ? ' active' : ''}`}
                            onClick={() => setBitratePreset(tier.id)}
                          >
                            {tier.label}
                          </button>
                        ))}
                      </div>
                      {bitratePreset === 'custom' && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <input
                            type="range"
                            min={4}
                            max={100}
                            step={2}
                            value={customBitrateMbps}
                            onChange={(e) => setCustomBitrateMbps(Number(e.target.value))}
                            style={{ flex: 1 }}
                          />
                          <span style={{ fontFamily: 'var(--mono)', fontSize: 11.5, fontWeight: 700, color: 'var(--accent)', minWidth: 64, textAlign: 'right' }}>
                            {customBitrateMbps} Mbps
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Audio & Captions Toggles Section (CapCut Bottom Accordion Cards) */}
                <div className="capcut-export-section">
                  <div className="capcut-export-section-title">
                    <Sliders size={14} color="#BCA6FF" />
                    <span>Audio &amp; Captions</span>
                  </div>

                  <div className="capcut-export-toggle-grid">
                    <label className="capcut-export-toggle-row">
                      <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Volume2 size={14} color="#9AF2C1" />
                        <span>
                          <strong>Audio Track</strong>
                          <small>AAC 192 kbps stereo (video sound + BGM)</small>
                        </span>
                      </span>
                      <input
                        type="checkbox"
                        checked={includeAudio}
                        onChange={(e) => setIncludeAudio(e.target.checked)}
                      />
                    </label>

                    <label className="capcut-export-toggle-row">
                      <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Music size={14} color="#5EEAD4" />
                        <span>
                          <strong>Also Export Audio File</strong>
                          <small>Download standalone `.wav` mix</small>
                        </span>
                      </span>
                      <input
                        type="checkbox"
                        checked={exportSeparateWav}
                        onChange={(e) => setExportSeparateWav(e.target.checked)}
                      />
                    </label>

                    <label className="capcut-export-toggle-row">
                      <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Captions size={14} color="#BCA6FF" />
                        <span>
                          <strong>Burn-in Subtitles</strong>
                          <small>Render styled captions directly on video</small>
                        </span>
                      </span>
                      <input
                        type="checkbox"
                        checked={includeCaptions}
                        onChange={(e) => setIncludeCaptions(e.target.checked)}
                      />
                    </label>

                    <label className="capcut-export-toggle-row">
                      <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Download size={14} color="#F4C56B" />
                        <span>
                          <strong>Export .SRT Captions</strong>
                          <small>Download sidecar subtitle file</small>
                        </span>
                      </span>
                      <input
                        type="checkbox"
                        checked={exportSrtFile}
                        onChange={(e) => setExportSrtFile(e.target.checked)}
                      />
                    </label>
                  </div>
                </div>
              </>
            ) : activeTab === 'audio' ? (
              <div className="capcut-export-section">
                <div className="capcut-export-section-title">
                  <Music size={14} color="#9AF2C1" />
                  <span>Studio Audio Exporting</span>
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  Exports a broadcast-ready <strong>16-bit PCM WAV</strong> audio mix using your project&apos;s live Voiceover volume ({project.editorState?.voiceoverVolume ?? 100}%), Background Music volume ({project.editorState?.backgroundMusicVolume ?? 40}%), mute toggles, and fade-in / fade-out envelope.
                </div>
                {exportedDoneMsg && (
                  <div className="capcut-export-inline-ok">
                    <Check size={14} /> {exportedDoneMsg}
                  </div>
                )}
              </div>
            ) : activeTab === 'design' ? (
              <div className="capcut-export-section">
                <div className="capcut-export-section-title">
                  <ImageIcon size={14} color="#9AF2C1" />
                  <span>Design / Cover Image Export</span>
                </div>

                <div className="capcut-export-row">
                  <span className="capcut-export-row-label">Format</span>
                  <div className="capcut-export-seg-group">
                    {(['png', 'jpg', 'pdf'] as const).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        className={`capcut-export-seg-btn${designFormat === fmt ? ' active' : ''}`}
                        onClick={() => setDesignFormat(fmt)}
                      >
                        {fmt.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>

                {project.pages.length > 1 && designFormat !== 'pdf' && (
                  <div className="capcut-export-row">
                    <span className="capcut-export-row-label">Pages</span>
                    <div className="capcut-export-seg-group">
                      <button
                        type="button"
                        className={`capcut-export-seg-btn${pageScope === 'current' ? ' active' : ''}`}
                        onClick={() => setPageScope('current')}
                      >
                        Current ({activePage?.name})
                      </button>
                      <button
                        type="button"
                        className={`capcut-export-seg-btn${pageScope === 'all' ? ' active' : ''}`}
                        onClick={() => setPageScope('all')}
                      >
                        All ({project.pages.length} pages)
                      </button>
                    </div>
                  </div>
                )}

                {designFormat !== 'pdf' && (
                  <>
                    <div className="capcut-export-row">
                      <span className="capcut-export-row-label">Scale</span>
                      <div className="capcut-export-seg-group">
                        {([1, 2, 4] as const).map((s) => (
                          <button
                            key={s}
                            type="button"
                            className={`capcut-export-seg-btn${scale === s ? ' active' : ''}`}
                            onClick={() => setScale(s)}
                          >
                            {s}x ({project.width * s}×{project.height * s})
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="capcut-export-row">
                      <span className="capcut-export-row-label">Quality ({quality}%)</span>
                      <input
                        type="range"
                        min={50}
                        max={100}
                        value={quality}
                        onChange={(e) => setQuality(Number(e.target.value))}
                        style={{ flex: 1 }}
                      />
                    </div>
                  </>
                )}

                {exportedDoneMsg && (
                  <div className="capcut-export-inline-ok">
                    <Check size={14} /> {exportedDoneMsg}
                  </div>
                )}
              </div>
            ) : (
              <div className="capcut-export-section">
                <div className="capcut-export-section-title">
                  <Layers size={14} color="#BCA6FF" />
                  <span>Full Project JSON Backup</span>
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  Downloads your complete editable CutTool project ({project.pages.length} page(s), {project.videoClips.length} timeline clip(s), audio/caption settings, and version metadata) as a portable <code>.cuttool.json</code> file you can re-import anytime.
                </div>
                {exportedDoneMsg && (
                  <div className="capcut-export-inline-ok">
                    <Check size={14} /> {exportedDoneMsg}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Bottom CapCut Action Footer */}
        <div className="capcut-export-footer">
          <div className="capcut-export-footer-summary">
            {activeTab === 'video' ? (
              <>
                <span>{formatVideoDurationBadge(videoDurationSec)}</span>
                <span>•</span>
                <span>{dims.width} × {dims.height}</span>
                <span>•</span>
                <span>{getCodecDisplayName(codec)} {containerFormat.toUpperCase()}</span>
                <span>•</span>
                <span style={{ color: 'var(--accent)', fontWeight: 700 }}>
                  ~{formatMediaFileSize(estimatedBytes)}
                </span>
              </>
            ) : (
              <span>
                {project.name} · {project.pages.length} page(s) · {project.videoClips.length} clip(s)
              </span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={exporting ? handleCancelExport : onClose}
            >
              {exporting ? 'Cancel Export' : 'Close'}
            </button>
            {!completedVideo && (
              <button
                type="button"
                className="btn btn-primary capcut-export-primary-cta"
                onClick={() => void handleExport()}
                disabled={exporting || blockingErrors.length > 0}
              >
                <Download size={15} />
                {blockingErrors.length > 0
                  ? `Fix ${blockingErrors.length} Error(s)`
                  : exporting
                    ? `Exporting ${progressInfo?.percent ?? 0}%…`
                    : primaryExportLabel}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
