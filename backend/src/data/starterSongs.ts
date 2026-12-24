import fs from 'fs';
import path from 'path';

export interface StarterSongItem {
  id: string;
  title: string;
  artist: string;
  category: string;
  tags: string;
  durationSec: number;
  mimeType: string;
  fileName: string;
  coverUrl: string;
  isSfx: boolean;
  notesHz: number[];
  bpm: number;
  wave: 'sine' | 'triangle' | 'warm';
}

function makeCoverSvg(c1: string, c2: string, emojiLabel: string, accent: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${c1}"/>
        <stop offset="100%" stop-color="${c2}"/>
      </linearGradient>
    </defs>
    <rect width="120" height="120" rx="22" fill="url(#g)"/>
    <circle cx="88" cy="30" r="24" fill="${accent}" fill-opacity="0.28"/>
    <circle cx="30" cy="96" r="28" fill="#000000" fill-opacity="0.22"/>
    <text x="60" y="70" text-anchor="middle" font-family="system-ui,sans-serif" font-weight="800" font-size="34" fill="#FFFFFF">${emojiLabel}</text>
  </svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
}

export const STARTER_STUDIO_SONGS: StarterSongItem[] = [
  {
    id: 'song-starter-aurora-vlog',
    title: 'Aurora Morning Vlog',
    artist: 'CutTool Beats',
    category: 'vlog',
    tags: 'vlog,upbeat,bright,morning,happy',
    durationSec: 12,
    mimeType: 'audio/wav',
    fileName: 'starter-aurora-vlog.wav',
    coverUrl: makeCoverSvg('#10B981', '#0EA5E9', '☀', '#9AF2C1'),
    isSfx: false,
    notesHz: [261.63, 329.63, 392.0, 523.25, 440.0, 392.0, 329.63, 293.66],
    bpm: 118,
    wave: 'warm',
  },
  {
    id: 'song-starter-neon-phonk',
    title: 'Midnight Drift Phonk',
    artist: 'Obsidian Bass',
    category: 'phonk',
    tags: 'phonk,drift,bass,edit,viral,tiktok',
    durationSec: 12,
    mimeType: 'audio/wav',
    fileName: 'starter-neon-phonk.wav',
    coverUrl: makeCoverSvg('#6D28D9', '#EC4899', '⚡', '#F472B6'),
    isSfx: false,
    notesHz: [146.83, 174.61, 146.83, 220.0, 196.0, 174.61, 164.81, 146.83],
    bpm: 136,
    wave: 'triangle',
  },
  {
    id: 'song-starter-velvet-chill',
    title: 'Velvet Lo-Fi Chill',
    artist: 'Studio LoFi',
    category: 'chill',
    tags: 'chill,lofi,study,calm,aesthetic',
    durationSec: 12,
    mimeType: 'audio/wav',
    fileName: 'starter-velvet-chill.wav',
    coverUrl: makeCoverSvg('#1E3A8A', '#7C3AED', '☾', '#BCA6FF'),
    isSfx: false,
    notesHz: [220.0, 261.63, 329.63, 392.0, 349.23, 329.63, 293.66, 261.63],
    bpm: 86,
    wave: 'sine',
  },
  {
    id: 'song-starter-golden-cinema',
    title: 'Golden Horizon Promo',
    artist: 'Atelier Score',
    category: 'cinematic',
    tags: 'cinematic,promo,epic,commercial,brand',
    durationSec: 12,
    mimeType: 'audio/wav',
    fileName: 'starter-golden-cinema.wav',
    coverUrl: makeCoverSvg('#B45309', '#F59E0B', '★', '#FDE68A'),
    isSfx: false,
    notesHz: [196.0, 246.94, 293.66, 392.0, 369.99, 293.66, 246.94, 196.0],
    bpm: 102,
    wave: 'warm',
  },
  {
    id: 'song-starter-rose-dream',
    title: 'Sakura Dream Piano',
    artist: 'Lumiere Keys',
    category: 'romantic',
    tags: 'romantic,love,dreamy,wedding,beauty',
    durationSec: 12,
    mimeType: 'audio/wav',
    fileName: 'starter-rose-dream.wav',
    coverUrl: makeCoverSvg('#BE185D', '#FB7185', '♥', '#FBCFE8'),
    isSfx: false,
    notesHz: [293.66, 369.99, 440.0, 587.33, 493.88, 440.0, 369.99, 329.63],
    bpm: 92,
    wave: 'sine',
  },
  {
    id: 'song-starter-holiday-bells',
    title: 'Winter Sparkle Bells',
    artist: 'Festive Audio',
    category: 'holiday',
    tags: 'christmas,new year,holiday,festive,celebration',
    durationSec: 10,
    mimeType: 'audio/wav',
    fileName: 'starter-holiday-bells.wav',
    coverUrl: makeCoverSvg('#047857', '#DC2626', '❄', '#A7F3D0'),
    isSfx: false,
    notesHz: [523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25, 392.0],
    bpm: 124,
    wave: 'sine',
  },
  {
    id: 'song-starter-pop-pulse',
    title: 'Emerald Pop Bounce',
    artist: 'CutTool Hits',
    category: 'pop',
    tags: 'pop,trending,dance,fashion,product',
    durationSec: 12,
    mimeType: 'audio/wav',
    fileName: 'starter-pop-pulse.wav',
    coverUrl: makeCoverSvg('#059669', '#8B5CF6', '♫', '#9AF2C1'),
    isSfx: false,
    notesHz: [329.63, 392.0, 440.0, 523.25, 493.88, 440.0, 392.0, 329.63],
    bpm: 122,
    wave: 'warm',
  },
  {
    id: 'sfx-starter-whoosh-hit',
    title: 'Cinema Whoosh Impact',
    artist: 'CutTool SFX',
    category: 'sfx',
    tags: 'sfx,whoosh,transition,impact,cut',
    durationSec: 2,
    mimeType: 'audio/wav',
    fileName: 'starter-whoosh-sfx.wav',
    coverUrl: makeCoverSvg('#0284C7', '#06B6D4', '✦', '#BAE6FD'),
    isSfx: true,
    notesHz: [180, 420],
    bpm: 120,
    wave: 'triangle',
  },
];

