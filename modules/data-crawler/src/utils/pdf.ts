// ============================================
// @marinegis/data-crawler - PDF Text Extraction Utility
// ============================================
// Pure text extraction from PDF files using pdfjs-dist.
// Supports multi-page extraction, progress callbacks,
// and page-to-image rendering for VLM fallback.
//
// Designed for Node.js / Bun server environments.
// Uses the legacy build for maximum compatibility.

import type { TextItem } from 'pdfjs-dist/types/src/display/api';

type PdfInfoDict = Record<string, any>;

// ─── Lazy-load pdfjs-dist (Node.js / Bun) ──────────────────────────
// We use dynamic import so the module only loads when actually needed,
// and so we can set the worker source before any PDF processing.

let _pdfjs: typeof import('pdfjs-dist/legacy/build/pdf.mjs') | null = null;

async function getPdfjs() {
  if (!_pdfjs) {
    _pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    // Disable the worker in Node.js/Bun — run parsing on the main thread.
    // pdfjs-dist in Node uses a fake worker automatically, but explicitly
    // disabling avoids file-path resolution issues.
    _pdfjs.GlobalWorkerOptions.workerSrc = '';
  }
  return _pdfjs;
}

// ─── Types ──────────────────────────────────────────────────────────

/**
 * Result of extracting text from a PDF document.
 */
export interface PdfTextResult {
  /** All pages merged into a single string, pages separated by '\n\n--- Page N ---\n\n' */
  text: string;
  /** Total number of pages in the PDF */
  pageCount: number;
  /** Per-page extracted text for granular access */
  pages: string[];
  /** Optional metadata extracted from the PDF document info dictionary */
  metadata?: Record<string, string>;
}

/**
 * Progress callback invoked once per page during extraction.
 */
export type PdfProgressCallback = (current: number, total: number) => void;

// ─── Main Extraction Function ───────────────────────────────────────

/**
 * Extract all text content from a PDF ArrayBuffer using pdfjs-dist.
 *
 * Walks every page, calls `getTextContent()`, and merges the text items
 * while preserving line breaks indicated by `hasEOL`.
 *
 * @param data - Raw PDF file as ArrayBuffer
 * @param onProgress - Optional callback invoked per page (current, total)
 * @returns Structured result with merged text, per-page text, page count, and metadata
 *
 * @example
 * ```ts
 * const response = await fetch('https://example.com/doc.pdf');
 * const buffer = await response.arrayBuffer();
 * const { text, pageCount } = await extractTextFromPdf(buffer);
 * console.log(`Extracted ${text.length} chars from ${pageCount} pages`);
 * ```
 */
