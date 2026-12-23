import type { CanvasLayer, ImageFilters, PreflightIssue, StudioProject } from '../types/studio';

export function buildFilterCss(filters?: ImageFilters, extraCss?: string): string {
  const parts: string[] = [];
  if (filters) {
    const scale = (filters.intensity ?? 100) / 100;
    const brightness = 1 + ((filters.exposure || 0) / 100) * scale;
    const contrast = 1 + ((filters.contrast || 0) / 100) * scale;
    const saturate =
      filters.preset === 'bw'
        ? 0
        : 1 + ((filters.saturation || 0) / 100) * scale + (filters.preset === 'vivid' ? 0.25 * scale : 0);
    const sepia =
      (filters.preset === 'warm' ? 0.22 : 0) * scale +
      (filters.temperature > 0 ? (filters.temperature / 150) * scale : 0);
    const hueRotate =
      (filters.preset === 'cool' ? -12 : 0) * scale +
      (filters.temperature < 0 ? (filters.temperature / 4) * scale : 0);

    if (Math.abs(brightness - 1) > 0.01) parts.push(`brightness(${brightness.toFixed(2)})`);
    if (Math.abs(contrast - 1) > 0.01) parts.push(`contrast(${contrast.toFixed(2)})`);
    if (Math.abs(saturate - 1) > 0.01) parts.push(`saturate(${Math.max(0, saturate).toFixed(2)})`);
    if (sepia > 0.01) parts.push(`sepia(${sepia.toFixed(2)})`);
    if (Math.abs(hueRotate) > 0.5) parts.push(`hue-rotate(${hueRotate.toFixed(0)}deg)`);
  }
  if (extraCss) parts.push(extraCss);
  return parts.join(' ') || 'none';
}

export function isTextOverflowing(layer: CanvasLayer): boolean {
  if (layer.type !== 'text' || !layer.text) return false;
  const fontSize = layer.fontSize ?? 24;
  const lineHeight = layer.lineHeight ?? 1.25;
  const charsPerLine = Math.max(4, Math.floor(layer.width / (fontSize * 0.55)));
  const lines = layer.text.split('\n').reduce((acc, line) => {
    return acc + Math.max(1, Math.ceil(line.length / charsPerLine));
  }, 0);
  const estimatedHeight = lines * fontSize * lineHeight;
  return estimatedHeight > layer.height + 8;
}

export function runPreflight(project: StudioProject): PreflightIssue[] {
  const issues: PreflightIssue[] = [];
  const safeMargin = 24;

  for (const page of project.pages) {
    for (const layer of page.layers) {
      if (!layer.visible) continue;

      if (layer.requiredField && layer.type === 'text' && (!layer.text || !layer.text.trim())) {
        issues.push({
          id: `pf-req-${layer.id}`,
          severity: 'error',
          message: `Required field "${layer.name}" is empty.`,
          pageId: page.id,
          layerId: layer.id,
          fixHint: 'Add the required product details before exporting.',
        });
      }

      if (layer.type === 'text' && layer.maxChars && (layer.text?.length ?? 0) > layer.maxChars) {
        issues.push({
          id: `pf-max-${layer.id}`,
          severity: 'warning',
          message: `"${layer.name}" exceeds recommended ${layer.maxChars} characters.`,
          pageId: page.id,
          layerId: layer.id,
          fixHint: 'Shorten the text or increase the max character limit.',
        });
      }

      if (isTextOverflowing(layer)) {
        issues.push({
          id: `pf-clip-${layer.id}`,
          severity: 'warning',
          message: `Text in "${layer.name}" overflows its bounding box.`,
          pageId: page.id,
          layerId: layer.id,
          fixHint: 'Use "Fit text" or "Resize box" in Properties.',
        });
      }

      if (layer.type === 'image' && !layer.src) {
        issues.push({
          id: `pf-img-${layer.id}`,
          severity: 'error',
          message: `Image layer "${layer.name}" has no source asset.`,
          pageId: page.id,
          layerId: layer.id,
          fixHint: 'Upload or select an image in Properties.',
        });
      }

      if (
        layer.x < safeMargin ||
        layer.y < safeMargin ||
        layer.x + layer.width > project.width - safeMargin ||
        layer.y + layer.height > project.height - safeMargin
      ) {
        // Ignore background-sized shapes
        const isFullBleed = layer.width >= project.width * 0.85 && layer.height >= project.height * 0.85;
        if (!isFullBleed && layer.type === 'text') {
          issues.push({
            id: `pf-margin-${layer.id}`,
            severity: 'warning',
            message: `"${layer.name}" is close to or outside the safe margin.`,
            pageId: page.id,
            layerId: layer.id,
            fixHint: 'Nudge inside the 24px safe area.',
          });
        }
      }
    }
  }

  return issues;
}

export function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}
