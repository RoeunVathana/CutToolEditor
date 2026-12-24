export type PipelineStepStatus = 'idle' | 'running' | 'completed' | 'failed' | 'paused';

export interface PipelineStepDefinition {
  step: number;
  code: string;
  title: string;
  khmerDesc: string;
  outputs: string[];
  dependsOn: number[];
  manualReview?: boolean;
}

export interface PipelineStepRuntimeState {
  status: PipelineStepStatus;
  outputFiles: string[];
  outputUrls: string[];
  summary: string;
  error?: string;
  updatedAt?: string;
}

export type PipelineStateMap = Record<number, PipelineStepRuntimeState>;

export const TEN_STEP_PIPELINE_DEFS: PipelineStepDefinition[] = [
  {
    step: 1,
    code: '01',
    title: 'Import Chinese Drama',
    khmerDesc: 'Import វីដេអូពិត និងអាន Metadata ដោយ FFprobe',
    outputs: ['source.mp4'],
    dependsOn: [],
  },
  {
    step: 2,
    code: '02',
    title: 'AI Transcription',
    khmerDesc: 'បម្លែងសំឡេងចិនទៅជាអត្ថបទ និង Timestamp',
    outputs: ['transcript.json', 'source.srt'],
    dependsOn: [1],
  },
  {
    step: 3,
    code: '03',
    title: 'AI Scene Analysis',
    khmerDesc: 'វិភាគតួអង្គ សកម្មភាព សាច់រឿង និង Scene',
    outputs: ['scenes.json', 'characters.json'],
    dependsOn: [1],
  },
  {
    step: 4,
    code: '04',
    title: 'AI Story Recap',
    khmerDesc: 'បង្កើតអត្ថបទសម្រាយរឿងជាភាសាខ្មែរតាមសាច់រឿង',
    outputs: ['recap.json'],
    dependsOn: [2, 3],
  },
  {
    step: 5,
    code: '05',
    title: 'Script Review',
    khmerDesc: 'ពិនិត្យ កែប្រែ និងអនុម័តអត្ថបទសម្រាយ',
    outputs: ['approved_script.json'],
    dependsOn: [4],
    manualReview: true,
  },
  {
    step: 6,
    code: '06',
    title: 'Generate Khmer Voice',
    khmerDesc: 'បង្កើតសំឡេងនិទានរឿងជាភាសាខ្មែរ',
    outputs: ['narration.wav'],
    dependsOn: [5],
  },
  {
    step: 7,
    code: '07',
    title: 'Smart Video Editing',
    khmerDesc: 'កាត់ត Scene ពិតឱ្យត្រូវនឹងអត្ថបទសម្រាយ',
    outputs: ['timeline.json'],
    dependsOn: [3, 6],
  },
  {
    step: 8,
    code: '08',
    title: 'Audio Mixing',
    khmerDesc: 'លាយសំឡេងអ្នកសម្រាយ និង Background Music',
    outputs: ['mixed_audio.wav'],
    dependsOn: [1, 6],
  },
  {
    step: 9,
    code: '09',
    title: 'Preview & Review',
    khmerDesc: 'មើលវីដេអូពិត និងពិនិត្យ Audio Sync',
    outputs: ['preview.mp4'],
    dependsOn: [8],
  },
  {
    step: 10,
    code: '10',
    title: 'Export Final Video',
    khmerDesc: 'Render វីដេអូចុងក្រោយដោយ FFmpeg',
    outputs: ['final.mp4', 'khmer.srt'],
    dependsOn: [5, 8],
  },
];

export function createInitialPipelineState(): PipelineStateMap {
  const map: PipelineStateMap = {};
  for (const def of TEN_STEP_PIPELINE_DEFS) {
    map[def.step] = {
      status: 'idle',
      outputFiles: [],
      outputUrls: [],
      summary: '',
    };
  }
  return map;
}

/**
 * Validates whether a pipeline step's prerequisite dependencies are satisfied.
 * Step 4 accepts either Step 2 (transcript) or Step 3 (scenes) or existing segments.
 */
export function validatePipelineStepDependencies(
  step: number,
  state: PipelineStateMap,
  context: { hasVideo: boolean; hasRecapBeats: boolean }
): { ok: boolean; missingSteps: number[]; reason: string } {
  const def = TEN_STEP_PIPELINE_DEFS.find((d) => d.step === step);
  if (!def) {
    return { ok: false, missingSteps: [], reason: `Unknown step ${step}` };
  }
  if (step === 1) {
    return context.hasVideo
      ? { ok: true, missingSteps: [], reason: '' }
      : { ok: false, missingSteps: [1], reason: 'Import a local Chinese drama video first.' };
  }
  if (step === 4) {
    const has2 = state[2]?.status === 'completed';
    const has3 = state[3]?.status === 'completed';
    if (has2 || has3 || context.hasVideo) {
      return { ok: true, missingSteps: [], reason: '' };
    }
    return {
      ok: false,
      missingSteps: [2, 3],
      reason: 'Run Step 02 (AI Transcription) or Step 03 (AI Scene Analysis) first.',
    };
  }
  if (step === 5 && context.hasRecapBeats) {
    return { ok: true, missingSteps: [], reason: '' };
  }

  const missing: number[] = [];
  for (const dep of def.dependsOn) {
    if (state[dep]?.status !== 'completed') {
      missing.push(dep);
    }
  }
  if (missing.length > 0) {
    const labels = missing.map((m) => `Step 0${m}`.replace('010', '10')).join(', ');
    return {
      ok: false,
      missingSteps: missing,
      reason: `Requires ${labels} to complete first.`,
    };
  }
  return { ok: true, missingSteps: [], reason: '' };
}

export function computePipelineProgressPct(state: PipelineStateMap): {
  completedCount: number;
  failedCount: number;
  percent: number;
} {
  let completedCount = 0;
  let failedCount = 0;
  for (const def of TEN_STEP_PIPELINE_DEFS) {
    const st = state[def.step]?.status;
    if (st === 'completed') completedCount += 1;
    else if (st === 'failed') failedCount += 1;
  }
  return {
    completedCount,
    failedCount,
    percent: Math.round((completedCount / TEN_STEP_PIPELINE_DEFS.length) * 100),
  };
}
