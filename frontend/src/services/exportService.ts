import type { EditorState, ExportSnapshot } from '../types/editor';

export function createImmutableExportSnapshot(
  existingExports: ExportSnapshot[],
  currentState: EditorState,
  projectName: string
): ExportSnapshot {
  const nextVersion =
    existingExports.length === 0
      ? 1
      : Math.max(...existingExports.map((e) => e.version)) + 1;

  const safeSlug =
    projectName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'cuttool-project';

  return Object.freeze({
    id: `exp-${Date.now()}-v${nextVersion}`,
    version: nextVersion,
    createdAt: new Date().toISOString(),
    editorState: Object.freeze(structuredClone(currentState)),
    fileName: `${safeSlug}-v${nextVersion}.mp4`,
    status: 'completed',
  });
}
