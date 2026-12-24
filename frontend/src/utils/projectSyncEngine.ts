import type { StudioProject } from '../types/studio';

export type SyncStatus = 'idle' | 'saving' | 'saved' | 'offline' | 'error';

export interface RecoveryDraftRecord {
  projectId: string;
  savedAt: string;
  project: StudioProject;
}

const RECOVERY_PREFIX = 'cuttool_recovery_draft_v1:';

/**
 * Persist a lightweight local crash-recovery copy immediately on edit.
 * Cleared automatically once the project successfully syncs to PostgreSQL.
 */
export function saveRecoveryDraft(project: StudioProject): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const rec: RecoveryDraftRecord = {
      projectId: project.id,
      savedAt: new Date().toISOString(),
      project,
    };
    localStorage.setItem(`${RECOVERY_PREFIX}${project.id}`, JSON.stringify(rec));
  } catch {
    // Ignore storage quota overflow
  }
}

export function loadRecoveryDraft(projectId: string): RecoveryDraftRecord | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`${RECOVERY_PREFIX}${projectId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RecoveryDraftRecord;
    if (parsed && parsed.project && parsed.project.id === projectId) {
      return parsed;
    }
  } catch {
    // Ignore corrupt entry
  }
  return null;
}

export function clearRecoveryDraft(projectId: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(`${RECOVERY_PREFIX}${projectId}`);
  } catch {
    // Ignore
  }
}

/**
 * Determine whether a local recovery draft is strictly newer than the currently loaded project.
 */
export function hasNewerRecoveryDraft(
  loadedProject: StudioProject,
  draft: RecoveryDraftRecord | null
): boolean {
  if (!draft) return false;
  const draftMs = Date.parse(draft.savedAt || draft.project.updatedAt || '');
  const loadedMs = Date.parse(loadedProject.updatedAt || '');
  if (!Number.isFinite(draftMs)) return false;
  if (!Number.isFinite(loadedMs)) return true;
  // Require at least 1.5s difference so identical saves don't trigger recovery banner
  return draftMs > loadedMs + 1500;
}

export interface SyncTransportResult {
  ok: boolean;
  offline?: boolean;
  error?: string;
}

export interface ProjectSyncQueueOptions {
  debounceMs?: number;
  maxRetries?: number;
  retryDelayMs?: number;
  transport: (project: StudioProject) => Promise<SyncTransportResult>;
  onStatusChange?: (status: SyncStatus, message?: string) => void;
}

/**
 * Production Debounced Autosave + Auto-Retry + Offline Flush Queue.
 * Coalesces rapid drags/sliders into a single DB upsert, retries transient failures once,
 * and allows explicit flush before export/navigation or when returning online.
 */
export class ProjectSyncQueue {
  private readonly debounceMs: number;
  private readonly maxRetries: number;
  private readonly retryDelayMs: number;
  private readonly transport: (project: StudioProject) => Promise<SyncTransportResult>;
  private readonly onStatusChange?: (status: SyncStatus, message?: string) => void;

  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private pendingProjects = new Map<string, StudioProject>();
  private failedQueue = new Map<string, StudioProject>();

  constructor(opts: ProjectSyncQueueOptions) {
    this.debounceMs = opts.debounceMs ?? 450;
    this.maxRetries = opts.maxRetries ?? 1;
    this.retryDelayMs = opts.retryDelayMs ?? 900;
    this.transport = opts.transport;
    this.onStatusChange = opts.onStatusChange;
  }

  enqueue(project: StudioProject): void {
    saveRecoveryDraft(project);
    this.pendingProjects.set(project.id, project);
    this.onStatusChange?.('saving');

    const prevTimer = this.timers.get(project.id);
    if (prevTimer) clearTimeout(prevTimer);

    const timer = setTimeout(() => {
      this.timers.delete(project.id);
      void this.dispatchProject(project.id);
    }, this.debounceMs);
    this.timers.set(project.id, timer);
  }

  async flushNow(projectId?: string): Promise<boolean> {
    const ids = projectId
      ? [projectId]
      : Array.from(new Set([...this.pendingProjects.keys(), ...this.failedQueue.keys()]));
    if (ids.length === 0) return true;

    let allOk = true;
    for (const id of ids) {
      const timer = this.timers.get(id);
      if (timer) {
        clearTimeout(timer);
        this.timers.delete(id);
      }
      const ok = await this.dispatchProject(id);
      if (!ok) allOk = false;
    }
    return allOk;
  }

  getPendingCount(): number {
    return new Set([...this.pendingProjects.keys(), ...this.failedQueue.keys()]).size;
  }

  private async dispatchProject(projectId: string): Promise<boolean> {
    const proj = this.pendingProjects.get(projectId) || this.failedQueue.get(projectId);
    if (!proj) return true;
    this.pendingProjects.delete(projectId);
    this.onStatusChange?.('saving');

    let attempt = 0;
    while (attempt <= this.maxRetries) {
      const res = await this.transport(proj);
      if (res.ok) {
        this.failedQueue.delete(projectId);
        // Only clear recovery draft if no newer edit arrived while request was in flight
        if (!this.pendingProjects.has(projectId)) {
          clearRecoveryDraft(projectId);
        }
        this.onStatusChange?.('saved');
        return true;
      }

      if (res.offline) {
        this.failedQueue.set(projectId, proj);
        this.onStatusChange?.('offline', 'Offline — draft safely stored locally');
        return false;
      }

      attempt += 1;
      if (attempt <= this.maxRetries) {
        await new Promise((r) => setTimeout(r, this.retryDelayMs));
      } else {
        this.failedQueue.set(projectId, proj);
        this.onStatusChange?.('error', res.error || 'Could not sync to database');
        return false;
      }
    }

    return false;
  }
}
