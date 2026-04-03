// ============================================
// Maritime GIS - Webpage Parser
// ============================================
// Re-exports the module's generic WebpageParser for consumers who want
// the generic version, and provides a maritime-specific WebpageParser
// with maritime keyword defaults and Chinese-language User-Agent.

// ─── Re-export module's generic webpage parser ──────────────────

export { WebpageParser as GenericWebpageParser } from '@marinegis/data-crawler';

// ─── Maritime-Specific Webpage Parser ───────────────────────────
// Kept separate because it:
// - Uses maritime-specific keywords for heuristic extraction
// - Uses Chinese-language Accept-Language header
// - Returns ParsedNotice[] (maritime type) instead of DataItem[]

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
  /** Keywords for heuristic extraction (default: maritime keywords) */
  keywords?: string[];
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

    // Strategy 2: Heuristic extraction
    return this.extractHeuristic(html, baseUrl, config);
  }

  /**
   * Extract entries using configured CSS selectors.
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

      if (entries.length >= 100) break;
    }

    return entries;
  }

  /**
   * Heuristic extraction: find links with maritime-related keywords.
   */
  private extractHeuristic(
    html: string,
    baseUrl: string,
    config: WebPageCrawlConfig,
  ): ListPageEntry[] {
    const entries: ListPageEntry[] = [];

    // Use configurable keywords with maritime defaults
    const maritimeKeywords = config.keywords || [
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

      const contextText = html.slice(Math.max(0, match.index - 200), match.index + match[0].length + 200).toLowerCase();
      const hasKeyword = maritimeKeywords.some((kw) => contextText.includes(kw.toLowerCase()));

      if (!hasKeyword) continue;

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

  private extractContent(
    html: string,
    contentSelector?: string,
  ): string {
    if (!contentSelector) {
      return this.extractMainContent(html);
    }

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

    try {
      const base = new URL(baseUrl);
      return `${base.protocol}//${base.host}${base.pathname.replace(/\/[^/]*$/, '')}/${url}`;
    } catch {
      return url;
    }
  }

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
