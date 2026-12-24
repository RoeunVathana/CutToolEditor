import type { VideoAspectRatio } from '../types/studio';

export type VideoResolutionPreset = '480p' | '720p' | '1080p' | '2k' | '4k';
export type VideoCodecOption = 'h264' | 'hevc' | 'av1' | 'vp9';
export type VideoContainerFormat = 'mp4' | 'mov' | 'webm';
export type VideoBitratePreset = 'lower' | 'recommended' | 'higher' | 'custom';
export type VideoFpsOption = 24 | 25 | 30 | 50 | 60;

export interface CapCutVideoExportSettings {
  title: string;
  resolution: VideoResolutionPreset;
  aspectRatio: VideoAspectRatio;
  bitratePreset: VideoBitratePreset;
  customBitrateMbps: number;
  codec: VideoCodecOption;
  format: VideoContainerFormat;
  fps: VideoFpsOption;
  includeAudio: boolean;
  exportSeparateWav: boolean;
  includeCaptions: boolean;
  exportSrtFile: boolean;
}

export interface VideoResolutionMeta {
  id: VideoResolutionPreset;
  label: string;
  badge?: string;
  shortSidePx: number;
}

export const VIDEO_RESOLUTION_OPTIONS: VideoResolutionMeta[] = [
  { id: '480p', label: '480p', shortSidePx: 480 },
  { id: '720p', label: '720p', badge: 'HD', shortSidePx: 720 },
  { id: '1080p', label: '1080p', badge: 'FHD', shortSidePx: 1080 },
  { id: '2k', label: '2K', badge: 'QHD', shortSidePx: 1440 },
  { id: '4k', label: '4K', badge: 'UHD', shortSidePx: 2160 },
];

export const VIDEO_CODEC_OPTIONS: Array<{
  id: VideoCodecOption;
  label: string;
  shortLabel: string;
  badge?: string;
  description: string;
  containers: VideoContainerFormat[];
}> = [
  {
    id: 'h264',
    label: 'H.264 (AVC)',
    shortLabel: 'H.264',
    badge: 'Universal',
    description: 'Best compatibility for YouTube, TikTok, Windows, iPhone & web',
    containers: ['mp4', 'mov'],
  },
  {
    id: 'hevc',
    label: 'H.265 (HEVC)',
    shortLabel: 'H.265 / HEVC',
    badge: '4K Pro',
    description: 'High-efficiency 4K UHD compression with crisper detail & smaller files',
    containers: ['mp4', 'mov'],
  },
  {
    id: 'av1',
    label: 'AV1',
    shortLabel: 'AV1',
    badge: 'Next-Gen',
    description: 'Modern ultra-efficient 4K codec for YouTube & high-bitrate streaming',
    containers: ['mp4', 'webm'],
  },
  {
    id: 'vp9',
    label: 'VP9',
    shortLabel: 'VP9',
    description: 'Open high-quality web video codec for .webm container',
    containers: ['webm'],
  },
];

export const VIDEO_FPS_OPTIONS: VideoFpsOption[] = [24, 25, 30, 50, 60];

export const CAPCUT_QUICK_EXPORT_PRESETS: Array<{
  id: string;
  label: string;
  sublabel: string;
  badge?: string;
  patch: Partial<CapCutVideoExportSettings>;
}> = [
  {
    id: '4k-hevc',
    label: '4K Ultra HD',
    sublabel: 'H.265 · MP4 · 60fps',
    badge: '4K',
    patch: {
      resolution: '4k',
      codec: 'hevc',
      format: 'mp4',
      fps: 60,
      bitratePreset: 'recommended',
    },
  },
  {
    id: '4k-h264',
    label: '4K H.264',
    sublabel: 'H.264 · MP4 · 30fps',
    badge: '4K',
    patch: {
      resolution: '4k',
      codec: 'h264',
      format: 'mp4',
      fps: 30,
      bitratePreset: 'recommended',
    },
  },
  {
    id: '1080p-hd',
    label: '1080p HD',
    sublabel: 'H.264 · MP4 · 30fps',
    patch: {
      resolution: '1080p',
      codec: 'h264',
      format: 'mp4',
      fps: 30,
      bitratePreset: 'recommended',
    },
  },
  {
    id: 'reels-60',
    label: 'Reels / TikTok',
    sublabel: '9:16 · 1080p · 60fps',
    patch: {
      resolution: '1080p',
      aspectRatio: '9:16',
      codec: 'h264',
      format: 'mp4',
      fps: 60,
      bitratePreset: 'recommended',
    },
  },
];