function synthesizeStarterWavBuffer(song: StarterSongItem): Buffer {
  const sampleRate = 16000;
  const numSamples = Math.floor(sampleRate * song.durationSec);
  const dataBytes = numSamples * 2;
  const buf = Buffer.alloc(44 + dataBytes);

  // Standard 16-bit PCM mono WAV header
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataBytes, 40);

  const beatSec = 60 / song.bpm;
  for (let i = 0; i < numSamples; i += 1) {
    const t = i / sampleRate;
    let sample = 0;

    if (song.isSfx) {
      const p = t / song.durationSec;
      const sweepFreq = 120 + Math.sin(p * Math.PI) * 520;
      const env = Math.sin(p * Math.PI) * Math.exp(-p * 1.4);
      const noise = (Math.sin(i * 12.9898) * 43758.5453) % 1;
      sample = (Math.sin(2 * Math.PI * sweepFreq * t) * 0.55 + (noise - 0.5) * 0.3) * env * 0.65;
    } else {
      const stepIdx = Math.floor(t / beatSec) % song.notesHz.length;
      const localT = t % beatSec;
      const freq = song.notesHz[stepIdx] ?? 261.63;
      const bassFreq = freq * 0.5;
      const env = Math.min(1, localT / 0.03) * Math.exp(-localT * 2.1);

      let tone = Math.sin(2 * Math.PI * freq * t);
      if (song.wave === 'warm') {
        tone = tone * 0.65 + Math.sin(2 * Math.PI * freq * 1.5 * t) * 0.22 + Math.sin(2 * Math.PI * freq * 2 * t) * 0.13;
      } else if (song.wave === 'triangle') {
        tone = (2 / Math.PI) * Math.asin(Math.sin(2 * Math.PI * freq * t));
      }

      const bassEnv = Math.exp(-localT * 5.2);
      const bass = Math.sin(2 * Math.PI * bassFreq * t) * bassEnv * 0.38;
      const kickEnv = Math.exp(-localT * 18);
      const kick = Math.sin(2 * Math.PI * (60 + 90 * kickEnv) * localT) * kickEnv * 0.26;
      const fadeOut = t > song.durationSec - 0.6 ? Math.max(0, (song.durationSec - t) / 0.6) : 1;

      sample = (tone * env * 0.42 + bass + kick) * fadeOut;
    }

    const clamped = Math.max(-0.95, Math.min(0.95, sample));
    buf.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }

  return buf;
}

export function getAudioUploadDir(): string {
  const dir = path.resolve(process.cwd(), 'uploads', 'audio');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function ensureStarterAudioFiles(): void {
  const dir = getAudioUploadDir();
  for (const song of STARTER_STUDIO_SONGS) {
    const filePath = path.join(dir, song.fileName);
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, synthesizeStarterWavBuffer(song));
    }
  }
}
