import { describe, expect, it } from 'vitest';
import type { CanvasLayer } from '../types/studio';
import {
  applyStyleToLayer,
  buildAutoFixPatch,
  extractLayerStyle,
  getGroupMemberIds,
  groupSelectedLayers,
  ungroupSelectedLayers,
} from './processHelpers';

const textA: CanvasLayer = {
  id: 't1',
  name: 'Title',
  type: 'text',
  x: 10,
  y: 10,
  width: 200,
  height: 40,
  rotation: 0,
  opacity: 0.9,
  visible: true,
  locked: false,
  text: 'Hello',
  fontFamily: 'Syne, sans-serif',
  fontSize: 32,
  fontWeight: 800,
  color: '#9AF2C1',
  textEffect: 'neon',
};

const textB: CanvasLayer = {
  ...textA,
  id: 't2',
  name: 'Subtitle',
  color: '#111827',
  fontFamily: 'Inter, sans-serif',
  fontSize: 16,
  textEffect: 'none',
};

describe('Complete Studio Process Helpers (Group, Copy/Paste Style, Preflight Auto-Fix)', () => {
  it('groups and ungroups layers and resolves all group members on click', () => {
    const { layers: grouped, groupId } = groupSelectedLayers([textA, textB], ['t1', 't2'], 'grp-1');
    expect(groupId).toBe('grp-1');
    expect(getGroupMemberIds(grouped, 't1')).toEqual(['t1', 't2']);

    const ungrouped = ungroupSelectedLayers(grouped, ['t1']);
    expect(getGroupMemberIds(ungrouped, 't1')).toEqual(['t1']);
  });

  it('copies and pastes typography & effects cleanly without changing target text', () => {
    const style = extractLayerStyle(textA);
    const patch = applyStyleToLayer(textB, style);
    expect(patch.fontFamily).toBe('Syne, sans-serif');
    expect(patch.color).toBe('#9AF2C1');
    expect(patch.textEffect).toBe('neon');
    expect(patch.text).toBeUndefined();
  });

  it('auto-fixes overflowing text, missing required text, and out-of-bounds elements', () => {
    const overflowFix = buildAutoFixPatch(textA, 800, 800, 'Text overflows its bounding box');
    expect(overflowFix.height).toBeGreaterThan(textA.height);

    const missingFix = buildAutoFixPatch({ ...textA, text: '' }, 800, 800, 'Required field is empty');
    expect(missingFix.text).toBe('Title');

    const boundsFix = buildAutoFixPatch({ ...textA, x: -50, y: 900 }, 800, 800, 'Outside safe margins');
    expect(boundsFix.x).toBeGreaterThanOrEqual(16);
    expect(boundsFix.y).toBeLessThanOrEqual(800 - textA.height - 16);
  });
});
