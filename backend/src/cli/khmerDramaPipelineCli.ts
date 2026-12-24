import fs from 'node:fs';
import path from 'node:path';
import {
  detectDramaCapabilities,
  generateStoryRecapPlan,
  synthesizeKhmerVoice,
  translateSubtitlesZeroDrift,
  type DramaGlossaryEntry,
  type SubtitleSegmentInput,
} from '../services/khmerDramaService';

async function main() {
  console.log('=== KhmerDrama AI Studio — End-to-End Pipeline CLI ===');
  const caps = await detectDramaCapabilities();
  console.log('Capabilities:', JSON.stringify({
    pythonVersion: caps.pythonVersion,
    ffmpegAvailable: caps.ffmpegAvailable,
    ffprobeAvailable: caps.ffprobeAvailable,
    edgeTtsAvailable: caps.edgeTtsAvailable,
    geminiConfigured: caps.geminiConfigured,
    cpuCount: caps.system.cpuCount,
    totalRamGb: caps.system.totalRamGb,
  }));

  const glossary: DramaGlossaryEntry[] = [
    {
      id: 'cli-g1',
      seriesName: 'The Hidden Heir',
      zh: '林凡',
      km: 'លីន ហ្វាន',
      gender: 'male',
      role: 'main_character',
      voice: 'km-KH-PisethNeural',
    },
    {
      id: 'cli-g2',
      seriesName: 'The Hidden Heir',
      zh: '陈总',
      km: 'ថៅកែ ឈិន',
      gender: 'male',
      role: 'boss',
      voice: 'km-KH-PisethNeural',
    },
  ];

  const sampleSegments: SubtitleSegmentInput[] = [
    { id: 1, start_ms: 1000, end_ms: 4200, source_text: '林凡，这份合同三千万，你签还是不签？', speaker: '陈总' },
    { id: 2, start_ms: 4800, end_ms: 8500, source_text: '陈总，三千万只是开始，我要整个集团。', speaker: '林凡' },
    { id: 3, start_ms: 9200, end_ms: 13200, source_text: '为什么你要这么做？', speaker: '苏晴' },
  ];

  const translationResult = await translateSubtitlesZeroDrift({
    segments: sampleSegments,
    glossary,
    style: 'Cinematic Khmer drama',
  });
  console.log(
    `[Translation] provider=${translationResult.provider}, count=${translationResult.translations.length}, repaired=${translationResult.repairedCount}`
  );

  const recapResult = await generateStoryRecapPlan({
    title: 'The Hidden Heir Ep.01',
    style: 'Cinematic',
    targetDurationSec: 120,
    mediaDurationMs: 20000,
    segments: sampleSegments,
    glossary,
  });
  console.log(
    `[Recap] provider=${recapResult.provider}, beats=${recapResult.recapSegments.length}`
  );

  const audioFiles: string[] = [];
  for (const beat of recapResult.recapSegments) {
    const tts = await synthesizeKhmerVoice({
      text: beat.narration_km,
      voice: 'km-KH-PisethNeural',
    });
    audioFiles.push(tts.fileName);
  }
  console.log(`[TTS] synthesized ${audioFiles.length} audio file(s): ${audioFiles.join(', ')}`);

  const outDir = path.resolve(process.cwd(), 'uploads', 'drama-cli-out');
  fs.mkdirSync(outDir, { recursive: true });
  const toSrtTime = (ms: number) => {
    const h = String(Math.floor(ms / 3600000)).padStart(2, '0');
    const m = String(Math.floor((ms % 3600000) / 60000)).padStart(2, '0');
    const s = String(Math.floor((ms % 60000) / 1000)).padStart(2, '0');
    const r = String(ms % 1000).padStart(3, '0');
    return `${h}:${m}:${s},${r}`;
  };
  const srtText = translationResult.translations
    .map((t, idx) => `${idx + 1}\n${toSrtTime(t.start_ms)} --> ${toSrtTime(t.end_ms)}\n${t.translated_text}`)
    .join('\n\n');
  const srtPath = path.join(outDir, 'translated_khmer.srt');
  const recapPath = path.join(outDir, 'recap_plan.json');
  fs.writeFileSync(srtPath, srtText, 'utf8');
  fs.writeFileSync(recapPath, JSON.stringify({ recap: recapResult.recapSegments, audioFiles }, null, 2), 'utf8');
  console.log(`[Export] wrote ${srtPath} and ${recapPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
