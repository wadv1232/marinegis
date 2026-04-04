// ============================================
// @marinegis/data-crawler - HTML & Text Utilities
// ============================================
// Generic HTML parsing and text processing utilities.
// These work in both Node.js and browser environments
// without external dependencies.

// ─── HTML Processing ─────────────────────────────────────────────

/**
 * Remove all HTML tags from a string and decode common HTML entities.
 *
 * Handles:
 * - Script and style element removal
 * - All HTML tag stripping
 * - Common entity decoding (&amp;, &lt;, &gt;, &quot;, &#39;, &nbsp;)
 * - Whitespace normalization
 *
 * @param html - HTML string to process
 * @returns Plain text with tags removed and entities decoded
 *
 * @example
 * ```ts
 * stripHtml('<p>Hello &amp; <strong>world</strong></p>');
 * // Returns: "Hello & world"
 * ```
 */
export function stripHtml(html: string): string {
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
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&[a-zA-Z]+;/g, '') // strip unknown entities
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extract all hyperlinks from an HTML string.
 *
 * Returns an array of objects with `href` and `text` properties.
 * Optionally resolves relative URLs against a base URL.
 *
 * @param html - HTML string to extract links from
 * @param baseUrl - Optional base URL for resolving relative links
 * @returns Array of link objects with href and text
 *
 * @example
 * ```ts
 * extractLinks('<a href="/about">About Us</a>', 'https://example.com');
 * // Returns: [{ href: 'https://example.com/about', text: 'About Us' }]
 * ```
 */
export function extractLinks(
  html: string,
  baseUrl?: string,
): Array<{ href: string; text: string }> {
  const links: Array<{ href: string; text: string }> = [];
  const linkPattern = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;

  let match: RegExpExecArray | null;
  while ((match = linkPattern.exec(html)) !== null) {
    const href = match[1].trim();
    const text = stripHtml(match[2]).trim();

    if (!href || href.startsWith('#') || href.startsWith('javascript:')) continue;

    links.push({
      href: baseUrl ? resolveUrl(baseUrl, href) : href,
      text,
    });
  }

  return links;
}

/**
 * Extract all meta tags from an HTML string.
 *
 * Returns a record mapping meta names/properties to their content values.
 * Handles both `name` and `property` attributes (e.g., og:title).
 *
 * @param html - HTML string to extract meta tags from
 * @returns Record of meta tag key-value pairs
 *
 * @example
 * ```ts
 * extractMeta('<meta name="description" content="My page">');
 * // Returns: { description: "My page" }
 * ```
 */
export function extractMeta(html: string): Record<string, string> {
  const meta: Record<string, string> = {};

  // Match <meta name="..." content="..."> and <meta property="..." content="...">
  const metaPattern = /<meta\s+[^>]*(?:name|property)=["']([^"']+)["'][^>]*content=["']([^"']*?)["'][^>]*>/gi;
  const metaPatternAlt = /<meta\s+[^>]*content=["']([^"']*?)["'][^>]*(?:name|property)=["']([^"']+)["'][^>]*>/gi;

  const extract = (pattern: RegExp) => {
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(html)) !== null) {
      const key = match[1].toLowerCase();
      const value = stripHtml(match[2]);
      if (key && value) {
        meta[key] = value;
      }
    }
  };

  extract(metaPattern);
  extract(metaPatternAlt);

  // Also extract charset
  const charsetMatch = /<meta\s+[^>]*charset=["']([^"']+)["'][^>]*>/i.exec(html);
  if (charsetMatch) {
    meta['charset'] = charsetMatch[1].toLowerCase();
  }

  return meta;
}

// ─── Text Utilities ──────────────────────────────────────────────

/**
 * Truncate text to a maximum length, appending an ellipsis if truncated.
 *
 * @param text - The text to truncate
 * @param maxLength - Maximum character length (not including ellipsis)
 * @returns Truncated text with '...' appended if it exceeded maxLength
 *
 * @example
 * ```ts
 * truncateText('Hello world, this is a long string', 15);
 * // Returns: "Hello world, th..."
 * ```
 */
export function truncateText(text: string, maxLength: number): string {
  if (!text || text.length <= maxLength) return text || '';
  return text.slice(0, maxLength - 3) + '...';
}

/**
 * Generate a simple deterministic hash string from an input string.
 *
 * Uses a DJB2-style hash algorithm for fast, non-cryptographic hashing.
 * Useful for generating deduplication keys and reference IDs.
 *
 * @param str - The string to hash
 * @returns A short alphanumeric hash string (base-36)
 *
 * @example
 * ```ts
 * simpleHash('https://example.com/article/123');
 * // Returns: "2f7a1b"
 * ```
 */
export function simpleHash(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0; // Convert to 32-bit integer
  }
  return Math.abs(hash).toString(36);
}

// ─── Internal URL Resolution ─────────────────────────────────────

/**
 * Resolve a potentially relative URL against a base URL.
 * Handles absolute URLs, protocol-relative URLs, root-relative URLs,
 * and path-relative URLs.
 */
function resolveUrl(baseUrl: string, url: string): string {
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

// Export resolveUrl as a public utility as well
export { resolveUrl };
