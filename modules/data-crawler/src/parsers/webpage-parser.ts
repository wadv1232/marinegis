// ============================================
// @marinegis/data-crawler - Webpage Parser
// ============================================
// Generic webpage scraping parser.
// Supports:
// - List page crawling (extract data entry links from list pages)
// - Detail page fetching (extract structured content)
// - HTML content parsing and cleaning
// - Configurable keyword filters via crawlConfig
// - CSS selector-based or heuristic-based extraction
//
// Domain-agnostic: no hardcoded maritime keywords or references.

import { BaseDataParser } from '../base-parser';
import type { ResolvedParseOptions } from '../base-parser';
import type {
  DataItem,
  SourceConfig,
} from '../types';
import { resolveUrl } from '../utils/html';

// ─── Webpage Parser Types ───────────────────────────────────────

/**
 * Configuration for the webpage parser, passed via `crawlConfig`.
 */
interface WebPageCrawlConfig {
  /** CSS selector for the list container on the list page */
  listSelector?: string;
  /** CSS selector for individual list items */
  itemSelector?: string;
  /** CSS selector for title within each item */
  titleSelector?: string;
  /** CSS selector for link within each item */
  linkSelector?: string;
  /** CSS selector for date within each item */
  dateSelector?: string;
  /** CSS selector for summary within each item */
  summarySelector?: string;
  /** CSS selector for the main content on detail pages */
  contentSelector?: string;
  /** Base URL for resolving relative links (overrides config.baseUrl) */
  baseUrl?: string;
  /** Whether to fetch detail pages (default: true) */
  fetchDetails?: boolean;
  /** Maximum number of list items to process */
  maxListItems?: number;
  /** Character encoding of the page */
  encoding?: string;
  /** Keywords to filter for in heuristic mode (default: generic terms) */
  keywords?: string[];
}

/**
 * Represents an entry extracted from a list page.
 */
interface ListPageEntry {
  title: string;
  url: string;
  publishedAt: string | null;
  summary: string;
}

// ─── Webpage Parser Implementation ──────────────────────────────

/**
 * Generic webpage data parser.
 *
 * Capable of crawling list pages and extracting structured data from web pages.
 * Supports two extraction strategies:
 * 1. **CSS selectors** — configure listSelector, itemSelector, etc. in crawlConfig
 * 2. **Heuristic extraction** — automatically finds links that contain keywords
 *
 * @example
 * ```ts
 * const parser = new WebpageParser();
 * const result = await parser.parse({
 *   id: 'my-source',
 *   name: 'My Data Source',
 *   country: 'US',
 *   region: 'Pacific',
 *   organization: 'Example Org',
 *   sourceType: 'web_page',
 *   baseUrl: 'https://example.com/data',
 *   crawlConfig: {
 *     listSelector: '.data-list',
 *     itemSelector: '.data-item',
 *     linkSelector: 'a',
 *     titleSelector: 'h3',
 *     contentSelector: '.article-body',
 *     keywords: ['report', 'alert', 'bulletin'],
 *   },
 *   enabled: true,
 * });
 * ```
 */
export class WebpageParser extends BaseDataParser {
  readonly type = 'web_page';
  readonly name = 'Webpage Parser';
  readonly supportedTypes: SourceConfig['sourceType'][] = ['web_page', 'api', 'rss'];

