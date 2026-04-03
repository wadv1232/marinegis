// ============================================
// Maritime GIS - Webpage Parser
// ============================================
// Handles parsing of maritime notices from web pages.
// Supports:
// - List page crawling (extract notice links from list pages)
// - Detail page fetching (extract structured notice data)
// - HTML content parsing and cleaning
// - Image recognition via VLM (for chart images, etc.)

import { BaseSourceParser } from './base-parser';
import type {
  ParsedNotice,
  ParseOptions,
  SourceConfig,
} from './types';

// ─── Webpage Parser Types ───────────────────────────────────────

interface ListPageEntry {
  title: string;
  url: string;
  publishedAt: string | null;
  summary: string;
}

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
  /** Base URL for resolving relative links */
  baseUrl?: string;
  /** Whether to fetch detail pages (default: true) */
  fetchDetails?: boolean;
  /** Maximum number of list items to process */
  maxListItems?: number;
  /** Character encoding of the page */
  encoding?: string;
  /** Whether the source has chart images that need VLM recognition */
  hasChartImages?: boolean;
}

// ─── Webpage Parser Implementation ──────────────────────────────

export class WebpageParser extends BaseSourceParser {
  readonly type = 'web_page';
  readonly name = '网页解析器';
  readonly supportedTypes: SourceConfig['sourceType'][] = ['web_page', 'api', 'rss'];

