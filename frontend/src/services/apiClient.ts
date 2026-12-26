import type { DesignPage, StudioProject } from '../types/studio';

export const API_BASE_URL =
  import.meta.env.VITE_API_URL?.replace(/\/$/, '') || 'http://localhost:5000';

export async function apiPost<T>(path: string, body: unknown): Promise<T> {
  const isLongRender = /\/(render-mp4|render-dubbing-mp4|remove-chinese-text)$/i.test(path);
  const maxAttempts = isLongRender ? 1 : 3;
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(`${API_BASE_URL}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg =
          (data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
            ? data.error
            : data?.error?.message) || `Request failed (${res.status})`;
        if ((res.status === 502 || res.status === 503 || res.status === 504) && attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 600 * attempt + Math.floor(Math.random() * 250)));
          continue;
        }
        throw new Error(msg);
      }
      return data as T;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error('Network error');
      const isNetworkBlip = /failed to fetch|networkerror|load failed|ecconnrefused/i.test(lastError.message);
      if (isNetworkBlip && attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 650 * attempt + Math.floor(Math.random() * 250)));
        continue;
      }
      throw lastError;
    }
  }
  throw lastError || new Error('Request failed.');
}

export async function fetchProjectsFromDb(): Promise<StudioProject[] | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/projects`);
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data.projects) ? (data.projects as StudioProject[]) : null;
  } catch {
    return null;
  }
}

export interface SyncResult {
  ok: boolean;
  offline?: boolean;
  error?: string;
}

export async function syncProjectToDb(project: StudioProject): Promise<SyncResult> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, offline: true, error: 'Browser is offline' };
  }
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), 9000) : null;
  try {
    const res = await fetch(`${API_BASE_URL}/api/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(project),
      signal: controller?.signal,
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      const msg = body?.error?.message || `Save failed (HTTP ${res.status})`;
      return { ok: false, error: msg };
    }
    return { ok: true };
  } catch (err) {
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    return {
      ok: false,
      offline: isOffline,
      error: err instanceof Error ? err.message : 'Network error',
    };
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

export async function deleteProjectInDb(projectId: string, permanent = false): Promise<void> {
  try {
    await fetch(
      `${API_BASE_URL}/api/projects/${encodeURIComponent(projectId)}${permanent ? '?permanent=true' : ''}`,
      { method: 'DELETE' }
    );
  } catch {
    // Graceful fallback
  }
}

export interface StudioLibraryAsset {
  id: string;
  name: string;
  category: 'icon' | 'badge' | 'image' | 'logo' | 'background';
  tags: string;
  mimeType: string;
  dataUrl: string;
  uploadedBy?: string;
  createdAt?: string;
}

export async function searchStudioAssets(
  q = '',
  category = 'all'
): Promise<{ assets: StudioLibraryAsset[]; source: string }> {
  const params = new URLSearchParams();
  if (q.trim()) params.set('q', q.trim());
  if (category && category !== 'all') params.set('category', category);
  const res = await fetch(`${API_BASE_URL}/api/assets?${params.toString()}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as { assets: StudioLibraryAsset[]; source: string };
}

export async function uploadAdminAsset(payload: {
  name: string;
  category: StudioLibraryAsset['category'];
  tags: string;
  mimeType: string;
  dataUrl: string;
}): Promise<StudioLibraryAsset> {
  const data = await apiPost<{ asset: StudioLibraryAsset }>('/api/assets', payload);
  return data.asset;
}

export async function deleteAdminAsset(assetId: string): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/assets/${encodeURIComponent(assetId)}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error(`Delete failed (${res.status})`);
}

export type SongCategory =
  | 'trending'
  | 'vlog'
  | 'phonk'
  | 'chill'
  | 'romantic'
  | 'cinematic'
  | 'pop'
  | 'holiday'
  | 'sfx';

export interface StudioSongItem {
  id: string;
  title: string;
  artist: string;
  category: SongCategory | string;
  tags: string;
  durationSec: number;
  mimeType: string;
  audioUrl: string;
  coverUrl?: string;
  isSfx?: boolean;
  uploadedBy?: string;
  createdAt?: string;
}

export function resolveSongAudioUrl(audioUrl: string): string {
  if (!audioUrl) return '';
  if (audioUrl.startsWith('http://') || audioUrl.startsWith('https://') || audioUrl.startsWith('data:') || audioUrl.startsWith('blob:')) {
    return audioUrl;
  }
  return `${API_BASE_URL}${audioUrl.startsWith('/') ? audioUrl : `/${audioUrl}`}`;
}

