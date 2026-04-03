// ============================================
// @marinegis/data-crawler - Abstract Base Parser
// ============================================
// Provides common infrastructure for all data parsers:
// - Template method pattern for parse execution
// - GeoJSON generation utilities
// - Configurable geographic extraction (injectable GeoExtractFn)
// - Configurable item classification (injectable ClassifyFn)
// - Configurable coordinate resolution (injectable CoordLookupFn)
// - HTTP fetch helpers
// - Text processing utilities
//
// CRITICAL: This module does NOT import any domain-specific types
// or constants. All external behavior is injectable via ParseOptions.

import type {
  DataParser,
  ParserResult,
  ParserMetadata,
  DataItem,
  ParseOptions,
  GeoExtractionResult,
  ItemClassification,
  SourceConfig,
  GeoExtractFn,
  ClassifyFn,
  CoordLookupFn,
} from './types';
import { buildPointGeoJSON, buildBboxGeoJSON, buildCircleGeoJSON } from './utils/geo';
import { fetchWithTimeout, fetchText, fetchJson } from './utils/http';
import { stripHtml, truncateText, simpleHash } from './utils/html';

// ─── Resolved Parse Options ──────────────────────────────────────

/**
 * Internal type that has all scalar options resolved to their defaults.
 * Function-type options (classifyFn, geoExtractFn, coordLookupFn) remain optional.
 */
interface ResolvedParseOptions {
  previewLimit: number;
  maxItems: number;
  skipGeoExtraction: boolean;
  skipEnrichment: boolean;
  headers: Record<string, string>;
  timeoutMs: number;
  skipClassification: boolean;
  classifyFn?: ClassifyFn;
  geoExtractFn?: GeoExtractFn;
  coordLookupFn?: CoordLookupFn;
}

// ─── Abstract Base Data Parser ───────────────────────────────────

/**
 * Abstract base class for all data parsers.
 *
 * Implements the Template Method pattern:
 * - `parse()` is the public entry point with pre/post processing
 * - `executeParse()` is the abstract method subclasses implement
 * - Enrichment, classification, and geo extraction run automatically
 *
 * All external behavior can be customized via injectable functions
 * passed through ParseOptions:
 * - `geoExtractFn` — custom geographic extraction
 * - `classifyFn` — custom item classification
 * - `coordLookupFn` — custom location-to-coordinate resolution
 *
 * @example
 * ```ts
 * class MyParser extends BaseDataParser {
 *   readonly type = 'my_parser';
 *   readonly name = 'My Custom Parser';
 *   readonly supportedTypes = ['web_page'];
 *
 *   protected async executeParse(config: SourceConfig, options: ResolvedParseOptions): Promise<DataItem[]> {
 *     // Fetch and parse data...
 *     return items;
 *   }
 * }
 * ```
 */
export abstract class BaseDataParser implements DataParser {
  abstract readonly type: string;
  abstract readonly name: string;
  abstract readonly supportedTypes: SourceConfig['sourceType'][];

  /**
   * Core parsing logic — subclasses must implement this.
   *
   * @param config - The source configuration to parse
   * @param options - Resolved parse options with defaults applied
   * @returns Array of parsed DataItem objects
   */
  protected abstract executeParse(
    config: SourceConfig,
    options: ResolvedParseOptions,
  ): Promise<DataItem[]>;

