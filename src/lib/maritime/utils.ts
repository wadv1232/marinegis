// ============================================
// Maritime GIS - Common Utility Functions
// ============================================
// Shared utility functions used across the maritime application.

import { REGION_COORDS, COUNTRY_COORDS } from './constants';

// ============ Coordinate Formatting ============

/**
 * Format latitude/longitude into a human-readable string.
 * Uses directional letters (N/S/E/W) convention.
 */
export function formatCoordinates(lat: number, lng: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lngDir = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}°${latDir} ${Math.abs(lng).toFixed(4)}°${lngDir}`;
}

/**
 * Format coordinates in decimal degrees format.
 */
export function formatDecimalDegrees(lat: number, lng: number): string {
  return `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
}

/**
 * Try to get coordinates for a given region or country name.
 * Returns null if no matching coordinates found.
 */
export function getCoordinatesForLocation(
  region?: string,
  country?: string,
): { lat: number; lng: number } | null {
  if (region && REGION_COORDS[region]) {
    return REGION_COORDS[region];
  }
  if (country && COUNTRY_COORDS[country]) {
    return COUNTRY_COORDS[country];
  }
  return null;
}

// ============ Severity Helpers ============

const SEVERITY_COLOR_MAP: Record<string, string> = {
  emergency: '#ef4444',
  warning: '#f97316',
  advisory: '#eab308',
  info: '#06b6d4',
};

/**
 * Get the hex color for a severity level.
 */
export function getSeverityColor(severity: string): string {
  return SEVERITY_COLOR_MAP[severity] || '#06b6d4';
}

/**
 * Get Tailwind CSS background class for a severity level.
 */
export function getSeverityBg(severity: string): string {
  switch (severity) {
    case 'emergency': return 'bg-red-500/20';
    case 'warning': return 'bg-orange-500/20';
    case 'advisory': return 'bg-yellow-500/20';
    case 'info': return 'bg-cyan-500/20';
    default: return 'bg-cyan-500/20';
  }
}

/**
 * Get Tailwind CSS text class for a severity level.
 */
export function getSeverityTextClass(severity: string): string {
  switch (severity) {
    case 'emergency': return 'text-red-400';
    case 'warning': return 'text-orange-400';
    case 'advisory': return 'text-yellow-400';
    case 'info': return 'text-cyan-400';
    default: return 'text-cyan-400';
  }
}

// ============ Notice Type Helpers ============

const NOTICE_TYPE_COLOR_MAP: Record<string, string> = {
  navigational_warning: '#ef4444',
  correction_notice: '#3b82f6',
  maritime_advisory: '#fbbf24',
  weather_warning: '#a855f7',
  restricted_area: '#f97316',
  chart_correction: '#22d3ee',
  piracy_warning: '#f43f5e',
  search_and_rescue: '#4ade80',
  military_exercise: '#e11d48',
  environmental: '#34d399',
};

/**
 * Get the hex color for a notice type.
 */
export function getNoticeTypeColor(type: string): string {
  return NOTICE_TYPE_COLOR_MAP[type] || '#06b6d4';
}

/**
 * Get Tailwind CSS text class for a notice type.
 */
export function getNoticeTypeTextClass(type: string): string {
  switch (type) {
    case 'navigational_warning': return 'text-red-400';
    case 'correction_notice': return 'text-blue-400';
    case 'maritime_advisory': return 'text-amber-400';
    case 'weather_warning': return 'text-purple-400';
    case 'restricted_area': return 'text-orange-400';
    case 'chart_correction': return 'text-cyan-400';
    case 'piracy_warning': return 'text-rose-400';
    case 'search_and_rescue': return 'text-green-400';
    case 'military_exercise': return 'text-rose-500';
    case 'environmental': return 'text-emerald-400';
    default: return 'text-gray-400';
  }
}

/**
 * Get Tailwind CSS background class for a notice type.
 */
export function getNoticeTypeBgClass(type: string): string {
  switch (type) {
    case 'navigational_warning': return 'bg-red-400/20';
    case 'correction_notice': return 'bg-blue-400/20';
    case 'maritime_advisory': return 'bg-amber-400/20';
    case 'weather_warning': return 'bg-purple-400/20';
    case 'restricted_area': return 'bg-orange-400/20';
    case 'chart_correction': return 'bg-cyan-400/20';
    case 'piracy_warning': return 'bg-rose-400/20';
    case 'search_and_rescue': return 'bg-green-400/20';
    case 'military_exercise': return 'bg-rose-500/20';
    case 'environmental': return 'bg-emerald-400/20';
    default: return 'bg-gray-400/20';
  }
}

// ============ Label Helpers ============

const SEVERITY_LABELS: Record<string, string> = {
  emergency: '紧急',
  warning: '警告',
  advisory: '建议',
  info: '信息',
};

const NOTICE_TYPE_LABELS: Record<string, string> = {
  navigational_warning: '航行警告',
  correction_notice: '改正通告',
  maritime_advisory: '海事公告',
  weather_warning: '气象警告',
  restricted_area: '限航区域',
  chart_correction: '海图改正',
  piracy_warning: '海盗警告',
  search_and_rescue: '搜救信息',
  military_exercise: '军事演习',
  environmental: '环境通报',
};

/**
 * Get the display label for a severity level.
 */
export function getSeverityLabel(severity: string): string {
  return SEVERITY_LABELS[severity] || severity;
}

/**
 * Get the display label for a notice type.
 */
export function getNoticeTypeLabel(type: string): string {
  return NOTICE_TYPE_LABELS[type] || type;
}

// ============ Time Formatting ============

/**
 * Format a date string as relative time (e.g., "3小时前").
 * Returns '未知' for null/invalid input.
 */
export function formatRelativeTime(dateStr: string | null): string {
  if (!dateStr) return '未知';
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return '未知';
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return '刚刚';
  if (diffMin < 60) return `${diffMin}分钟前`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `${diffH}小时前`;
  const diffD = Math.floor(diffH / 24);
  if (diffD < 30) return `${diffD}天前`;
  return date.toLocaleDateString('zh-CN');
}

/**
 * Format a date string to a localized date display.
 */
export function formatDate(dateStr: string | null): string {
  if (!dateStr) return '—';
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// ============ Text Utilities ============

/**
 * Truncate text to a maximum length, appending ellipsis if needed.
 */
export function truncateText(text: string, maxLength: number): string {
  if (!text) return '';
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength) + '...';
}

/**
 * Clean HTML to plain text (remove tags, scripts, styles).
 */
export function htmlToText(html: string): string {
  return html
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Safely parse a JSON string, returning the fallback on failure.
 */
export function safeJsonParse<T>(str: string, fallback: T): T {
  try {
    return JSON.parse(str) as T;
  } catch {
    return fallback;
  }
}

// ============ Confidence Helpers ============

/**
 * Get a human-readable confidence label based on the numeric value.
 */
export function getConfidenceLabel(confidence: number): string {
  if (confidence >= 0.8) return '高';
  if (confidence >= 0.5) return '中';
  return '低';
}

/**
 * Get a color representing confidence level (green/yellow/red).
 */
export function getConfidenceColor(confidence: number): string {
  if (confidence >= 0.8) return '#4ade80';
  if (confidence >= 0.5) return '#fbbf24';
  return '#f87171';
}