function ensureEven(n: number): number {
  const rounded = Math.max(2, Math.round(n));
  return rounded % 2 === 0 ? rounded : rounded + 1;
}

/**
 * Computes exact even pixel dimensions for any CapCut resolution preset & aspect ratio.
 * Example: ('4k', '16:9') -> 3840 x 2160; ('4k', '9:16') -> 2160 x 3840.
 */
export function computeExportDimensions(
  resolution: VideoResolutionPreset,
  aspectRatio: VideoAspectRatio
): { width: number; height: number } {
  const shortSideMap: Record<VideoResolutionPreset, number> = {
    '480p': 480,
    '720p': 720,
    '1080p': 1080,
    '2k': 1440,
    '4k': 2160,
  };
  const s = shortSideMap[resolution] || 1080;

  switch (aspectRatio) {
    case '16:9':
      return { width: ensureEven((s * 16) / 9), height: ensureEven(s) };
    case '9:16':
      return { width: ensureEven(s), height: ensureEven((s * 16) / 9) };
    case '1:1':
      return { width: ensureEven(s), height: ensureEven(s) };
    case '4:5':
      return { width: ensureEven(s), height: ensureEven((s * 5) / 4) };
    default:
      return { width: ensureEven((s * 16) / 9), height: ensureEven(s) };
  }
}

/**
 * Computes realistic video encoding bitrate (bits per second) scaled by resolution, quality tier & fps.
 */
export function computeVideoBitrateBps(
  resolution: VideoResolutionPreset,
  preset: VideoBitratePreset,
  fps: VideoFpsOption,
  customBitrateMbps = 24
): number {
  if (preset === 'custom') {
    const clampedMbps = Math.max(2, Math.min(120, Number.isFinite(customBitrateMbps) ? customBitrateMbps : 24));
    return Math.round(clampedMbps * 1_000_000);
  }

  const baseRecommendedMbps: Record<VideoResolutionPreset, number> = {
    '480p': 3.5,
    '720p': 7.5,
    '1080p': 14,
    '2k': 24,
    '4k': 40,
  };

  const tierMult: Record<Exclude<VideoBitratePreset, 'custom'>, number> = {
    lower: 0.62,
    recommended: 1.0,
    higher: 1.48,
  };

  const fpsMult = fps >= 50 ? 1.32 : 1.0;
  const mbps = baseRecommendedMbps[resolution] * tierMult[preset] * fpsMult;
  return Math.round(mbps * 1_000_000);
}

/**
 * Estimates total output file size in bytes (video + optional AAC audio + container overhead).
 */
export function estimateExportFileSizeBytes(
  durationSec: number,
  videoBitrateBps: number,
  includeAudio: boolean,
  codec: VideoCodecOption = 'h264'
): number {
  const safeDur = Math.max(1, Number.isFinite(durationSec) ? durationSec : 1);
  // H.265 / AV1 achieve higher real-world compression efficiency at equivalent quality
  const codecEfficiency = codec === 'av1' ? 0.72 : codec === 'hevc' ? 0.78 : 1.0;
  const audioBps = includeAudio ? 192_000 : 0;
  const totalBps = videoBitrateBps * codecEfficiency + audioBps;
  return Math.round(((totalBps / 8) * safeDur) * 1.03);
}

export interface WebCodecsCandidate {
  muxerCodec: 'avc' | 'hevc' | 'av1';
  codecString: string;
  label: string;
  requestedMatched: boolean;
}

