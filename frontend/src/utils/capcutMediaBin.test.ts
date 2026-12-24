import { describe, expect, it } from 'vitest';
import {
  CAPCUT_STOCK_LIBRARY,
  batchAppendMediaItemsToTimeline,
  buildClipFromMediaBinItem,
  detectBestAspectRatio,
  formatResolutionBadge,
  type MediaBinItem,
} from './capcutMediaBin';

const sampleVideo: MediaBinItem = {
  id: 'bin-v1',
  name: 'promo-clip.mp4',
  kind: 'video',
  mediaUrl: 'blob:promo',
  thumbnailSrc: 'data:image/jpeg;base64,thumb',
  durationSec: 6.5,
  width: 1080,
  height: 1920,
};

const samplePhoto: MediaBinItem = {
  id: 'bin-img1',
  name: 'product.png',
  kind: 'image',
  thumbnailSrc: 'data:image/png;base64,img',
  durationSec: 4.0,
  width: 1920,
  height: 1080,
};

describe('capcutMediaBin (CapCut Local Media Pool & Timeline Drop Engine)', () => {
  it('auto-detects portrait 9:16, 4:5, square 1:1, and landscape 16:9 aspect ratios', () => {
    expect(detectBestAspectRatio(1080, 1920)).toBe('9:16');
    expect(detectBestAspectRatio(1080, 1350)).toBe('4:5');
    expect(detectBestAspectRatio(1080, 1080)).toBe('1:1');
    expect(detectBestAspectRatio(1920, 1080)).toBe('16:9');
    expect(formatResolutionBadge(1920, 1080)).toBe('1080p');
    expect(formatResolutionBadge(3840, 2160)).toBe('4K');
  });

  it('appends multiple videos sequentially with zero gaps and smooth crossfades', () => {
    const result = batchAppendMediaItemsToTimeline([], [sampleVideo, samplePhoto], true);
    expect(result).toHaveLength(2);
    expect(result[0].startSec).toBe(0);
    expect(result[0].durationSec).toBe(6.5);
    expect(result[0].transition).toBe('none');
    expect(result[1].startSec).toBe(6.5);
    expect(result[1].transition).toBe('dissolve');
  });

  it('supports PIP Overlay placement, Audio Extraction, and exact Drop timestamp', () => {
    const pipClip = buildClipFromMediaBinItem([], sampleVideo, {
      mode: 'overlay',
      playheadSec: 2.4,
    });
    expect(pipClip.track).toBe('text');
    expect(pipClip.startSec).toBe(2.4);
    expect(pipClip.mediaUrl).toBe('blob:promo');

    const extractedAudio = buildClipFromMediaBinItem([], sampleVideo, {
      mode: 'extract-audio',
      playheadSec: 1.0,
    });
    expect(extractedAudio.track).toBe('audio');
    expect(extractedAudio.startSec).toBe(1.0);

    const droppedClip = buildClipFromMediaBinItem([], samplePhoto, {
      mode: 'drop',
      dropStartSec: 4.8,
      targetTrack: 'video',
    });
    expect(droppedClip.track).toBe('video');
    expect(droppedClip.startSec).toBe(4.8);
    expect(CAPCUT_STOCK_LIBRARY.length).toBeGreaterThanOrEqual(8);
  });
});
