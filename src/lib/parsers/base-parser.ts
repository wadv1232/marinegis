// ============================================
// Maritime GIS - Abstract Base Parser
// ============================================
// Re-exports the module's generic BaseDataParser for consumers who want
// the generic version, and provides a maritime-specific BaseSourceParser
// with LLM-based geo extraction and maritime classification.

// ─── Re-export module's generic base parser ──────────────────────

export { BaseDataParser } from '@marinegis/data-crawler';
export type { ResolvedParseOptions } from '@marinegis/data-crawler';

// ─── Maritime-Specific Base Parser ───────────────────────────────
// Kept separate because BaseSourceParser has hardcoded maritime behavior:
// - LLM-based geo extraction via /api/admin/parse-geo endpoint
// - Maritime notice classification with type/severity patterns
// - Fallback coordinate lookup from REGION_COORDS/COUNTRY_COORDS

import type {
  SourceParser,
  SourceParserResult,
  SourceParserMetadata,
  ParsedNotice,
  ParseOptions,
  GeoExtractionResult,
  NoticeClassification,
  SourceConfig,
} from './types';
import { REGION_COORDS, COUNTRY_COORDS } from '../maritime/constants';

export abstract class BaseSourceParser implements SourceParser {
  abstract readonly type: string;
  abstract readonly name: string;
  abstract readonly supportedTypes: SourceConfig['sourceType'][];

  /**
   * Core parsing logic — subclasses must implement this.
   */
  protected abstract executeParse(
    config: SourceConfig,
    options: ParseOptions,
  ): Promise<ParsedNotice[]>;

