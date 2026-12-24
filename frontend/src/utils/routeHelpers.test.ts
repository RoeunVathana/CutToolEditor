import { describe, expect, it } from 'vitest';
import { buildStudioHash, parseStudioHash } from './routeHelpers';

describe('routeHelpers — URL hash persistence across page refreshes', () => {
  it('parses and builds editor routes with projectId, mode, and pageId', () => {
    const route = parseStudioHash('#/editor/proj-123/video/page-2');
    expect(route).toEqual({
      view: 'editor',
      dashboardTab: 'active',
      projectId: 'proj-123',
      editorMode: 'video',
      pageId: 'page-2',
    });
    expect(buildStudioHash(route!)).toBe('#/editor/proj-123/video/page-2');
  });

  it('parses dashboard sub-tabs, gallery, and admin routes', () => {
    expect(parseStudioHash('#/dashboard/favorites')).toEqual({
      view: 'dashboard',
      dashboardTab: 'favorites',
      projectId: null,
    });
    expect(parseStudioHash('#/dashboard/trash')?.dashboardTab).toBe('trash');
    expect(parseStudioHash('#/gallery')?.view).toBe('gallery');
    expect(parseStudioHash('#/admin')?.view).toBe('admin');
    expect(parseStudioHash('/admin')?.view).toBe('admin');

    expect(
      buildStudioHash({ view: 'dashboard', dashboardTab: 'templates', projectId: null })
    ).toBe('#/dashboard/templates');
    expect(buildStudioHash({ view: 'gallery', dashboardTab: 'active', projectId: null })).toBe(
      '#/gallery'
    );
    expect(buildStudioHash({ view: 'admin', dashboardTab: 'active', projectId: null })).toBe(
      '#/admin'
    );
  });

  it('safely URL-encodes and decodes special characters in project and page IDs', () => {
    const hash = buildStudioHash({
      view: 'editor',
      dashboardTab: 'active',
      projectId: 'proj school promo/1',
      editorMode: 'audio',
      pageId: 'page #2',
    });
    const parsed = parseStudioHash(hash);
    expect(parsed?.projectId).toBe('proj school promo/1');
    expect(parsed?.editorMode).toBe('audio');
    expect(parsed?.pageId).toBe('page #2');
  });

  it('returns null for empty or invalid hashes so fallback defaults apply cleanly', () => {
    expect(parseStudioHash('')).toBeNull();
    expect(parseStudioHash('#/')).toBeNull();
    expect(parseStudioHash('#/unknown/path')).toBeNull();
    expect(parseStudioHash('#/editor')).toBeNull();
  });
});
