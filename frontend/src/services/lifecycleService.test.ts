import { describe, expect, it } from 'vitest';
import { createBlankProject, createProjectFromTemplate, TEMPLATE_GALLERY } from '../data/presets';
import { validateStatusTransition } from './lifecycleService';

describe('Project Lifecycle State Machine Guards', () => {
  it('blocks exporting a deleted project', () => {
    const proj = createProjectFromTemplate(TEMPLATE_GALLERY[0]);
    proj.status = 'deleted';
    const check = validateStatusTransition(proj, 'exporting');
    expect(check.ok).toBe(false);
    expect(check.reason).toContain('Trash');
  });

  it('allows restoring a deleted project back to draft', () => {
    const proj = createProjectFromTemplate(TEMPLATE_GALLERY[0]);
    proj.status = 'deleted';
    expect(validateStatusTransition(proj, 'draft').ok).toBe(true);
  });

  it('blocks approving an empty blank project', () => {
    const empty = createBlankProject({
      name: 'Empty',
      width: 800,
      height: 800,
      unit: 'px',
      mode: 'design',
      formatLabel: '800 × 800 px',
    });
    const check = validateStatusTransition(empty, 'approved');
    expect(check.ok).toBe(false);
    expect(check.reason).toContain('empty');
  });

  it('blocks exporting when required preflight errors exist', () => {
    const proj = createProjectFromTemplate(TEMPLATE_GALLERY[0]);
    const check = validateStatusTransition(proj, 'exporting', [
      {
        id: 'err-1',
        severity: 'error',
        message: 'Required field empty',
        pageId: 'page-1',
        fixHint: 'Fill field',
      },
    ]);
    expect(check.ok).toBe(false);
    expect(check.reason).toContain('required error');
  });
});
