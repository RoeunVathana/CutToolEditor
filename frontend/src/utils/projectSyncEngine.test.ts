import { describe, expect, it, vi } from 'vitest';
import type { StudioProject } from '../types/studio';
import {
  hasNewerRecoveryDraft,
  ProjectSyncQueue,
  type RecoveryDraftRecord,
  type SyncStatus,
} from './projectSyncEngine';

function makeDummyProject(id: string, updatedAt: string): StudioProject {
  return {
    id,
    name: 'Test Project',
    mode: 'design',
    status: 'draft',
    width: 800,
    height: 800,
    unit: 'px',
    category: 'Product Card',
    formatLabel: '800 × 800 px',
    pages: [],
    videoClips: [],
    brandKit: {
      name: 'Brand',
      colors: ['#9AF2C1'],
      primaryFont: 'Inter',
      secondaryFont: 'Georgia',
      logoText: 'LOGO',
    },
    checkpoints: [],
    comments: [],
    createdAt: updatedAt,
    updatedAt,
  };
}

describe('projectSyncEngine — debounced autosave, auto-retry & crash recovery', () => {
  it('coalesces rapid edits into a single debounced transport call', async () => {
    const transport = vi.fn().mockResolvedValue({ ok: true });
    const statuses: SyncStatus[] = [];
    const queue = new ProjectSyncQueue({
      debounceMs: 25,
      retryDelayMs: 10,
      transport,
      onStatusChange: (st) => statuses.push(st),
    });

    const p1 = makeDummyProject('p-1', '2026-12-24T10:00:00Z');
    const p2 = { ...p1, name: 'Updated Rapidly' };
    queue.enqueue(p1);
    queue.enqueue(p2);

    await new Promise((r) => setTimeout(r, 60));
    expect(transport).toHaveBeenCalledTimes(1);
    expect(transport).toHaveBeenCalledWith(p2);
    expect(statuses[statuses.length - 1]).toBe('saved');
    expect(queue.getPendingCount()).toBe(0);
  });

  it('automatically retries once after transient failure and succeeds', async () => {
    const transport = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, error: 'Temporary 503' })
      .mockResolvedValueOnce({ ok: true });
    const statuses: SyncStatus[] = [];
    const queue = new ProjectSyncQueue({
      debounceMs: 5,
      maxRetries: 1,
      retryDelayMs: 10,
      transport,
      onStatusChange: (st) => statuses.push(st),
    });

    queue.enqueue(makeDummyProject('p-retry', '2026-12-24T10:00:00Z'));
    const ok = await queue.flushNow('p-retry');
    expect(ok).toBe(true);
    expect(transport).toHaveBeenCalledTimes(2);
    expect(statuses[statuses.length - 1]).toBe('saved');
  });

  it('retains failed syncs in queue for manual or reconnect flush', async () => {
    const transport = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, offline: true })
      .mockResolvedValueOnce({ ok: true });

    const queue = new ProjectSyncQueue({
      debounceMs: 5,
      transport,
    });

    queue.enqueue(makeDummyProject('p-off', '2026-12-24T10:00:00Z'));
    const first = await queue.flushNow('p-off');
    expect(first).toBe(false);
    expect(queue.getPendingCount()).toBe(1);

    const second = await queue.flushNow();
    expect(second).toBe(true);
    expect(queue.getPendingCount()).toBe(0);
  });

  it('detects when a local crash-recovery draft is strictly newer than loaded project', () => {
    const loaded = makeDummyProject('p-rec', '2026-12-24T10:00:00.000Z');
    const staleDraft: RecoveryDraftRecord = {
      projectId: 'p-rec',
      savedAt: '2026-12-24T10:00:00.500Z',
      project: loaded,
    };
    const newerDraft: RecoveryDraftRecord = {
      projectId: 'p-rec',
      savedAt: '2026-12-24T10:02:00.000Z',
      project: { ...loaded, name: 'Recovered Name' },
    };

    expect(hasNewerRecoveryDraft(loaded, staleDraft)).toBe(false);
    expect(hasNewerRecoveryDraft(loaded, newerDraft)).toBe(true);
  });
});
