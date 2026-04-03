// ============================================
// Maritime GIS - Parser Abstraction Layer
// ============================================
// Barrel export for the parser system.
// Import from '@/lib/parsers' to access all parser types and utilities.

// ─── Types ──────────────────────────────────────────────────────
export type {
  SourceParserResult,
  SourceParserMetadata,
  ParsedNotice,
  SourceConfig,
  SourceParser,
  ParseOptions,
  GeoExtractionResult,
  NoticeClassification,
  ParseStatus,
  ParseProgress,
} from './types';

// ─── Registry ───────────────────────────────────────────────────
export { ParserRegistry, parserRegistry } from './registry';

// ─── Base Parser ────────────────────────────────────────────────
export { BaseSourceParser } from './base-parser';

// ─── Concrete Parsers ───────────────────────────────────────────
export { PdfParser, isPredefinedPdfSource, runPredefinedPdfSource } from './pdf-parser';
export { WebpageParser } from './webpage-parser';
export { SearchParser } from './search-parser';
export {
  NgaChartCorParser,
  parseNgaChartCorrections,
  parseNgaChartCorrectionsFromText,
  getNgaSampleNotices,
  getNgaSampleData,
} from './nga-chart-cor-parser';
export { NGA_SAMPLE_CORRECTIONS, NGA_SAMPLE_METADATA } from './nga-sample-data';

// ─── Auto-Registration ──────────────────────────────────────────
// Register all built-in parsers with the global registry.

import { parserRegistry } from './registry';
import { PdfParser } from './pdf-parser';
import { WebpageParser } from './webpage-parser';
import { SearchParser } from './search-parser';
import { NgaChartCorParser } from './nga-chart-cor-parser';

// Register parsers (safe: no-op if already registered)
const _parsers = [
  new PdfParser(),
  new WebpageParser(),
  new SearchParser(),
  new NgaChartCorParser(),
];
for (const parser of _parsers) {
  try {
    parserRegistry.register(parser);
  } catch {
    // Already registered — ignore
  }
}
