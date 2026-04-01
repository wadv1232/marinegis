// ============================================
// Maritime GIS - Parser Abstraction Layer Types
// ============================================
// Type definitions for the data source parser system.

// ─── Source Parser Result ───────────────────────────────────────

export interface SourceParserResult {
  success: boolean;
  notices: ParsedNotice[];
  error?: string;
  metadata?: SourceParserMetadata;
}

export interface SourceParserMetadata {
  sourceUrl: string;
  fetchedAt: string;
  totalItems: number;
  parsedItems: number;
  parserType: string;
  elapsedTimeMs?: number;
}

// ─── Parsed Notice ──────────────────────────────────────────────

export interface ParsedNotice {
  title: string;
  summary: string;
  content: string;
  sourceUrl: string;
  sourceName: string;
  referenceId: string;
  publishedAt: string | null;
  noticeType: string;
  region: string;
  country: string;
  seaArea: string;
  severity: string;
  latitude: number | null;
  longitude: number | null;
  geoType: string;
  geojson: Record<string, unknown> | null;
  keywords: string[];
  confidence: number;
  /** Original raw content for traceability */
  rawContent?: string;
}

// ─── Source Configuration ───────────────────────────────────────

export interface SourceConfig {
  id: string;
  name: string;
  country: string;
  region: string;
  organization: string;
  sourceType: 'web_search' | 'pdf_list' | 'web_page' | 'api' | 'rss';
  baseUrl: string;
  crawlConfig: Record<string, unknown>;
  enabled: boolean;
}

// ─── Parser Interface ───────────────────────────────────────────

export interface SourceParser {
  /** Unique parser type identifier */
  readonly type: string;

  /** Human-readable parser name */
  readonly name: string;

  /** Supported source types */
  readonly supportedTypes: SourceConfig['sourceType'][];

  /**
   * Execute parsing on a data source configuration.
   * @param config - The source configuration
   * @param options - Optional parsing options
   * @returns Parsed result with notices and metadata
   */
  parse(
    config: SourceConfig,
    options?: ParseOptions,
  ): Promise<SourceParserResult>;
}

// ─── Parse Options ──────────────────────────────────────────────

export interface ParseOptions {
  /** Preview mode: only parse the first N items */
  previewLimit?: number;
  /** Maximum number of items to parse */
  maxItems?: number;
  /** Whether to skip geo extraction (faster for preview) */
  skipGeoExtraction?: boolean;
  /** Whether to skip content enrichment */
  skipEnrichment?: boolean;
  /** Custom headers for HTTP requests */
  headers?: Record<string, string>;
  /** Request timeout in milliseconds */
  timeoutMs?: number;
}

// ─── Geo Extraction Types ───────────────────────────────────────

export interface GeoExtractionResult {
  latitude: number | null;
  longitude: number | null;
  geoType: string;
  geojson: Record<string, unknown> | null;
  confidence: number;
  region: string;
  seaArea: string;
}

// ─── Classification Types ───────────────────────────────────────

export interface NoticeClassification {
  noticeType: string;
  severity: string;
  keywords: string[];
  confidence: number;
}

// ─── Parse Progress (for streaming/real-time updates) ───────────

export type ParseStatus = 'idle' | 'fetching' | 'parsing' | 'extracting_geo' | 'classifying' | 'done' | 'error';

export interface ParseProgress {
  status: ParseStatus;
  current: number;
  total: number;
  message: string;
  startedAt: string;
  updatedAt: string;
}
