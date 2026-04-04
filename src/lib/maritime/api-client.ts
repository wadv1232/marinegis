// ============================================
// Maritime GIS - API Client Utilities
// ============================================
// Centralized API call functions for the maritime frontend.
// These wrap fetch() with consistent error handling and URL patterns.

import { AGENT_SERVICE_URL } from './constants';

const API_BASE = '/api';

// ============ Generic Helpers ============

interface ApiError {
  success: false;
  error: string;
}

function buildUrl(path: string, params?: Record<string, string>): string {
  const url = new URL(`${API_BASE}${path}`, window.location.origin);
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, value);
      }
    });
  }
  return url.toString();
}

async function apiFetch<T>(path: string, params?: Record<string, string>, options?: RequestInit): Promise<T> {
  const url = buildUrl(path, params);
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const errorData = (await res.json().catch(() => ({}))) as ApiError;
    throw new Error(errorData.error || `API request failed with status ${res.status}`);
  }
  return res.json() as Promise<T>;
}

// ============ Maritime Notices API ============

export interface NoticesResponse {
  notices: unknown[];
  total: number;
  limit: number;
  offset: number;
  stats: {
    emergencyCount: number;
    totalWithCoords: number;
  };
}

export async function fetchNotices(params?: Record<string, string>): Promise<NoticesResponse> {
  return apiFetch<NoticesResponse>('/maritime/notices', params);
}

export async function fetchNotice(id: string): Promise<{ notice: unknown }> {
  return apiFetch<{ notice: unknown }>(`/maritime/notices/${id}`);
}

export async function fetchNoticeGeojson(): Promise<unknown> {
  return apiFetch<unknown>('/maritime/notices/geojson');
}

export async function verifyNotice(id: string): Promise<{ success: boolean }> {
  return apiFetch<{ success: boolean }>(`/maritime/notices/${id}/verify`, undefined, {
    method: 'POST',
  });
}

// ============ Maritime Sources API ============

export async function fetchSources(): Promise<{ success: boolean; sources: Record<string, unknown> }> {
  const res = await fetch(`${AGENT_SERVICE_URL}/api/sources`);
  if (!res.ok) throw new Error('Failed to fetch sources from agent service');
  return res.json();
}

export async function fetchSourceStats(): Promise<unknown> {
  return apiFetch<unknown>('/maritime/stats');
}

// ============ Maritime Agents API ============

export interface AgentsResponse {
  agents: unknown[];
}

export async function fetchAgents(): Promise<AgentsResponse> {
  return apiFetch<AgentsResponse>('/maritime/agents');
}

export interface CreateAgentResponse {
  agent: unknown;
}

export async function createAgent(data: Record<string, unknown>): Promise<CreateAgentResponse> {
  return apiFetch<CreateAgentResponse>('/maritime/agents', undefined, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function runAgent(agentId: string): Promise<{ success: boolean; newNotices: number; message: string }> {
  return apiFetch<{ success: boolean; newNotices: number; message: string }>(
    `/maritime/agents/${agentId}/run`,
    undefined,
    { method: 'POST' },
  );
}

// ============ Admin Stats API ============

export interface AdminStatsResponse {
  success: boolean;
  stats: {
    totalNotices: number;
    byType: Record<string, number>;
    byCountry: Record<string, number>;
    bySeverity: Record<string, number>;
    recentNotices: number;
    sources: {
      total: number;
      enabled: number;
      recentCrawls: unknown[];
    };
    agents: {
      total: number;
      active: number;
      health: unknown[];
    };
    recentLogs: unknown[];
  };
}

export async function fetchAdminStats(): Promise<AdminStatsResponse> {
  return apiFetch<AdminStatsResponse>('/admin/stats');
}

// ============ Admin Sources API ============

export interface AdminSourcesResponse {
  success: boolean;
  sources: unknown[];
  total: number;
  page: number;
  limit: number;
}

export async function fetchAdminSources(params?: Record<string, string>): Promise<AdminSourcesResponse> {
  return apiFetch<AdminSourcesResponse>('/admin/sources', params);
}

export async function createAdminSource(data: Record<string, unknown>): Promise<{ success: boolean; source: unknown }> {
  return apiFetch<{ success: boolean; source: unknown }>('/admin/sources', undefined, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

// ============ Admin Countries API ============

export async function fetchAdminCountries(): Promise<{ success: boolean; countries: { name: string; noticeCount: number }[] }> {
  return apiFetch<{ success: boolean; countries: { name: string; noticeCount: number }[] }>('/admin/countries');
}

// ============ Admin Regions API ============

export async function fetchAdminRegions(): Promise<{ success: boolean; regions: { name: string; noticeCount: number }[] }> {
  return apiFetch<{ success: boolean; regions: { name: string; noticeCount: number }[] }>('/admin/regions');
}

// ============ Agent Service (Mini-service) Direct Calls ============
// These call the external maritime-agent mini-service (port 3003)

export async function runPdfAgent(config: {
  baseUrl: string;
  name: string;
  country?: string;
  organization?: string;
  keywords?: string[];
  regions?: string[];
  languages?: string[];
  noticeTypes?: string[];
}): Promise<{
  success: boolean;
  agentName: string;
  sourceType: string;
  noticeCount: number;
  elapsedMs: number;
  notices: unknown[];
}> {
  const res = await fetch(`${AGENT_SERVICE_URL}/api/run-pdf`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(config),
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({ error: 'PDF agent request failed' }));
    throw new Error((errorData as ApiError).error || `PDF agent request failed with status ${res.status}`);
  }
  return res.json();
}

export async function runPredefinedAgent(sourceId: string): Promise<{
  success: boolean;
  agentName: string;
  sourceType: string;
  noticeCount: number;
  elapsedMs: number;
  notices: unknown[];
}> {
  const res = await fetch(`${AGENT_SERVICE_URL}/api/run/${encodeURIComponent(sourceId)}`, {
    method: 'POST',
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({ error: 'Agent run request failed' }));
    throw new Error((errorData as ApiError).error || `Agent run request failed with status ${res.status}`);
  }
  return res.json();
}
