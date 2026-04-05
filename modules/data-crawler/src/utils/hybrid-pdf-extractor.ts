// ============================================
// @marinegis/data-crawler - Hybrid PDF Extractor
// ============================================
// Intelligent PDF content extraction that combines fast text-layer
// extraction (pdfjs-dist) with VLM vision-based OCR fallback.
//
// Strategy:
// 1. Attempt text-layer extraction via pdfjs-dist (fast, free)
// 2. Evaluate text quality (length, keyword density, structure)
// 3. If quality is low (likely a scanned/image PDF), render the first
//    page to an image and delegate to a VLM fallback function
// 4. Return result tagged with the method used for downstream consumers

import { extractTextFromPdf, renderPdfPageToImage } from './pdf';
import type { PdfTextResult } from './pdf';

// ─── Types ──────────────────────────────────────────────────────────

/**
 * Result from hybrid PDF extraction, tagged with the method used.
 */
export interface HybridPdfResult {
  /** Which extraction method was used */
  method: 'text' | 'vlm_fallback' | 'failed';
  /** Extracted text content */
  text: string;
  /** Confidence score 0-1 indicating how reliable the extraction is */
  confidence: number;
  /** Total number of pages in the PDF */
  pageCount: number;
  /** Per-page extracted text (only populated when method='text') */
  pages?: string[];
  /** PDF metadata if available */
  metadata?: Record<string, string>;
  /** Human-readable reason for the chosen method */
  reason: string;
}

/**
 * Configuration options for the hybrid extractor.
 */
export interface HybridPdfOptions {
  /**
   * Minimum character count for text to be considered "good enough".
   * Below this threshold, VLM fallback will be attempted.
   * @default 50
   */
  minTextLength?: number;

  /**
   * Maximum number of pages to render for VLM fallback.
   * For scanned PDFs, rendering every page would be too slow.
   * @default 1
   */
  vlmMaxPages?: number;

  /**
   * Rendering scale for VLM fallback images.
   * Higher = better OCR quality but larger images.
   * @default 2.0
   */
  vlmRenderScale?: number;

  /**
   * Optional keywords that should appear in good-quality text.
   * If fewer than `minKeywordMatches` keywords are found, text quality
   * is considered low even if character count passes.
   * @default []
   */
  expectedKeywords?: string[];

  /**
   * Minimum number of expected keywords that must be present.
   * Only checked if `expectedKeywords` is non-empty.
   * @default 1
   */
  minKeywordMatches?: number;
}

// ─── Text Quality Assessment ────────────────────────────────────────

interface QualityAssessment {
  isGood: boolean;
  score: number; // 0-1
  reason: string;
}

/**
 * Assess the quality of extracted text to determine if it's usable
 * or if VLM fallback should be attempted.
 */
function assessTextQuality(
  text: string,
  pageCount: number,
  options: HybridPdfOptions,
): QualityAssessment {
  const trimmed = text.trim();

  // Completely empty → definitely bad
  if (trimmed.length === 0) {
    return {
      isGood: false,
      score: 0,
      reason: 'No text extracted (possibly a scanned/image-only PDF)',
    };
  }

  const minTextLength = options.minTextLength ?? 50;

  // Too short relative to page count
  if (trimmed.length < minTextLength) {
    return {
      isGood: false,
      score: Math.min(trimmed.length / minTextLength, 0.3),
      reason: `Extracted only ${trimmed.length} chars (min ${minTextLength}), likely image-only PDF`,
    };
  }

  // Check character density per page — very low density suggests scanned PDF
  const charPerPage = trimmed.length / Math.max(pageCount, 1);
  if (charPerPage < 20 && pageCount > 1) {
    return {
      isGood: false,
      score: 0.2,
      reason: `Only ${charPerPage.toFixed(0)} chars/page across ${pageCount} pages, likely scanned PDF`,
    };
  }

  // Check for expected keywords
  const keywords = options.expectedKeywords ?? [];
  const minKeywordMatches = options.minKeywordMatches ?? 1;
  if (keywords.length > 0) {
    const lowerText = trimmed.toLowerCase();
    const matchCount = keywords.filter((kw) =>
      lowerText.includes(kw.toLowerCase()),
    ).length;

    if (matchCount < minKeywordMatches) {
      return {
        isGood: false,
        score: 0.4,
        reason: `Only ${matchCount}/${keywords.length} expected keywords found in text`,
      };
    }
  }

  // Check for garbage text patterns (repeated characters, etc.)
  const uniqueChars = new Set(trimmed.replace(/\s/g, '')).size;
  const totalChars = trimmed.replace(/\s/g, '').length;
  if (totalChars > 50 && uniqueChars / totalChars < 0.05) {
    return {
      isGood: false,
      score: 0.1,
      reason: 'Text appears to be garbage (very low character diversity)',
    };
  }

  // Text looks good
  let score = 0.8;
  if (charPerPage > 200) score = 0.95;
  else if (charPerPage > 100) score = 0.9;
  else if (charPerPage > 50) score = 0.85;

  return {
    isGood: true,
    score,
    reason: `Good text quality: ${trimmed.length} chars across ${pageCount} page(s)`,
  };
}

// ─── Main Hybrid Extraction ─────────────────────────────────────────

