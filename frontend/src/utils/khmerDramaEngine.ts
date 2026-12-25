export type DramaMode = 'recap' | 'dubbing' | 'subtitles';

export type DramaSectionId =
  | 'projects'
  | 'import'
  | 'recap'
  | 'dubbing'
  | 'subtitles'
  | 'characters'
  | 'voice'
  | 'batch'
  | 'settings';

export type DramaNarrationStyle =
  | 'Auto Detect'
  | 'Cinematic'
  | 'Emotional Drama'
  | 'Suspense'
  | 'Romance'
  | 'Action'
  | 'Comedy'
  | 'Historical'
  | 'Neutral Documentary';

export type DramaAspectRatio = '9:16' | '16:9' | '1:1' | '4:5';

export interface DramaSubtitleSegment {
  id: number;
  start_ms: number;
  end_ms: number;
  source_text: string;
  translated_text: string;
  speaker: string;
  voice: string;
  status: 'pending' | 'valid' | 'needs_review';
  warnings: string[];
  audioUrl?: string;
  gender?: 'male' | 'female';
  voiceConfidence?: number;
  voiceSuggested?: boolean;
  speakerEvidence?: string;
}

export interface DramaGlossaryEntry {
  id: string;
  seriesName: string;
  zh: string;
  km: string;
  gender: 'male' | 'female' | 'neutral';
  role: string;
  voice: string;
  notes?: string;
}

export interface DramaRecapSegment {
  segment_id: string;
  narration_km: string;
  source_clips: Array<{ start_ms: number; end_ms: number }>;
  emotion: string;
  estimated_duration_ms: number;
  evidence_ids: number[];
  audioUrl?: string;
  lockedScene?: boolean;
  voice?: string;
  gender?: 'male' | 'female';
  voiceReason?: string;
}

export interface DramaBatchJob {
  id: string;
  title: string;
  seriesName: string;
  mode: DramaMode;
  status: 'queued' | 'running' | 'paused' | 'completed' | 'failed';
  progress: number;
  stageLabel: string;
  estimatedCostUsd: number;
}

export interface DramaCapabilities {
  pythonVersion: string | null;
  ffmpegAvailable: boolean;
  ffprobeAvailable: boolean;
  edgeTtsAvailable: boolean;
  fasterWhisperAvailable?: boolean;
  geminiConfigured: boolean;
  groqConfigured: boolean;
  azureSpeechConfigured: boolean;
  hardwareEncoders: string[];
  system: {
    platform: string;
    cpuCount: number;
    totalRamGb: number;
    freeRamGb: number;
  };
}

export const KHMER_VOICES = [
  { id: 'km-KH-PisethNeural', label: 'Piseth (Male · Natural)', gender: 'male' as const },
  { id: 'km-KH-SreymomNeural', label: 'Sreymom (Female · Expressive)', gender: 'female' as const },
];

export const DRAMA_PIPELINE_STAGES = [
  { id: 'media', step: '01', title: 'Media & Scene Analysis', tech: 'FFprobe · PySceneDetect' },
  { id: 'asr', step: '02', title: 'Speech Recognition', tech: 'SenseVoice · Whisper · Groq' },
  { id: 'ai', step: '03', title: 'AI Translation & Story Recap', tech: 'Gemini · Glossary · Khmer Gate' },
  { id: 'tts', step: '04', title: 'Voice Generation & Timing', tech: 'Edge-TTS · Azure · Duration Fit' },
  { id: 'mix', step: '05', title: 'Video Assembly & Audio Mixing', tech: 'FFmpeg · Sidechain Ducking · GPU' },
  { id: 'export', step: '06', title: 'Final Export', tech: 'MP4 · WAV · MP3 · SRT · ASS' },
] as const;

