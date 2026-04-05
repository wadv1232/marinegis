// ============================================
// @marinegis/data-crawler - Module Entry Point
// ============================================
// Barrel export for the entire data-crawler module.
// Import from '@marinegis/data-crawler' (or relative path)
// to access all types, parsers, registry, and utilities.
//
// This module is domain-agnostic and has no dependencies
// on @/ paths or domain-specific types.

// ─── Types ──────────────────────────────────────────────────────
export type {
  DataItem,
  SourceConfig,
  ParserResult,
  ParserMetadata,
  DataParser,
  ParseOptions,
  GeoExtractionResult,
  ItemClassification,
  ClassifyFn,
  GeoExtractFn,
  CoordLookupFn,
  ParseStatus,
  ParseProgress,
} from './types';

// ─── Registry ───────────────────────────────────────────────────
export { ParserRegistry, parserRegistry } from './registry';

// ─── Base Parser ────────────────────────────────────────────────
export { BaseDataParser } from './base-parser';
export type { ResolvedParseOptions } from './base-parser';

// ─── Built-in Parsers ───────────────────────────────────────────
export { WebpageParser } from './parsers/webpage-parser';
export { SearchParser } from './parsers/search-parser';
export { PdfParser, runPdfSource } from './parsers/pdf-parser';

// ─── Utilities ──────────────────────────────────────────────────
export {
  stripHtml,
  extractLinks,
  extractMeta,
  truncateText,
  simpleHash,
  resolveUrl,
} from './utils/html';

export {
  fetchWithTimeout,
  fetchText,
  fetchJson,
  isUrlReachable,
} from './utils/http';

export {
  buildPointGeoJSON,
  buildBboxGeoJSON,
  buildCircleGeoJSON,
  haversineDistance,
} from './utils/geo';

// ─── PDF Utilities ──────────────────────────────────────────────
export {
  extractTextFromPdf,
  renderPdfPageToImage,
  getPdfInfo,
} from './utils/pdf';
export type { PdfTextResult, PdfProgressCallback } from './utils/pdf';

export {
  extractPdfContentHybrid,
} from './utils/hybrid-pdf-extractor';
export type {
  HybridPdfResult,
  HybridPdfOptions,
} from './utils/hybrid-pdf-extractor';

// ─── Auto-Registration ──────────────────────────────────────────
// Register all built-in parsers with the global registry.
// This runs once at module import time.

import { parserRegistry } from './registry';
import { WebpageParser } from './parsers/webpage-parser';
import { SearchParser } from './parsers/search-parser';
import { PdfParser } from './parsers/pdf-parser';

const _builtinParsers = [
  new WebpageParser(),
  new SearchParser(),
  new PdfParser(),
];

for (const parser of _builtinParsers) {
  try {
    parserRegistry.register(parser);
  } catch {
    // Already registered — safe to ignore
  }
}
