// ============================================
// @marinegis/data-crawler - Core Type Definitions
// ============================================
// Generic data item types for the data acquisition and parsing framework.
// These types are domain-agnostic and can be used for any scraping/parsing use case.

// ─── Data Item ──────────────────────────────────────────────────

/**
 * Represents a generic parsed data item extracted from any data source.
 * Uses an index signature to allow domain-specific extensions while
 * providing a core set of common fields.
 */
export interface DataItem {
  /** Primary title or headline of the item */
  title: string;
  /** Brief summary or excerpt */
  summary: string;
  /** Full text content of the item */
  content: string;
  /** URL of the source where this item was found */
  sourceUrl: string;
  /** Human-readable name of the data source */
  sourceName: string;
  /** Unique reference identifier within the source system */
  referenceId: string;
  /** ISO 8601 date string when the item was published, or null if unknown */
  publishedAt: string | null;
  /** Category or type classification of the item (e.g., 'article', 'alert', 'report') */
  itemType: string;
  /** Domain-specific category (e.g., 'news', 'warning', 'regulation') */
  category: string;
  /** Geographic region the item pertains to */
  region: string;
  /** Country the item pertains to */
  country: string;
  /** Priority level (e.g., 'low', 'medium', 'high', 'critical') */
  priority: string;
  /** Latitude coordinate, or null if not available */
  latitude: number | null;
  /** Longitude coordinate, or null if not available */
  longitude: number | null;
  /** Type of geographic geometry: 'point', 'polygon', 'bbox', 'circle', etc. */
  geoType: string;
  /** GeoJSON geometry object (Point, Polygon, etc.), or null */
  geojson: Record<string, unknown> | null;
  /** Extracted keywords/tags associated with the item */
  keywords: string[];
  /** Confidence score from 0.0 to 1.0 indicating parsing/extractin quality */
  confidence: number;
  /** Original raw content for traceability and debugging */
  rawContent?: string;
  /** Extension slot for domain-specific fields */
  [key: string]: unknown;
}

// ─── Source Configuration ───────────────────────────────────────

/**
 * Configuration for a data source to crawl/parse.
 * Each source has a unique ID, connection details, and crawl behavior settings.
 */
export interface SourceConfig {
  /** Unique identifier for this source configuration */
  id: string;
  /** Human-readable display name */
  name: string;
  /** Primary country the source covers */
  country: string;
  /** Geographic region the source covers */
  region: string;
  /** Organization or entity that operates the source */
  organization: string;
  /** Type of the data source, determines which parser is used */
  sourceType: 'web_search' | 'pdf_list' | 'web_page' | 'api' | 'rss';
  /** Base URL for web-based sources, or endpoint URL for APIs */
  baseUrl: string;
  /** Configuration object passed to the parser (selector rules, keywords, etc.) */
  crawlConfig: Record<string, unknown>;
  /** Whether this source is currently active */
  enabled: boolean;
}

// ─── Parser Result ──────────────────────────────────────────────

/**
 * Result returned by a parser after processing a data source.
 * Contains the parsed data items along with metadata about the parsing operation.
 */
export interface ParserResult {
  /** Whether parsing completed successfully */
  success: boolean;
  /** Array of parsed data items */
  items: DataItem[];
  /** Error message if parsing failed */
  error?: string;
  /** Metadata about the parsing operation */
  metadata?: ParserMetadata;
}

// ─── Parser Metadata ────────────────────────────────────────────

/**
 * Metadata describing a parsing operation's execution context and results.
 */
export interface ParserMetadata {
  /** URL of the source that was parsed */
  sourceUrl: string;
  /** ISO 8601 timestamp of when the fetch started */
  fetchedAt: string;
  /** Total number of items found in the source */
  totalItems: number;
  /** Number of items successfully parsed into DataItem objects */
  parsedItems: number;
  /** Type identifier of the parser used */
  parserType: string;
  /** Time taken for the parsing operation in milliseconds */
  elapsedTimeMs?: number;
}

// ─── Data Parser Interface ──────────────────────────────────────

/**
 * Interface that all data parsers must implement.
 * Parsers are stateless objects that transform source configurations
 * into structured data items.
 */
export interface DataParser {
  /** Unique type identifier for this parser (used for registry lookup) */
  readonly type: string;

  /** Human-readable name for display purposes */
  readonly name: string;

  /** Array of source types this parser can handle */
  readonly supportedTypes: SourceConfig['sourceType'][];