  /**
   * Main parse entry point with common pre/post processing.
   *
   * Execution flow:
   * 1. Merge options with defaults
   * 2. Call subclass `executeParse()`
   * 3. Apply preview limit and max items
   * 4. Enrich each item (geo extraction, classification, fallbacks)
   * 5. Return ParserResult with metadata
   *
   * @param config - The source configuration to parse
   * @param options - Optional parsing behavior overrides
   * @returns ParserResult with items and metadata
   */
  async parse(
    config: SourceConfig,
    options?: ParseOptions,
  ): Promise<ParserResult> {
    const startTime = Date.now();
    const opts: ResolvedParseOptions = {
      previewLimit: 3,
      maxItems: 50,
      skipGeoExtraction: false,
      skipEnrichment: false,
      headers: {},
      timeoutMs: 30000,
      skipClassification: false,
      ...options,
    };

    try {
      // Execute subclass-specific parsing
      let items = await this.executeParse(config, opts);

      // Apply preview limit if specified
      if (opts.previewLimit && opts.previewLimit > 0 && items.length > opts.previewLimit) {
        items = items.slice(0, opts.previewLimit);
      }

      // Apply max items
      if (opts.maxItems && opts.maxItems > 0 && items.length > opts.maxItems) {
        items = items.slice(0, opts.maxItems);
      }

      // Post-process items
      const processedItems = await Promise.all(
        items.map((item) => this.enrichItem(item, config, opts)),
      );

      const metadata: ParserMetadata = {
        sourceUrl: config.baseUrl,
        fetchedAt: new Date().toISOString(),
        totalItems: items.length,
        parsedItems: processedItems.length,
        parserType: this.type,
        elapsedTimeMs: Date.now() - startTime,
      };

      return {
        success: true,
        items: processedItems,
        metadata,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown parsing error';
      return {
        success: false,
        items: [],
        error: errorMessage,
        metadata: {
          sourceUrl: config.baseUrl,
          fetchedAt: new Date().toISOString(),
          totalItems: 0,
          parsedItems: 0,
          parserType: this.type,
          elapsedTimeMs: Date.now() - startTime,
        },
      };
    }
  }

  // ─── Item Enrichment ───────────────────────────────────────────

  /**
   * Enrich a parsed data item with geo extraction and classification.
   *
   * Enrichment steps:
   * 1. Apply default country/region from config
   * 2. Run geographic extraction (if not skipped)
   * 3. Apply fallback coordinate resolution
   * 4. Run item classification (if not skipped)
   * 5. Ensure sourceName is set
   *
   * @param item - The data item to enrich
   * @param config - Source configuration for defaults
   * @param options - Resolved parse options
   * @returns The enriched data item
   */
  protected async enrichItem(
    item: DataItem,
    config: SourceConfig,
    options: ResolvedParseOptions,
  ): Promise<DataItem> {
    const enriched = { ...item };

    // Apply default country/region from config if not set
    if (!enriched.country && config.country) {
      enriched.country = config.country;
    }
    if (!enriched.region && config.region) {
      enriched.region = config.region;
    }

    // Geo extraction via injectable function or default
    if (!options.skipGeoExtraction) {
      try {
        const geoResult = await this.extractGeo(enriched, options);
        if (geoResult) {
          enriched.latitude = geoResult.latitude ?? enriched.latitude;
          enriched.longitude = geoResult.longitude ?? enriched.longitude;
          enriched.geoType = geoResult.geoType || enriched.geoType;
          enriched.geojson = geoResult.geojson || enriched.geojson;
          enriched.confidence = geoResult.confidence || enriched.confidence;
          if (geoResult.region && !enriched.region) {
            enriched.region = geoResult.region;
          }
          if (geoResult.area) {
            // Use 'area' as a generic field name (not seaArea)
            enriched.category = geoResult.area;
          }
        }
      } catch (error) {
        console.warn(`[BaseParser] Geo extraction failed for "${enriched.title}":`, error);
      }
    }

    // Fallback: try to resolve coordinates from region/country text
    if (enriched.latitude === null && enriched.longitude === null) {
      const locationName = enriched.region || enriched.country;
      const fallbackCoords = this.resolveFallbackCoordinates(locationName, options.coordLookupFn);
      if (fallbackCoords) {
        enriched.latitude = fallbackCoords.lat;
        enriched.longitude = fallbackCoords.lng;
        enriched.geoType = 'point';
        enriched.geojson = buildPointGeoJSON(fallbackCoords.lat, fallbackCoords.lng);
      }
    }

    // Classification
    if (!options.skipClassification && !options.skipEnrichment) {
      try {
        const classification = await this.classifyItem(enriched, options);
        if (classification) {
          enriched.itemType = classification.itemType || enriched.itemType;
          enriched.priority = classification.priority || enriched.priority;
          if (classification.keywords.length > 0) {
            enriched.keywords = [...new Set([...enriched.keywords, ...classification.keywords])];
          }
          if (classification.confidence > enriched.confidence) {
            enriched.confidence = classification.confidence;
          }
        }
      } catch (error) {
        console.warn(`[BaseParser] Classification failed for "${enriched.title}":`, error);
      }
    }

    // Ensure sourceName is set
    if (!enriched.sourceName) {
      enriched.sourceName = config.name || config.organization;
    }

    return enriched;
  }

  // ─── Geo Extraction ────────────────────────────────────────────

  /**
   * Extract geographic information from a data item.
   *
   * Uses the injectable `geoExtractFn` from ParseOptions if provided.
   * Otherwise returns null (no default implementation — geo extraction
   * is inherently domain-specific and must be configured by the consumer).
   *
   * @param item - The data item to extract geo info from
   * @param options - Resolved parse options containing the optional geoExtractFn
   * @returns GeoExtractionResult if extraction succeeded, null otherwise
   */
  protected async extractGeo(
    item: DataItem,
    options: ResolvedParseOptions,
  ): Promise<GeoExtractionResult | null> {
    // Use injectable geo extraction function if provided
    if (options.geoExtractFn) {
      return options.geoExtractFn(item);
    }

    // No default geo extraction — must be provided by the consumer
    // via ParseOptions.geoExtractFn or implemented in a subclass
    return null;
  }

  // ─── Item Classification ───────────────────────────────────────

  /**
   * Classify a data item by type, priority, and keywords.
   *
   * Uses the injectable `classifyFn` from ParseOptions if provided.
   * Otherwise falls back to a keyword-based heuristic that scans the
   * item text for known patterns.
   *
   * Subclasses can override for custom classification logic.
   *
   * @param item - The data item to classify
   * @param options - Resolved parse options containing the optional classifyFn
   * @returns Classification result, or null if classification failed
   */
  protected async classifyItem(
    item: DataItem,
    options: ResolvedParseOptions,
  ): Promise<ItemClassification | null> {
    // Use injectable classification function if provided
    if (options.classifyFn) {
      return options.classifyFn(item);
    }

    // Default keyword-based classification heuristic
    return this.defaultClassify(item);
  }

  /**
   * Default keyword-based classification heuristic.
   *
   * Scans the item title, summary, and content for known priority
   * patterns and extracts relevant keywords.
   *
   * This is a simple implementation — consumers should provide
   * a custom ClassifyFn for domain-specific classification.
   *
   * @param item - The data item to classify
   * @returns Classification result
   */
  protected defaultClassify(item: DataItem): ItemClassification {
    const text = `${item.title} ${item.summary} ${item.content}`.toLowerCase();
    const keywords: string[] = [];
    let itemType = item.itemType || 'general';
    let priority = item.priority || 'info';
    let confidence = 0.7;

    // ── Priority Detection ───────────────────────────────────
    const emergencyPatterns = ['urgent', 'emergency', 'immediate', 'danger', 'critical', 'casualty', '紧急', '危险', '重大'];
    const warningPatterns = ['warning', 'caution', 'hazard', 'alert', '警告', '注意', '风险'];
    const advisoryPatterns = ['advisory', 'notice', 'information', '建议', '公告', '通知'];

    if (emergencyPatterns.some((p) => text.includes(p))) {
      priority = 'critical';
      confidence = 0.9;
    } else if (warningPatterns.some((p) => text.includes(p))) {
      priority = 'high';
      confidence = 0.85;
    } else if (advisoryPatterns.some((p) => text.includes(p))) {
      priority = 'medium';
      confidence = 0.75;
    }

    // ── Keyword Extraction ───────────────────────────────────
    // Extract capitalized words and terms that look significant
    const significantWords = text.match(/\b[a-z]{3,}\b/g) || [];
    const wordFreq = new Map<string, number>();
    for (const word of significantWords) {
      wordFreq.set(word, (wordFreq.get(word) || 0) + 1);
    }
    // Take top keywords by frequency
    const sortedWords = [...wordFreq.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([word]) => word);
    keywords.push(...sortedWords);

    return {
      itemType,
      priority,
      keywords: keywords.slice(0, 10),
      confidence,
    };
  }

  // ─── Fallback Coordinate Resolution ───────────────────────────

  /**
   * Resolve approximate coordinates from a location name string.
   *
   * Uses the injectable `coordLookupFn` from ParseOptions if provided.
   * Otherwise returns null (no default coordinate database — must be
   * configured by the consumer).
   *
   * @param locationName - A place name, region, or area string
   * @param coordLookupFn - Optional injectable coordinate lookup function
   * @returns Coordinates if found, null otherwise
   */
  protected resolveFallbackCoordinates(
    locationName: string,
    coordLookupFn?: CoordLookupFn,
  ): { lat: number; lng: number } | null {
    if (!locationName) return null;

    // Use injectable coordinate lookup if provided
    if (coordLookupFn) {
      return coordLookupFn(locationName);
    }

    // No default coordinate resolution — must be provided by the consumer
    return null;
  }

  // ─── GeoJSON Builders ─────────────────────────────────────────
  //
  // Delegated to ./utils/geo.ts but re-exported here for convenience
  // so subclasses can access them via `this.buildPointGeoJSON()` etc.

  /**
   * Build a GeoJSON Point geometry.
   */
  protected buildPointGeoJSON(
    latitude: number,
    longitude: number,
  ): Record<string, unknown> {
    return buildPointGeoJSON(latitude, longitude);
  }

  /**
   * Build a GeoJSON Polygon from a bounding box.
   */
  protected buildBboxGeoJSON(
    minLat: number,
    minLng: number,
    maxLat: number,
    maxLng: number,
  ): Record<string, unknown> {
    return buildBboxGeoJSON(minLat, minLng, maxLat, maxLng);
  }

  /**
   * Build a GeoJSON Polygon approximating a circle.
   */
  protected buildCircleGeoJSON(
    centerLat: number,
    centerLng: number,
    radiusNm: number,
    sides: number = 32,
  ): Record<string, unknown> {
    return buildCircleGeoJSON(centerLat, centerLng, radiusNm, sides);
  }

  // ─── HTTP Fetch Helpers ───────────────────────────────────────

  /**
   * Fetch a URL with timeout and error handling.
   */
  protected async fetchWithTimeout(
    url: string,
    options?: RequestInit,
    timeoutMs: number = 30000,
  ): Promise<Response> {
    return fetchWithTimeout(url, options, timeoutMs);
  }

  /**
   * Fetch a URL and return text content.
   */
  protected async fetchText(
    url: string,
    options?: RequestInit,
    timeoutMs?: number,
  ): Promise<string> {
    return fetchText(url, options, timeoutMs);
  }

  /**
   * Fetch a URL and return parsed JSON content.
   */
  protected async fetchJson<T = unknown>(
    url: string,
    options?: RequestInit,
    timeoutMs?: number,
  ): Promise<T> {
    return fetchJson<T>(url, options, timeoutMs);
  }

  // ─── Text Utilities ───────────────────────────────────────────

  /**
   * Strip HTML tags and decode HTML entities.
   */
  protected stripHtml(html: string): string {
    return stripHtml(html);
  }

  /**
   * Truncate text to a maximum length with ellipsis.
   */
  protected truncateText(text: string, maxLength: number): string {
    return truncateText(text, maxLength);
  }

  /**
   * Generate a simple hash for deduplication.
   */
  protected simpleHash(str: string): string {
    return simpleHash(str);
  }
}

// Re-export ResolvedParseOptions for subclass use
export type { ResolvedParseOptions };