/**
 * Extract content from a PDF using a hybrid strategy:
 * 1. Fast text-layer extraction via pdfjs-dist
 * 2. Quality assessment of the extracted text
 * 3. VLM fallback for scanned/image-only PDFs
 *
 * @param pdfData - Raw PDF file as ArrayBuffer
 * @param vlmFallback - Optional async function that receives a base64 PNG
 *   image and returns extracted text. Used when text-layer extraction
 *   produces low-quality results (e.g., scanned PDFs).
 * @param options - Configuration for quality thresholds and VLM rendering
 * @returns Extraction result tagged with the method used
 *
 * @example
 * ```ts
 * const result = await extractPdfContentHybrid(
 *   pdfBuffer,
 *   async (imageBase64) => {
 *     // Call your VLM service here
 *     const response = await fetch('/api/ocr', {
 *       method: 'POST',
 *       body: JSON.stringify({ image: imageBase64 }),
 *     });
 *     return (await response.json()).text;
 *   },
 *   {
 *     minTextLength: 100,
 *     expectedKeywords: ['notice', 'maritime', 'chart'],
 *   },
 * );
 *
 * console.log(result.method);     // 'text' | 'vlm_fallback' | 'failed'
 * console.log(result.text);       // extracted content
 * console.log(result.confidence); // 0-1 quality score
 * ```
 */
export async function extractPdfContentHybrid(
  pdfData: ArrayBuffer,
  vlmFallback?: (imageBase64: string) => Promise<string>,
  options: HybridPdfOptions = {},
): Promise<HybridPdfResult> {
  const opts = {
    minTextLength: 50,
    vlmMaxPages: 1,
    vlmRenderScale: 2.0,
    expectedKeywords: [],
    minKeywordMatches: 1,
    ...options,
  };

  // ── Step 1: Text-layer extraction ──
  let textResult: PdfTextResult;
  try {
    textResult = await extractTextFromPdf(pdfData);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[hybrid-pdf] Text extraction failed: ${msg}`);

    // If text extraction failed entirely and we have a VLM fallback,
    // try rendering the first page as an image
    if (vlmFallback) {
      try {
        const imageBase64 = await renderPdfPageToImage(
          pdfData,
          0,
          opts.vlmRenderScale,
        );
        const vlmText = await vlmFallback(imageBase64);
        return {
          method: 'vlm_fallback',
          text: vlmText,
          confidence: 0.6, // VLM fallback — moderate confidence
          pageCount: 1,
          reason: `Text extraction failed (${msg}), used VLM fallback on first page`,
        };
      } catch (vlmErr) {
        const vlmMsg = vlmErr instanceof Error ? vlmErr.message : String(vlmErr);
        return {
          method: 'failed',
          text: '',
          confidence: 0,
          pageCount: 0,
          reason: `Text extraction failed (${msg}) and VLM fallback also failed (${vlmMsg})`,
        };
      }
    }

    return {
      method: 'failed',
      text: '',
      confidence: 0,
      pageCount: 0,
      reason: `Text extraction failed: ${msg} (no VLM fallback provided)`,
    };
  }

  // ── Step 2: Quality assessment ──
  const quality = assessTextQuality(textResult.text, textResult.pageCount, opts);

  if (quality.isGood) {
    return {
      method: 'text',
      text: textResult.text,
      confidence: quality.score,
      pageCount: textResult.pageCount,
      pages: textResult.pages,
      metadata: textResult.metadata,
      reason: quality.reason,
    };
  }

  // ── Step 3: VLM fallback for low-quality text ──
  if (!vlmFallback) {
    // No fallback available — return what we have with low confidence
    return {
      method: 'text',
      text: textResult.text,
      confidence: quality.score * 0.5, // Reduce confidence since quality is low
      pageCount: textResult.pageCount,
      pages: textResult.pages,
      metadata: textResult.metadata,
      reason: `${quality.reason} (no VLM fallback provided, returning low-confidence text)`,
    };
  }

  console.log(
    `[hybrid-pdf] Text quality low (${quality.reason}), attempting VLM fallback...`,
  );

  try {
    // Render pages for VLM
    const maxPages = Math.min(opts.vlmMaxPages, textResult.pageCount);
    const vlmTexts: string[] = [];

    for (let i = 0; i < maxPages; i++) {
      try {
        const imageBase64 = await renderPdfPageToImage(
          pdfData,
          i,
          opts.vlmRenderScale,
        );
        const pageText = await vlmFallback(imageBase64);
        if (pageText && pageText.trim().length > 0) {
          vlmTexts.push(pageText.trim());
        }
      } catch (renderErr) {
        const renderMsg =
          renderErr instanceof Error ? renderErr.message : String(renderErr);
        console.warn(
          `[hybrid-pdf] Failed to render/OCR page ${i}: ${renderMsg}`,
        );
      }
    }

    if (vlmTexts.length === 0) {
      return {
        method: 'failed',
        text: textResult.text, // Return low-quality text as last resort
        confidence: quality.score * 0.3,
        pageCount: textResult.pageCount,
        metadata: textResult.metadata,
        reason: `VLM fallback produced no text for ${maxPages} page(s), returning low-quality text-layer output`,
      };
    }

    const mergedVlmText = vlmTexts.join('\n\n');

    return {
      method: 'vlm_fallback',
      text: mergedVlmText,
      confidence: 0.7, // VLM is generally reliable but slower
      pageCount: textResult.pageCount,
      metadata: textResult.metadata,
      reason: `Text layer insufficient, used VLM fallback on ${vlmTexts.length}/${maxPages} page(s)`,
    };
  } catch (vlmErr) {
    const vlmMsg = vlmErr instanceof Error ? vlmErr.message : String(vlmErr);
    console.error(`[hybrid-pdf] VLM fallback failed: ${vlmMsg}`);

    return {
      method: 'text',
      text: textResult.text,
      confidence: quality.score * 0.3,
      pageCount: textResult.pageCount,
      pages: textResult.pages,
      metadata: textResult.metadata,
      reason: `VLM fallback failed (${vlmMsg}), returning low-confidence text-layer output`,
    };
  }
}
