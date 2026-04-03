// ============================================
// Maritime GIS - Parser Abstraction Layer Types
// ============================================
// Type definitions for the data source parser system.
// Re-exports compatible types from @marinegis/data-crawler module
// and defines maritime-specific types for backward compatibility.

// ─── Import from @marinegis/data-crawler ──────────────────────────

import type {
  DataItem,
  DataParser,
  ParserResult,
  ItemClassification,
  ClassifyFn,
  GeoExtractFn,
  CoordLookupFn,
  ParseOptions as ModuleParseOptions,
  GeoExtractionResult as ModuleGeoExtractionResult,
  ParserMetadata as SourceParserMetadata,
  SourceConfig,
  ParseStatus,
  ParseProgress,
} from '@marinegis/data-crawler';

// ─── Re-export identical types ────────────────────────────────────

export type {
  SourceConfig,
  ParseStatus,
  ParseProgress,
  SourceParserMetadata,
};

// ─── Re-exported module types for generic/advanced use ───────────

export type {
  DataItem,
  DataParser,
  ParserResult,
  ItemClassification,
  ClassifyFn,
  GeoExtractFn,
  CoordLookupFn,
  ModuleParseOptions,
  ModuleGeoExtractionResult,
};

/**
 * Convert a generic DataItem from the module to a maritime ParsedNotice.
 * Maps generic fields (itemType, category, priority) to maritime fields
 * (noticeType, seaArea, severity).
 */
export function dataItemToParsedNotice(item: DataItem): ParsedNotice {
  return {
    ...item,
    noticeType: (item as Record<string, unknown>).noticeType as string || item.itemType || '',
    seaArea: (item as Record<string, unknown>).seaArea as string || item.category || '',
    severity: (item as Record<string, unknown>).severity as string || item.priority || '',
  };
}

/**
 * Convert a maritime ParsedNotice to a generic DataItem for the module.
 * Maps maritime fields (noticeType, seaArea, severity) to generic fields
 * (itemType, category, priority).
 */
export function parsedNoticeToDataItem(notice: ParsedNotice): DataItem {
  const base = notice as unknown as Record<string, unknown>;
  return {
    ...notice,
    itemType: notice.noticeType || (base.itemType as string) || '',
    category: notice.seaArea || (base.category as string) || '',
    priority: notice.severity || (base.priority as string) || '',
  } as DataItem;
}

/**
 * Adapt a module ParserResult (with items: DataItem[]) to a
 * maritime SourceParserResult (with notices: ParsedNotice[]).
 */
export function adaptParserResult(result: ParserResult): SourceParserResult {
  return {
    success: result.success,
    notices: result.items.map(dataItemToParsedNotice),
    error: result.error,
    metadata: result.metadata,
  };
}

// ─── Maritime-Specific Types (backward compatible) ────────────────

/** Result of a source parser with maritime notice array */
export interface SourceParserResult {
  success: boolean;
  notices: ParsedNotice[];
  error?: string;
  metadata?: SourceParserMetadata;
}

/** A parsed maritime notice with domain-specific fields */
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

/** Interface that all maritime source parsers must implement */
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

/** Maritime parse options (subset of module's ParseOptions for backward compat) */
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

/** Maritime geo extraction result with seaArea field */
export interface GeoExtractionResult {
  latitude: number | null;
  longitude: number | null;
  geoType: string;
  geojson: Record<string, unknown> | null;
  confidence: number;
  region: string;
  seaArea: string;
}

/** Maritime notice classification result */
export interface NoticeClassification {
  noticeType: string;
  severity: string;
  keywords: string[];
  confidence: number;
}
