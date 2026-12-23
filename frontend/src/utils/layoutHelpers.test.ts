import { describe, expect, it } from 'vitest';
import type { CanvasLayer } from '../types/studio';
import {
  clampPanelWidth,
  distributeLayers,
  moveLayersByDelta,
  reorderById,
} from './layoutHelpers';

function makeLayer(id: string, x: number, y: number, width = 100, height = 80, locked = false): CanvasLayer {
  return {
    id,
    name: id,
    type: 'shape',
    x,
    y,
    width,
    height,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked,
  };
}

describe('Movable Layout Helpers (Panels, Layers, Multi-Select Group Move & Distribute)', () => {
  it('clamps panel resize widths within safe workspace bounds', () => {
    expect(clampPanelWidth(80, 190, 460)).toBe(190);
    expect(clampPanelWidth(900, 190, 460)).toBe(460);
    expect(clampPanelWidth(312.6, 190, 460)).toBe(313);
  });

  it('reorders layers or pages accurately on drag-and-drop', () => {
    const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
    const reordered = reorderById(items, 'd', 'b', (i) => i.id);
    expect(reordered.map((i) => i.id)).toEqual(['a', 'd', 'b', 'c']);
  });

  it('moves all unlocked selected layers together by delta while keeping locked ones fixed', () => {
    const layers = [
      makeLayer('l1', 10, 20),
      makeLayer('l2', 100, 50),
      makeLayer('l3', 200, 80, 100, 80, true),
    ];
    const moved = moveLayersByDelta(layers, ['l1', 'l2', 'l3'], 35, -10);
    expect(moved[0]).toMatchObject({ x: 45, y: 10 });
    expect(moved[1]).toMatchObject({ x: 135, y: 40 });
    expect(moved[2]).toMatchObject({ x: 200, y: 80 }); // locked stayed put
  });

  it('evenly distributes 3 selected layers horizontally', () => {
    const layers = [
      makeLayer('a', 0, 0, 50),
      makeLayer('b', 60, 0, 50),
      makeLayer('c', 250, 0, 50),
    ];
    const dist = distributeLayers(layers, ['a', 'b', 'c'], 'horizontal');
    expect(dist[0].x).toBe(0);
    expect(dist[1].x).toBe(125); // exact center between 0..50 and 250..300
    expect(dist[2].x).toBe(250);
  });
});
