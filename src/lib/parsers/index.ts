// ============================================
// Maritime GIS - Parser Abstraction Layer
// ============================================
// Barrel export for the parser system.
// Import from '@/lib/parsers' to access all parser types and utilities.

// ─── Maritime Types ─────────────────────────────────────────────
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

// ─── Module Re-exports (generic types) ──────────────────────────
export type {
  DataItem,
  DataParser,
  ParserResult,
  ItemClassification,
  ClassifyFn,
  GeoExtractFn,
  CoordLookupFn,
  ModuleParseOptions,
  ModuleGeoExtractionResult,
} from './types';

// ─── Adapter Functions ──────────────────────────────────────────
export {
  dataItemToParsedNotice,
  parsedNoticeToDataItem,
  adaptParserResult,
} from './types';

// ─── Registry ───────────────────────────────────────────────────
export { ParserRegistry, parserRegistry, genericParserRegistry } from './registry';

// ─── Base Parser ────────────────────────────────────────────────
export { BaseDataParser } from './base-parser';
export type { ResolvedParseOptions } from './base-parser';
export { BaseSourceParser } from './base-parser';

// ─── Maritime Concrete Parsers ─────────────────────────────────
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

// ─── Generic Parsers (from @marinegis/data-crawler) ────────────
export { GenericWebpageParser } from './webpage-parser';
export { GenericSearchParser } from './search-parser';
export { GenericPdfParser, runPdfSource } from './pdf-parser';

// ─── Auto-Registration ──────────────────────────────────────────
// Register all maritime-specific parsers with the registry.
// Note: The module's generic parsers are auto-registered in the
// module's own registry (accessible via `genericParserRegistry`).

import { parserRegistry } from './registry';
import { PdfParser } from './pdf-parser';
import { WebpageParser } from './webpage-parser';
import { SearchParser } from './search-parser';
import { NgaChartCorParser } from './nga-chart-cor-parser';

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
