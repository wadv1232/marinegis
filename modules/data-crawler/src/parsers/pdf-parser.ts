// ============================================
// @marinegis/data-crawler - PDF Parser
// ============================================
// Generic PDF list parser.
// Delegates to an external extraction service for:
// - PDF list page crawling
// - PDF link extraction
// - Content extraction from PDFs
// - Structured data parsing
//
// The extraction service URL is configurable via:
// - ParseOptions (runtime override)
// - crawlConfig.agentServiceUrl (source-level default)
//
// Domain-agnostic: no hardcoded source IDs or maritime references.

import { BaseDataParser } from '../base-parser';
import type { ResolvedParseOptions } from '../base-parser';
import type {
  DataItem,
  ParserResult,
  SourceConfig,
} from '../types';

// ─── PDF Parser Types ───────────────────────────────────────────

/**
 * Notice/item returned by the external extraction service.
 */
interface AgentItem {
  title: string;
  summary: string;
  content: string;
  sourceUrl: string;
  sourceName: string;
  referenceId: string;
  publishedAt: string | null;
  itemType: string;
  category: string;
  region: string;
  country: string;
  priority: string;
  latitude: number | null;
  longitude: number | null;
  geoType: string;
  geojson: Record<string, unknown>;
  keywords: string[];
  confidence: number;
}

/**
 * Response from the external extraction service.
 */
interface AgentRunResponse {
  success: boolean;
  agentName: string;
  sourceType: string;
  itemCount: number;
  elapsedMs: number;
  items: AgentItem[];
  error?: string;
}

/**
 * Configuration for the PDF parser, passed via `crawlConfig`.
 */
interface PdfCrawlConfig {
  /** URL of the external extraction service (e.g., 'http://localhost:8001') */
  agentServiceUrl?: string;
  /** Keywords to filter PDFs by content */
  keywords?: string[];
  /** Target regions for the extraction service */
  regions?: string[];
  /** Languages to process */
  languages?: string[];
  /** Item categories to filter */
  itemTypes?: string[];
}

// ─── PDF Parser Implementation ──────────────────────────────────

/**
 * Generic PDF list data parser.
 *
 * Parses data from PDF sources by delegating to an external extraction service.
 * The service handles the full pipeline:
 * 1. Crawl the PDF list page
 * 2. Extract PDF links
 * 3. Download and process PDFs
 * 4. Parse structured data
 *
 * The extraction service URL can be configured at multiple levels:
 * - `crawlConfig.agentServiceUrl` — per-source configuration
 * - `process.env.DATA_CRAWLER_AGENT_URL` — environment variable
 *
 * @example
 * ```ts
 * const parser = new PdfParser();
 * const result = await parser.parse({
 *   id: 'pdf-source',
 *   name: 'PDF Documents',
 *   country: 'US',
 *   region: '',
 *   organization: 'NOAA',
 *   sourceType: 'pdf_list',
 *   baseUrl: 'https://example.gov/publications',
 *   crawlConfig: {
 *     agentServiceUrl: 'http://localhost:8001',
 *     keywords: ['chart', 'correction'],
 *     languages: ['en'],
 *   },
 *   enabled: true,
 * });
 * ```
 */
export class PdfParser extends BaseDataParser {
  readonly type = 'pdf_list';
  readonly name = 'PDF Parser';
  readonly supportedTypes: SourceConfig['sourceType'][] = ['pdf_list'];