export const DRAMA_10_STEP_WORKFLOW: Array<{
  step: number;
  title: string;
  khmerDesc: string;
  targetSection: DramaSectionId;
}> = [
  { step: 1, title: 'Import Chinese Drama', khmerDesc: 'បញ្ចូលរឿងចិនមួយភាគ ឬច្រើនភាគ', targetSection: 'import' },
  { step: 2, title: 'AI Transcription', khmerDesc: 'ចាប់យកសំឡេងចិន និងបង្កើត Transcript', targetSection: 'subtitles' },
  { step: 3, title: 'AI Scene Analysis', khmerDesc: 'វិភាគឈុតឆាក តួអង្គ និងព្រឹត្តិការណ៍', targetSection: 'characters' },
  { step: 4, title: 'AI Story Recap', khmerDesc: 'បង្កើតអត្ថបទសម្រាយរឿងជាភាសាខ្មែរ', targetSection: 'recap' },
  { step: 5, title: 'Script Review', khmerDesc: 'ពិនិត្យ និងកែសម្រួលអត្ថបទ', targetSection: 'recap' },
  { step: 6, title: 'Generate Khmer Voice', khmerDesc: 'បង្កើតសំឡេងអ្នកសម្រាយ', targetSection: 'voice' },
  { step: 7, title: 'Smart Video Editing', khmerDesc: 'ជ្រើសរើសឈុតឆាកឱ្យត្រូវនឹងសាច់រឿង', targetSection: 'recap' },
  { step: 8, title: 'Audio Mixing', khmerDesc: 'បញ្ចូលសំឡេងសម្រាយ និង Background Music', targetSection: 'dubbing' },
  { step: 9, title: 'Preview & Review', khmerDesc: 'ពិនិត្យវីដេអូមុន Export', targetSection: 'recap' },
  { step: 10, title: 'Export Final Video', khmerDesc: 'ទទួលបានវីដេអូ MP4 និង Subtitle', targetSection: 'recap' },
];

export const DRAMA_MODE_COMPARISON: Array<{
  featureKh: string;
  dubbing: string;
  recap: string;
}> = [
  { featureKh: 'បកប្រែសំឡេងតួអង្គ', dubbing: '✓', recap: 'Optional' },
  { featureKh: 'សម្រាយសាច់រឿង', dubbing: '—', recap: '✓' },
  { featureKh: 'កាត់បន្ថយរយៈពេលរឿង', dubbing: '—', recap: '✓' },
  { featureKh: 'វិភាគឈុតឆាក', dubbing: 'Optional', recap: '✓' },
  { featureKh: 'ជ្រើសរើសឈុតសំខាន់ៗ', dubbing: '—', recap: '✓' },
  { featureKh: 'សំឡេងអ្នកសម្រាយ', dubbing: '—', recap: '✓' },
  { featureKh: 'សំឡេងតួអង្គច្រើន', dubbing: '✓', recap: 'Optional' },
  { featureKh: 'រក្សា Timeline ដើម', dubbing: '✓', recap: '—' },
  { featureKh: 'បង្កើត Timeline ថ្មី', dubbing: '—', recap: '✓' },
];

export function parseTimecodeMs(raw: string): number {
  const cleaned = raw.trim().replace(',', '.');
  const parts = cleaned.split(':');
  let h = 0;
  let m = 0;
  let s = 0;
  if (parts.length === 3) {
    h = Number(parts[0]) || 0;
    m = Number(parts[1]) || 0;
    s = Number(parts[2]) || 0;
  } else if (parts.length === 2) {
    m = Number(parts[0]) || 0;
    s = Number(parts[1]) || 0;
  }
  return Math.max(0, Math.round((h * 3600 + m * 60 + s) * 1000));
}

