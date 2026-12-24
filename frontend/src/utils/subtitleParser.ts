import type { EditorState } from '../types/editor';
import type { VideoClip } from '../types/studio';

export interface ParsedSubtitleCue {
  startSec: number;
  durationSec: number;
  text: string;
}

function parseTimestampToSec(raw: string): number | null {
  const cleaned = raw.trim().replace(',', '.');
  const parts = cleaned.split(':');
  if (parts.length === 3) {
    const h = Number(parts[0]);
    const m = Number(parts[1]);
    const s = Number(parts[2]);
    if ([h, m, s].some((n) => Number.isNaN(n))) return null;
    return Number((h * 3600 + m * 60 + s).toFixed(2));
  }
  if (parts.length === 2) {
    const m = Number(parts[0]);
    const s = Number(parts[1]);
    if ([m, s].some((n) => Number.isNaN(n))) return null;
    return Number((m * 60 + s).toFixed(2));
  }
  return null;
}

/**
 * Parses standard .SRT and .VTT subtitle files into caption timeline cues.
 */
export function parseSubtitles(content: string): ParsedSubtitleCue[] {
  const normalized = content.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const blocks = normalized
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  const cues: ParsedSubtitleCue[] = [];
  for (const block of blocks) {
    if (block.startsWith('WEBVTT') || block.startsWith('NOTE')) continue;
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    const timeIdx = lines.findIndex((l) => l.includes('-->'));
    if (timeIdx === -1) continue;

    const [startRaw, endRawWithSettings] = lines[timeIdx].split('-->');
    const endRaw = (endRawWithSettings || '').trim().split(/\s+/)[0];
    const startSec = parseTimestampToSec(startRaw);
    const endSec = parseTimestampToSec(endRaw);
    if (startSec === null || endSec === null || endSec <= startSec) continue;

    const text = lines
      .slice(timeIdx + 1)
      .join(' ')
      .replace(/<[^>]+>/g, '')
      .trim();
    if (!text) continue;

    cues.push({
      startSec,
      durationSec: Number(Math.max(0.4, endSec - startSec).toFixed(2)),
      text,
    });
  }
  return cues;
}

/**
 * Encodes mono Float32 PCM samples (-1..1) into a standard 16-bit PCM RIFF/WAVE byte buffer.
 */
export function encodePcmToWav(samples: Float32Array, sampleRate = 22050): Uint8Array {
  const numChannels = 1;
  const bitsPerSample = 16;
  const bytesPerSample = bitsPerSample / 8;
  const dataSize = samples.length * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // AudioFormat = PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
  view.setUint16(32, numChannels * bytesPerSample, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return new Uint8Array(buffer);
}

/**
 * Synthesizes a clean studio preview mix WAV reflecting current Voiceover & BGM gains, mutes, and fades.
 */
export function buildWavMixBuffer(
  editorState: EditorState,
  durationSec = 6,
  sampleRate = 22050
): Uint8Array {
  const clampedDur = Math.max(1, Math.min(30, durationSec));
  const totalSamples = Math.floor(clampedDur * sampleRate);
  const samples = new Float32Array(totalSamples);

  const voGain = editorState.voiceoverMuted ? 0 : (editorState.voiceoverVolume / 100) * 0.28;
  const bgmGain = editorState.backgroundMusicMuted
    ? 0
    : (editorState.backgroundMusicVolume / 100) * 0.22;
  const fadeInSamples = Math.max(1, Math.floor(editorState.fadeInSec * sampleRate));
  const fadeOutSamples = Math.max(1, Math.floor(editorState.fadeOutSec * sampleRate));

  // Warm chord progression frequencies (C major 7 ambient pad + subtle voiceover cadence pulse)
  const chord = [261.63, 329.63, 392.0, 493.88];

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    let env = 1;
    if (i < fadeInSamples) env *= i / fadeInSamples;
    if (i > totalSamples - fadeOutSamples) env *= Math.max(0, (totalSamples - i) / fadeOutSamples);

    let bgm = 0;
    for (let c = 0; c < chord.length; c++) {
      bgm += Math.sin(2 * Math.PI * chord[c] * t) * 0.25;
    }

    // Gentle voiceover formant-like marker wave
    const voGate = Math.sin(2 * Math.PI * 1.2 * t) > -0.2 ? 1 : 0.15;
    const vo = (Math.sin(2 * Math.PI * 185 * t) * 0.6 + Math.sin(2 * Math.PI * 370 * t) * 0.4) * voGate;

    samples[i] = (bgm * bgmGain + vo * voGain) * env;
  }

  return encodePcmToWav(samples, sampleRate);
}

function formatSrtTimecode(totalSec: number): string {
  const safe = Math.max(0, Number.isFinite(totalSec) ? totalSec : 0);
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

/**
 * Exports caption track clips into standard UTF-8 SubRip (.SRT) format.
 */
export function exportClipsToSrt(clips: VideoClip[]): string {
  const captionClips = clips
    .filter((c) => c.track === 'caption' && (c.label || c.name).trim())
    .sort((a, b) => a.startSec - b.startSec);

  return captionClips
    .map((clip, idx) => {
      const start = formatSrtTimecode(clip.startSec);
      const end = formatSrtTimecode(clip.startSec + Math.max(0.4, clip.durationSec));
      const text = (clip.label || clip.name).trim();
      return `${idx + 1}\n${start} --> ${end}\n${text}`;
    })
    .join('\n\n');
}