  /**
   * Execute parsing on a data source configuration.
   * @param config - The source configuration describing what to parse
   * @param options - Optional parsing behavior overrides
   * @returns A ParserResult containing parsed items and metadata
   */
  parse(
    config: SourceConfig,
    options?: ParseOptions,
  ): Promise<ParserResult>;
}

// ─── Parse Options ──────────────────────────────────────────────

/**
 * Options that control parser behavior during execution.
 * All fields are optional; sensible defaults are provided by the base parser.
 */
export interface ParseOptions {
  /** Preview mode: only return the first N items (default: 3) */
  previewLimit?: number;
  /** Maximum number of items to parse (default: 50) */
  maxItems?: number;
  /** Skip geographic extraction for faster preview parsing */
  skipGeoExtraction?: boolean;
  /** Skip content enrichment (classification, keyword extraction, etc.) */
  skipEnrichment?: boolean;
  /** Custom HTTP headers for outgoing requests */
  headers?: Record<string, string>;
  /** Request timeout in milliseconds (default: 30000) */
  timeoutMs?: number;
  /** Skip item classification step */
  skipClassification?: boolean;
  /** Injectable function for custom item classification */
  classifyFn?: ClassifyFn;
  /** Injectable function for custom geographic extraction */
  geoExtractFn?: GeoExtractFn;
  /** Injectable function for resolving location names to coordinates */
  coordLookupFn?: CoordLookupFn;
}

// ─── Geo Extraction Types ───────────────────────────────────────

/**
 * Result of geographic information extraction from a data item.
 */
export interface GeoExtractionResult {
  /** Latitude coordinate */
  latitude: number | null;
  /** Longitude coordinate */
  longitude: number | null;
  /** Type of geographic geometry */
  geoType: string;
  /** GeoJSON geometry object */
  geojson: Record<string, unknown> | null;
  /** Confidence score for the extraction (0.0 - 1.0) */
  confidence: number;
  /** Region name extracted or inferred */
  region: string;
  /** Optional sub-area name (e.g., sea area, district, province) */
  area?: string;
}

// ─── Classification Types ───────────────────────────────────────

/**
 * Result of classifying a data item by type, priority, and keywords.
 */
export interface ItemClassification {
  /** Classified item type/category */
  itemType: string;
  /** Priority level */
  priority: string;
  /** Relevant keywords extracted from the item */
  keywords: string[];
  /** Confidence score for the classification (0.0 - 1.0) */
  confidence: number;
}

// ─── Injectable Function Types ──────────────────────────────────

/**
 * Function type for custom item classification.
 * Receives a DataItem and returns classification results.
 * @param item - The data item to classify
 * @returns Classification result, or null if the item cannot be classified
 */
export type ClassifyFn = (item: DataItem) => ItemClassification | null;

/**
 * Function type for custom geographic extraction.
 * Receives a DataItem and returns geo extraction results.
 * @param item - The data item to extract geo info from
 * @returns Geo extraction result, or null if no geo info could be extracted
 */
export type GeoExtractFn = (item: DataItem) => Promise<GeoExtractionResult | null>;

/**
 * Function type for resolving location names to coordinates.
 * @param locationName - A place name, region, or area string
 * @returns Coordinates if found, or null if the location is unknown
 */
export type CoordLookupFn = (locationName: string) => { lat: number; lng: number } | null;

// ─── Parse Progress Types ───────────────────────────────────────

/**
 * Status of a parsing operation.
 * - `idle`: Not started
 * - `fetching`: Downloading data from source
 * - `parsing`: Processing raw data into structured items
 * - `extracting_geo`: Performing geographic extraction
 * - `classifying`: Running item classification
 * - `done`: Completed successfully
 * - `error`: Failed with an error
 */
export type ParseStatus = 'idle' | 'fetching' | 'parsing' | 'extracting_geo' | 'classifying' | 'done' | 'error';

/**
 * Progress report for a running parse operation.
 * Used for streaming real-time updates to the UI.
 */
export interface ParseProgress {
  /** Current status of the parse operation */
  status: ParseStatus;
  /** Number of items processed so far */
  current: number;
  /** Total number of items to process (0 if unknown) */
  total: number;
  /** Human-readable status message */
  message: string;
  /** ISO 8601 timestamp when the operation started */
  startedAt: string;
  /** ISO 8601 timestamp of the last progress update */
  updatedAt: string;
}
