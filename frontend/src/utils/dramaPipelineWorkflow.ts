export type PipelineStepStatus =
  | 'PENDING'
  | 'READY'
  | 'RUNNING'
  | 'PAUSED'
  | 'REVIEW_REQUIRED'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED'
  | 'STALE';

export interface PipelineStepDefinition {
  step: number;
  code: string;
  title: string;
  khmerDesc: string;
  outputs: string[];
  dependsOn: number[];
  estimatedSec: number;
  manualReview?: boolean;
}

export interface PipelineStepRuntimeState {
  status: PipelineStepStatus;
  artifactVersionId?: string;
  provider?: string;
  model?: string;
  outputFiles: string[];
  outputUrls: string[];
  summary: string;
  durationMs?: number;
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
    estimatedSec: 2,
  },
  {
    step: 2,
    code: '02',
    title: 'AI Transcription',
    khmerDesc: 'បម្លែងសំឡេងចិនទៅជាអត្ថបទ និង Timestamp',
    outputs: ['transcript.json', 'source.srt'],
    dependsOn: [1],
    estimatedSec: 8,
  },
  {
    step: 3,
    code: '03',
    title: 'AI Scene Analysis',
    khmerDesc: 'វិភាគតួអង្គ សកម្មភាព សាច់រឿង និង Scene',
    outputs: ['scenes.json', 'characters.json'],
    dependsOn: [1],
    estimatedSec: 4,
  },
  {
    step: 4,
    code: '04',
    title: 'AI Story Recap',
    khmerDesc: 'បង្កើតអត្ថបទសម្រាយរឿងជាភាសាខ្មែរតាមសាច់រឿង',
    outputs: ['recap.json'],
    dependsOn: [2, 3],
    estimatedSec: 3,
  },
  {
    step: 5,
    code: '05',
    title: 'Script Review',
    khmerDesc: 'ពិនិត្យ កែប្រែ និងអនុម័តអត្ថបទសម្រាយ',
    outputs: ['approved_script.json'],
    dependsOn: [4],
    estimatedSec: 1,
    manualReview: true,
  },
  {
    step: 6,
    code: '06',
    title: 'Generate Khmer Voice',
    khmerDesc: 'បង្កើតសំឡេងនិទានរឿងជាភាសាខ្មែរ',
    outputs: ['narration.wav'],
    dependsOn: [5],
    estimatedSec: 6,
  },
  {
    step: 7,
    code: '07',
    title: 'Smart Video Editing',
    khmerDesc: 'កាត់ត Scene ពិតឱ្យត្រូវនឹងអត្ថបទសម្រាយ',
    outputs: ['timeline.json'],
    dependsOn: [3, 6],
    estimatedSec: 2,
  },
  {
    step: 8,
    code: '08',
    title: 'Audio Mixing',
    khmerDesc: 'លាយសំឡេងអ្នកសម្រាយ និង Background Music',
    outputs: ['mixed_audio.wav'],
    dependsOn: [1, 6],
    estimatedSec: 3,
  },
  {
    step: 9,
    code: '09',
    title: 'Preview & Review',
    khmerDesc: 'មើលវីដេអូពិត និងពិនិត្យ Audio Sync',
    outputs: ['preview.mp4'],
    dependsOn: [8],
    estimatedSec: 4,
  },
  {
    step: 10,
    code: '10',
    title: 'Export Final Video',
    khmerDesc: 'Render វីដេអូចុងក្រោយដោយ FFmpeg',
    outputs: ['final.mp4', 'mixed_audio.wav', 'khmer.srt', 'project.json'],
    dependsOn: [5, 8],
    estimatedSec: 6,
  },
];

export function normalizeLegacyStatus(raw?: string): PipelineStepStatus {
  const up = String(raw || 'PENDING').toUpperCase();
  if (up === 'IDLE') return 'PENDING';
  if (
    up === 'PENDING' ||
    up === 'READY' ||
    up === 'RUNNING' ||
    up === 'PAUSED' ||
    up === 'REVIEW_REQUIRED' ||
    up === 'COMPLETED' ||
    up === 'FAILED' ||
    up === 'CANCELLED' ||
    up === 'STALE'
  ) {
    return up;
  }
  return 'PENDING';
}

export function createInitialPipelineState(): PipelineStateMap {
  const map: PipelineStateMap = {};
  for (const def of TEN_STEP_PIPELINE_DEFS) {
    map[def.step] = {
      status: def.step === 1 ? 'READY' : 'PENDING',
      outputFiles: [],
      outputUrls: [],
      summary: '',
    };
  }
  return map;
}

/**
 * Validates whether a pipeline step's prerequisite dependencies are satisfied.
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
    const has2 = normalizeLegacyStatus(state[2]?.status) === 'COMPLETED';
    const has3 = normalizeLegacyStatus(state[3]?.status) === 'COMPLETED';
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
    if (normalizeLegacyStatus(state[dep]?.status) !== 'COMPLETED') {
      missing.push(dep);
    }
  }
  if (missing.length > 0) {
    const labels = missing.map((m) => `Step ${String(m).padStart(2, '0')}`).join(', ');
    return {
      ok: false,
      missingSteps: missing,
      reason: `Requires ${labels} to be COMPLETED first.`,
    };
  }
  return { ok: true, missingSteps: [], reason: '' };
}

/**
 * Dependency Invalidation: when an upstream step changes or is re-run,
 * mark all transitively dependent downstream COMPLETED steps as STALE
 * instead of silently keeping outdated outputs.
 */
export function invalidateDownstreamSteps(
  changedStep: number,
  state: PipelineStateMap
): PipelineStateMap {
  const affected = new Set<number>();
  const queue: number[] = [changedStep];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const def of TEN_STEP_PIPELINE_DEFS) {
      if (def.dependsOn.includes(cur) && !affected.has(def.step)) {
        affected.add(def.step);
        queue.push(def.step);
      }
    }
  }

  const next: PipelineStateMap = { ...state };
  for (const stepNum of affected) {
    const prev = next[stepNum];
    if (prev && normalizeLegacyStatus(prev.status) === 'COMPLETED') {
      next[stepNum] = {
        ...prev,
        status: 'STALE',
        summary: `Outdated — upstream Step ${String(changedStep).padStart(2, '0')} changed. Re-run to refresh.`,
      };
    }
  }
  return next;
}

export function computePipelineProgressPct(state: PipelineStateMap): {
  completedCount: number;
  failedCount: number;
  staleCount: number;
  percent: number;
  estimatedRemainingSec: number;
} {
  let completedCount = 0;
  let failedCount = 0;
  let staleCount = 0;
  let estimatedRemainingSec = 0;
  for (const def of TEN_STEP_PIPELINE_DEFS) {
    const st = normalizeLegacyStatus(state[def.step]?.status);
    if (st === 'COMPLETED') {
      completedCount += 1;
    } else {
      estimatedRemainingSec += def.estimatedSec;
      if (st === 'FAILED') failedCount += 1;
      else if (st === 'STALE') staleCount += 1;
    }
  }
  return {
    completedCount,
    failedCount,
    staleCount,
    percent: Math.round((completedCount / TEN_STEP_PIPELINE_DEFS.length) * 100),
    estimatedRemainingSec,
  };
}
