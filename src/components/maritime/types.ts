// ============================================
// Maritime GIS - Shared Frontend Types
// ============================================

export interface MaritimeSource {
  id: string;
  name: string;
  country: string;
  organization: string;
  description: string;
  sourceType: string;
  searchConfig: {
    keywords: string[];
    regions: string[];
    noticeTypes: string[];
    languages: string[];
  };
}

export interface MaritimeAgent {
  id: string;
  name: string;
  country: string;
  organization: string;
  description: string;
  sourceType: string;
  searchConfig: string;
  status: string;
  schedule: string;
  lastRunAt: string | null;
  lastRunStatus: string;
  noticeCount: number;
  createdAt: string;
  sourceId?: string;
}

export interface MaritimeNotice {
  id: string;
  agentId: string;
  noticeType: string;
  title: string;
  summary: string;
  content: string;
  sourceUrl: string;
  sourceName: string;
  referenceId: string;
  publishedAt: string | null;
  fetchedAt: string;
  latitude: number | null;
  longitude: number | null;
  geoType: string;
  geojson: string;
  region: string;
  subRegion: string;
  seaArea: string;
  country: string;
  severity: string;
  status: string;
  validFrom: string | null;
  validTo: string | null;
  keywords: string;
  confidence: number;
  isVerified: boolean;
  createdAt: string;
  agent?: { id: string; name: string; organization: string };
}

export interface MapNotice {
  id: string;
  title: string;
  noticeType: string;
  severity: string;
  latitude: number | null;
  longitude: number | null;
  sourceName: string;
  country: string;
  seaArea: string;
  publishedAt: string | null;
}

export interface NoticeFilters {
  search: string;
  noticeType: string;
  severity: string;
  country: string;
  page: number;
  limit: number;
}

export const NOTICE_TYPES = [
  { value: 'navigational_warning', label: '航行警告', color: 'text-red-400', bg: 'bg-red-400/20' },
  { value: 'correction_notice', label: '改正通告', color: 'text-blue-400', bg: 'bg-blue-400/20' },
  { value: 'maritime_advisory', label: '海事公告', color: 'text-amber-400', bg: 'bg-amber-400/20' },
  { value: 'weather_warning', label: '气象警告', color: 'text-purple-400', bg: 'bg-purple-400/20' },
  { value: 'restricted_area', label: '限航区域', color: 'text-orange-400', bg: 'bg-orange-400/20' },
  { value: 'chart_correction', label: '海图改正', color: 'text-cyan-400', bg: 'bg-cyan-400/20' },
  { value: 'piracy_warning', label: '海盗警告', color: 'text-rose-400', bg: 'bg-rose-400/20' },
  { value: 'search_and_rescue', label: '搜救信息', color: 'text-green-400', bg: 'bg-green-400/20' },
  { value: 'military_exercise', label: '军事演习', color: 'text-rose-500', bg: 'bg-rose-500/20' },
  { value: 'environmental', label: '环境通报', color: 'text-emerald-400', bg: 'bg-emerald-400/20' },
] as const;

export const SEVERITY_LEVELS = [
  { value: 'emergency', label: '紧急', color: '#ef4444', bg: 'bg-red-500/20', text: 'text-red-400' },
  { value: 'warning', label: '警告', color: '#f97316', bg: 'bg-orange-500/20', text: 'text-orange-400' },
  { value: 'advisory', label: '建议', color: '#eab308', bg: 'bg-yellow-500/20', text: 'text-yellow-400' },
  { value: 'info', label: '信息', color: '#06b6d4', bg: 'bg-cyan-500/20', text: 'text-cyan-400' },
] as const;

export interface PredefinedSource {
  id: string;
  name: string;
  sourceType: string;
  country: string;
  organization: string;
  description: string;
  keywords: string[];
  regions: string[];
  _baseUrl?: string;
}

export const MARITIME_REGIONS = [
  '北海', '黄海', '东海', '南海',
  '日本海', '菲律宾海', '苏禄海', '苏拉威西海',
  '马六甲海峡', '新加坡海峡', '巽他海峡', '龙目海峡',
  '安达曼海', '孟加拉湾', '阿拉伯海', '波斯湾',
  '红海', '地中海', '黑海', '亚丁湾',
  '印度洋', '太平洋', '大西洋', '北冰洋',
] as const;

export const SOURCE_TYPES = [
  { value: 'predefined', label: '预定义来源' },
  { value: 'web_search', label: '网络搜索' },
  { value: 'rss', label: 'RSS 订阅' },
  { value: 'api', label: 'API 接口' },
] as const;

export const MARITIME_COUNTRIES = [
  '中国', '日本', '韩国', '新加坡', '马来西亚', '印度尼西亚', '菲律宾',
  '越南', '泰国', '印度', '斯里兰卡', '孟加拉国', '巴基斯坦', '伊朗',
  '沙特阿拉伯', '阿联酋', '阿曼', '埃及', '土耳其', '希腊', '意大利',
  '法国', '英国', '荷兰', '德国', '西班牙', '美国', '加拿大', '巴西',
  '澳大利亚', '新西兰', '南非', '尼日利亚', '肯尼亚', '坦桑尼亚',
  '莫桑比克', '国际组织', 'European Union', 'International',
];

export function getSeverityColor(severity: string): string {
  switch (severity) {
    case 'emergency': return '#ef4444';
    case 'warning': return '#f97316';
    case 'advisory': return '#eab308';
    case 'info': return '#06b6d4';
    default: return '#06b6d4';
  }
}

export function getSeverityLabel(severity: string): string {
  const found = SEVERITY_LEVELS.find(s => s.value === severity);
  return found?.label || severity;
}

export function getNoticeTypeLabel(type: string): string {
  const found = NOTICE_TYPES.find(t => t.value === type);
  return found?.label || type;
}

// ─── Crawl & Review Types ─────────────────────────────────────

export interface CrawlLog {
  id: string;
  sourceId: string | null;
  sourceName: string;
  sourceType: string;
  status: 'running' | 'success' | 'failed' | 'timeout';
  noticeCount: number;
  skippedCount: number;
  errorCount: number;
  errors: string;        // JSON array
  parserUsed: string;
  elapsedMs: number;
  triggeredBy: 'manual' | 'scheduled' | 'api';
  startedAt: string;
  finishedAt: string | null;
  createdAt: string;
}

export interface ReviewNotice {
  id: string;
  noticeType: string;
  severity: string;
  title: string;
  summary: string;
  sourceName: string;
  country: string;
  confidence: number;
  latitude: number | null;
  longitude: number | null;
  isVerified: boolean;
  createdAt: string;
}

export function formatRelativeTime(dateStr: string | null): string {
  if (!dateStr) return '未知';
  const date = new Date(dateStr);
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
