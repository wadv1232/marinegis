// ============================================
// @marinegis/data-crawler - Search Parser
// ============================================
// Generic search-based data parser.
// Uses a configurable search API to find relevant items,
// then fetches and structures the result pages.
//
// The search API endpoint is configurable via:
// - ParseOptions (runtime override)
// - crawlConfig.searchApiUrl (source-level default)
// - Falls back to a local relative path if neither is set
//
// Domain-agnostic: no hardcoded maritime keywords.

import { BaseDataParser } from '../base-parser';
import type { ResolvedParseOptions } from '../base-parser';
import type {
  DataItem,
  SourceConfig,
} from '../types';

// ─── Search Parser Types ────────────────────────────────────────

/**
 * Represents a single search result from the search API.
 */
interface SearchResult {
  url: string;
  name: string;
  snippet: string;
  hostName: string;
  rank: number;
  date: string;
  favicon: string;
}

/**
 * Configuration for the search parser, passed via `crawlConfig`.
 */
interface SearchCrawlConfig {
  /** Search keywords to query (default: ['news', 'report']) */
  keywords?: string[];
  /** Target regions or areas to include in queries */
  regions?: string[];
  /** Item categories to search for (e.g., 'warning', 'advisory') */
  categories?: string[];
  /** Languages to search in */
  languages?: string[];
  /** Number of search results per query (default: 10) */
  numResults?: number;
  /** Custom search API URL (overrides the global default) */
  searchApiUrl?: string;
  /** Pre-built search query templates (e.g., '{keyword} {region} site:example.com') */
  searchTemplates?: string[];
}

// ─── Search Parser Implementation ───────────────────────────────

/**
 * Generic search-based data parser.
 *
 * Discovers data items by executing web searches, then fetches
 * the result pages for full content.
 *
 * Search API configuration (in order of precedence):
 * 1. `options.headers['X-Search-Api-Url']` — runtime override
 * 2. `crawlConfig.searchApiUrl` — source-level default
 * 3. Relative `/api/web-search` — requires the host app to provide this endpoint
 *
 * @example
 * ```ts
 * const parser = new SearchParser();
 * const result = await parser.parse({
 *   id: 'search-source',
 *   name: 'Search Source',
 *   country: '',
 *   region: '',
 *   organization: '',
 *   sourceType: 'web_search',
 *   baseUrl: '',
 *   crawlConfig: {
 *     keywords: ['cybersecurity advisory', 'data breach report'],
 *     regions: ['APAC'],
 *     categories: ['advisory', 'report'],
 *   },
 *   enabled: true,
 * });
 * ```
 */
export class SearchParser extends BaseDataParser {
  readonly type = 'web_search';
  readonly name = 'Search Parser';
  readonly supportedTypes: SourceConfig['sourceType'][] = ['web_search'];

  /**
   * Parse data items via web search.
   * Flow:
   * 1. Build search queries from config
   * 2. Execute searches via the configured search API
   * 3. Fetch result pages for full content
   * 4. Structure into DataItem format
   */
  protected async executeParse(
    config: SourceConfig,
    options: ResolvedParseOptions,
  ): Promise<DataItem[]> {
    const crawlConfig = (config.crawlConfig || {}) as SearchCrawlConfig;

    // Build search queries
    const queries = this.buildSearchQueries(config, crawlConfig);

    if (queries.length === 0) {
      throw new Error('No search queries could be generated from the source configuration');
    }

    // Execute searches and collect results
    const allSearchResults: SearchResult[] = [];
    const seenUrls = new Set<string>();

    for (const query of queries) {
      try {
        const results = await this.executeSearch(
          query,
          crawlConfig.numResults || 10,
          crawlConfig.searchApiUrl,
          options,
        );
        for (const result of results) {
          if (!seenUrls.has(result.url)) {
            seenUrls.add(result.url);
            allSearchResults.push(result);
          }
        }
      } catch (error) {
        console.warn(`[SearchParser] Search failed for query "${query}":`, error);
      }
    }

    if (allSearchResults.length === 0) {
      console.warn('[SearchParser] No search results found');
      return [];
    }

    // Fetch and parse each result page
    const items: DataItem[] = [];
    const maxItems = options.maxItems || 50;

    for (const result of allSearchResults.slice(0, maxItems)) {
      try {
        const item = await this.parseSearchResult(result, config, options);
        if (item) {
          items.push(item);
        }
      } catch (error) {
        console.warn(`[SearchParser] Failed to parse result "${result.name}":`, error);
      }
    }

    return items;
  }

  // ─── Query Building ───────────────────────────────────────────