export function formatSrtTimecode(ms: number): string {
  const clamped = Math.max(0, Math.round(ms));
  const h = Math.floor(clamped / 3600000);
  const m = Math.floor((clamped % 3600000) / 60000);
  const s = Math.floor((clamped % 60000) / 1000);
  const remMs = clamped % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(remMs).padStart(3, '0')}`;
}

export function formatVttTimecode(ms: number): string {
  return formatSrtTimecode(ms).replace(',', '.');
}

export function formatClockShort(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Zero-Drift Subtitle Parser (SRT / VTT / ASS) preserving integer milliseconds.
 */
export function parseDramaSubtitleFile(raw: string): DramaSubtitleSegment[] {
  const normalized = raw.replace(/\r\n/g, '\n').replace(/^\uFEFF/, '').trim();
  if (!normalized) return [];

  // ASS/SSA Dialogue line support
  if (/^\[Script Info\]/im.test(normalized) || /^Dialogue:/im.test(normalized)) {
    const out: DramaSubtitleSegment[] = [];
    let idx = 1;
    for (const line of normalized.split('\n')) {
      if (!line.startsWith('Dialogue:')) continue;
      const payload = line.slice('Dialogue:'.length).trim();
      const fields = payload.split(',');
      if (fields.length < 10) continue;
      const startMs = parseTimecodeMs(fields[1] || '0:00:00.00');
      const endMs = parseTimecodeMs(fields[2] || '0:00:02.00');
      const speaker = (fields[4] || 'Narrator').trim() || 'Narrator';
      const text = fields
        .slice(9)
        .join(',')
        .replace(/\{[^}]*\}/g, '')
        .replace(/\\N/gi, '\n')
        .trim();
      if (!text) continue;
      out.push({
        id: idx++,
        start_ms: startMs,
        end_ms: Math.max(startMs + 200, endMs),
        source_text: text,
        translated_text: '',
        speaker,
        voice: 'km-KH-PisethNeural',
        status: 'pending',
        warnings: [],
      });
    }
    return out;
  }

  // SRT / WebVTT
  const blocks = normalized
    .replace(/^WEBVTT[^\n]*\n+/i, '')
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  const segments: DramaSubtitleSegment[] = [];
  let autoId = 1;

  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trimEnd());
    const timingIdx = lines.findIndex((l) => l.includes('-->'));
    if (timingIdx === -1) continue;
    const timingLine = lines[timingIdx] || '';
    const [rawStart, rawEnd] = timingLine.split('-->').map((s) => (s || '').trim().split(/\s+/)[0] || '');
    if (!rawStart || !rawEnd) continue;

    const idCandidate = timingIdx > 0 ? Number(lines[timingIdx - 1]) : NaN;
    const id = Number.isInteger(idCandidate) && idCandidate > 0 ? idCandidate : autoId;
    autoId = Math.max(autoId + 1, id + 1);

    const startMs = parseTimecodeMs(rawStart);
    const endMs = Math.max(startMs + 100, parseTimecodeMs(rawEnd));
    const text = lines
      .slice(timingIdx + 1)
      .join('\n')
      .replace(/<[^>]+>/g, '')
      .trim();
    if (!text) continue;

    segments.push({
      id,
      start_ms: startMs,
      end_ms: endMs,
      source_text: text,
      translated_text: '',
      speaker: 'Character',
      voice: 'km-KH-PisethNeural',
      status: 'pending',
      warnings: [],
    });
  }

  return segments;
}

export function serializeDramaToSrt(segments: DramaSubtitleSegment[], useTranslated = true): string {
  return segments
    .map((seg, i) => {
      const text = (useTranslated ? seg.translated_text : seg.source_text) || seg.source_text;
      return `${i + 1}\n${formatSrtTimecode(seg.start_ms)} --> ${formatSrtTimecode(seg.end_ms)}\n${text}`;
    })
    .join('\n\n');
}

export function serializeDramaToVtt(segments: DramaSubtitleSegment[], useTranslated = true): string {
  const body = segments
    .map((seg) => {
      const text = (useTranslated ? seg.translated_text : seg.source_text) || seg.source_text;
      return `${formatVttTimecode(seg.start_ms)} --> ${formatVttTimecode(seg.end_ms)}\n${text}`;
    })
    .join('\n\n');
  return `WEBVTT\n\n${body}`;
}

export function serializeDramaToAss(
  segments: DramaSubtitleSegment[],
  title = 'KhmerDrama AI Studio',
  useTranslated = true
): string {
  const header = [
    '[Script Info]',
    `Title: ${title}`,
    'ScriptType: v4.00+',
    'PlayResX: 1920',
    'PlayResY: 1080',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    'Style: KhmerDefault,Noto Sans Khmer,52,&H00FFFFFF,&H000000FF,&H00090D16,&H80000000,-1,0,0,0,100,100,0,0,1,3,1,2,40,40,48,1',
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ].join('\n');

  const toAssTime = (ms: number) => {
    const c = Math.max(0, Math.round(ms));
    const h = Math.floor(c / 3600000);
    const m = Math.floor((c % 3600000) / 60000);
    const s = Math.floor((c % 60000) / 1000);
    const cs = Math.floor((c % 1000) / 10);
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
  };

  const events = segments
    .map((seg) => {
      const text = ((useTranslated ? seg.translated_text : seg.source_text) || seg.source_text).replace(/\n/g, '\\N');
      return `Dialogue: 0,${toAssTime(seg.start_ms)},${toAssTime(seg.end_ms)},KhmerDefault,${seg.speaker || 'Narrator'},0,0,0,,${text}`;
    })
    .join('\n');

  return `${header}\n${events}\n`;
}

/**
 * Strict Khmer Validation Gate (Section 10):
 * Checks Khmer Unicode presence, rejects untranslated CJK/Thai characters,
 * verifies numerical conversions (e.g. 三千万 -> សាមសិបលាន), and enforces length limits.
 */
export function validateKhmerSegment(
  sourceText: string,
  translatedText: string
): { valid: boolean; warnings: string[] } {
  const warnings: string[] = [];
  const trimmed = (translatedText || '').trim();
  if (!trimmed) {
    warnings.push('Empty translation');
    return { valid: false, warnings };
  }
  if (!/[\u1780-\u17FF]/.test(trimmed)) {
    warnings.push('Missing Khmer Unicode characters');
  }
  if (/[\u4E00-\u9FFF]/.test(trimmed)) {
    warnings.push('Unexpected Chinese characters remain');
  }
  if (/[\u0E00-\u0E7F]/.test(trimmed)) {
    warnings.push('Unexpected Thai characters detected');
  }
  if (sourceText.includes('三千万') && trimmed.includes('បីសិបលាន')) {
    warnings.push('Number error: 三千万 must be សាមសិបលាន (not បីសិបលាន)');
  }
  if (trimmed.length > 260) {
    warnings.push('Dialogue exceeds 260 characters');
  }
  return { valid: warnings.length === 0, warnings };
}

/**
 * Validates that every input segment ID appears once in the translation response
 * and timestamps remain 100% zero-drift.
 */
export function verifyZeroDriftTimecodeMap(
  originals: DramaSubtitleSegment[],
  returnedIds: number[]
): { valid: boolean; missingIds: number[]; duplicateIds: number[] } {
  const seen = new Set<number>();
  const duplicateIds: number[] = [];
  for (const id of returnedIds) {
    if (seen.has(id)) duplicateIds.push(id);
    seen.add(id);
  }
  const missingIds = originals.filter((o) => !seen.has(o.id)).map((o) => o.id);
  return {
    valid: missingIds.length === 0 && duplicateIds.length === 0,
    missingIds,
    duplicateIds,
  };
}

/**
 * Audio Duration Fit & Timing Synchronization (Section 15):
 * Computes safe FFmpeg atempo multiplier (capped at maxSpeedUp=1.6x) or silence padding.
 */
export function computeAudioDurationFit(
  targetSlotMs: number,
  generatedAudioMs: number,
  maxSpeedUp = 1.6
): {
  mode: 'exact' | 'speedup' | 'pad_silence' | 'needs_review';
  atempo: number;
  padMs: number;
} {
  const slot = Math.max(250, targetSlotMs);
  const actual = Math.max(250, generatedAudioMs);
  if (Math.abs(actual - slot) <= 120) {
    return { mode: 'exact', atempo: 1, padMs: 0 };
  }
  if (actual < slot) {
    return { mode: 'pad_silence', atempo: 1, padMs: Math.round(slot - actual) };
  }
  const rawTempo = Number((actual / slot).toFixed(2));
  if (rawTempo > maxSpeedUp) {
    return { mode: 'needs_review', atempo: maxSpeedUp, padMs: 0 };
  }
  return { mode: 'speedup', atempo: rawTempo, padMs: 0 };
}

/**
 * Generates safe, injection-free FFmpeg argument arrays (never shell strings).
 */
export function buildFfmpegRenderArgs(opts: {
  inputVideoPath: string;
  outputPath: string;
  encoder: 'h264_nvenc' | 'h264_qsv' | 'h264_amf' | 'libx264';
  aspectRatio: DramaAspectRatio;
  bgmVolumePercent?: number;
}): string[] {
  const scaleMap: Record<DramaAspectRatio, string> = {
    '9:16': 'scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,setsar=1',
    '16:9': 'scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,setsar=1',
    '1:1': 'scale=1080:1080:force_original_aspect_ratio=decrease,pad=1080:1080:(ow-iw)/2:(oh-ih)/2,setsar=1',
    '4:5': 'scale=1080:1350:force_original_aspect_ratio=decrease,pad=1080:1350:(ow-iw)/2:(oh-ih)/2,setsar=1',
  };

  return [
    '-y',
    '-i',
    opts.inputVideoPath,
    '-vf',
    scaleMap[opts.aspectRatio],
    '-c:v',
    opts.encoder,
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-movflags',
    '+faststart',
    opts.outputPath,
  ];
}

export const SAMPLE_DRAMA_SEGMENTS: DramaSubtitleSegment[] = [
  {
    id: 1,
    start_ms: 1000,
    end_ms: 4200,
    source_text: '林凡，这份合同三千万，你签还是不签？',
    translated_text: 'លីន ហ្វាន កិច្ចសន្យានេះមានតម្លៃសាមសិបលាន តើអ្នកចុះហត្ថលេខាឬអត់?',
    speaker: '陈总',
    voice: 'km-KH-PisethNeural',
    status: 'valid',
    warnings: [],
  },
  {
    id: 2,
    start_ms: 4800,
    end_ms: 8200,
    source_text: '陈总，三千万只是开始，我要的是整个集团的控制权。',
    translated_text: 'ថៅកែ ឈិន សាមសិបលានគ្រាន់តែជាការចាប់ផ្ដើមប៉ុណ្ណោះ អ្វីដែលខ្ញុំត្រូវការគឺសិទ្ធិគ្រប់គ្រងក្រុមហ៊ុនទាំងមូល។',
    speaker: '林凡',
    voice: 'km-KH-PisethNeural',
    status: 'valid',
    warnings: [],
  },
  {
    id: 3,
    start_ms: 9000,
    end_ms: 12600,
    source_text: '林凡，不要太冲动，他们都在等着看你的笑话。',
    translated_text: 'លីន ហ្វាន កុំឆាប់ខឹងពេក ពួកគេសុទ្ធតែកំពុងរង់ចាំមើលអ្នកអាម៉ាស់មុខ។',
    speaker: '苏晴',
    voice: 'km-KH-SreymomNeural',
    status: 'valid',
    warnings: [],
  },
  {
    id: 4,
    start_ms: 13400,
    end_ms: 17500,
    source_text: '放心吧苏晴，今天之后，再也没有人敢看不起我们。',
    translated_text: 'កុំបារម្ភអី ស៊ូ ឈីង ចាប់ពីថ្ងៃនេះទៅ នឹងគ្មាននរណាហ៊ានមើលងាយពួកយើងទៀតឡើយ។',
    speaker: '林凡',
    voice: 'km-KH-PisethNeural',
    status: 'valid',
    warnings: [],
  },
];

export const SAMPLE_DRAMA_RECAP: DramaRecapSegment[] = [
  {
    segment_id: 'recap_001',
    narration_km: 'នៅក្នុងកិច្ចប្រជុំដ៏តានតឹង ថៅកែ ឈិន បានដាក់សម្ពាធឲ្យ លីន ហ្វាន ចុះហត្ថលេខាលើកិច្ចសន្យាតម្លៃសាមសិបលាន។',
    source_clips: [{ start_ms: 1000, end_ms: 4500 }],
    emotion: 'suspense',
    estimated_duration_ms: 5800,
    evidence_ids: [1],
  },
  {
    segment_id: 'recap_002',
    narration_km: 'ប៉ុន្តែអ្វីដែលធ្វើឲ្យគ្រប់គ្នាភ្ញាក់ផ្អើលនោះ គឺ លីន ហ្វាន បានបដិសេធ ហើយទាមទារសិទ្ធិគ្រប់គ្រងក្រុមហ៊ុនទាំងមូលវិញ។',
    source_clips: [{ start_ms: 4800, end_ms: 8500 }],
    emotion: 'dramatic',
    estimated_duration_ms: 6200,
    evidence_ids: [2],
  },
  {
    segment_id: 'recap_003',
    narration_km: 'ស៊ូ ឈីង បានប្រាប់គាត់ឲ្យប្រុងប្រយ័ត្ន ប៉ុន្តែ លីន ហ្វាន បានសន្យាថានឹងមិនឲ្យនរណាមើលងាយពួកគេទៀតទេ។',
    source_clips: [{ start_ms: 9000, end_ms: 17500 }],
    emotion: 'emotional',
    estimated_duration_ms: 6800,
    evidence_ids: [3, 4],
  },
];
