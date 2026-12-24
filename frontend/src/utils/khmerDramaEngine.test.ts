import { describe, expect, it } from 'vitest';
import {
  buildFfmpegRenderArgs,
  computeAudioDurationFit,
  parseDramaSubtitleFile,
  SAMPLE_DRAMA_SEGMENTS,
  serializeDramaToAss,
  serializeDramaToSrt,
  serializeDramaToVtt,
  validateKhmerSegment,
  verifyZeroDriftTimecodeMap,
} from './khmerDramaEngine';

describe('khmerDramaEngine', () => {
  it('parses SRT and preserves exact integer millisecond timestamps on round-trip', () => {
    const rawSrt = [
      '1',
      '00:00:01,000 --> 00:00:03,500',
      '老板，这份合同三千万！',
      '',
      '2',
      '00:00:04,250 --> 00:00:07,800',
      '林凡，快签字吧。',
    ].join('\n');

    const parsed = parseDramaSubtitleFile(rawSrt);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].start_ms).toBe(1000);
    expect(parsed[0].end_ms).toBe(3500);
    expect(parsed[1].start_ms).toBe(4250);
    expect(parsed[1].end_ms).toBe(7800);

    parsed[0].translated_text = 'ថៅកែ កិច្ចសន្យានេះមានតម្លៃសាមសិបលាន!';
    parsed[1].translated_text = 'លីន ហ្វាន សូមចុះហត្ថលេខាឲ្យលឿន។';

    const outSrt = serializeDramaToSrt(parsed, true);
    expect(outSrt).toContain('00:00:01,000 --> 00:00:03,500');
    expect(outSrt).toContain('00:00:04,250 --> 00:00:07,800');
    expect(outSrt).toContain('សាមសិបលាន');

    const outVtt = serializeDramaToVtt(parsed, true);
    expect(outVtt.startsWith('WEBVTT')).toBe(true);
    expect(outVtt).toContain('00:00:01.000 --> 00:00:03.500');

    const outAss = serializeDramaToAss(parsed, 'Test Drama', true);
    expect(outAss).toContain('Noto Sans Khmer');
    expect(outAss).toContain('Dialogue: 0,0:00:01.00,0:00:03.50');
  });

  it('enforces strict Khmer validation gate and zero-drift ID checks', () => {
    expect(validateKhmerSegment('老板，这份合同三千万！', 'ថៅកែ កិច្ចសន្យានេះមានតម្លៃសាមសិបលាន!').valid).toBe(true);
    expect(validateKhmerSegment('老板，这份合同三千万！', 'ថៅកែ បីសិបលាន!').valid).toBe(false);
    expect(validateKhmerSegment('林凡', '林凡 លីន ហ្វាន').valid).toBe(false);
    expect(validateKhmerSegment('你好', 'สวัสดี').valid).toBe(false);

    const driftOk = verifyZeroDriftTimecodeMap(SAMPLE_DRAMA_SEGMENTS, [1, 2, 3, 4]);
    expect(driftOk.valid).toBe(true);

    const driftBad = verifyZeroDriftTimecodeMap(SAMPLE_DRAMA_SEGMENTS, [1, 2, 2]);
    expect(driftBad.valid).toBe(false);
    expect(driftBad.missingIds).toEqual([3, 4]);
    expect(driftBad.duplicateIds).toEqual([2]);
  });

  it('computes safe atempo duration fit and builds injection-free FFmpeg arg arrays', () => {
    expect(computeAudioDurationFit(3000, 3050).mode).toBe('exact');
    expect(computeAudioDurationFit(4000, 2500)).toEqual({ mode: 'pad_silence', atempo: 1, padMs: 1500 });
    expect(computeAudioDurationFit(3000, 4200)).toEqual({ mode: 'speedup', atempo: 1.4, padMs: 0 });
    expect(computeAudioDurationFit(2000, 5000).mode).toBe('needs_review');

    const args = buildFfmpegRenderArgs({
      inputVideoPath: 'D:\\media\\ep01.mp4',
      outputPath: 'D:\\out\\ep01_kh.mp4',
      encoder: 'h264_nvenc',
      aspectRatio: '9:16',
    });
    expect(args).toContain('h264_nvenc');
    expect(args).toContain('-movflags');
    expect(args.join(' ')).toContain('setsar=1');
  });
});