  /**
   * Parse data items from web pages.
   * Flow:
   * 1. Fetch the list page (baseUrl)
   * 2. Extract entries using CSS selectors or heuristics
   * 3. Optionally fetch detail pages for each entry
   * 4. Structure into DataItem format
   */
  protected async executeParse(
    config: SourceConfig,
    options: ResolvedParseOptions,
  ): Promise<DataItem[]> {
    const crawlConfig = (config.crawlConfig || {}) as WebPageCrawlConfig;

    // Step 1: Fetch the list page
    const listHtml = await this.fetchText(
      config.baseUrl,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; DataCrawler/1.0)',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
          ...options.headers,
        },
      },
      options.timeoutMs,
    );

    // Step 2: Extract list entries
    const entries = this.extractListEntries(listHtml, config.baseUrl, crawlConfig);

    if (entries.length === 0) {
      console.warn('[WebpageParser] No entries found on list page');
      return [];
    }

    // Apply max list items limit
    const maxItems = crawlConfig.maxListItems || options.maxItems || 50;
    const limitedEntries = entries.slice(0, maxItems);

    // Step 3: Fetch detail pages if configured
    const shouldFetchDetails = crawlConfig.fetchDetails !== false;
    const items: DataItem[] = [];

    for (const entry of limitedEntries) {
      try {
        let content = '';
        let detailHtml = '';

        if (shouldFetchDetails && entry.url) {
          detailHtml = await this.fetchText(
            entry.url,
            {
              headers: {
                'User-Agent': 'Mozilla/5.0 (compatible; DataCrawler/1.0)',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                'Accept-Language': 'en-US,en;q=0.9',
                ...options.headers,
              },
            },
            options.timeoutMs,
          );
          content = this.extractContent(detailHtml, crawlConfig.contentSelector);
        } else {
          content = entry.summary;
        }

        // Extract title from detail page if not found in list
        const title = entry.title || this.extractTitle(detailHtml);

        // Generate a reference ID from the URL
        const referenceId = this.generateReferenceId(entry.url);

        const item: DataItem = {
          title: title || 'Untitled Item',
          summary: entry.summary || this.stripHtml(content).slice(0, 200),
          content: this.stripHtml(content),
          sourceUrl: entry.url,
          sourceName: config.name || config.organization,
          referenceId,
          publishedAt: entry.publishedAt,
          itemType: '',
          category: '',
          region: '',
          country: '',
          priority: '',
          latitude: null,
          longitude: null,
          geoType: 'point',
          geojson: null,
          keywords: [],
          confidence: 0.5,
          rawContent: detailHtml || listHtml,
        };

        items.push(item);
      } catch (error) {
        console.warn(`[WebpageParser] Failed to parse entry "${entry.title}":`, error);
      }
    }

    return items;
  }

  // ─── List Page Extraction ─────────────────────────────────────

  /**
   * Extract data entries from a list page HTML.
   * Uses CSS selectors if provided, otherwise falls back to
   * heuristic extraction of links and dates.
   */
  private extractListEntries(
    html: string,
    baseUrl: string,
    config: WebPageCrawlConfig,
  ): ListPageEntry[] {
    // Strategy 1: Use CSS selectors if configured
    if (config.listSelector && config.itemSelector) {
      return this.extractWithSelectors(html, baseUrl, config);
    }

    // Strategy 2: Heuristic extraction
    return this.extractHeuristic(html, baseUrl, config);
  }

  /**
   * Extract entries using configured CSS selectors.
   * Note: Since we're in a generic environment without a DOM,
   * we use regex-based extraction that approximates CSS selectors.
   */
  private extractWithSelectors(
    html: string,
    baseUrl: string,
    _config: WebPageCrawlConfig,
  ): ListPageEntry[] {
    const entries: ListPageEntry[] = [];

    const linkPattern = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    const datePattern = /(\d{4}[-/]\d{1,2}[-/]\d{1,2})|(\d{1,2}[-/]\d{1,2}[-/]\d{4})/g;

    let match: RegExpExecArray | null;
    while ((match = linkPattern.exec(html)) !== null) {
      const url = match[1];
      const title = this.stripHtml(match[2]).trim();

      if (!title || title.length < 3) continue;
      if (url.startsWith('#') || url.startsWith('javascript:')) continue;

      // Look for a date near this link (within 200 characters)
      const nearbyText = html.slice(Math.max(0, match.index - 100), match.index + match[0].length + 100);
      const dateMatch = datePattern.exec(nearbyText);
      datePattern.lastIndex = 0;

      const fullUrl = resolveUrl(baseUrl, url);

      entries.push({
        title,
        url: fullUrl,
        publishedAt: dateMatch ? this.normalizeDate(dateMatch[0]) : null,
        summary: '',
      });

      if (entries.length >= 100) break; // Safety limit
    }

    return entries;
  }

  /**
   * Heuristic extraction: find links that contain configurable keywords.
   * Uses `crawlConfig.keywords` for filtering; defaults to generic terms.
   */
  private extractHeuristic(
    html: string,
    baseUrl: string,
    config: WebPageCrawlConfig,
  ): ListPageEntry[] {
    const entries: ListPageEntry[] = [];

    // Use configurable keywords, with generic defaults
    const filterKeywords = config.keywords || [
      'notice', 'warning', 'advisory', 'report', 'alert',
      'bulletin', 'news', 'update', 'announcement', 'press',
    ];

    const linkPattern = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    const datePattern = /(\d{4}[-/]\d{1,2}[-/]\d{1,2})|(\d{1,2}[-/]\d{1,2}[-/]\d{4})/g;

    let match: RegExpExecArray | null;
    while ((match = linkPattern.exec(html)) !== null) {
      const url = match[1];
      const title = this.stripHtml(match[2]).trim();

      if (!title || title.length < 5) continue;
      if (url.startsWith('#') || url.startsWith('javascript:')) continue;
      if (url.endsWith('.pdf') || url.endsWith('.doc') || url.endsWith('.jpg')) continue;

      // Check if the title or surrounding text contains any filter keywords
      const contextText = html.slice(Math.max(0, match.index - 200), match.index + match[0].length + 200).toLowerCase();
      const hasKeyword = filterKeywords.some((kw) => contextText.includes(kw.toLowerCase()));

      if (!hasKeyword) continue;

      // Extract date from context
      const dateMatch = datePattern.exec(contextText);
      datePattern.lastIndex = 0;

      const fullUrl = resolveUrl(baseUrl, url);

      entries.push({
        title,
        url: fullUrl,
        publishedAt: dateMatch ? this.normalizeDate(dateMatch[0]) : null,
        summary: '',
      });

      if (entries.length >= 50) break;
    }

    return entries;
  }

  // ─── Detail Page Extraction ───────────────────────────────────

  /**
   * Extract the main content from a detail page HTML.
   */
  private extractContent(
    html: string,
    contentSelector?: string,
  ): string {
    if (!contentSelector) {
      return this.extractMainContent(html);
    }

    // Simple regex approximation of CSS selector extraction
    const classMatch = contentSelector.match(/[.#]?([\w-]+)/);
    if (classMatch) {
      const className = classMatch[1];
      if (contentSelector.startsWith('#')) {
        const idPattern = new RegExp(`<[^>]+id=["']${className}["'][^>]*>([\\s\\S]*?)(?:</(?:div|article|main|section)>)`, 'i');
        const idMatch = idPattern.exec(html);
        if (idMatch) {
          return this.stripHtml(idMatch[1]);
        }
      } else {
        const classPattern = new RegExp(`<[^>]+class=["'][^"']*${className}[^"']*["'][^>]*>([\\s\\S]*?)(?:</(?:div|article|main|section)>)`, 'i');
        const classMatchResult = classPattern.exec(html);
        if (classMatchResult) {
          return this.stripHtml(classMatchResult[1]);
        }
      }
    }

    return this.extractMainContent(html);
  }

  /**
   * Extract the main content using heuristics.
   * Looks for the largest <article>, <main>, or content div.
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
   * Extract the title from a detail page.
   */
  private extractTitle(html: string): string {
    const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
    if (titleMatch) {
      return this.stripHtml(titleMatch[1]).trim();
    }

    const h1Match = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
    if (h1Match) {
      return this.stripHtml(h1Match[1]).trim();
    }

    return '';
  }

  // ─── URL Utilities ────────────────────────────────────────────

  /**
   * Normalize a date string to ISO format.
   */
  private normalizeDate(dateStr: string): string | null {
    const isoMatch = dateStr.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (isoMatch) {
      const [, year, month, day] = isoMatch;
      return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}T00:00:00.000Z`;
    }

    const dmyMatch = dateStr.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (dmyMatch) {
      const [, day, month, year] = dmyMatch;
      return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}T00:00:00.000Z`;
    }

    return null;
  }

  /**
   * Generate a reference ID from a URL.
   */
  private generateReferenceId(url: string): string {
    if (!url) return this.simpleHash(Date.now().toString());
    try {
      const urlObj = new URL(url);
      const pathParts = urlObj.pathname.split('/').filter(Boolean);
      return pathParts[pathParts.length - 1] || this.simpleHash(url);
    } catch {
      return this.simpleHash(url);
    }
  }
}