/**
 * Returns prioritized WebCodecs VideoEncoder codec strings appropriate for resolution (including Level 5.1/5.2 for 4K UHD!).
 */
export function getWebCodecsVideoCandidates(
  requestedCodec: VideoCodecOption,
  width: number,
  height: number
): WebCodecsCandidate[] {
  const isUhd = Math.max(width, height) > 2048;

  const h264Strings = isUhd
    ? ['avc1.640033', 'avc1.640034', 'avc1.4D4033', 'avc1.420033']
    : ['avc1.64002a', 'avc1.640028', 'avc1.4D4028', 'avc1.420028'];

  const hevcStrings = isUhd
    ? ['hvc1.1.6.L153.B0', 'hev1.1.6.L153.B0', 'hvc1.1.6.L150.B0', 'hev1.1.6.L150.B0']
    : ['hvc1.1.6.L123.B0', 'hev1.1.6.L123.B0', 'hvc1.1.6.L120.B0', 'hev1.1.6.L120.B0'];

  const av1Strings = isUhd
    ? ['av01.0.12M.08', 'av01.0.13M.08', 'av01.0.09M.08']
    : ['av01.0.08M.08', 'av01.0.05M.08', 'av01.0.04M.08'];

  const list: WebCodecsCandidate[] = [];

  const pushGroup = (
    muxerCodec: 'avc' | 'hevc' | 'av1',
    strings: string[],
    label: string,
    matched: boolean
  ) => {
    for (const codecString of strings) {
      list.push({ muxerCodec, codecString, label, requestedMatched: matched });
    }
  };

  if (requestedCodec === 'hevc') {
    pushGroup('hevc', hevcStrings, 'H.265 (HEVC)', true);
    pushGroup('avc', h264Strings, 'H.264 (AVC Fallback)', false);
    pushGroup('av1', av1Strings, 'AV1 (Fallback)', false);
  } else if (requestedCodec === 'av1') {
    pushGroup('av1', av1Strings, 'AV1', true);
    pushGroup('avc', h264Strings, 'H.264 (AVC Fallback)', false);
    pushGroup('hevc', hevcStrings, 'H.265 (HEVC Fallback)', false);
  } else {
    pushGroup('avc', h264Strings, 'H.264 (AVC)', true);
    pushGroup('hevc', hevcStrings, 'H.265 (HEVC Fallback)', false);
    pushGroup('av1', av1Strings, 'AV1 (Fallback)', false);
  }

  return list;
}

export function buildExportFileName(
  title: string,
  resolution: VideoResolutionPreset,
  codec: VideoCodecOption,
  format: VideoContainerFormat
): string {
  const safeBase =
    (title || 'cuttool-video')
      .trim()
      .replace(/[<>:"/\\|?*]+/g, '')
      .replace(/\s+/g, '-')
      .toLowerCase() || 'cuttool-video';
  const codecTag = codec === 'hevc' ? 'h265' : codec;
  return `${safeBase}-${resolution}-${codecTag}.${format}`;
}

export function getCodecDisplayName(codec: VideoCodecOption): string {
  switch (codec) {
    case 'hevc':
      return 'H.265 (HEVC)';
    case 'av1':
      return 'AV1';
    case 'vp9':
      return 'VP9';
    case 'h264':
    default:
      return 'H.264 (AVC)';
  }
}

export function reconcileCodecAndFormat(
  codec: VideoCodecOption,
  format: VideoContainerFormat
): { codec: VideoCodecOption; format: VideoContainerFormat } {
  if (format === 'webm' && (codec === 'h264' || codec === 'hevc')) {
    return { codec: 'vp9', format: 'webm' };
  }
  if ((format === 'mp4' || format === 'mov') && codec === 'vp9') {
    return { codec: 'h264', format };
  }
  if (format === 'mov' && codec === 'av1') {
    return { codec: 'hevc', format: 'mov' };
  }
  return { codec, format };
}
