import type { VideoAspectRatio, VideoClip } from '../types/studio';
import { SAMPLE_PORTRAIT_SVG, SAMPLE_SERUM_SVG, SAMPLE_SNEAKER_SVG } from '../data/presets';

export type MediaBinKind = 'video' | 'image' | 'audio';

export interface MediaBinItem {
  id: string;
  name: string;
  kind: MediaBinKind;
  mediaUrl?: string;
  thumbnailSrc?: string;
  durationSec: number;
  width?: number;
  height?: number;
  fileSizeBytes?: number;
  isStock?: boolean;
  stockCategory?: 'Intro' | 'Background' | 'Product' | 'Minimal';
}

export type MediaPlacementMode = 'append' | 'playhead' | 'overlay' | 'extract-audio' | 'drop';

export interface AddMediaOptions {
  mode: MediaPlacementMode;
  playheadSec?: number;
  dropStartSec?: number;
  targetTrack?: VideoClip['track'];
  addTransition?: boolean;
}

function makeStockSvg(svgBody: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360">${svgBody}</svg>`
  )}`;
}

export const CAPCUT_STOCK_LIBRARY: MediaBinItem[] = [
  {
    id: 'stock-countdown',
    name: 'Countdown 3-2-1',
    kind: 'image',
    durationSec: 3.0,
    width: 1280,
    height: 720,
    isStock: true,
    stockCategory: 'Intro',
    thumbnailSrc: makeStockSvg(`
      <defs><radialGradient id="g" cx="50%" cy="50%" r="60%"><stop offset="0%" stop-color="#1e293b"/><stop offset="100%" stop-color="#050810"/></radialGradient></defs>
      <rect width="640" height="360" fill="url(#g)"/>
      <circle cx="320" cy="180" r="108" fill="none" stroke="#9AF2C1" stroke-width="5" stroke-dasharray="18 10" opacity="0.85"/>
      <circle cx="320" cy="180" r="82" fill="none" stroke="#BCA6FF" stroke-width="2" opacity="0.65"/>
      <line x1="320" y1="20" x2="320" y2="340" stroke="#ffffff" stroke-opacity="0.12"/>
      <line x1="60" y1="180" x2="580" y2="180" stroke="#ffffff" stroke-opacity="0.12"/>
      <text x="320" y="216" text-anchor="middle" font-family="sans-serif" font-size="112" font-weight="800" fill="#FFFFFF">3</text>
    `),
  },
  {
    id: 'stock-black-intro',
    name: 'Cinema Black',
    kind: 'image',
    durationSec: 3.0,
    width: 1280,
    height: 720,
    isStock: true,
    stockCategory: 'Minimal',
    thumbnailSrc: makeStockSvg(`
      <rect width="640" height="360" fill="#06080D"/>
      <text x="320" y="186" text-anchor="middle" font-family="sans-serif" font-size="22" font-weight="700" letter-spacing="8" fill="#475569">CINEMA BLACK</text>
    `),
  },
  {
    id: 'stock-aurora-bg',
    name: 'Aurora Gradient',
    kind: 'image',
    durationSec: 4.0,
    width: 1280,
    height: 720,
    isStock: true,
    stockCategory: 'Background',
    thumbnailSrc: makeStockSvg(`
      <defs>
        <linearGradient id="a1" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#0F172A"/>
          <stop offset="48%" stop-color="#312E81"/>
          <stop offset="100%" stop-color="#0D9488"/>
        </linearGradient>
      </defs>
      <rect width="640" height="360" fill="url(#a1)"/>
      <circle cx="170" cy="110" r="140" fill="#9AF2C1" opacity="0.22"/>
      <circle cx="490" cy="240" r="160" fill="#BCA6FF" opacity="0.26"/>
    `),
  },
  {
    id: 'stock-neon-grid',
    name: 'Neon Cyber Grid',
    kind: 'image',
    durationSec: 4.0,
    width: 1280,
    height: 720,
    isStock: true,
    stockCategory: 'Background',
    thumbnailSrc: makeStockSvg(`
      <defs><linearGradient id="ng" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#09071A"/><stop offset="60%" stop-color="#2E1065"/><stop offset="100%" stop-color="#EC4899"/></linearGradient></defs>
      <rect width="640" height="360" fill="url(#ng)"/>
      <circle cx="320" cy="168" r="76" fill="#F472B6" opacity="0.85"/>
      <path d="M0 230 H640 M0 265 H640 M0 305 H640 M120 220 L20 360 M240 220 L190 360 M320 220 L320 360 M400 220 L450 360 M520 220 L620 360" stroke="#38BDF8" stroke-width="2" opacity="0.72"/>
    `),
  },
  {
    id: 'stock-sunset',
    name: 'Golden Sunset',
    kind: 'image',
    durationSec: 4.0,
    width: 1280,
    height: 720,
    isStock: true,
    stockCategory: 'Background',
    thumbnailSrc: makeStockSvg(`
      <defs><linearGradient id="ss" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FB7185"/><stop offset="52%" stop-color="#F59E0B"/><stop offset="100%" stop-color="#4C1D95"/></linearGradient></defs>
      <rect width="640" height="360" fill="url(#ss)"/>
      <circle cx="200" cy="140" r="80" fill="#FEF08A" opacity="0.35"/>
      <circle cx="460" cy="210" r="110" fill="#F43F5E" opacity="0.28"/>
    `),
  },
  {
    id: 'stock-sneaker',
    name: 'Sneaker Showcase',
    kind: 'image',
    durationSec: 4.5,
    width: 1080,
    height: 1080,
    isStock: true,
    stockCategory: 'Product',
    thumbnailSrc: SAMPLE_SNEAKER_SVG,
  },
  {
    id: 'stock-serum',
    name: 'Luxury Product',
    kind: 'image',
    durationSec: 4.5,
    width: 1080,
    height: 1080,
    isStock: true,
    stockCategory: 'Product',
    thumbnailSrc: SAMPLE_SERUM_SVG,
  },
  {
    id: 'stock-portrait',
    name: 'Studio Portrait',
    kind: 'image',
    durationSec: 4.5,
    width: 1080,
    height: 1350,
    isStock: true,
    stockCategory: 'Product',
    thumbnailSrc: SAMPLE_PORTRAIT_SVG,
  },
];

export function detectBestAspectRatio(width?: number, height?: number): VideoAspectRatio {
  if (!width || !height || width <= 0 || height <= 0) return '16:9';
  const ratio = width / height;
  if (ratio <= 0.72) return '9:16';
  if (ratio <= 0.88) return '4:5';
  if (ratio <= 1.15) return '1:1';
  return '16:9';
}

export function formatResolutionBadge(width?: number, height?: number): string {
  if (!width || !height) return '';
  const shortSide = Math.min(width, height);
  if (shortSide >= 2160) return '4K';
  if (shortSide >= 1080) return '1080p';
  if (shortSide >= 720) return '720p';
  return `${width}×${height}`;
}

export function buildClipFromMediaBinItem(
  existingClips: VideoClip[],
  item: MediaBinItem,
  options: AddMediaOptions
): VideoClip {
  const cleanLabel = item.name.replace(/\.[^.]+$/, '') || item.name;
  const uid = `clip-bin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  let track: VideoClip['track'];
  if (options.mode === 'extract-audio') {
    track = 'audio';
  } else if (options.mode === 'overlay') {
    track = 'text';
  } else if (options.targetTrack) {
    track = options.targetTrack;
  } else {
    track = item.kind === 'audio' ? 'audio' : 'video';
  }

  const existingEnd = existingClips
    .filter((c) => c.track === track)
    .reduce((max, c) => Math.max(max, c.startSec + c.durationSec), 0);

  let startSec = existingEnd;
  if (options.mode === 'drop' && typeof options.dropStartSec === 'number') {
    startSec = Math.max(0, options.dropStartSec);
  } else if (options.mode === 'playhead' || options.mode === 'overlay') {
    startSec = Math.max(0, options.playheadSec ?? existingEnd);
  } else if (options.mode === 'extract-audio') {
    startSec = Math.max(0, options.playheadSec ?? 0);
  }
  startSec = Number(startSec.toFixed(1));

  if (track === 'text') {
    // Picture-in-Picture (PIP) Video or Image Overlay on Overlay track
    return {
      id: uid,
      name: `${cleanLabel} (PIP)`,
      track: 'text',
      startSec,
      durationSec: Number(Math.max(1, item.durationSec).toFixed(1)),
      sourceStartSec: 0,
      sourceDurationSec: item.durationSec,
      color: '#ec4899',
      label: cleanLabel,
      mediaUrl: item.kind === 'video' ? item.mediaUrl : undefined,
      overlaySrc: item.kind === 'image' ? item.thumbnailSrc || item.mediaUrl : undefined,
      thumbnailSrc: item.thumbnailSrc,
      overlayPlacement: 'top-right',
      overlayScale: 1,
      overlayAnimation: 'pop',
      speed: 1,
      volume: 80,
    };
  }

  if (track === 'audio') {
    return {
      id: uid,
      name: options.mode === 'extract-audio' ? `${cleanLabel} (Audio)` : item.name,
      track: 'audio',
      startSec,
      durationSec: Number(Math.max(1, item.durationSec).toFixed(1)),
      sourceStartSec: 0,
      sourceDurationSec: item.durationSec,
      color: '#10b981',
      label: options.mode === 'extract-audio' ? `${cleanLabel} Audio` : cleanLabel,
      mediaUrl: item.mediaUrl,
      speed: 1,
      volume: 100,
    };
  }

  // Main Video Track clip
  const hasPrevVideo = existingClips.some((c) => c.track === 'video');
  return {
    id: uid,
    name: item.name,
    track: 'video',
    startSec,
    durationSec: Number(Math.max(0.5, item.durationSec).toFixed(1)),
    sourceStartSec: 0,
    sourceDurationSec: item.kind === 'video' ? item.durationSec : undefined,
    transition: options.addTransition && hasPrevVideo ? 'dissolve' : 'none',
    transitionDurationSec: options.addTransition && hasPrevVideo ? 0.5 : undefined,
    color: '#6366f1',
    label: cleanLabel,
    mediaUrl: item.kind === 'video' ? item.mediaUrl : undefined,
    thumbnailSrc: item.thumbnailSrc,
    videoFit: 'contain',
    speed: 1,
    volume: 100,
  };
}

export function batchAppendMediaItemsToTimeline(
  existingClips: VideoClip[],
  items: MediaBinItem[],
  addCrossfade = true
): VideoClip[] {
  let working = [...existingClips];
  for (const item of items) {
    const next = buildClipFromMediaBinItem(working, item, {
      mode: 'append',
      addTransition: addCrossfade,
    });
    working = [...working, next];
  }
  return working;
}
