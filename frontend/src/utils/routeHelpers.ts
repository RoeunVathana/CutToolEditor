import type { StudioProject } from '../types/studio';

export type StudioEditorMode = StudioProject['mode'];
export type AppView = 'dashboard' | 'gallery' | 'editor' | 'admin' | 'drama';
export type DashboardTab = 'active' | 'favorites' | 'templates' | 'trash';

export interface StudioRoute {
  view: AppView;
  dashboardTab: DashboardTab;
  projectId: string | null;
  editorMode?: StudioEditorMode;
  pageId?: string | null;
}

const ROUTE_STORAGE_KEY = 'cuttool_last_route_v1';
const VALID_DASHBOARD_TABS: DashboardTab[] = ['active', 'favorites', 'templates', 'trash'];
const VALID_EDITOR_MODES: StudioEditorMode[] = ['design', 'video', 'audio', 'template', 'drama'];

export const DEFAULT_STUDIO_ROUTE: StudioRoute = {
  view: 'dashboard',
  dashboardTab: 'active',
  projectId: null,
};

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export function parseStudioHash(rawHash: string): StudioRoute | null {
  const cleaned = rawHash.replace(/^#\/?/, '').trim();
  if (!cleaned) return null;

  const parts = cleaned.split('/').filter(Boolean);
  const head = parts[0];

  if (head === 'gallery') {
    return { view: 'gallery', dashboardTab: 'active', projectId: null };
  }

  if (head === 'admin') {
    return { view: 'admin', dashboardTab: 'active', projectId: null };
  }

  if (head === 'drama') {
    return { view: 'drama', dashboardTab: 'active', projectId: null };
  }

  if (head === 'dashboard') {
    const rawTab = parts[1] as DashboardTab | undefined;
    const tab: DashboardTab =
      rawTab && VALID_DASHBOARD_TABS.includes(rawTab) ? rawTab : 'active';
    return { view: 'dashboard', dashboardTab: tab, projectId: null };
  }

  if (head === 'editor' && parts[1]) {
    const projectId = safeDecode(parts[1]);
    const rawMode = parts[2] as StudioEditorMode | undefined;
    const editorMode =
      rawMode && VALID_EDITOR_MODES.includes(rawMode) ? rawMode : undefined;
    const pageId = parts[3] ? safeDecode(parts[3]) : null;
    return {
      view: 'editor',
      dashboardTab: 'active',
      projectId,
      editorMode,
      pageId,
    };
  }

  return null;
}

export function buildStudioHash(route: StudioRoute): string {
  if (route.view === 'gallery') return '#/gallery';
  if (route.view === 'admin') return '#/admin';
  if (route.view === 'drama') return '#/drama';

  if (route.view === 'editor' && route.projectId) {
    const idSeg = encodeURIComponent(route.projectId);
    const modeSeg = route.editorMode || 'design';
    if (route.pageId) {
      return `#/editor/${idSeg}/${modeSeg}/${encodeURIComponent(route.pageId)}`;
    }
    return `#/editor/${idSeg}/${modeSeg}`;
  }

  if (route.dashboardTab && route.dashboardTab !== 'active') {
    return `#/dashboard/${route.dashboardTab}`;
  }
  return '#/dashboard';
}

export function loadInitialRoute(): StudioRoute {
  if (typeof window === 'undefined') return DEFAULT_STUDIO_ROUTE;

  const fromHash = parseStudioHash(window.location.hash);
  if (fromHash) return fromHash;

  const fromPath = parseStudioHash(window.location.pathname);
  if (fromPath) return fromPath;

  try {
    const saved = sessionStorage.getItem(ROUTE_STORAGE_KEY);
    if (saved) {
      const fromSession = parseStudioHash(saved);
      if (fromSession) return fromSession;
    }
  } catch {
    // Ignore storage access errors
  }

  return DEFAULT_STUDIO_ROUTE;
}

export function persistStudioRoute(route: StudioRoute, pushHistory = false): void {
  if (typeof window === 'undefined') return;
  const targetHash = buildStudioHash(route);
  const targetUrl = `/${targetHash}`;

  try {
    sessionStorage.setItem(ROUTE_STORAGE_KEY, targetHash);
  } catch {
    // Ignore storage errors
  }

  if (window.location.hash !== targetHash || window.location.pathname !== '/') {
    try {
      if (pushHistory) {
        window.history.pushState(null, '', targetUrl);
      } else {
        window.history.replaceState(null, '', targetUrl);
      }
    } catch {
      window.location.hash = targetHash;
    }
  }
}
