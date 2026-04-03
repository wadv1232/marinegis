// ============================================
// Maritime GIS - Search Parser
// ============================================
// Handles parsing of maritime notices via web search.
// Uses the z-ai-web-dev-sdk web_search function to find
// relevant maritime notices, then fetches and structures them.
// This is the existing "web_search" mode in the mini-service.

import { BaseSourceParser } from './base-parser';
import type {
  ParsedNotice,
  ParseOptions,
  SourceConfig,
} from './types';

// ─── Search Parser Types ────────────────────────────────────────

interface SearchResult {
  url: string;
  name: string;
  snippet: string;
  hostName: string;
  rank: number;
  date: string;
  favicon: string;
}

interface SearchCrawlConfig {
  /** Search keywords */
  keywords?: string[];
  /** Target regions/sea areas */
  regions?: string[];
  /** Notice types to search for */
  noticeTypes?: string[];
  /** Languages to search in */
  languages?: string[];
  /** Number of search results per query */
  numResults?: number;
}

// ─── Search Parser Implementation ───────────────────────────────

export class SearchParser extends BaseSourceParser {
  readonly type = 'web_search';
  readonly name = '网络搜索解析器';
  readonly supportedTypes: SourceConfig['sourceType'][] = ['web_search'];

  /**
   * Parse maritime notices via web search.
   * Flow:
   * 1. Build search queries from config
   * 2. Execute web searches using the internal search API
   * 3. Fetch result pages for content
   * 4. Structure into ParsedNotice format
   */
  protected async executeParse(
    config: SourceConfig,
    options: ParseOptions,
  ): Promise<ParsedNotice[]> {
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
        const results = await this.executeSearch(query, crawlConfig.numResults || 10);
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
    const notices: ParsedNotice[] = [];
    const maxItems = options.maxItems || 50;

    for (const result of allSearchResults.slice(0, maxItems)) {
      try {
        const notice = await this.parseSearchResult(result, config, options);
        if (notice) {
          notices.push(notice);
        }
      } catch (error) {
        console.warn(`[SearchParser] Failed to parse result "${result.name}":`, error);
      }
    }

    return notices;
  }

  // ─── Query Building ───────────────────────────────────────────

  /**
   * Build search queries from source configuration.
   */
  private buildSearchQueries(config: SourceConfig, crawlConfig: SearchCrawlConfig): string[] {
    const queries: string[] = [];

    const keywords = crawlConfig.keywords || ['maritime notice', 'navigational warning'];
    const regions = crawlConfig.regions || [];
    const noticeTypes = crawlConfig.noticeTypes || [];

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

    // Add notice type specific queries
    for (const type of noticeTypes) {
      const typeLabel = this.getNoticeTypeLabel(type);
      if (regions.length > 0) {
        for (const region of regions.slice(0, 2)) {
          queries.push(`${typeLabel} ${region}`);
        }
      } else {
        queries.push(typeLabel);
      }
    }

    // Deduplicate and limit
    return [...new Set(queries)].slice(0, 5);
  }

  /**
   * Get a human-readable label for a notice type.
   */
  private getNoticeTypeLabel(type: string): string {
    const labels: Record<string, string> = {
      navigational_warning: 'navigational warning',
      correction_notice: 'chart correction notice',
      maritime_advisory: 'maritime advisory',
      weather_warning: 'maritime weather warning',
      restricted_area: 'restricted area notice',
      chart_correction: 'chart correction',
      piracy_warning: 'piracy warning',
      search_and_rescue: 'search and rescue',
      military_exercise: 'military exercise notice',
      environmental: 'maritime environmental notice',
    };
    return labels[type] || type;
  }

  // ─── Search Execution ─────────────────────────────────────────

  /**
   * Execute a web search via the internal search API.
   * Uses /api/admin/web-search to leverage the z-ai-web-dev-sdk.
   */
  private async executeSearch(query: string, numResults: number): Promise<SearchResult[]> {
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

    try {
      const response = await fetch(`${baseUrl}/api/admin/web-search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, num: numResults }),
        signal: AbortSignal.timeout(30000),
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
   * Parse a search result into a ParsedNotice.
   * Fetches the result URL for full content.
   */
  private async parseSearchResult(
    result: SearchResult,
    config: SourceConfig,
    options: ParseOptions,
  ): Promise<ParsedNotice | null> {
    let content = result.snippet;
    let rawContent = '';

    // Fetch the result page for full content
    try {
      const html = await this.fetchText(
        result.url,
        {
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; MaritimeNoticeBot/1.0)',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            ...options.headers,
          },
        },
        options.timeoutMs,
      );
      rawContent = html;

      // Extract main content
      const mainContent = this.extractMainContent(html);
      if (mainContent.length > result.snippet.length) {
        content = mainContent;
      }
    } catch (error) {
      console.warn(`[SearchParser] Failed to fetch ${result.url}:`, error);
      // Use snippet as content fallback
    }

    // Generate reference ID from URL
    const referenceId = this.generateReferenceId(result.url);

    return {
      title: result.name || 'Untitled Search Result',
      summary: result.snippet || '',
      content: this.stripHtml(content),
      sourceUrl: result.url,
      sourceName: result.hostName || config.name || config.organization,
      referenceId,
      publishedAt: result.date ? this.parseSearchDate(result.date) : null,
      noticeType: '',
      region: '',
      country: config.country || '',
      seaArea: '',
      severity: '',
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
   * Extract main content from HTML (same heuristic as WebpageParser).
   */
  private extractMainContent(html: string): string {
    const containers = [
      /<article[^>]*>([\s\S]*?)<\/article>/gi,
      /<main[^>]*>([\s\S]*?)<\/main>/gi,
      /<div[^>]+class=["'][^"']*(?:content|article|post|entry|notice|detail)[^"']*["'][^>]*>([\s\S]*?)<\/div>/gi,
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

    // Try ISO format
    const isoMatch = dateStr.match(/(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) {
      return new Date(dateStr).toISOString();
    }

    // Try various formats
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
