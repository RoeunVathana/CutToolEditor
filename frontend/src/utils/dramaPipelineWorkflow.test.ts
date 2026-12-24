import { describe, expect, it } from 'vitest';
import {
  computePipelineProgressPct,
  createInitialPipelineState,
  TEN_STEP_PIPELINE_DEFS,
  validatePipelineStepDependencies,
} from './dramaPipelineWorkflow';

describe('dramaPipelineWorkflow', () => {
  it('defines all 10 sequential Chinese drama workflow steps with real outputs', () => {
    expect(TEN_STEP_PIPELINE_DEFS).toHaveLength(10);
    expect(TEN_STEP_PIPELINE_DEFS[0]?.outputs).toContain('source.mp4');
    expect(TEN_STEP_PIPELINE_DEFS[1]?.outputs).toContain('transcript.json');
    expect(TEN_STEP_PIPELINE_DEFS[5]?.outputs).toContain('narration.wav');
    expect(TEN_STEP_PIPELINE_DEFS[9]?.outputs).toEqual(['final.mp4', 'khmer.srt']);
  });

  it('enforces prerequisite dependency validation before running downstream steps', () => {
    const state = createInitialPipelineState();
    const step2Blocked = validatePipelineStepDependencies(2, state, {
      hasVideo: false,
      hasRecapBeats: false,
    });
    expect(step2Blocked.ok).toBe(false);
    expect(step2Blocked.missingSteps).toEqual([1]);

    state[1] = { status: 'completed', outputFiles: ['source.mp4'], outputUrls: [], summary: 'ok' };
    const step2Ready = validatePipelineStepDependencies(2, state, {
      hasVideo: true,
      hasRecapBeats: false,
    });
    expect(step2Ready.ok).toBe(true);

    const step8Blocked = validatePipelineStepDependencies(8, state, {
      hasVideo: true,
      hasRecapBeats: false,
    });
    expect(step8Blocked.ok).toBe(false);
    expect(step8Blocked.missingSteps).toEqual([6]);
  });

  it('computes accurate real progress percentage from completed steps', () => {
    const state = createInitialPipelineState();
    state[1] = { status: 'completed', outputFiles: ['source.mp4'], outputUrls: [], summary: 'ok' };
    state[2] = { status: 'completed', outputFiles: ['transcript.json'], outputUrls: [], summary: 'ok' };
    state[3] = { status: 'failed', outputFiles: [], outputUrls: [], summary: '', error: 'boom' };
    const prog = computePipelineProgressPct(state);
    expect(prog.completedCount).toBe(2);
    expect(prog.failedCount).toBe(1);
    expect(prog.percent).toBe(20);
  });
});
