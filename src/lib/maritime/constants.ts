// ============================================
// Maritime GIS - Shared Constants
// ============================================
// Extracted from mini-services/maritime-agent/index.ts and src/components/maritime/types.ts
// These constants are shared between frontend and backend.

// ============ Region Coordinate Mapping ============
// Maps region/sea area names to approximate center coordinates (WGS84)
// Copied from mini-services/maritime-agent/index.ts - do NOT modify the mini-service.
export const REGION_COORDS: Record<string, { lat: number; lng: number }> = {
  'South China Sea': { lat: 12.5, lng: 114.0 },
  'East China Sea': { lat: 30.0, lng: 125.0 },
  'Sea of Japan': { lat: 39.0, lng: 134.0 },
  'Strait of Malacca': { lat: 2.5, lng: 101.0 },
  'North Pacific': { lat: 35.0, lng: 160.0 },
  'South Pacific': { lat: -20.0, lng: 160.0 },
  'Indian Ocean': { lat: -10.0, lng: 75.0 },
  'Arabian Sea': { lat: 18.0, lng: 65.0 },
  'Bay of Bengal': { lat: 14.0, lng: 88.0 },
  'Mediterranean': { lat: 36.0, lng: 18.0 },
  'North Atlantic': { lat: 45.0, lng: -30.0 },
  'North Sea': { lat: 56.0, lng: 3.0 },
  'Baltic Sea': { lat: 58.0, lng: 20.0 },
  'Persian Gulf': { lat: 26.5, lng: 52.0 },
  'Red Sea': { lat: 21.0, lng: 38.0 },
  'Gulf of Aden': { lat: 12.5, lng: 48.0 },
  'Caribbean': { lat: 15.0, lng: -75.0 },
  'Gulf of Mexico': { lat: 26.0, lng: -90.0 },
  'English Channel': { lat: 50.0, lng: -1.5 },
  'East Africa': { lat: -5.0, lng: 42.0 },
  'West Africa': { lat: 5.0, lng: -5.0 },
  'Southeast Asia': { lat: 5.0, lng: 110.0 },
  'Oceania': { lat: -25.0, lng: 135.0 },
  'North America': { lat: 40.0, lng: -100.0 },
  'Europe': { lat: 50.0, lng: 10.0 },
  'Antarctica': { lat: -75.0, lng: 0.0 },
  'Worldwide': { lat: 20.0, lng: 0.0 },
  // Chinese sea regions
  '南海': { lat: 12.5, lng: 114.0 },
  '东海': { lat: 30.0, lng: 125.0 },
  '黄海': { lat: 35.0, lng: 122.0 },
  '渤海': { lat: 38.5, lng: 119.5 },
};

// ============ Country Coordinate Mapping ============
// Maps country names to approximate center coordinates (WGS84)
// Copied from mini-services/maritime-agent/index.ts - do NOT modify the mini-service.
export const COUNTRY_COORDS: Record<string, { lat: number; lng: number }> = {
  'China': { lat: 35.0, lng: 105.0 },
  'Japan': { lat: 36.0, lng: 138.0 },
  'United States': { lat: 37.0, lng: -95.0 },
  'United Kingdom': { lat: 54.0, lng: -2.0 },
  'Australia': { lat: -25.0, lng: 134.0 },
  'India': { lat: 21.0, lng: 78.0 },
  'Singapore': { lat: 1.35, lng: 103.82 },
  'Malaysia': { lat: 4.0, lng: 110.0 },
  'Indonesia': { lat: -5.0, lng: 120.0 },
  'Philippines': { lat: 13.0, lng: 122.0 },
  'South Korea': { lat: 35.9, lng: 127.8 },
  'Germany': { lat: 51.0, lng: 10.0 },
  'France': { lat: 46.0, lng: 2.0 },
  'Netherlands': { lat: 52.1, lng: 5.3 },
  'Italy': { lat: 42.5, lng: 12.5 },
  'Greece': { lat: 39.0, lng: 22.0 },
  'Turkey': { lat: 39.0, lng: 35.0 },
  'Egypt': { lat: 26.8, lng: 30.8 },
  'Saudi Arabia': { lat: 24.0, lng: 45.0 },
  'UAE': { lat: 23.4, lng: 53.8 },
  'Iran': { lat: 32.4, lng: 53.7 },
  'Pakistan': { lat: 30.4, lng: 69.3 },
  'Sri Lanka': { lat: 7.9, lng: 80.8 },
  'Bangladesh': { lat: 23.7, lng: 90.4 },
  'Thailand': { lat: 15.9, lng: 100.9 },
  'Vietnam': { lat: 14.1, lng: 108.3 },
  'Brazil': { lat: -14.2, lng: -51.9 },
  'Nigeria': { lat: 9.1, lng: 8.7 },
  'South Africa': { lat: -30.6, lng: 22.9 },
  'Kenya': { lat: -0.02, lng: 37.9 },
  'Tanzania': { lat: -6.4, lng: 34.9 },
  'Mozambique': { lat: -18.7, lng: 35.5 },
  'International': { lat: 20.0, lng: 0.0 },
};

// ============ Notice Type Values ============
export const NOTICE_TYPES_LIST = [
  'navigational_warning',
  'correction_notice',
  'maritime_advisory',
  'weather_warning',
  'restricted_area',
  'chart_correction',
  'piracy_warning',
  'search_and_rescue',
  'military_exercise',
  'environmental',
] as const;

// ============ Severity Level Values ============
export const SEVERITY_LEVELS_LIST = [
  'emergency',
  'warning',
  'advisory',
  'info',
] as const;

// ============ Maritime Regions (Chinese names) ============
export const MARITIME_REGIONS = [
  '北海', '黄海', '东海', '南海',
  '日本海', '菲律宾海', '苏禄海', '苏拉威西海',
  '马六甲海峡', '新加坡海峡', '巽他海峡', '龙目海峡',
  '安达曼海', '孟加拉湾', '阿拉伯海', '波斯湾',
  '红海', '地中海', '黑海', '亚丁湾',
  '印度洋', '太平洋', '大西洋', '北冰洋',
] as const;

// ============ Maritime Countries ============
export const MARITIME_COUNTRIES = [
  '中国', '日本', '韩国', '新加坡', '马来西亚', '印度尼西亚', '菲律宾',
  '越南', '泰国', '印度', '斯里兰卡', '孟加拉国', '巴基斯坦', '伊朗',
  '沙特阿拉伯', '阿联酋', '阿曼', '埃及', '土耳其', '希腊', '意大利',
  '法国', '英国', '荷兰', '德国', '西班牙', '美国', '加拿大', '巴西',
  '澳大利亚', '新西兰', '南非', '尼日利亚', '肯尼亚', '坦桑尼亚',
  '莫桑比克', '国际组织', 'European Union', 'International',
] as const;

// ============ Agent Status Values ============
export const AGENT_STATUS_VALUES = ['active', 'running', 'error', 'disabled'] as const;

// ============ Mini-service Base URL ============
export const AGENT_SERVICE_URL = process.env.AGENT_SERVICE_URL || 'http://localhost:3003';

// ============ Default Pagination ============
export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 500;
export const AGENT_RUN_TIMEOUT_MS = 120000; // 2 minutes