export async function extractTextFromPdf(
  data: ArrayBuffer,
  onProgress?: PdfProgressCallback,
): Promise<PdfTextResult> {
  const pdfjs = await getPdfjs();

  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(data),
    // Explicitly disable the worker — safer in Node/Bun
    useWorkerFetch: false,
    isEvalSupported: false,
    useSystemFonts: true,
  });

  const pdfDoc = await loadingTask.promise;
  const pageCount = pdfDoc.numPages;
  const pages: string[] = [];

  // Extract metadata
  const metadataObj = await pdfDoc.getMetadata().catch(() => null);
  const info = metadataObj?.info as PdfInfoDict | undefined;
  const metadata: Record<string, string> | undefined = info
    ? {
        Title: String(info.Title || ''),
        Author: String(info.Author || ''),
        Subject: String(info.Subject || ''),
        Creator: String(info.Creator || ''),
        Producer: String(info.Producer || ''),
        CreationDate: String(info.CreationDate || ''),
        ModDate: String(info.ModDate || ''),
      }
    : undefined;

  for (let i = 1; i <= pageCount; i++) {
    try {
      const page = await pdfDoc.getPage(i);
      const textContent = await page.getTextContent();

      const pageText = mergeTextItems(textContent.items);
      pages.push(pageText);

      onProgress?.(i, pageCount);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[pdf.ts] Failed to extract page ${i}/${pageCount}: ${msg}`);
      pages.push('');
      onProgress?.(i, pageCount);
    }
  }

  // Merge all pages with separator
  const separator = '\n\n';
  const text = pages
    .map((p, idx) => (idx > 0 ? `--- Page ${idx + 1} ---\n${p}` : p))
    .filter((p) => p.trim().length > 0)
    .join(separator);

  return { text, pageCount, pages, metadata };
}

// ─── Page Image Rendering ───────────────────────────────────────────

/**
 * Render a single PDF page to a PNG image (base64-encoded).
 *
 * Useful for scanned PDFs where the text layer is empty — the rendered
 * image can be sent to a VLM (Vision Language Model) for OCR/content
 * extraction as a fallback strategy.
 *
 * Requires `@napi-rs/canvas` (auto-installed as pdfjs-dist optional dep).
 *
 * @param data - Raw PDF file as ArrayBuffer
 * @param pageIndex - 0-based page index
 * @param scale - Rendering scale factor (default 2.0 for good quality)
 * @returns PNG image as a base64 string (with or without data URI prefix)
 *
 * @example
 * ```ts
 * const base64 = await renderPdfPageToImage(pdfBuffer, 0, 2.0);
 * // Send to VLM for OCR fallback
 * const ocrText = await vlmExtract(base64);
 * ```
 */
export async function renderPdfPageToImage(
  data: ArrayBuffer,
  pageIndex: number,
  scale: number = 2.0,
): Promise<string> {
  const pdfjs = await getPdfjs();

  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(data),
    useWorkerFetch: false,
    isEvalSupported: false,
    useSystemFonts: true,
  });

  const pdfDoc = await loadingTask.promise;

  if (pageIndex < 0 || pageIndex >= pdfDoc.numPages) {
    throw new RangeError(
      `Page index ${pageIndex} out of range [0, ${pdfDoc.numPages - 1}]`,
    );
  }

  const page = await pdfDoc.getPage(pageIndex + 1); // pdfjs uses 1-based

  const viewport = page.getViewport({ scale });

  // Dynamically import canvas (only available in Node.js via @napi-rs/canvas)
  let createCanvas: any;
  try {
    const canvasModule = await import('canvas');
    createCanvas = canvasModule.createCanvas;
  } catch {
    throw new Error(
      'Canvas module not available. Install @napi-rs/canvas for PDF page rendering.',
    );
  }

  const canvas = createCanvas(viewport.width, viewport.height);
  const ctx = canvas.getContext('2d');

  await page.render({
    canvas: null,
    canvasContext: ctx,
    viewport,
  }).promise;

  // Export as PNG base64
  const pngBuffer = canvas.toBuffer('image/png') as Buffer;

  return `data:image/png;base64,${pngBuffer.toString('base64')}`;
}

// ─── PDF Info (lightweight, no full extraction) ─────────────────────

/**
 * Get basic PDF document info without extracting text.
 * Useful for quick validation or pre-processing decisions.
 *
 * @param data - Raw PDF file as ArrayBuffer
 * @returns Page count and optional metadata
 */
export async function getPdfInfo(
  data: ArrayBuffer,
): Promise<{ pageCount: number; metadata?: Record<string, string> }> {
  const pdfjs = await getPdfjs();

  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(data),
    useWorkerFetch: false,
    isEvalSupported: false,
  });

  const pdfDoc = await loadingTask.promise;

  const metadataObj = await pdfDoc.getMetadata().catch(() => null);
  const info = metadataObj?.info as PdfInfoDict | undefined;
  const metadata: Record<string, string> | undefined = info
    ? {
        Title: String(info.Title || ''),
        Author: String(info.Author || ''),
        Subject: String(info.Subject || ''),
        Creator: String(info.Creator || ''),
        Producer: String(info.Producer || ''),
        CreationDate: String(info.CreationDate || ''),
        ModDate: String(info.ModDate || ''),
      }
    : undefined;

  return { pageCount: pdfDoc.numPages, metadata };
}

// ─── Internal Helpers ───────────────────────────────────────────────

/**
 * Merge an array of TextItem | TextMarkedContent into a plain string.
 * Respects `hasEOL` flags for line break preservation.
 * Filters out zero-width spaces and other noise characters.
 */
function mergeTextItems(items: Array<TextItem | { str?: string; type: string }>): string {
  let result = '';
  let lastY: number | null = null;

  for (const item of items) {
    // Skip non-text items (marked content)
    if ('str' in item && item.str === undefined) continue;
    if (!('str' in item) || !item.str) continue;

    const textItem = item as TextItem;
    const str = textItem.str;

    // Skip empty or whitespace-only items
    if (str.trim().length === 0) continue;

    // Detect vertical position changes to insert line breaks.
    // The transform array [scaleX, skewX, skewY, scaleY, translateX, translateY]
    // gives us the Y position of the text item.
    if (textItem.transform && textItem.transform.length >= 6) {
      const y = textItem.transform[5]; // translateY
      if (lastY !== null && Math.abs(y - lastY) > 2) {
        // Significant Y shift → likely a new line
        result += '\n';
      }
      lastY = y;
    }

    result += str;

    // Insert explicit line break if pdfjs marks end-of-line
    if (textItem.hasEOL) {
      result += '\n';
    }
  }

  // Clean up excessive whitespace
  return result
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]+/g, ' ')
    .trim();
}