  /**
   * Parse PDF data items by delegating to the extraction service.
   *
   * The service endpoint is expected to be at `{agentServiceUrl}/api/run-pdf`
   * and accept POST requests with source configuration.
   */
  protected async executeParse(
    config: SourceConfig,
    options: ResolvedParseOptions,
  ): Promise<DataItem[]> {
    const crawlConfig = (config.crawlConfig || {}) as PdfCrawlConfig;

    // Resolve the agent service URL
    const agentServiceUrl = crawlConfig.agentServiceUrl
      || process.env.DATA_CRAWLER_AGENT_URL
      || 'http://localhost:8001';

    const agentUrl = `${agentServiceUrl}/api/run-pdf`;

    try {
      const response = await fetch(agentUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          baseUrl: config.baseUrl,
          name: config.name,
          country: config.country || undefined,
          organization: config.organization || undefined,
          keywords: crawlConfig.keywords || undefined,
          regions: crawlConfig.regions || undefined,
          languages: crawlConfig.languages || undefined,
          itemTypes: crawlConfig.itemTypes || undefined,
        }),
        signal: AbortSignal.timeout(options.timeoutMs || 120000),
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => 'Unknown error');
        throw new Error(`PDF agent returned ${response.status}: ${errorText}`);
      }

      const result = (await response.json()) as AgentRunResponse;

      if (!result.success) {
        throw new Error(result.error || 'PDF agent run failed');
      }

      return (result.items || []).map((agentItem) => this.mapAgentItem(agentItem));
    } catch (error) {
      if (error instanceof Error && error.message.includes('fetch')) {
        console.warn('[PdfParser] Agent service unreachable, returning empty result');
        return [];
      }
      throw error;
    }
  }

  /**
   * Map an extraction service item to the standard DataItem format.
   * Handles field mapping and ensures all required fields have defaults.
   */
  mapAgentItem(agentItem: AgentItem): DataItem {
    return {
      title: agentItem.title || 'Untitled PDF Item',
      summary: agentItem.summary || '',
      content: agentItem.content || '',
      sourceUrl: agentItem.sourceUrl || '',
      sourceName: agentItem.sourceName || '',
      referenceId: agentItem.referenceId || '',
      publishedAt: agentItem.publishedAt || null,
      itemType: agentItem.itemType || 'general',
      category: agentItem.category || '',
      region: agentItem.region || '',
      country: agentItem.country || '',
      priority: agentItem.priority || 'info',
      latitude: agentItem.latitude ?? null,
      longitude: agentItem.longitude ?? null,
      geoType: agentItem.geoType || 'point',
      geojson: agentItem.geojson || null,
      keywords: Array.isArray(agentItem.keywords) ? agentItem.keywords : [],
      confidence: agentItem.confidence ?? 0.5,
    };
  }
}

/**
 * Run a named PDF source via the extraction service.
 *
 * This is a convenience function for sources that are predefined
 * in the extraction service (identified by sourceId).
 *
 * @param sourceId - Identifier of the predefined source in the extraction service
 * @param agentServiceUrl - URL of the extraction service
 * @param timeoutMs - Request timeout in milliseconds (default: 120000)
 * @returns ParserResult with the extracted items
 */
export async function runPdfSource(
  sourceId: string,
  agentServiceUrl?: string,
  timeoutMs: number = 120000,
): Promise<ParserResult> {
  const serviceUrl = agentServiceUrl
    || process.env.DATA_CRAWLER_AGENT_URL
    || 'http://localhost:8001';

  const agentUrl = `${serviceUrl}/api/run/${encodeURIComponent(sourceId)}`;
  const parser = new PdfParser();

  try {
    const response = await fetch(agentUrl, {
      method: 'POST',
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => 'Unknown error');
      return {
        success: false,
        items: [],
        error: `Agent service returned ${response.status}: ${errorText}`,
      };
    }

    const result = (await response.json()) as AgentRunResponse;

    if (!result.success) {
      return {
        success: false,
        items: [],
        error: result.error || 'Agent run failed',
        metadata: {
          sourceUrl: sourceId,
          fetchedAt: new Date().toISOString(),
          totalItems: 0,
          parsedItems: 0,
          parserType: 'pdf_list',
          elapsedTimeMs: result.elapsedMs,
        },
      };
    }

    return {
      success: true,
      items: (result.items || []).map((item) => parser.mapAgentItem(item)),
      metadata: {
        sourceUrl: sourceId,
        fetchedAt: new Date().toISOString(),
        totalItems: result.itemCount || 0,
        parsedItems: (result.items || []).length,
        parserType: 'pdf_list',
        elapsedTimeMs: result.elapsedMs,
      },
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return {
      success: false,
      items: [],
      error: errorMessage,
    };
  }
}
