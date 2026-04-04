// ============================================
// Maritime GIS - Content Fetcher Module
// ============================================
// Handles fetching and extracting content from different source types:
//   webpages (via z-ai-web-dev-sdk page_reader), PDFs (via pdftotext),
//   and plain text. Provides a unified fetchContent() interface
//   with automatic source-type detection.
//
// IMPORTANT: This module is server-side only. Do not import on the client.

// ─── Types ────────────────────────────────────────────────────────

export interface FetchResult {
  success: boolean;
  content: string;       // Extracted text content
  title?: string;        // Page title (for webpages)
  url?: string;          // Final URL (after redirects)
  mimeType?: string;     // Content type detected
  fileSize?: number;     // Original file size in bytes
  error?: string;
}

export interface FetchOptions {
  /** Timeout in milliseconds (default: 60 000) */
  timeout?: number;
  /** Custom User-Agent header */
  userAgent?: string;
  /** Force a specific content type ('pdf' | 'html' | 'text') */
  forceType?: 'pdf' | 'html' | 'text';
  /** Include HTML in the returned result for webpages */
  includeHtml?: boolean;
}

// ─── Constants ─────────────────────────────────────────────────────

const DEFAULT_TIMEOUT = 60_000;
const DEFAULT_USER_AGENT = 'MaritimeGIS-Pipeline/1.0';

// ─── HTML → Plain Text Utility ────────────────────────────────────

/**
 * Strips HTML tags and decodes entities to produce readable plain text.
 * Removes script/style blocks and collapses whitespace.
 */
function stripHtmlToText(html: string): string {
  return html
    // Remove script and style blocks entirely
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, '')
    // Block-level elements → newline
    .replace(/<\/?(p|div|br|h[1-6]|li|tr|td|th|blockquote|pre|section|article|header|footer|nav|aside|main)[^>]*>/gi, '\n')
    // List items → bullet
    .replace(/<\/li>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    // Table rows → newline
    .replace(/<\/tr>/gi, '\n')
    // Remove all remaining tags
    .replace(/<[^>]+>/g, '')
    // Decode common HTML entities
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    // Collapse multiple blank lines
    .replace(/\n{3,}/g, '\n\n')
    // Collapse spaces (but preserve leading spaces for indentation)
    .replace(/[^\S\n]+/g, ' ')
    .trim();
}

/**
 * Attempt to extract a meaningful title from raw HTML content.
 */
function extractTitleFromHtml(html: string): string | undefined {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (match?.[1]) {
    return match[1].trim().replace(/\s+/g, ' ') || undefined;
  }
  return undefined;
}

/**
 * Attempt to extract published date from meta tags in HTML.
 */
