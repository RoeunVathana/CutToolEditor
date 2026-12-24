import { describe, expect, it } from 'vitest';
import {
  buildExportFileName,
  computeExportDimensions,
  computeVideoBitrateBps,
  estimateExportFileSizeBytes,
  getWebCodecsVideoCandidates,
  reconcileCodecAndFormat,
} from './videoExportPresets';

describe('videoExportPresets', () => {
  it('computes exact even pixel dimensions up to 4K UHD across all aspect ratios', () => {
    expect(computeExportDimensions('4k', '16:9')).toEqual({ width: 3840, height: 2160 });
    expect(computeExportDimensions('4k', '9:16')).toEqual({ width: 2160, height: 3840 });
    expect(computeExportDimensions('4k', '1:1')).toEqual({ width: 2160, height: 2160 });
    expect(computeExportDimensions('4k', '4:5')).toEqual({ width: 2160, height: 2700 });
    expect(computeExportDimensions('2k', '16:9')).toEqual({ width: 2560, height: 1440 });
    expect(computeExportDimensions('1080p', '16:9')).toEqual({ width: 1920, height: 1080 });
    expect(computeExportDimensions('720p', '16:9')).toEqual({ width: 1280, height: 720 });
    expect(computeExportDimensions('480p', '16:9')).toEqual({ width: 854, height: 480 });
  });

  it('scales video bitrate and file size estimates sensibly for 4K 60fps & H.265/H.264', () => {
    const bps4k30 = computeVideoBitrateBps('4k', 'recommended', 30);
    const bps4k60 = computeVideoBitrateBps('4k', 'recommended', 60);
    const bps1080 = computeVideoBitrateBps('1080p', 'recommended', 30);
    expect(bps4k30).toBe(40_000_000);
    expect(bps4k60).toBeGreaterThan(bps4k30);
    expect(bps4k30).toBeGreaterThan(bps1080);

    const estH264 = estimateExportFileSizeBytes(10, bps4k30, true, 'h264');
    const estHevc = estimateExportFileSizeBytes(10, bps4k30, true, 'hevc');
    expect(estHevc).toBeLessThan(estH264);
    expect(estH264).toBeGreaterThan(40_000_000);
  });

  it('selects Level 5.1/5.2 codec strings for 4K H.265/H.264 and builds clean filenames', () => {
    const hevc4k = getWebCodecsVideoCandidates('hevc', 3840, 2160);
    expect(hevc4k[0].muxerCodec).toBe('hevc');
    expect(hevc4k[0].codecString).toContain('L153');
    expect(hevc4k.some((c) => c.muxerCodec === 'avc' && c.codecString === 'avc1.640033')).toBe(true);

    const h2644k = getWebCodecsVideoCandidates('h264', 3840, 2160);
    expect(h2644k[0].muxerCodec).toBe('avc');
    expect(h2644k[0].codecString).toBe('avc1.640033');

    expect(buildExportFileName('My School Promo', '4k', 'hevc', 'mp4')).toBe('my-school-promo-4k-h265.mp4');
    expect(reconcileCodecAndFormat('hevc', 'webm')).toEqual({ codec: 'vp9', format: 'webm' });
    expect(reconcileCodecAndFormat('vp9', 'mp4')).toEqual({ codec: 'h264', format: 'mp4' });
  });
});
