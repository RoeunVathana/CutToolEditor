import { describe, expect, it } from 'vitest';
import { DEFAULT_SCHOOL_PROMO_EDITOR_STATE } from '../types/editor';
import { buildWavMixBuffer, encodePcmToWav, parseSubtitles } from './subtitleParser';

describe('Subtitle Parser (SRT & VTT) and WAV Audio Export', () => {
  it('parses standard SRT subtitle cues accurately', () => {
    const srt = `1
00:00:00,500 --> 00:00:03,250
Welcome to Creative Studio CutTool!

2
00:00:04,000 --> 00:00:07,500
Design graphics & edit video fast.
`;
    const cues = parseSubtitles(srt);
    expect(cues).toHaveLength(2);
    expect(cues[0]).toEqual({
      startSec: 0.5,
      durationSec: 2.75,
      text: 'Welcome to Creative Studio CutTool!',
    });
    expect(cues[1].startSec).toBe(4);
    expect(cues[1].durationSec).toBe(3.5);
  });

  it('parses WebVTT cues including short MM:SS.mmm timestamps and strips HTML tags', () => {
    const vtt = `WEBVTT

00:01.000 --> 00:03.500 align:center
<b>Enroll</b> today for Fall 2026!
`;
    const cues = parseSubtitles(vtt);
    expect(cues).toHaveLength(1);
    expect(cues[0].startSec).toBe(1);
    expect(cues[0].durationSec).toBe(2.5);
    expect(cues[0].text).toBe('Enroll today for Fall 2026!');
  });

  it('encodes valid RIFF/WAVE headers for WAV audio export', () => {
    const bytes = encodePcmToWav(new Float32Array([0, 0.5, -0.5, 0]), 22050);
    expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('RIFF');
    expect(String.fromCharCode(...bytes.slice(8, 12))).toBe('WAVE');
    expect(bytes.length).toBe(44 + 8);
  });

  it('produces silence in WAV mix when both voiceover and background music are muted', () => {
    const muted = buildWavMixBuffer(
      {
        ...DEFAULT_SCHOOL_PROMO_EDITOR_STATE,
        voiceoverMuted: true,
        backgroundMusicMuted: true,
      },
      1,
      8000
    );
    const dataBytes = muted.slice(44);
    const nonZero = dataBytes.some((b) => b !== 0);
    expect(nonZero).toBe(false);
  });
});