function extractPublishedDate(html: string): string | undefined {
  const patterns = [
    /<meta[^>]+property=["']article:published_time["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+name=["']date["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+name=["']pubdate["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+name=["']dc\.date\.issued["'][^>]+content=["']([^"']+)["']/i,
    /<time[^>]+datetime=["']([^"']+)["']/i,
  ];
  for (const p of patterns) {
    const m = html.match(p);
    if (m?.[1]) return m[1].trim();
  }
  return undefined;
}

// ─── Webpage Fetcher ──────────────────────────────────────────────

/**
 * Fetch and extract content from a webpage.
 *
 * Strategy:
 *  1. Try z-ai-web-dev-sdk page_reader (returns rich HTML + metadata)
 *  2. If SDK fails / not configured, fall back to basic fetch + strip HTML
 */
export async function fetchWebpage(
  url: string,
  options: FetchOptions = {},
): Promise<FetchResult> {
  const timeout = options.timeout ?? DEFAULT_TIMEOUT;
  const userAgent = options.userAgent ?? DEFAULT_USER_AGENT;

  // ── Attempt 1: SDK page_reader ──────────────────────────────────
  try {
    const ZAI = (await import('z-ai-web-dev-sdk')).default;
    const zai = await ZAI.create();
    const result = await Promise.race([
      zai.functions.invoke('page_reader', { url }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('SDK page_reader timed out')), timeout),
      ),
    ]);

    // result.data contains html, title, url, publishedTime
    const pageData = (result as any)?.data;
    if (pageData?.html) {
      const text = stripHtmlToText(pageData.html);
      if (text.length > 0) {
        return {
          success: true,
          content: text,
          title: pageData.title || undefined,
          url: pageData.url || url,
          mimeType: 'text/html',
          fileSize: pageData.html.length,
        };
      }
    }
    // SDK returned no usable content — fall through to basic fetch
  } catch (sdkErr: any) {
    // SDK not configured, network error, or timeout — try basic fetch
    // Log at debug level but don't fail yet
    const msg = sdkErr?.message || String(sdkErr);
    if (!msg.includes('Configuration file not found')) {
      console.warn(`[fetchers] SDK page_reader failed for ${url}: ${msg}`);
    }
  }

  // ── Attempt 2: Basic fetch + HTML strip ────────────────────────
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(timeout),
      headers: { 'User-Agent': userAgent, Accept: 'text/html,application/xhtml+xml,*/*' },
      redirect: 'follow',
    });

    if (!response.ok) {
      return {
        success: false,
        content: '',
        url,
        error: `HTTP ${response.status} ${response.statusText}`,
      };
    }

    const finalUrl = response.url || url;
    const html = await response.text();

    if (!html || html.trim().length === 0) {
      return { success: false, content: '', url: finalUrl, error: 'Empty response body' };
    }

    const text = stripHtmlToText(html);
    const title = extractTitleFromHtml(html);

    return {
      success: true,
      content: text,
      title,
      url: finalUrl,
      mimeType: 'text/html',
      fileSize: html.length,
    };
  } catch (err: any) {
    return {
      success: false,
      content: '',
      url,
      error: `Webpage fetch error: ${err?.message || String(err)}`,
    };
  }
}

// ─── PDF Fetcher ──────────────────────────────────────────────────

/**
 * Download a PDF from a URL and extract its text content using pdftotext.
 *
 * Uses the same approach as the NGA chart-correction parser:
 *  1. Download PDF bytes
 *  2. Write to a temp file
 *  3. Run /usr/bin/pdftotext -layout -enc UTF-8
 *  4. Read extracted text
 *  5. Clean up temp files
 */
export async function fetchPdf(
  url: string,
  options: FetchOptions = {},
): Promise<FetchResult> {
  const timeout = options.timeout ?? DEFAULT_TIMEOUT;
  const userAgent = options.userAgent ?? DEFAULT_USER_AGENT;

  let pdfBuffer: ArrayBuffer;

  // Step 1: Download PDF
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(timeout),
      headers: { 'User-Agent': userAgent, Accept: 'application/pdf,*/*' },
      redirect: 'follow',
    });

    if (!response.ok) {
      return {
        success: false,
        content: '',
        url,
        error: `HTTP ${response.status} ${response.statusText}`,
      };
    }

    pdfBuffer = await response.arrayBuffer();

    if (pdfBuffer.byteLength < 100) {
      return {
        success: false,
        content: '',
        url,
        fileSize: pdfBuffer.byteLength,
        error: 'Downloaded file too small to be a valid PDF',
      };
    }
  } catch (err: any) {
    return {
      success: false,
      content: '',
      url,
      error: `PDF download error: ${err?.message || String(err)}`,
    };
  }

  // Step 2: Extract text using pdftotext
  try {
    const { spawnSync } = await import('child_process');
    const fs = await import('fs');
    const os = await import('os');
    const path = await import('path');
    const crypto = await import('crypto');

    const tmpDir = os.tmpdir();
    const tmpId = crypto.randomBytes(8).toString('hex');
    const tmpPdfPath = path.join(tmpDir, `mgis-${tmpId}.pdf`);
    const tmpTxtPath = path.join(tmpDir, `mgis-${tmpId}.txt`);

    try {
      fs.writeFileSync(tmpPdfPath, Buffer.from(pdfBuffer));

      const result = spawnSync(
        '/usr/bin/pdftotext',
        ['-layout', '-enc', 'UTF-8', tmpPdfPath, tmpTxtPath],
        { timeout: 30_000, encoding: 'utf-8' },
      );

      if (result.error) {
        return {
          success: false,
          content: '',
          url,
          fileSize: pdfBuffer.byteLength,
          mimeType: 'application/pdf',
          error: `pdftotext failed: ${result.error.message}`,
        };
      }

      if (result.status !== 0) {
        return {
          success: false,
          content: '',
          url,
          fileSize: pdfBuffer.byteLength,
          mimeType: 'application/pdf',
          error: `pdftotext exited with code ${result.status}: ${result.stderr?.trim() || 'no details'}`,
        };
      }

      if (!fs.existsSync(tmpTxtPath)) {
        return {
          success: false,
          content: '',
          url,
          fileSize: pdfBuffer.byteLength,
          mimeType: 'application/pdf',
          error: 'pdftotext did not produce output file',
        };
      }

      const extractedText = fs.readFileSync(tmpTxtPath, 'utf-8');

      if (!extractedText.trim()) {
        return {
          success: false,
          content: '',
          url,
          fileSize: pdfBuffer.byteLength,
          mimeType: 'application/pdf',
          error: 'pdftotext extracted empty text from PDF (possibly image-based PDF)',
        };
      }

      return {
        success: true,
        content: extractedText,
        url,
        mimeType: 'application/pdf',
        fileSize: pdfBuffer.byteLength,
      };
    } finally {
      // Always clean up temp files
      try { fs.unlinkSync(tmpPdfPath); } catch { /* ignore */ }
      try { fs.unlinkSync(tmpTxtPath); } catch { /* ignore */ }
    }
  } catch (err: any) {
    return {
      success: false,
      content: '',
      url,
      fileSize: pdfBuffer.byteLength,
      mimeType: 'application/pdf',
      error: `PDF text extraction error: ${err?.message || String(err)}`,
    };
  }
}