export async function searchStudioSongs(
  q = '',
  category = 'all'
): Promise<{ songs: StudioSongItem[]; source: string }> {
  const params = new URLSearchParams();
  if (q.trim()) params.set('q', q.trim());
  if (category && category !== 'all') params.set('category', category);
  const res = await fetch(`${API_BASE_URL}/api/songs?${params.toString()}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as { songs: StudioSongItem[]; source: string };
}

export async function uploadAdminSong(payload: {
  title: string;
  artist: string;
  category: string;
  tags: string;
  durationSec: number;
  mimeType: string;
  audioDataUrl: string;
  coverUrl?: string;
  isSfx?: boolean;
}): Promise<StudioSongItem> {
  const data = await apiPost<{ song: StudioSongItem }>('/api/songs', payload);
  return data.song;
}

export async function deleteAdminSong(songId: string): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/songs/${encodeURIComponent(songId)}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error(`Delete failed (${res.status})`);
}

export interface StudioAdminTemplate {
  id: string;
  name: string;
  kind: 'slide-deck' | 'design';
  category: string;
  style: string;
  description: string;
  badge: string;
  accentColor: string;
  width: number;
  height: number;
  formatLabel: string;
  pages: DesignPage[];
  uploadedBy?: string;
  createdAt?: string;
}

export const STUDIO_TEMPLATES_UPDATED_EVENT = 'cuttool:templates-updated';

export async function fetchStudioTemplates(
  q = '',
  category = 'all',
  kind: 'all' | 'slide-deck' | 'design' = 'all'
): Promise<{ templates: StudioAdminTemplate[]; source: string }> {
  try {
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (category && category !== 'all') params.set('category', category);
    if (kind && kind !== 'all') params.set('kind', kind);
    const qs = params.toString();
    const res = await fetch(`${API_BASE_URL}/api/templates${qs ? `?${qs}` : ''}`);
    if (!res.ok) return { templates: [], source: 'offline' };
    const data = (await res.json()) as { templates?: StudioAdminTemplate[]; source?: string };
    return {
      templates: Array.isArray(data.templates) ? data.templates : [],
      source: data.source || 'postgresql',
    };
  } catch {
    return { templates: [], source: 'offline' };
  }
}

export async function createAdminTemplate(payload: {
  name: string;
  kind: 'slide-deck' | 'design';
  category: string;
  style?: string;
  description: string;
  badge?: string;
  accentColor?: string;
  width: number;
  height: number;
  formatLabel?: string;
  pages: DesignPage[];
}): Promise<StudioAdminTemplate> {
  const data = await apiPost<{ template: StudioAdminTemplate }>('/api/templates', payload);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(STUDIO_TEMPLATES_UPDATED_EVENT));
  }
  return data.template;
}

export async function deleteAdminTemplate(templateId: string): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/templates/${encodeURIComponent(templateId)}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error(`Delete failed (${res.status})`);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(STUDIO_TEMPLATES_UPDATED_EVENT));
  }
}

export interface McpToolSchema {
  name: string;
  description: string;
  category: 'projects' | 'templates' | 'media' | 'ai' | 'quality';
  inputSchema: {
    type: 'object';
    properties: Record<string, { type: string; description: string; enum?: string[] }>;
    required?: string[];
  };
}

export interface McpResourceInfo {
  uri: string;
  name: string;
  description: string;
  mimeType: string;
}

export interface McpPromptInfo {
  name: string;
  description: string;
  arguments: Array<{ name: string; description: string; required?: boolean }>;
}

export interface McpServerInfoResponse {
  protocolVersion: string;
  serverInfo: { name: string; version: string; title: string };
  transports: { httpEndpoint: string; stdioCommand: string };
  capabilities: { tools: number; resources: number; prompts: number };
  geminiConfigured: boolean;
  database: { connected: boolean; engine: string; error: string | null };
  tools: McpToolSchema[];
  resources: McpResourceInfo[];
  prompts: McpPromptInfo[];
}

export interface McpTraceStep {
  step: number;
  phase: 'initialize' | 'tools/list' | 'plan' | 'tools/call' | 'complete';
  label: string;
  method?: string;
  toolName?: string;
  durationMs: number;
  status: 'ok' | 'error';
  summary: string;
  payload?: unknown;
}

export interface McpAgentResponse {
  reply: string;
  planSource: 'gemini' | 'smart-router';
  selectedTool: string;
  toolArguments: Record<string, unknown>;
  structuredResult: Record<string, unknown>;
  trace: McpTraceStep[];
  createdTemplate?: StudioAdminTemplate;
  suggestedCanvasText?: string;
}

export async function fetchMcpInfo(): Promise<McpServerInfoResponse> {
  const res = await fetch(`${API_BASE_URL}/api/mcp/info`);
  if (!res.ok) throw new Error(`Unable to load MCP server info (HTTP ${res.status})`);
  return (await res.json()) as McpServerInfoResponse;
}

export async function sendMcpJsonRpc<T = unknown>(
  method: string,
  params: Record<string, unknown> = {}
): Promise<{ jsonrpc: '2.0'; id: number; result?: T; error?: { code: number; message: string } }> {
  const data = await apiPost<{
    jsonrpc: '2.0';
    id: number;
    result?: T;
    error?: { code: number; message: string };
  }>('/api/mcp', {
    jsonrpc: '2.0',
    id: Date.now(),
    method,
    params,
  });
  if (
    method === 'tools/call' &&
    params.name === 'create_slide_deck_template' &&
    typeof window !== 'undefined'
  ) {
    window.dispatchEvent(new CustomEvent(STUDIO_TEMPLATES_UPDATED_EVENT));
  }
  return data;
}

export async function runMcpAgent(payload: {
  prompt: string;
  projectId?: string;
  projectContext?: {
    id?: string;
    name?: string;
    width?: number;
    height?: number;
    pages?: DesignPage[];
  };
}): Promise<McpAgentResponse> {
  const data = await apiPost<McpAgentResponse>('/api/mcp/agent', payload);
  if (data.createdTemplate && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(STUDIO_TEMPLATES_UPDATED_EVENT));
  }
  return data;
}

export type AiSlideLayoutKind =
  | 'cover'
  | 'agenda'
  | 'kpi'
  | 'two-col'
  | 'steps'
  | 'quote'
  | 'closing';

export type AiSlideThemeId =
  | 'khmer-vintage'
  | 'obsidian-aurora'
  | 'editorial-cream'
  | 'royal-navy'
  | 'marketing-pop'
  | 'clean-studio';

export interface AiGeneratedSlideSpec {
  slideNumber: number;
  layout: AiSlideLayoutKind;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  bullets?: string[];
  metrics?: Array<{ value: string; label: string; detail?: string }>;
  leftTitle?: string;
  leftBody?: string;
  rightTitle?: string;
  rightBody?: string;
  steps?: Array<{ step: string; title: string; detail: string }>;
  quote?: string;
  quoteAuthor?: string;
  notes: string;
}

export interface AiSlideDeckOutlineResponse {
  deckTitle: string;
  subtitle: string;
  recommendedThemeId: AiSlideThemeId;
  language: 'en' | 'khmer-en';
  source: 'gemini' | 'smart-engine';
  slides: AiGeneratedSlideSpec[];
}

export async function generateAiSlideDeck(payload: {
  prompt: string;
  slideCount?: number;
  language?: 'auto' | 'en' | 'khmer-en';
  themeId?: 'auto' | AiSlideThemeId;
}): Promise<AiSlideDeckOutlineResponse> {
  return apiPost<AiSlideDeckOutlineResponse>('/api/ai/generate-slides', payload);
}

import { makeVaultMediaUrl, saveBlobToMediaVault } from '../utils/localMediaVault';

export async function restoreProjectInDb(projectId: string): Promise<void> {
  try {
    await fetch(`${API_BASE_URL}/api/projects/${encodeURIComponent(projectId)}/restore`, {
      method: 'POST',
    });
  } catch {
    // Graceful fallback
  }
}

export function resolveStudioMediaUrl(mediaUrl?: string): string {
  if (!mediaUrl) return '';
  if (
    mediaUrl.startsWith('http://') ||
    mediaUrl.startsWith('https://') ||
    mediaUrl.startsWith('data:') ||
    mediaUrl.startsWith('blob:') ||
    mediaUrl.startsWith('idb://')
  ) {
    return mediaUrl;
  }
  return `${API_BASE_URL}${mediaUrl.startsWith('/') ? mediaUrl : `/${mediaUrl}`}`;
}

export interface MediaUploadProgressInfo {
  percent: number;
  loadedBytes: number;
  totalBytes: number;
}

/**
 * Streams a video, audio, or image file directly to backend/uploads/media/
 * so the returned HTTP URL survives browser refreshes (F5) with instant HTTP 206 Range seeking.
 * Uses XMLHttpRequest when `onProgress` is provided so the Video Loading Popup receives live MB/% updates.
 */
export async function uploadPersistentMediaFile(
  file: File,
  options?: {
    onProgress?: (info: MediaUploadProgressInfo) => void;
    signal?: AbortSignal;
  }
): Promise<{ url: string; mediaId: string; sizeBytes: number } | null> {
  if (options?.signal?.aborted) {
    throw new DOMException('Media upload cancelled', 'AbortError');
  }

  if (options?.onProgress && typeof XMLHttpRequest !== 'undefined') {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${API_BASE_URL}/api/media/upload`, true);
      xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
      xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name));

      const onAbort = () => {
        xhr.abort();
      };
      options.signal?.addEventListener('abort', onAbort, { once: true });

      const cleanup = () => {
        options.signal?.removeEventListener('abort', onAbort);
      };

      xhr.upload.onprogress = (ev) => {
        const total = ev.lengthComputable && ev.total > 0 ? ev.total : Math.max(1, file.size);
        const loaded = Math.min(total, Math.max(0, ev.loaded));
        const percent = Math.min(100, Math.round((loaded / total) * 100));
        options.onProgress?.({ percent, loadedBytes: loaded, totalBytes: total });
      };

      xhr.onload = () => {
        cleanup();
        if (xhr.status < 200 || xhr.status >= 300) {
          resolve(null);
          return;
        }
        try {
          const json = JSON.parse(xhr.responseText || '{}') as {
            data?: { url: string; mediaId: string; sizeBytes: number };
          };
          if (!json.data?.url) {
            resolve(null);
            return;
          }
          options.onProgress?.({
            percent: 100,
            loadedBytes: file.size,
            totalBytes: Math.max(1, file.size),
          });
          resolve({
            url: resolveStudioMediaUrl(json.data.url),
            mediaId: json.data.mediaId,
            sizeBytes: json.data.sizeBytes,
          });
        } catch {
          resolve(null);
        }
      };

      xhr.onerror = () => {
        cleanup();
        resolve(null);
      };

      xhr.onabort = () => {
        cleanup();
        reject(new DOMException('Media upload cancelled', 'AbortError'));
      };

      xhr.send(file);
    });
  }

  try {
    const res = await fetch(`${API_BASE_URL}/api/media/upload`, {
      method: 'POST',
      headers: {
        'Content-Type': file.type || 'application/octet-stream',
        'X-File-Name': encodeURIComponent(file.name),
      },
      body: file,
      signal: options?.signal,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      data?: { url: string; mediaId: string; sizeBytes: number };
    };
    if (!json.data?.url) return null;
    return {
      url: resolveStudioMediaUrl(json.data.url),
      mediaId: json.data.mediaId,
      sizeBytes: json.data.sizeBytes,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    return null;
  }
}

/**
 * Saves a File permanently so it NEVER expires on browser refresh (F5):
 * 1) Uploads directly to local Express /uploads/media/ (HTTP 206 streaming, fastest & cross-tab!)
 * 2) Falls back to Browser IndexedDB vault (idb://...) if backend is offline.
 */
export async function persistMediaFile(
  file: File,
  options?: {
    onProgress?: (info: MediaUploadProgressInfo) => void;
    signal?: AbortSignal;
  }
): Promise<{
  persistentUrl: string;
  playbackUrl: string;
  storedIn: 'server' | 'indexeddb' | 'memory';
}> {
  const uploaded = await uploadPersistentMediaFile(file, options);
  if (uploaded?.url) {
    return {
      persistentUrl: uploaded.url,
      playbackUrl: uploaded.url,
      storedIn: 'server',
    };
  }

  if (options?.signal?.aborted) {
    throw new DOMException('Media upload cancelled', 'AbortError');
  }

  const vaultKey = `med-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const savedInIdb = await saveBlobToMediaVault(vaultKey, file);
  options?.onProgress?.({
    percent: 100,
    loadedBytes: file.size,
    totalBytes: Math.max(1, file.size),
  });
  const blobUrl = URL.createObjectURL(file);
  if (savedInIdb) {
    return {
      persistentUrl: makeVaultMediaUrl(vaultKey),
      playbackUrl: blobUrl,
      storedIn: 'indexeddb',
    };
  }
  return {
    persistentUrl: blobUrl,
    playbackUrl: blobUrl,
    storedIn: 'memory',
  };
}
