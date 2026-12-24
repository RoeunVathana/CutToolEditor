/**
 * Compute linear gain (0..1) for an audio clip at `elapsedSec` with smooth fade-in & fade-out.
 */
export function computeFadeEnvelopeGain(
  elapsedSec: number,
  durationSec: number,
  fadeInSec = 0,
  fadeOutSec = 0
): number {
  if (durationSec <= 0 || elapsedSec < 0 || elapsedSec > durationSec) return 0;
  let gain = 1;
  if (fadeInSec > 0 && elapsedSec < fadeInSec) {
    gain = Math.min(gain, Math.max(0, elapsedSec / fadeInSec));
  }
  const remaining = durationSec - elapsedSec;
  if (fadeOutSec > 0 && remaining < fadeOutSec) {
    gain = Math.min(gain, Math.max(0, remaining / fadeOutSec));
  }
  return Number(Math.max(0, Math.min(1, gain)).toFixed(4));
}

/**
 * Compute final effective audio gain (0..1) given track mute/solo, master volume (0..100),
 * clip volume (0..100), and fade envelope.
 */
export function computeEffectiveAudioVolume(opts: {
  masterVolumePct: number;
  clipVolumePct?: number;
  muted: boolean;
  fadeGain?: number;
}): number {
  if (opts.muted) return 0;
  const master = Math.max(0, Math.min(100, opts.masterVolumePct)) / 100;
  const clip = Math.max(0, Math.min(100, opts.clipVolumePct ?? 100)) / 100;
  const fade = Math.max(0, Math.min(1, opts.fadeGain ?? 1));
  return Number(Math.max(0, Math.min(1, master * clip * fade)).toFixed(4));
}

/**
 * Lightweight browser Web Audio engine for:
 * - Unlocking audio cleanly inside a user click gesture (Chrome/Edge/Safari autoplay compliant)
 * - Pleasant built-in studio lo-fi BGM synth when starter Audio clips have no uploaded MP3
 * - Crisp synthesized Sound Effects (Whoosh, Pop, Sparkle Chime, Cinematic Riser)
 */
export class StudioAudioPreviewEngine {
  private ctx: AudioContext | null = null;
  private bgmGain: GainNode | null = null;
  private bgmOscs: OscillatorNode[] = [];
  private bgmRunning = false;
  private chordTimer: number | null = null;
  private chordStep = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock(): void {
    this.ensureContext();
  }

  /**
   * Start or update smooth ambient studio synth BGM for built-in starter audio clips.
   */
  syncSynthBgm(active: boolean, volume01: number): void {
    if (!active || volume01 <= 0.002) {
      this.stopSynthBgm();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;

    const targetGain = Math.min(0.24, volume01 * 0.22);

    if (this.bgmRunning && this.bgmGain) {
      this.bgmGain.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.06);
      return;
    }

    this.stopSynthBgm();
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.001, ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(Math.max(0.002, targetGain), ctx.currentTime + 0.18);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(920, ctx.currentTime);

    master.connect(filter);
    filter.connect(ctx.destination);

    // Warm studio synth progression (Cmaj7 -> Am7 -> Fmaj7 -> G6)
    const chords = [
      [261.63, 329.63, 392.0, 493.88],
      [220.0, 261.63, 329.63, 392.0],
      [174.61, 220.0, 261.63, 329.63],
      [196.0, 246.94, 293.66, 329.63],
    ];

    const freqs = chords[this.chordStep % chords.length];
    const oscs: OscillatorNode[] = freqs.map((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      const voiceGain = ctx.createGain();
      voiceGain.gain.setValueAtTime(idx === 0 ? 0.32 : 0.2, ctx.currentTime);
      osc.connect(voiceGain);
      voiceGain.connect(master);
      osc.start();
      return osc;
    });

    this.bgmGain = master;
    this.bgmOscs = oscs;
    this.bgmRunning = true;

    this.chordTimer = window.setInterval(() => {
      if (!this.ctx || !this.bgmRunning) return;
      this.chordStep = (this.chordStep + 1) % chords.length;
      const nextChord = chords[this.chordStep];
      this.bgmOscs.forEach((osc, idx) => {
        osc.frequency.setTargetAtTime(nextChord[idx] ?? 261.63, this.ctx!.currentTime, 0.12);
      });
    }, 2000);
  }

  stopSynthBgm(): void {
    if (this.chordTimer !== null) {
      window.clearInterval(this.chordTimer);
      this.chordTimer = null;
    }
    const ctx = this.ctx;
    if (this.bgmGain && ctx) {
      try {
        this.bgmGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.04);
      } catch {
        // ignore
      }
    }
    for (const osc of this.bgmOscs) {
      try {
        osc.stop(ctx ? ctx.currentTime + 0.06 : 0);
      } catch {
        // ignore
      }
    }
    this.bgmOscs = [];
    this.bgmGain = null;
    this.bgmRunning = false;
  }

  /**
   * Play a crisp synthesized Sound Effect on cue (Whoosh, Pop, Sparkle Chime, Cinematic Riser).
   */
  triggerSfx(label: string, volume01 = 0.7): void {
    const ctx = this.ensureContext();
    if (!ctx || volume01 <= 0.01) return;
    const now = ctx.currentTime;
    const lower = label.toLowerCase();
    const g = ctx.createGain();
    g.connect(ctx.destination);

    if (lower.includes('pop') || lower.includes('notif')) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(980, now + 0.09);
      g.gain.setValueAtTime(volume01 * 0.28, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(g);
      osc.start(now);
      osc.stop(now + 0.18);
    } else if (lower.includes('sparkle') || lower.includes('chime')) {
      [587.33, 880, 1174.66].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.07);
        const vg = ctx.createGain();
        vg.gain.setValueAtTime(volume01 * 0.18, now + i * 0.07);
        vg.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.45);
        osc.connect(vg);
        vg.connect(ctx.destination);
        osc.start(now + i * 0.07);
        osc.stop(now + i * 0.07 + 0.48);
      });
    } else if (lower.includes('riser')) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(660, now + 0.9);
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(280, now);
      filt.frequency.exponentialRampToValueAtTime(2400, now + 0.9);
      g.gain.setValueAtTime(0.002, now);
      g.gain.exponentialRampToValueAtTime(volume01 * 0.22, now + 0.85);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.98);
      osc.connect(filt);
      filt.connect(g);
      osc.start(now);
      osc.stop(now + 1.0);
    } else {
      // Whoosh transition (filtered noise sweep)
      const bufSize = Math.floor(ctx.sampleRate * 0.45);
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) ch[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filt = ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(240, now);
      filt.frequency.exponentialRampToValueAtTime(1900, now + 0.22);
      filt.frequency.exponentialRampToValueAtTime(320, now + 0.44);
      g.gain.setValueAtTime(0.002, now);
      g.gain.linearRampToValueAtTime(volume01 * 0.26, now + 0.16);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      src.connect(filt);
      filt.connect(g);
      src.start(now);
      src.stop(now + 0.46);
    }
  }

  dispose(): void {
    this.stopSynthBgm();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