// ─── Text Fetcher ─────────────────────────────────────────────────

/**
 * Simple HTTP GET for plain text content.
 * Returns the response body as-is.
 */
export async function fetchText(
  url: string,
  options: FetchOptions = {},
): Promise<FetchResult> {
  const timeout = options.timeout ?? DEFAULT_TIMEOUT;
  const userAgent = options.userAgent ?? DEFAULT_USER_AGENT;

  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(timeout),
      headers: { 'User-Agent': userAgent, Accept: 'text/plain,*/*' },
      redirect: 'follow',
    });

    if (!response.ok) {
      return {
        success: false,
        content: '',
        url,
        error: `HTTP ${response.status} ${response.statusText}`,
      };
    }

    const finalUrl = response.url || url;
    const text = await response.text();
    const contentType = response.headers.get('content-type') || 'text/plain';

    if (!text || text.trim().length === 0) {
      return { success: false, content: '', url: finalUrl, mimeType: contentType, error: 'Empty response body' };
    }

    return {
      success: true,
      content: text,
      url: finalUrl,
      mimeType: contentType,
      fileSize: text.length,
    };
  } catch (err: any) {
    return {
      success: false,
      content: '',
      url,
      error: `Text fetch error: ${err?.message || String(err)}`,
    };
  }
}

// ─── Source-Type Detection ────────────────────────────────────────

/**
 * Determine the likely content type from a URL string.
 */