  /**
   * Main parse entry point with common pre/post processing.
   */
  async parse(
    config: SourceConfig,
    options?: ParseOptions,
  ): Promise<SourceParserResult> {
    const startTime = Date.now();
    const opts: Required<ParseOptions> = {
      previewLimit: 3,
      maxItems: 50,
      skipGeoExtraction: false,
      skipEnrichment: false,
      headers: {},
      timeoutMs: 30000,
      ...options,
    };

    try {
      // Execute subclass-specific parsing
      let notices = await this.executeParse(config, opts);

      // Apply preview limit if specified
      if (opts.previewLimit && opts.previewLimit > 0 && notices.length > opts.previewLimit) {
        notices = notices.slice(0, opts.previewLimit);
      }

      // Apply max items
      if (opts.maxItems && opts.maxItems > 0 && notices.length > opts.maxItems) {
        notices = notices.slice(0, opts.maxItems);
      }

      // Post-process notices
      const processedNotices = await Promise.all(
        notices.map((notice) => this.enrichNotice(notice, config, opts)),
      );

      const metadata: SourceParserMetadata = {
        sourceUrl: config.baseUrl,
        fetchedAt: new Date().toISOString(),
        totalItems: notices.length,
        parsedItems: processedNotices.length,
        parserType: this.type,
        elapsedTimeMs: Date.now() - startTime,
      };

      return {
        success: true,
        notices: processedNotices,
        metadata,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown parsing error';
      return {
        success: false,
        notices: [],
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

  // ─── Notice Enrichment ────────────────────────────────────────

  /**
   * Enrich a parsed notice with geo extraction and classification.
   */
  protected async enrichNotice(
    notice: ParsedNotice,
    config: SourceConfig,
    options: Required<ParseOptions>,
  ): Promise<ParsedNotice> {
    const enriched = { ...notice };

    // Apply default country/region from config if not set
    if (!enriched.country && config.country) {
      enriched.country = config.country;
    }
    if (!enriched.region && config.region) {
      enriched.region = config.region;
    }

    // Geo extraction via LLM
    if (!options.skipGeoExtraction) {
      try {
        const geoResult = await this.extractGeo(enriched, config, options);
        if (geoResult) {
          enriched.latitude = geoResult.latitude ?? enriched.latitude;
          enriched.longitude = geoResult.longitude ?? enriched.longitude;
          enriched.geoType = geoResult.geoType;
          enriched.geojson = geoResult.geojson;
          enriched.confidence = geoResult.confidence;
          if (geoResult.region && !enriched.region) {
            enriched.region = geoResult.region;
          }
          if (geoResult.seaArea) {
            enriched.seaArea = geoResult.seaArea;
          }
        }
      } catch (error) {
        console.warn(`[BaseParser] Geo extraction failed for "${enriched.title}":`, error);
      }
    }

    // Fallback: try to resolve coordinates from region/seaArea text
    if (enriched.latitude === null && enriched.longitude === null) {
      const fallbackCoords = this.resolveFallbackCoordinates(enriched.seaArea || enriched.region || enriched.country);
      if (fallbackCoords) {
        enriched.latitude = fallbackCoords.lat;
        enriched.longitude = fallbackCoords.lng;
        enriched.geoType = 'point';
        enriched.geojson = this.buildPointGeoJSON(fallbackCoords.lat, fallbackCoords.lng);
      }
    }

    // Classification
    if (!options.skipEnrichment) {
      try {
        const classification = await this.classifyNotice(enriched, config);
        enriched.noticeType = classification.noticeType || enriched.noticeType;
        enriched.severity = classification.severity || enriched.severity;
        if (classification.keywords.length > 0) {
          enriched.keywords = [...new Set([...enriched.keywords, ...classification.keywords])];
        }
        if (classification.confidence > enriched.confidence) {
          enriched.confidence = classification.confidence;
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

  // ─── Geo Extraction (via internal API) ────────────────────────

  /**
   * Extract geographic information using LLM via the internal parse-geo API.
   */
  protected async extractGeo(
    notice: ParsedNotice,
    _config: SourceConfig,
    options: Required<ParseOptions>,
  ): Promise<GeoExtractionResult | null> {
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

    try {
      const response = await fetch(`${baseUrl}/api/admin/parse-geo`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...options.headers,
        },
        body: JSON.stringify({
          title: notice.title,
          content: notice.content || notice.summary,
          region: notice.region,
          country: notice.country,
        }),
        signal: AbortSignal.timeout(options.timeoutMs),
      });

      if (!response.ok) {
        console.warn(`[BaseParser] Geo extraction API returned ${response.status}`);
        return null;
      }

      const data = await response.json() as { geo?: GeoExtractionResult };
      return data.geo || null;
    } catch (error) {
      console.warn('[BaseParser] Geo extraction request failed:', error);
      return null;
    }
  }

  // ─── Notice Classification ────────────────────────────────────

  /**
   * Classify a notice by type, severity, and keywords using rule-based heuristics.
   * Subclasses can override for custom logic.
   */
  protected async classifyNotice(
    notice: ParsedNotice,
    _config: SourceConfig,
  ): Promise<NoticeClassification> {
    const text = `${notice.title} ${notice.summary} ${notice.content}`.toLowerCase();
    const keywords: string[] = [];
    let noticeType = notice.noticeType || 'navigational_warning';
    let severity = notice.severity || 'info';
    let confidence = 0.7;

    // ── Type Detection ───────────────────────────────────────
    const typePatterns: Array<[string, string[]]> = [
      ['navigational_warning', ['navigational', '航行警告', 'navwarning', 'nav warning', '航行通告']],
      ['correction_notice', ['correction', '改正', 'chart correction', '海图改正', 'ntm']],
      ['piracy_warning', ['piracy', '海盗', 'armed robbery', '武装抢劫', 'hijack', '劫持']],
      ['search_and_rescue', ['sar', 'rescue', '搜救', 'search and rescue', 'distress', '遇险', 'mayday']],
      ['weather_warning', ['weather', '气象', 'typhoon', '台风', 'storm', '风暴', 'cyclone', 'gale']],
      ['military_exercise', ['military', '军事', 'exercise', '演习', 'firing', '射击', 'live fire']],
      ['restricted_area', ['restricted', '限制', 'exclusion', '禁区', 'no-go', 'prohibited']],
      ['environmental', ['oil spill', '漏油', 'pollution', '污染', 'environmental', '环境', 'hazardous']],
      ['maritime_advisory', ['advisory', '公告', 'bulletin', 'maritime safety']],
    ];

    for (const [type, patterns] of typePatterns) {
      if (patterns.some((p) => text.includes(p))) {
        noticeType = type;
        keywords.push(...patterns.filter((p) => text.includes(p)));
        confidence = 0.85;
        break;
      }
    }

    // ── Severity Detection ───────────────────────────────────
    const emergencyPatterns = ['urgent', '紧急', 'immediate', 'danger', '危险', 'critical', 'casualty'];
    const warningPatterns = ['warning', '警告', 'caution', 'hazard', 'alert'];
    const advisoryPatterns = ['advisory', '建议', 'notice', 'information'];

    if (emergencyPatterns.some((p) => text.includes(p))) {
      severity = 'emergency';
      confidence = 0.9;
    } else if (warningPatterns.some((p) => text.includes(p))) {
      severity = 'warning';
      confidence = 0.85;
    } else if (advisoryPatterns.some((p) => text.includes(p))) {
      severity = 'advisory';
      confidence = 0.75;
    }

    // ── Keyword Extraction ───────────────────────────────────
    const seaAreaPatterns = Object.keys(REGION_COORDS).concat(
      Object.keys(COUNTRY_COORDS),
    );
    for (const area of seaAreaPatterns) {
      if (text.includes(area.toLowerCase())) {
        if (!keywords.includes(area)) {
          keywords.push(area);
        }
      }
    }

    return {
      noticeType,
      severity,
      keywords: keywords.slice(0, 10),
      confidence,
    };
  }

  // ─── Fallback Coordinate Resolution ───────────────────────────

  /**
   * Resolve approximate coordinates from region/sea area/country names
   * using the predefined coordinate mappings.
   */
  protected resolveFallbackCoordinates(
    locationName: string,
  ): { lat: number; lng: number } | null {
    if (!locationName) return null;

    // Try exact match in region coords
    if (REGION_COORDS[locationName]) {
      return REGION_COORDS[locationName];
    }

    // Try partial match
    for (const [name, coords] of Object.entries(REGION_COORDS)) {
      if (
        locationName.toLowerCase().includes(name.toLowerCase()) ||
        name.toLowerCase().includes(locationName.toLowerCase())
      ) {
        return coords;
      }
    }

    // Try country coords
    if (COUNTRY_COORDS[locationName]) {
      return COUNTRY_COORDS[locationName];
    }

    for (const [name, coords] of Object.entries(COUNTRY_COORDS)) {
      if (
        locationName.toLowerCase().includes(name.toLowerCase()) ||
        name.toLowerCase().includes(locationName.toLowerCase())
      ) {
        return coords;
      }
    }

    return null;
  }

  // ─── GeoJSON Builders ─────────────────────────────────────────

  /**
   * Build a GeoJSON Point geometry.
   */
  protected buildPointGeoJSON(
    latitude: number,
    longitude: number,
  ): Record<string, unknown> {
    return {
      type: 'Point',
      coordinates: [longitude, latitude],
    };
  }

  /**
   * Build a GeoJSON Polygon geometry from a bounding box.
   */
  protected buildBboxGeoJSON(
    minLat: number,
    minLng: number,
    maxLat: number,
    maxLng: number,
  ): Record<string, unknown> {
    return {
      type: 'Polygon',
      coordinates: [
        [
          [minLng, minLat],
          [maxLng, minLat],
          [maxLng, maxLat],
          [minLng, maxLat],
          [minLng, minLat],
        ],
      ],
    };
  }

  /**
   * Build a GeoJSON Circle approximation (using a regular polygon with 32 sides).
   */
  protected buildCircleGeoJSON(
    centerLat: number,
    centerLng: number,
    radiusNm: number,
    sides: number = 32,
  ): Record<string, unknown> {
    const coordinates: number[][] = [];
    for (let i = 0; i <= sides; i++) {
      const angle = (2 * Math.PI * i) / sides;
      const dLat = (radiusNm * Math.cos(angle)) / 60;
      const dLng = (radiusNm * Math.sin(angle)) / (60 * Math.cos((centerLat * Math.PI) / 180));
      coordinates.push([centerLng + dLng, centerLat + dLat]);
    }
    return {
      type: 'Polygon',
      coordinates: [coordinates],
    };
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
    const response = await fetch(url, {
      ...options,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText} for ${url}`);
    }
    return response;
  }

  /**
   * Fetch a URL and return text content.
   */
  protected async fetchText(
    url: string,
    options?: RequestInit,
    timeoutMs?: number,
  ): Promise<string> {
    const response = await this.fetchWithTimeout(url, options, timeoutMs);
    return response.text();
  }

  /**
   * Fetch a URL and return JSON content.
   */
  protected async fetchJson<T = unknown>(
    url: string,
    options?: RequestInit,
    timeoutMs?: number,
  ): Promise<T> {
    const response = await this.fetchWithTimeout(url, options, timeoutMs);
    return response.json() as Promise<T>;
  }

  // ─── Text Utilities ───────────────────────────────────────────

  /**
   * Strip HTML tags and decode HTML entities.
   */
  protected stripHtml(html: string): string {
    return html
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Truncate text to a maximum length with ellipsis.
   */
  protected truncateText(text: string, maxLength: number): string {
    if (text.length <= maxLength) return text;
    return text.slice(0, maxLength - 3) + '...';
  }

  /**
   * Generate a simple hash for deduplication.
   */
  protected simpleHash(str: string): string {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = (hash << 5) - hash + char;
      hash |= 0; // Convert to 32-bit integer
    }
    return Math.abs(hash).toString(36);
  }
}
