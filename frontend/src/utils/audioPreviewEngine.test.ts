import { describe, expect, it } from 'vitest';
import {
  computeEffectiveAudioVolume,
  computeFadeEnvelopeGain,
} from './audioPreviewEngine';

describe('audioPreviewEngine — fade envelopes & effective audio volume math', () => {
  it('computes smooth fade-in and fade-out gain envelopes cleanly', () => {
    expect(computeFadeEnvelopeGain(0, 10, 1, 1)).toBe(0);
    expect(computeFadeEnvelopeGain(0.5, 10, 1, 1)).toBe(0.5);
    expect(computeFadeEnvelopeGain(5, 10, 1, 1)).toBe(1);
    expect(computeFadeEnvelopeGain(9.5, 10, 1, 1)).toBe(0.5);
    expect(computeFadeEnvelopeGain(10, 10, 1, 1)).toBe(0);
  });

  it('returns 0 when muted and scales master × clip × fade accurately when active', () => {
    expect(
      computeEffectiveAudioVolume({
        masterVolumePct: 80,
        clipVolumePct: 50,
        muted: true,
        fadeGain: 1,
      })
    ).toBe(0);

    expect(
      computeEffectiveAudioVolume({
        masterVolumePct: 80,
        clipVolumePct: 50,
        muted: false,
        fadeGain: 0.5,
      })
    ).toBe(0.2);
  });
});