function detectTypeFromUrl(url: string): 'pdf' | 'html' | 'text' {
  const lower = url.toLowerCase().trim();
  // Check file extension
  if (lower.endsWith('.pdf')) return 'pdf';
  if (/\.(txt|csv|log|tsv|json|xml)(\?|$)/i.test(lower)) return 'text';
  // Check domain hints
  if (/\.pdf\//i.test(lower) || /[?&]format=pdf/i.test(lower)) return 'pdf';
  // Default to HTML for most web URLs
  return 'html';
}

/**
 * Infer type from Content-Type header or URL.
 */
function inferMimeType(
  contentType: string | null,
  url: string,
): 'pdf' | 'html' | 'text' {
  if (!contentType) return detectTypeFromUrl(url);
  const ct = contentType.toLowerCase();
  if (ct.includes('application/pdf')) return 'pdf';
  if (ct.includes('text/html') || ct.includes('application/xhtml')) return 'html';
  if (ct.includes('text/plain') || ct.includes('text/csv') || ct.includes('application/json')) return 'text';
  return detectTypeFromUrl(url);
}

// ─── Generic Fetcher ──────────────────────────────────────────────

/**
 * Unified content fetcher that auto-detects source type and delegates
 * to the appropriate specialised fetcher.
 *
 * Detection priority:
 *  1. options.forceType  (explicit override)
 *  2. HEAD request Content-Type header
 *  3. URL pattern matching
 *  4. Default → html
 */
export async function fetchContent(
  url: string,
  options: FetchOptions = {},
): Promise<FetchResult> {
  if (!url || typeof url !== 'string') {
    return { success: false, content: '', error: 'Invalid URL: must be a non-empty string' };
  }

  const timeout = options.timeout ?? DEFAULT_TIMEOUT;
  const userAgent = options.userAgent ?? DEFAULT_USER_AGENT;

  // If forceType is set, skip detection
  if (options.forceType) {
    switch (options.forceType) {
      case 'pdf':  return fetchPdf(url, options);
      case 'html': return fetchWebpage(url, options);
      case 'text': return fetchText(url, options);
    }
  }

  // Try a lightweight HEAD request to detect Content-Type
  try {
    const headResponse = await fetch(url, {
      method: 'HEAD',
      signal: AbortSignal.timeout(Math.min(timeout, 10_000)),
      headers: { 'User-Agent': userAgent },
      redirect: 'follow',
    });

    const contentType = headResponse.headers.get('content-type');
    const detectedType = inferMimeType(contentType, url);

    switch (detectedType) {
      case 'pdf':  return fetchPdf(url, options);
      case 'html': return fetchWebpage(url, options);
      case 'text': return fetchText(url, options);
    }
  } catch {
    // HEAD failed — fall through to URL-based detection
  }

  // Fallback: detect from URL pattern
  const urlType = detectTypeFromUrl(url);
  switch (urlType) {
    case 'pdf':  return fetchPdf(url, options);
    case 'text': return fetchText(url, options);
    default:     return fetchWebpage(url, options);
  }
}

// ─── Maritime Source URL Lists ────────────────────────────────────
// Curated lists of known maritime data sources for easy reference
// and batch collection.

/** NGA (National Geospatial-Intelligence Agency) chart correction sources */
export const NGA_CHART_CORRECTION_URLS: ReadonlyArray<{
  name: string;
  url: string;
  description: string;
  type: 'pdf' | 'html';
}> = [
  {
    name: 'NGA Weekly Notice to Mariners',
    url: 'https://msi.nga.mil/MSI_JWS/elecnav/html/notice_to_mariners/ntm.html',
    description: 'Main NGA Notice to Mariners page with weekly chart corrections',
    type: 'html',
  },
  {
    name: 'NGA NtM PDF Archive',
    url: 'https://msi.nga.mil/MSI_JWS/elecnav/html/notice_to_mariners/weeklyntm.html',
    description: 'Weekly Notice to Mariners PDF archive',
    type: 'html',
  },
  {
    name: 'NGA NtM Chart Corrections (Current Week)',
    url: 'https://msi.nga.mil/api/publications/download?type=view&id=9702-HOUGHTON-MIL-NGA-MSI-NTM_XML_PDF&display=browser',
    description: 'Current week chart correction PDF listing',
    type: 'pdf',
  },
];

/** NOAA (National Oceanic and Atmospheric Administration) maritime sources */
export const NOAA_MARITIME_URLS: ReadonlyArray<{
  name: string;
  url: string;
  description: string;
  type: 'pdf' | 'html';
}> = [
  {
    name: 'NOAA NavWarn (Navigation Warnings)',
    url: 'https://www.navcen.uscg.gov/?pageName=lnmDistrict',
    description: 'US Coast Guard Local Notice to Mariners by district',
    type: 'html',
  },
  {
    name: 'NOAA Chart Updates',
    url: 'https://www.charts.noaa.gov/ChartUpdates/ChartUpdates.shtml',
    description: 'NOAA Electronic Navigational Chart updates',
    type: 'html',
  },
  {
    name: 'NOAA Nautical Chart PDFs',
    url: 'https://charts.noaa.gov/InteractiveCatalog/nrnc.shtml',
    description: 'NOAA raster nautical chart catalog',
    type: 'html',
  },
  {
    name: 'NOAA Marine Weather',
    url: 'https://www.weather.gov/marine/',
    description: 'NOAA marine weather forecasts and warnings',
    type: 'html',
  },
];

/** Maritime Safety Notice (MSN) sources worldwide */
export const MSN_SOURCES: ReadonlyArray<{
  name: string;
  url: string;
  description: string;
  region: string;
  type: 'pdf' | 'html';
}> = [
  {
    name: 'UK Hydrographic Office (UKHO) NM',
    url: 'https://www.gov.uk/government/collections/admiralty-notices-to-mariners',
    description: 'UK Admiralty Notices to Mariners — weekly editions',
    region: 'UK / NE Atlantic',
    type: 'html',
  },
  {
    name: 'MSI Singapore — NM',
    url: 'https://www.mpa.gov.sg/web/portal/home/maritime-safety/notices-to-mariners',
    description: 'Maritime and Port Authority of Singapore Notices',
    region: 'Southeast Asia',
    type: 'html',
  },
  {
    name: 'Australian AMSA NM',
    url: 'https://www.amsa.gov.au/safety-navigation/notices-mariners',
    description: 'Australian Maritime Safety Authority Notices to Mariners',
    region: 'Oceania / SW Pacific',
    type: 'html',
  },
  {
    name: 'Japan JMSA NM',
    url: 'https://www.mlit.go.jp/maritime/maritime_en.html',
    description: 'Japan Maritime Safety Agency navigational information',
    region: 'East Asia / NW Pacific',
    type: 'html',
  },
  {
    name: 'NZ LINZ Notices to Mariners',
    url: 'https://www.linz.govt.nz/sea/charts-and-navigational-aids/notices-mariners',
    description: 'Land Information New Zealand Notices to Mariners',
    region: 'New Zealand / SW Pacific',
    type: 'html',
  },
  {
    name: 'IMO NAVTEX / SafetyNet',
    url: 'https://www.imo.org/en/OurWork/Safety/Pages/NAVTEX.aspx',
    description: 'International Maritime Organization — NAVTEX information',
    region: 'Global',
    type: 'html',
  },
];

/** Weather warning sources relevant to maritime operations */
export const WEATHER_WARNING_SOURCES: ReadonlyArray<{
  name: string;
  url: string;
  description: string;
  region: string;
  type: 'pdf' | 'html';
}> = [
  {
    name: 'NOAA Ocean Prediction Center',
    url: 'https://ocean.weather.gov/',
    description: 'High seas forecasts, offshore waters forecasts, and marine warnings',
    region: 'Atlantic / Pacific (US Waters)',
    type: 'html',
  },
  {
    name: 'NOAA National Hurricane Center',
    url: 'https://www.nhc.noaa.gov/',
    description: 'Tropical cyclone advisories and marine warnings',
    region: 'Atlantic / E Pacific',
    type: 'html',
  },
  {
    name: 'JMA Typhoon Center',
    url: 'https://www.jma.go.jp/jma/en/menu.html',
    description: 'Japan Meteorological Agency — typhoon and marine weather',
    region: 'NW Pacific',
    type: 'html',
  },
  {
    name: 'UK Met Office Shipping Forecast',
    url: 'https://www.metoffice.gov.uk/weather/specialist-forecasts/coast-and-sea/shipping-forecast',
    description: 'BBC Shipping Forecast data from UK Met Office',
    region: 'NE Atlantic / NW Europe',
    type: 'html',
  },
  {
    name: 'BOM Marine Weather (Australia)',
    url: 'http://www.bom.gov.au/marine/',
    description: 'Bureau of Meteorology — Australian marine forecasts and warnings',
    region: 'Oceania / Indian Ocean',
    type: 'html',
  },
  {
    name: 'WMO World Weather Info',
    url: 'https://worldweather.wmo.int/',
    description: 'World Meteorological Organization official weather information portal',
    region: 'Global',
    type: 'html',
  },
];

/** All maritime source URLs combined for easy iteration */
export const ALL_MARITIME_SOURCES = [
  ...NGA_CHART_CORRECTION_URLS.map((s) => ({ ...s, category: 'nga_chart_cor' as const })),
  ...NOAA_MARITIME_URLS.map((s) => ({ ...s, category: 'noaa' as const })),
  ...MSN_SOURCES.map((s) => ({ ...s, category: 'msn' as const })),
  ...WEATHER_WARNING_SOURCES.map((s) => ({ ...s, category: 'weather' as const })),
] as const;

export type MaritimeSourceCategory = 'nga_chart_cor' | 'noaa' | 'msn' | 'weather';
