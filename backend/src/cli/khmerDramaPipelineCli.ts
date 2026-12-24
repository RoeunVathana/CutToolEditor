import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { getMediaUploadDir } from '../routes/mediaRoutes';
import {
  analyzeVideoScenesWithFfmpeg,
  detectDramaCapabilities,
  generateStoryRecapPlan,
  probeMediaWithFfmpeg,
  renderKhmerDramaMp4,
  resolveFfmpegBinary,
  synthesizeKhmerVoice,
  transcribeMediaChineseAsr,
  translateSubtitlesZeroDrift,
  type DramaGlossaryEntry,
  type SubtitleSegmentInput,
} from '../services/khmerDramaService';

const execFileAsync = promisify(execFile);

async function main() {
  console.log('=== KhmerDrama AI Studio — End-to-End Pipeline CLI ===');
  const caps = await detectDramaCapabilities();
  console.log('Capabilities:', JSON.stringify({
    pythonVersion: caps.pythonVersion,
    ffmpegAvailable: caps.ffmpegAvailable,
    ffprobeAvailable: caps.ffprobeAvailable,
    edgeTtsAvailable: caps.edgeTtsAvailable,
    fasterWhisperAvailable: caps.fasterWhisperAvailable,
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
  const audioUrls: string[] = [];
  for (const beat of recapResult.recapSegments) {
    const tts = await synthesizeKhmerVoice({
      text: beat.narration_km,
      voice: 'km-KH-PisethNeural',
    });
    audioFiles.push(`${tts.fileName} (${tts.provider})`);
    audioUrls.push(tts.audioUrl);
  }
  console.log(`[TTS] synthesized ${audioFiles.length} audio file(s): ${audioFiles.join(', ')}`);

  // Generate an authorized 6s 1280x720 H.264 + real spoken Chinese audio test video using Edge-TTS + FFmpeg
  const ffmpegExe = await resolveFfmpegBinary();
  let renderedMp4Info: { fileName: string; sizeBytes: number; probe: unknown } | null = null;
  let asrSummary: unknown = null;
  let sceneSummary: unknown = null;
  if (ffmpegExe) {
    const zhVoice = await synthesizeKhmerVoice({
      text: '林凡，这份合同三千万，你签还是不签？',
      voice: 'zh-CN-YunxiNeural',
    });
    const zhAudioPath = path.resolve(process.cwd(), 'uploads', 'drama-tts', zhVoice.fileName);
    const sampleVideoName = 'cli-e2e-source-drama.mp4';
    const sampleVideoPath = path.join(getMediaUploadDir(), sampleVideoName);
    await execFileAsync(
      ffmpegExe,
      [
        '-y',
        '-hide_banner',
        '-loglevel',
        'error',
        '-f',
        'lavfi',
        '-i',
        'testsrc2=size=1280x720:rate=30:duration=6',
        '-i',
        zhAudioPath,
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        '-shortest',
        sampleVideoPath,
      ],
      { timeout: 30000 }
    );
    const inProbe = await probeMediaWithFfmpeg(sampleVideoPath);
    console.log(
      `[MediaProbe] source=${inProbe.fileName} ${inProbe.width}x${inProbe.height} ${inProbe.fps}fps ${inProbe.durationSec}s ${inProbe.videoCodec}/${inProbe.audioCodec}`
    );

    // 04. Real Chinese ASR (Faster-Whisper)
    const asr = await transcribeMediaChineseAsr({
      mediaUrl: `/uploads/media/${sampleVideoName}`,
      language: 'zh',
      model: 'tiny',
    });
    asrSummary = {
      provider: asr.provider,
      language: asr.language,
      segmentsCount: asr.segments.length,
      firstText: asr.segments[0]?.source_text || '',
    };
    console.log(
      `[Chinese ASR] provider=${asr.provider} lang=${asr.language} segments=${asr.segments.length} first="${asr.segments[0]?.source_text || ''}"`
    );

    // 05. Real FFmpeg Scene Detection & Keyframe Extraction
    const scenesRes = await analyzeVideoScenesWithFfmpeg({
      mediaUrl: `/uploads/media/${sampleVideoName}`,
      maxScenes: 4,
    });
    sceneSummary = {
      count: scenesRes.scenes.length,
      method: scenesRes.method,
      keyframes: scenesRes.scenes.map((s) => s.keyframeFile),
    };
    console.log(
      `[SceneAnalysis] scenes=${scenesRes.scenes.length} method=${scenesRes.method} keyframes=${scenesRes.scenes.map((s) => s.keyframeFile).join(', ')}`
    );

    const rendered = await renderKhmerDramaMp4({
      title: 'The Hidden Heir Ep01 Recap',
      sourceVideoUrl: `/uploads/media/${sampleVideoName}`,
      narrationAudioUrls: audioUrls,
      aspectRatio: '9:16',
      resolution: '720p',
      bgmDuckPercent: 18,
    });
    renderedMp4Info = {
      fileName: rendered.fileName,
      sizeBytes: rendered.sizeBytes,
      probe: rendered.probe,
    };
    console.log(
      `[FFmpeg MP4] rendered=${rendered.fileName} size=${rendered.sizeBytes}B ${rendered.probe.width}x${rendered.probe.height} ${rendered.probe.durationSec}s ${rendered.probe.videoCodec}/${rendered.probe.audioCodec}`
    );
    if (rendered.probe.videoCodec !== 'h264' || rendered.probe.audioCodec !== 'aac' || rendered.sizeBytes < 20000) {
      throw new Error(`MP4 validation failed: ${JSON.stringify(rendered.probe)}`);
    }
  } else {
    console.log('[FFmpeg MP4] skipped: FFmpeg not found.');
  }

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
  fs.writeFileSync(
    recapPath,
    JSON.stringify(
      { recap: recapResult.recapSegments, audioFiles, asr: asrSummary, scenes: sceneSummary, renderedMp4: renderedMp4Info },
      null,
      2
    ),
    'utf8'
  );
  console.log(`[Export] wrote ${srtPath} and ${recapPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