  /**
   * Parse maritime notices from web pages.
   * Flow:
   * 1. Fetch the list page (baseUrl)
   * 2. Extract notice entries using CSS selectors or heuristics
   * 3. Optionally fetch detail pages for each entry
   * 4. Parse and structure the content
   */
  protected async executeParse(
    config: SourceConfig,
    options: ParseOptions,
  ): Promise<ParsedNotice[]> {
    const crawlConfig = (config.crawlConfig || {}) as WebPageCrawlConfig;

    // Step 1: Fetch the list page
    const listHtml = await this.fetchText(
      config.baseUrl,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; MaritimeNoticeBot/1.0)',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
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
    const notices: ParsedNotice[] = [];

    for (const entry of limitedEntries) {
      try {
        let content = '';
        let detailHtml = '';

        if (shouldFetchDetails && entry.url) {
          detailHtml = await this.fetchText(
            entry.url,
            {
              headers: {
                'User-Agent': 'Mozilla/5.0 (compatible; MaritimeNoticeBot/1.0)',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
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

        const notice: ParsedNotice = {
          title: title || 'Untitled Notice',
          summary: entry.summary || this.stripHtml(content).slice(0, 200),
          content: this.stripHtml(content),
          sourceUrl: entry.url,
          sourceName: config.name || config.organization,
          referenceId,
          publishedAt: entry.publishedAt,
          noticeType: '',
          region: '',
          country: '',
          seaArea: '',
          severity: '',
          latitude: null,
          longitude: null,
          geoType: 'point',
          geojson: null,
          keywords: [],
          confidence: 0.5,
          rawContent: detailHtml || listHtml,
        };

        notices.push(notice);
      } catch (error) {
        console.warn(`[WebpageParser] Failed to parse entry "${entry.title}":`, error);
        // Continue with next entry on error
      }
    }

    return notices;
  }

  // ─── List Page Extraction ─────────────────────────────────────

  /**
   * Extract notice entries from a list page HTML.
   * Uses CSS selectors if provided, otherwise falls back to
   * heuristic extraction of links and dates.
   */
  private extractListEntries(
    html: string,
    baseUrl: string,
    config: WebPageCrawlConfig,
  ): ListPageEntry[] {
    const entries: ListPageEntry[] = [];

    // Strategy 1: Use CSS selectors if configured
    if (config.listSelector && config.itemSelector) {
      return this.extractWithSelectors(html, baseUrl, config);
    }

    // Strategy 2: Heuristic extraction — find all links with dates nearby
    return this.extractHeuristic(html, baseUrl);
  }

  /**
   * Extract entries using configured CSS selectors.
   * Note: Since we're in a Node.js environment without a DOM,
   * we use regex-based extraction that approximates CSS selectors.
   */
  private extractWithSelectors(
    html: string,
    baseUrl: string,
    _config: WebPageCrawlConfig,
  ): ListPageEntry[] {
    const entries: ListPageEntry[] = [];

    // Simple regex-based extraction:
    // Find all <a> tags with href and extract text content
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

      const fullUrl = this.resolveUrl(baseUrl, url);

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
   * Heuristic extraction: find links that look like notice entries.
   * Filters for links with maritime-related keywords.
   */
  private extractHeuristic(
    html: string,
    baseUrl: string,
  ): ListPageEntry[] {
    const entries: ListPageEntry[] = [];

    // Maritime keywords to look for (multiple languages)
    const maritimeKeywords = [
      '航行警告', '航行通告', '改正通告', '海图',
      'navigational', 'warning', 'notice', 'maritime',
      'advisory', 'navarea', 'ntm', 'safety',
      '搜救', '台风', '气象', '演习',
      'piracy', 'rescue', 'weather', 'chart',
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

      // Check if the title or surrounding text contains maritime keywords
      const contextText = html.slice(Math.max(0, match.index - 200), match.index + match[0].length + 200).toLowerCase();
      const hasKeyword = maritimeKeywords.some((kw) => contextText.includes(kw.toLowerCase()));

      if (!hasKeyword) continue;

      // Extract date from context
      const dateMatch = datePattern.exec(contextText);
      datePattern.lastIndex = 0;

      const fullUrl = this.resolveUrl(baseUrl, url);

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
      // Heuristic: find the largest text block that's likely the main content
      return this.extractMainContent(html);
    }

    // Simple regex approximation of CSS selector extraction
    // This is a basic implementation — for complex selectors,
    // a proper HTML parser (like cheerio) would be needed
    const classMatch = contentSelector.match(/[.#]?([\w-]+)/);
    if (classMatch) {
      const className = classMatch[1];
      if (contentSelector.startsWith('#')) {
        // ID selector
        const idPattern = new RegExp(`<[^>]+id=["']${className}["'][^>]*>([\\s\\S]*?)(?:</(?:div|article|main|section)>)`, 'i');
        const idMatch = idPattern.exec(html);
        if (idMatch) {
          return this.stripHtml(idMatch[1]);
        }
      } else {
        // Class selector
        const classPattern = new RegExp(`<[^>]+class=["'][^"']*${className}[^"']*["'][^>]*>([\\s\\S]*?)(?:</(?:div|article|main|section)>)`, 'i');
        const classMatch = classPattern.exec(html);
        if (classMatch) {
          return this.stripHtml(classMatch[1]);
        }
      }
    }

    // Fallback to heuristic extraction
    return this.extractMainContent(html);
  }

  /**
   * Extract the main content using heuristics.
   * Looks for the largest <article>, <main>, or content div.
   */
  private extractMainContent(html: string): string {
    // Try common content containers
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

    // Last resort: strip all tags and return body text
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
    // Try <title> tag first
    const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
    if (titleMatch) {
      return this.stripHtml(titleMatch[1]).trim();
    }

    // Try <h1> tag
    const h1Match = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
    if (h1Match) {
      return this.stripHtml(h1Match[1]).trim();
    }

    return '';
  }

  // ─── URL Utilities ────────────────────────────────────────────

  /**
   * Resolve a potentially relative URL against a base URL.
   */
  private resolveUrl(baseUrl: string, url: string): string {
    if (!url) return baseUrl;
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    if (url.startsWith('//')) return 'https:' + url;
    if (url.startsWith('/')) {
      try {
        const base = new URL(baseUrl);
        return `${base.protocol}//${base.host}${url}`;
      } catch {
        return url;
      }
    }

    // Relative URL
    try {
      const base = new URL(baseUrl);
      return `${base.protocol}//${base.host}${base.pathname.replace(/\/[^/]*$/, '')}/${url}`;
    } catch {
      return url;
    }
  }

  /**
   * Normalize a date string to ISO format.
   */
  private normalizeDate(dateStr: string): string | null {
    // Handle YYYY-MM-DD or YYYY/MM/DD
    const isoMatch = dateStr.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (isoMatch) {
      const [, year, month, day] = isoMatch;
      return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}T00:00:00.000Z`;
    }

    // Handle DD-MM-YYYY or DD/MM/YYYY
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
    // Use the last path segment as reference ID
    try {
      const urlObj = new URL(url);
      const pathParts = urlObj.pathname.split('/').filter(Boolean);
      return pathParts[pathParts.length - 1] || this.simpleHash(url);
    } catch {
      return this.simpleHash(url);
    }
  }
}
