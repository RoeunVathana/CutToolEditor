import type { PreflightIssue, ProjectStatus, StudioProject } from '../types/studio';

export const STATUS_META: Record<ProjectStatus, { label: string; color: string }> = {
  draft: { label: 'Draft', color: '#AAB2BF' },
  editing: { label: 'Editing', color: '#9AF2C1' },
  in_review: { label: 'In Review', color: '#BCA6FF' },
  changes_requested: { label: 'Changes Requested', color: '#F4C56B' },
  approved: { label: 'Approved', color: '#8DE9B8' },
  exporting: { label: 'Exporting', color: '#60A5FA' },
  completed: { label: 'Completed', color: '#8DE9B8' },
  archived: { label: 'Archived', color: '#6F7987' },
  deleted: { label: 'Trash', color: '#F38C8C' },
};

export function isProjectEmpty(project: StudioProject): boolean {
  const layerCount = project.pages.reduce((sum, p) => sum + p.layers.length, 0);
  const clipCount = project.videoClips.length;
  return layerCount === 0 && clipCount === 0;
}

export function validateStatusTransition(
  project: StudioProject,
  target: ProjectStatus,
  preflightIssues: PreflightIssue[] = []
): { ok: boolean; reason?: string } {
  const current: ProjectStatus = project.status || 'draft';

  if (current === 'deleted' && target !== 'draft') {
    return { ok: false, reason: 'Restore this project from Trash before changing its status.' };
  }

  if ((target === 'in_review' || target === 'approved') && isProjectEmpty(project)) {
    return { ok: false, reason: 'An empty project cannot be sent for review or approved.' };
  }

  if (target === 'exporting') {
    const blockingErrors = preflightIssues.filter((i) => i.severity === 'error');
    if (blockingErrors.length > 0) {
      return {
        ok: false,
        reason: `Fix ${blockingErrors.length} required error(s) before exporting.`,
      };
    }
  }

  return { ok: true };
}