  /**
   * Build search queries from source configuration.
   *
   * Uses `crawlConfig.searchTemplates` if provided.
   * Otherwise generates queries from keywords × regions × categories.
   */
  private buildSearchQueries(config: SourceConfig, crawlConfig: SearchCrawlConfig): string[] {
    const queries: string[] = [];

    // Use pre-built templates if available
    if (crawlConfig.searchTemplates && crawlConfig.searchTemplates.length > 0) {
      return crawlConfig.searchTemplates.slice(0, 10);
    }

    const keywords = crawlConfig.keywords || ['news', 'report', 'data'];
    const regions = crawlConfig.regions || [];
    const categories = crawlConfig.categories || [];

    // Build base queries from keywords + region combinations
    if (regions.length > 0) {
      for (const region of regions) {
        for (const keyword of keywords) {
          queries.push(`${keyword} ${region} ${config.country || ''}`.trim());
        }
      }
    } else {
      for (const keyword of keywords) {
        if (config.country) {
          queries.push(`${keyword} ${config.country}`);
        }
        queries.push(keyword);
      }
    }

    // Add category-specific queries
    for (const category of categories) {
      if (regions.length > 0) {
        for (const region of regions.slice(0, 2)) {
          queries.push(`${category} ${region}`);
        }
      } else {
        queries.push(category);
      }
    }

    // Deduplicate and limit
    return [...new Set(queries)].slice(0, 5);
  }

  // ─── Search Execution ─────────────────────────────────────────

  /**
   * Execute a web search via the configured search API.
   *
   * The search API is expected to accept POST requests with
   * `{ query: string, num: number }` and return `{ results: SearchResult[] }`.
   */
  private async executeSearch(
    query: string,
    numResults: number,
    searchApiUrl?: string,
    options?: ResolvedParseOptions,
  ): Promise<SearchResult[]> {
    const apiUrl = searchApiUrl || '/api/web-search';

    try {
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...options?.headers,
        },
        body: JSON.stringify({ query, num: numResults }),
        signal: AbortSignal.timeout(options?.timeoutMs || 30000),
      });

      if (!response.ok) {
        console.warn(`[SearchParser] Search API returned ${response.status}`);
        return [];
      }

      const data = await response.json() as { results?: SearchResult[] };
      return (data.results || []) as SearchResult[];
    } catch (error) {
      console.warn('[SearchParser] Search API request failed:', error);
      return [];
    }
  }

  // ─── Result Parsing ───────────────────────────────────────────

  /**
   * Parse a search result into a DataItem.
   * Fetches the result URL for full content.
   */
  private async parseSearchResult(
    result: SearchResult,
    config: SourceConfig,
    options: ResolvedParseOptions,
  ): Promise<DataItem | null> {
    let content = result.snippet;
    let rawContent = '';

    try {
      const html = await this.fetchText(
        result.url,
        {
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; DataCrawler/1.0)',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            ...options.headers,
          },
        },
        options.timeoutMs,
      );
      rawContent = html;

      const mainContent = this.extractMainContent(html);
      if (mainContent.length > result.snippet.length) {
        content = mainContent;
      }
    } catch (error) {
      console.warn(`[SearchParser] Failed to fetch ${result.url}:`, error);
    }

    const referenceId = this.generateReferenceId(result.url);

    return {
      title: result.name || 'Untitled Search Result',
      summary: result.snippet || '',
      content: this.stripHtml(content),
      sourceUrl: result.url,
      sourceName: result.hostName || config.name || config.organization,
      referenceId,
      publishedAt: result.date ? this.parseSearchDate(result.date) : null,
      itemType: '',
      category: '',
      region: '',
      country: config.country || '',
      priority: '',
      latitude: null,
      longitude: null,
      geoType: 'point',
      geojson: null,
      keywords: [result.name.split(' ').slice(0, 5).join(' ')],
      confidence: 0.4, // Search results have lower initial confidence
      rawContent,
    };
  }

  /**
   * Extract main content from HTML using heuristics.
   */
  private extractMainContent(html: string): string {
    const containers = [
      /<article[^>]*>([\s\S]*?)<\/article>/gi,
      /<main[^>]*>([\s\S]*?)<\/main>/gi,
      /<div[^>]+class=["'][^"']*(?:content|article|post|entry|detail|body)[^"']*["'][^>]*>([\s\S]*?)<\/div>/gi,
    ];

    for (const pattern of containers) {
      const match = pattern.exec(html);
      if (match && match[1].length > 100) {
        return this.stripHtml(match[1]);
      }
    }

    const bodyMatch = /<body[^>]*>([\s\S]*?)<\/body>/i.exec(html);
    if (bodyMatch) {
      return this.stripHtml(bodyMatch[1]);
    }

    return this.stripHtml(html);
  }

  /**
   * Parse a search result date string.
   */
  private parseSearchDate(dateStr: string): string | null {
    if (!dateStr) return null;

    const isoMatch = dateStr.match(/(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) {
      return new Date(dateStr).toISOString();
    }

    const parsed = Date.parse(dateStr);
    if (!isNaN(parsed)) {
      return new Date(parsed).toISOString();
    }

    return null;
  }

  /**
   * Generate a reference ID from a URL.
   */
  private generateReferenceId(url: string): string {
    try {
      const urlObj = new URL(url);
      const pathParts = urlObj.pathname.split('/').filter(Boolean);
      return pathParts[pathParts.length - 1] || this.simpleHash(url);
    } catch {
      return this.simpleHash(url);
    }
  }
}
