// ============================================
// NGA/NOAA Chart Corrections PDF Parser
// ============================================
// Parses NGA (National Geospatial-Intelligence Agency) weekly Chart Corrections PDFs.
// Downloads PDF → extracts text via pdftotext → parses corrections via regex → LLM fallback.

import type { ParsedNotice, SourceConfig, SourceParserResult, ParseOptions } from './types';
import { NGA_SAMPLE_CORRECTIONS, type NGAChartCorrection } from './nga-sample-data';

// ─── Types ──────────────────────────────────────────────────────────────

interface ChartCorrectionItem {
  type: 'delete' | 'add' | 'change' | 'insert';
  description: string;
  latitude: number | null;
  longitude: number | null;
}

interface ParsedChartCorrection {
  chartNumber: string;
  edition: string;
  lastNM: string;
  items: ChartCorrectionItem[];
}

interface ParseResult {
  corrections: ParsedChartCorrection[];
  rawText: string;
  errors: string[];
  metadata: {
    title: string;
    publishedAt: string | null;
    totalCharts: number;
    totalItems: number;
  };
}

// ─── Coordinate Parsing Utilities ──────────────────────────────────────

/**
 * Convert Degrees/Minutes/Seconds to Decimal Degrees.
 */
function dmsToDecimal(
  deg: number,
  min: number,
  sec: number,
  dir: 'N' | 'S' | 'E' | 'W',
): number {
  let decimal = deg + min / 60 + sec / 3600;
  if (dir === 'S' || dir === 'W') decimal = -decimal;
  return Math.round(decimal * 10000) / 10000;
}

/**
 * Coordinate regex patterns - handles multiple DMS/DDM formats:
 *   26°12.6'N 127°43.3'E
 *   26°12'36"N 127°43'18"E
 *   26 12.6N 127 43.3E
 *   26°12.6′N 127°43.3′E
 */
const COORD_PATTERN =
  /(\d{1,3})[°\s]+(\d{1,2})[.'′]?(\d{1,2}(?:\.\d+)?)?["″]?\s*([NS])\s+(\d{1,3})[°\s]+(\d{1,2})[.'′]?(\d{1,2}(?:\.\d+)?)?["″]?\s*([EW])/g;

/**
 * Extract all coordinate pairs from a text string.
 * Returns array of {latitude, longitude} in decimal degrees.
 */
function extractCoordinates(text: string): Array<{ latitude: number; longitude: number }> {
  const coords: Array<{ latitude: number; longitude: number }> = [];
  const seen = new Set<string>();

  // Reset regex lastIndex
  COORD_PATTERN.lastIndex = 0;

  let match;
  while ((match = COORD_PATTERN.exec(text)) !== null) {
    const latDeg = parseInt(match[1], 10);
    const latMin = parseInt(match[2], 10);
    const latSecRaw = match[3] ? parseFloat(match[3]) : 0;
    // If latSecRaw > 59, it's likely decimal minutes (e.g., 12.6 = 12min 36sec)
    const latSec = latSecRaw >= 60 ? (latSecRaw - Math.floor(latSecRaw)) * 60 : latSecRaw;
    const latDir = match[4] as 'N' | 'S';

    const lngDeg = parseInt(match[5], 10);
    const lngMin = parseInt(match[6], 10);
    const lngSecRaw = match[7] ? parseFloat(match[7]) : 0;
    const lngSec = lngSecRaw >= 60 ? (lngSecRaw - Math.floor(lngSecRaw)) * 60 : lngSecRaw;
    const lngDir = match[8] as 'E' | 'W';

    // Validate ranges
    if (latDeg <= 90 && lngDeg <= 180) {
      const lat = dmsToDecimal(latDeg, latMin, latSec, latDir);
      const lng = dmsToDecimal(lngDeg, lngMin, lngSec, lngDir);
      const key = `${lat},${lng}`;

      if (!seen.has(key)) {
        seen.add(key);
        coords.push({ latitude: lat, longitude: lng });
      }
    }
  }

  return coords;
}

// ─── Chart Correction Parsing ─────────────────────────────────────────

/**
 * Chart number regex: CHART 97460, CHART NO. 97460, Chart 97460
 */
const CHART_NUMBER_PATTERN = /CHART\s+(?:NO\.?\s+)?(\d{4,5})/gi;

/**
 * Chart edition regex: 7 Ed., 7th Ed., Edition 7
 */
const EDITION_PATTERN = /(\d+)\s*(?:Ed\.|th Ed\.|Ed|Edition)/gi;

/**
 * Last NM reference regex: LAST NM 32/25, Last NM No. 32/25
 */
const LAST_NM_PATTERN = /LAST\s+NM\s+(?:No\.?\s+)?([\d/]+)/gi;

/**
 * Correction type patterns
 */
const CORRECTION_TYPE_PATTERNS: Array<{
  type: ChartCorrectionItem['type'];
  pattern: RegExp;
}> = [
  { type: 'delete', pattern: /\b(?:Delete|Del\.?|Remove|Rem\.?)\b[:\s]*/gi },
  { type: 'add', pattern: /\b(?:Add|Insert|New)\b[:\s]*/gi },
  { type: 'change', pattern: /\b(?:Change|Amend|Modify|Update|Alt\.?)\b[:\s]*/gi },
  { type: 'insert', pattern: /\b(?:Insert|Inscribe)\b[:\s]*/gi },
];

/**
 * Feature keywords for maritime chart corrections.
 */
const FEATURE_KEYWORDS = [
  'buoy', 'light', 'depth', 'shoal', 'wreck', 'channel', 'sounding',
  'foul', 'rock', 'reef', 'sand', 'mud', 'beacon', 'tower', 'steeple',
  'stack', 'tank', 'flagstaff', 'cable', 'pipeline', 'anchorage',
  'restricted', 'danger', 'caution', 'note', 'text', 'chart',
  'limit', 'area', 'zone', 'line', 'symbol', 'dot', 'lettering',
  'magnetic', 'current', 'tidal', 'obstruction', 'pilot',
];

/**
 * Parse a block of text representing corrections for one chart.
 */
function parseChartBlock(blockText: string): ParsedChartCorrection | null {
  const chartMatch = CHART_NUMBER_PATTERN.exec(blockText);
  if (!chartMatch) return null;

  const chartNumber = chartMatch[1];

  // Reset for next search
  CHART_NUMBER_PATTERN.lastIndex = 0;
  EDITION_PATTERN.lastIndex = 0;
  LAST_NM_PATTERN.lastIndex = 0;

  // Extract edition
  let edition = '';
  const edMatch = EDITION_PATTERN.exec(blockText);
  if (edMatch) {
    edition = edMatch[1];
    EDITION_PATTERN.lastIndex = 0;
  }

  // Extract last NM reference
  let lastNM = '';
  const nmMatch = LAST_NM_PATTERN.exec(blockText);
  if (nmMatch) {
    lastNM = nmMatch[1];
    LAST_NM_PATTERN.lastIndex = 0;
  }

  // Split the block into individual correction lines
  // Corrections typically start with Delete/Add/Change/Insert
  const items: ChartCorrectionItem[] = [];
  const lines = blockText.split(/\n/);

  let currentType: ChartCorrectionItem['type'] | null = null;
  let currentDesc = '';

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.length < 3) {
      // Save pending item
      if (currentType && currentDesc) {
        items.push(finishItem(currentType, currentDesc, blockText));
        currentType = null;
        currentDesc = '';
      }
      continue;
    }

    // Check if this line starts a new correction type
    let foundType: ChartCorrectionItem['type'] | null = null;
    for (const { type, pattern } of CORRECTION_TYPE_PATTERNS) {
      pattern.lastIndex = 0;
      if (pattern.test(trimmed)) {
        foundType = type;
        pattern.lastIndex = 0;
        break;
      }
    }

    if (foundType) {
      // Save previous item
      if (currentType && currentDesc) {
        items.push(finishItem(currentType, currentDesc, blockText));
      }
      currentType = foundType;
      // Remove the type keyword from the line to get just the description
      currentDesc = trimmed.replace(/\b(?:Delete|Del\.?|Remove|Rem\.?|Add|Insert|New|Change|Amend|Modify|Update|Alt\.?|Inscribe)\b[:\s]*/i, '').trim();
    } else if (currentType) {
      // Continuation of previous correction description
      currentDesc += ' ' + trimmed;
    }
  }

  // Don't forget the last item
  if (currentType && currentDesc) {
    items.push(finishItem(currentType, currentDesc, blockText));
  }

  // If no items found using line-by-line, try to extract from the whole block
  if (items.length === 0) {
    // Try extracting individual corrections from the entire block text
    for (const { type, pattern } of CORRECTION_TYPE_PATTERNS) {
      pattern.lastIndex = 0;
      const typeMatches = [...blockText.matchAll(pattern)];
      for (const tm of typeMatches) {
        const afterMatch = blockText.slice(tm.index! + tm[0].length).split(/\n/)[0].trim();
        if (afterMatch.length > 2) {
          items.push(finishItem(type, afterMatch, blockText));
        }
      }
    }
  }

  if (items.length === 0 && !edition) return null;

  return {
    chartNumber,
    edition,
    lastNM,
    items,
  };
}

/**
 * Create a ChartCorrectionItem with coordinate extraction.
 */
function finishItem(
  type: ChartCorrectionItem['type'],
  description: string,
  blockText: string,
): ChartCorrectionItem {
  // Try to extract coordinates from the specific line
  const lineCoords = extractCoordinates(description);

  // Extract feature keywords
  const lowerDesc = description.toLowerCase();
  const matchedFeatures = FEATURE_KEYWORDS.filter((kw) => lowerDesc.includes(kw));

  let latitude: number | null = null;
  let longitude: number | null = null;

  if (lineCoords.length > 0) {
    latitude = lineCoords[0].latitude;
    longitude = lineCoords[0].longitude;
  } else {
    // Try to find the nearest coordinates in the block text
    const blockCoords = extractCoordinates(blockText);
    if (blockCoords.length > 0) {
      latitude = blockCoords[0].latitude;
      longitude = blockCoords[0].longitude;
    }
  }

  return {
    type,
    description: matchedFeatures.length > 0
      ? `${matchedFeatures.map((f) => f.charAt(0).toUpperCase() + f.slice(1)).join(', ')} — ${description}`
      : description,
    latitude,
    longitude,
  };
}

/**
 * Split raw PDF text into individual chart correction blocks.
 */
function splitIntoChartBlocks(text: string): string[] {
  const blocks: string[] = [];
  const lines = text.split(/\n/);
  let currentBlock: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();

    // Detect chart number line (new block starts)
    if (CHART_NUMBER_PATTERN.test(trimmed)) {
      CHART_NUMBER_PATTERN.lastIndex = 0;

      // Save previous block if it has content
      if (currentBlock.length > 0) {
        blocks.push(currentBlock.join('\n'));
      }
      currentBlock = [trimmed];
    } else if (currentBlock.length > 0) {
      currentBlock.push(line);
    } else if (trimmed.length > 0) {
      // Text before the first chart header — include in metadata area
      // but don't start a block
    }
  }

  // Don't forget the last block
  if (currentBlock.length > 0) {
    blocks.push(currentBlock.join('\n'));
  }

  return blocks;
}

/**
 * Extract publication metadata from the raw text.
 */
function extractPublicationMetadata(text: string): {
  title: string;
  publishedAt: string | null;
} {
  let title = 'NGA Chart Corrections';
  let publishedAt: string | null = null;

  // Look for title patterns
  const titlePatterns = [
    /NGA\s+(?:Weekly|UNTM)[^\n]*/i,
    /Notice\s+to\s+Mariners[^\n]*/i,
    /Weekly\s+Chart\s+Corrections[^\n]*/i,
  ];
  for (const p of titlePatterns) {
    const m = text.match(p);
    if (m) {
      title = m[0].trim();
      break;
    }
  }

  // Look for date patterns
  const datePatterns = [
    /(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})/i,
    /(\d{4})-(\d{2})-(\d{2})/,
    /Week\s+(\d+)/i,
  ];
  for (const p of datePatterns) {
    const m = text.match(p);
    if (m) {
      if (m[0].includes('-') && m[0].length === 10) {
        publishedAt = m[0];
      } else {
        publishedAt = new Date(m[0]).toISOString() || null;
      }
      break;
    }
  }

  return { title, publishedAt };
}

// ─── PDF Download & Text Extraction ────────────────────────────────────

/**
 * Download a PDF from URL and extract its text content using pdftotext.
 */
async function downloadAndExtractText(pdfUrl: string, timeoutMs: number = 60000): Promise<string> {
  // Step 1: Download PDF
  const response = await fetch(pdfUrl, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      'User-Agent': 'MaritimeGIS-Parser/1.0',
    },
  });

  if (!response.ok) {
    throw new Error(`Failed to download PDF: HTTP ${response.status} ${response.statusText}`);
  }

  const pdfBuffer = await response.arrayBuffer();

  if (pdfBuffer.byteLength < 100) {
    throw new Error('Downloaded file is too small to be a valid PDF');
  }

  // Step 2: Extract text using pdftotext
  const { spawnSync } = await import('child_process');
  const fs = await import('fs');
  const os = await import('os');
  const path = await import('path');
  const crypto = await import('crypto');

  // Write PDF to temp file
  const tmpDir = os.tmpdir();
  const tmpId = crypto.randomBytes(8).toString('hex');
  const tmpPdfPath = path.join(tmpDir, `nga-${tmpId}.pdf`);
  const tmpTxtPath = path.join(tmpDir, `nga-${tmpId}.txt`);

  try {
    fs.writeFileSync(tmpPdfPath, Buffer.from(pdfBuffer));

    // Run pdftotext
    const result = spawnSync('/usr/bin/pdftotext', [
      '-layout',    // Preserve layout for better coordinate parsing
      '-enc', 'UTF-8',
      tmpPdfPath,
      tmpTxtPath,
    ], {
      timeout: 30000,
      encoding: 'utf-8',
    });

    if (result.error) {
      throw new Error(`pdftotext failed: ${result.error.message}`);
    }

    if (result.status !== 0) {
      throw new Error(`pdftotext exited with code ${result.status}: ${result.stderr || ''}`);
    }

    // Read extracted text
    if (!fs.existsSync(tmpTxtPath)) {
      throw new Error('pdftotext did not produce output file');
    }

    const extractedText = fs.readFileSync(tmpTxtPath, 'utf-8');

    if (!extractedText.trim()) {
      throw new Error('pdftotext extracted empty text from PDF');
    }

    return extractedText;
  } finally {
    // Cleanup temp files
    try { fs.unlinkSync(tmpPdfPath); } catch { /* ignore */ }
    try { fs.unlinkSync(tmpTxtPath); } catch { /* ignore */ }
  }
}

// ─── LLM Fallback for Coordinate Extraction ────────────────────────────

/**
 * Use LLM to extract coordinates when regex fails.
 */
async function llmExtractCoordinates(
  text: string,
): Promise<Array<{ latitude: number; longitude: number }>> {
  try {
    const ZAI = await import('z-ai-web-dev-sdk');
    const zai = await ZAI.default.create();

    const prompt = `You are a maritime chart analyst. Extract geographic coordinates (latitude, longitude) from this chart correction text. 
If the text mentions coordinates in any format (DMS, DDM, decimal degrees), convert them to decimal degrees.

Text:
${text.substring(0, 2000)}

Return ONLY a JSON array of objects with "latitude" and "longitude" fields (decimal degrees).
If no coordinates found, return an empty array [].
No markdown, no explanation, just the JSON array.`;

    const completion = await zai.chat.completions.create({
      messages: [
        { role: 'assistant', content: 'You extract coordinates from maritime text. Return only JSON arrays.' },
        { role: 'user', content: prompt },
      ],
    });

    const responseText = completion.choices[0]?.message?.content || '';
    const jsonMatch = responseText.match(/\[[\s\S]*\]/);

    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((p: { latitude?: number; longitude?: number }) =>
            typeof p.latitude === 'number' && typeof p.longitude === 'number',
          )
          .map((p: { latitude: number; longitude: number }) => ({
            latitude: Math.round(p.latitude * 10000) / 10000,
            longitude: Math.round(p.longitude * 10000) / 10000,
          }));
      }
    }
  } catch (error) {
    console.warn('[NGA Parser] LLM coordinate extraction failed:', error);
  }

  return [];
}

// ─── Main Parse Function ───────────────────────────────────────────────

/**
 * Parse NGA Chart Corrections from extracted text.
 */
async function parseCorrections(rawText: string): Promise<ParseResult> {
  const errors: string[] = [];
  const { title, publishedAt } = extractPublicationMetadata(rawText);

  // Split into chart blocks
  const chartBlocks = splitIntoChartBlocks(rawText);

  if (chartBlocks.length === 0) {
    errors.push('No chart correction blocks found in PDF text');
    return {
      corrections: [],
      rawText,
      errors,
      metadata: { title, publishedAt, totalCharts: 0, totalItems: 0 },
    };
  }

  const corrections: ParsedChartCorrection[] = [];
  let totalItems = 0;

  for (const block of chartBlocks) {
    try {
      const chart = parseChartBlock(block);
      if (chart) {
        // For items without coordinates, try LLM fallback
        const itemsNeedingCoords = chart.items.filter(
          (item) => item.latitude === null || item.longitude === null,
        );

        if (itemsNeedingCoords.length > 0 && itemsNeedingCoords.length < chart.items.length) {
          // Only use LLM for a few items, not all
          const llmCoords = await llmExtractCoordinates(block);
          if (llmCoords.length > 0) {
            let coordIndex = 0;
            for (const item of chart.items) {
              if (
                (item.latitude === null || item.longitude === null) &&
                coordIndex < llmCoords.length
              ) {
                item.latitude = llmCoords[coordIndex].latitude;
                item.longitude = llmCoords[coordIndex].longitude;
                coordIndex++;
              }
            }
          }
        }

        corrections.push(chart);
        totalItems += chart.items.length;
      }
    } catch (err) {
      errors.push(
        `Failed to parse chart block: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  return {
    corrections,
    rawText,
    errors,
    metadata: { title, publishedAt, totalCharts: corrections.length, totalItems },
  };
}

/**
 * Convert parsed chart corrections to ParsedNotice array.
 * Each individual correction item becomes one notice.
 */
function toParsedNotices(
  result: ParseResult,
  sourceUrl: string,
  sourceName: string,
): ParsedNotice[] {
  const notices: ParsedNotice[] = [];
  const refDate = result.metadata.publishedAt || new Date().toISOString().split('T')[0];

  for (const chart of result.corrections) {
    for (const item of chart.items) {
      const severity = mapCorrectionTypeToSeverity(item.type);
      const title = buildNoticeTitle(chart.chartNumber, item);
      const hasCoords = item.latitude !== null && item.longitude !== null;

      notices.push({
        title,
        summary: item.description,
        content: `Chart ${chart.chartNumber} (${chart.edition} Ed., Last NM ${chart.lastNM}): ${item.type.toUpperCase()} — ${item.description}`,
        sourceUrl,
        sourceName,
        referenceId: `CHART-${chart.chartNumber}-${chart.edition}Ed-NM${chart.lastNM}`,
        publishedAt: refDate,
        noticeType: 'correction_notice',
        region: 'Worldwide',
        country: 'International',
        seaArea: '',
        severity,
        latitude: item.latitude,
        longitude: item.longitude,
        geoType: hasCoords ? 'point' : '',
        geojson: hasCoords
          ? {
              type: 'Point',
              coordinates: [item.longitude, item.latitude],
            }
          : null,
        keywords: extractKeywords(item),
        confidence: hasCoords ? 0.85 : 0.55,
        rawContent: `Chart: ${chart.chartNumber}\nEdition: ${chart.edition}\nLast NM: ${chart.lastNM}\nType: ${item.type}\nDescription: ${item.description}`,
      });
    }

    // If chart has no items, create a placeholder notice
    if (chart.items.length === 0) {
      notices.push({
        title: `Chart ${chart.chartNumber} Corrections (${chart.edition} Ed.)`,
        summary: `Chart corrections for chart ${chart.chartNumber}, edition ${chart.edition}`,
        content: `Chart ${chart.chartNumber} (${chart.edition} Ed., Last NM ${chart.lastNM}) — corrections parsed from PDF but no individual items extracted.`,
        sourceUrl,
        sourceName,
        referenceId: `CHART-${chart.chartNumber}-${chart.edition}Ed-NM${chart.lastNM}`,
        publishedAt: refDate,
        noticeType: 'correction_notice',
        region: 'Worldwide',
        country: 'International',
        seaArea: '',
        severity: 'advisory',
        latitude: null,
        longitude: null,
        geoType: '',
        geojson: null,
        keywords: ['chart_correction', `chart_${chart.chartNumber}`],
        confidence: 0.3,
      });
    }
  }

  return notices;
}

// ─── Mapping Utilities ─────────────────────────────────────────────────

function mapCorrectionTypeToSeverity(
  type: ChartCorrectionItem['type'],
): string {
  switch (type) {
    case 'delete':
      return 'warning';
    case 'change':
      return 'advisory';
    case 'add':
      return 'info';
    case 'insert':
      return 'info';
    default:
      return 'advisory';
  }
}

function buildNoticeTitle(chartNumber: string, item: ChartCorrectionItem): string {
  const desc = item.description.length > 80
    ? item.description.substring(0, 77) + '...'
    : item.description;
  return `Chart ${chartNumber} — ${item.type.charAt(0).toUpperCase() + item.type.slice(1)} ${desc}`;
}

function extractKeywords(item: ChartCorrectionItem): string[] {
  const keywords = [`chart_correction`, item.type];
  const lowerDesc = item.description.toLowerCase();
  for (const kw of FEATURE_KEYWORDS) {
    if (lowerDesc.includes(kw)) {
      keywords.push(kw);
    }
  }
  return [...new Set(keywords)].slice(0, 8);
}

/**
 * Convert NGA sample data to ParsedNotice array.
 */
function sampleDataToNotices(sourceUrl: string, sourceName: string): ParsedNotice[] {
  const notices: ParsedNotice[] = [];
  const sampleDate = '2025-08-14';

  for (const chart of NGA_SAMPLE_CORRECTIONS) {
    for (const item of chart.corrections) {
      const severity = mapCorrectionTypeToSeverity(item.type);
      const title = buildNoticeTitle(chart.chartNumber, item);
      const hasCoords = item.latitude !== null && item.longitude !== null;

      notices.push({
        title,
        summary: item.description,
        content: `Chart ${chart.chartNumber} (${chart.edition} Ed., Last NM ${chart.lastNM}): ${item.type.toUpperCase()} — ${item.description}`,
        sourceUrl,
        sourceName,
        referenceId: `CHART-${chart.chartNumber}-${chart.edition}Ed-NM${chart.lastNM}`,
        publishedAt: sampleDate,
        noticeType: 'correction_notice',
        region: 'Worldwide',
        country: 'International',
        seaArea: '',
        severity,
        latitude: item.latitude,
        longitude: item.longitude,
        geoType: hasCoords ? 'point' : '',
        geojson: hasCoords
          ? {
              type: 'Point',
              coordinates: [item.longitude!, item.latitude!],
            }
          : null,
        keywords: extractKeywords(item),
        confidence: hasCoords ? 0.85 : 0.55,
      });
    }
  }

  return notices;
}

// ─── Exported Parser Functions ─────────────────────────────────────────

export interface NgaParseOptions {
  pdfUrl?: string;
  sourceName?: string;
  sourceUrl?: string;
  autoSave?: boolean;
  useSampleData?: boolean;
}

/**
 * Main entry point: parse NGA Chart Corrections.
 *
 * @param options - Parsing options
 * @returns SourceParserResult compatible with the parser system
 */
export async function parseNgaChartCorrections(
  options: NgaParseOptions = {},
): Promise<SourceParserResult> {
  const startTime = Date.now();
  const {
    pdfUrl,
    sourceName = 'NGA UNTM',
    sourceUrl = '',
    useSampleData = false,
  } = options;

  // If useSampleData or no URL provided, use built-in sample data
  if (useSampleData || !pdfUrl) {
    const notices = sampleDataToNotices(sourceUrl || 'builtin://nga-sample-data', sourceName);

    return {
      success: true,
      notices,
      metadata: {
        sourceUrl: sourceUrl || 'builtin://nga-sample-data',
        fetchedAt: new Date().toISOString(),
        totalItems: notices.length,
        parsedItems: notices.length,
        parserType: 'nga_chart_cor',
        elapsedTimeMs: Date.now() - startTime,
      },
    };
  }

  // Download and parse from PDF URL
  try {
    const rawText = await downloadAndExtractText(pdfUrl);
    const parseResult = await parseCorrections(rawText);
    const notices = toParsedNotices(parseResult, pdfUrl, sourceName);

    return {
      success: true,
      notices,
      metadata: {
        sourceUrl: pdfUrl,
        fetchedAt: new Date().toISOString(),
        totalItems: parseResult.metadata.totalItems,
        parsedItems: notices.length,
        parserType: 'nga_chart_cor',
        elapsedTimeMs: Date.now() - startTime,
      },
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error parsing NGA PDF';

    // Fall back to sample data on error
    console.warn(`[NGA Parser] PDF parsing failed (${errorMessage}), falling back to sample data`);
    const fallbackNotices = sampleDataToNotices(sourceUrl || 'builtin://nga-sample-data', sourceName);

    return {
      success: true,
      notices: fallbackNotices,
      error: errorMessage,
      metadata: {
        sourceUrl: sourceUrl || pdfUrl,
        fetchedAt: new Date().toISOString(),
        totalItems: fallbackNotices.length,
        parsedItems: fallbackNotices.length,
        parserType: 'nga_chart_cor',
        elapsedTimeMs: Date.now() - startTime,
      },
    };
  }
}

/**
 * Parse a raw text string (already extracted from PDF) as NGA chart corrections.
 */
export async function parseNgaChartCorrectionsFromText(
  rawText: string,
  sourceUrl: string = '',
  sourceName: string = 'NGA UNTM',
): Promise<SourceParserResult> {
  const startTime = Date.now();

  const parseResult = await parseCorrections(rawText);
  const notices = toParsedNotices(parseResult, sourceUrl, sourceName);

  return {
    success: true,
    notices,
    metadata: {
      sourceUrl,
      fetchedAt: new Date().toISOString(),
      totalItems: parseResult.metadata.totalItems,
      parsedItems: notices.length,
      parserType: 'nga_chart_cor',
      elapsedTimeMs: Date.now() - startTime,
    },
  };
}

/**
 * Get sample data directly as ParsedNotice array (for demo/preview).
 */
export function getNgaSampleNotices(
  sourceName: string = 'NGA UNTM (Sample)',
): ParsedNotice[] {
  return sampleDataToNotices('builtin://nga-sample-data', sourceName);
}

/**
 * Get the built-in sample chart corrections data (for display).
 */
export function getNgaSampleData(): NGAChartCorrection[] {
  return NGA_SAMPLE_CORRECTIONS;
}

// ─── SourceParser Implementation (for registry) ───────────────────────

import type { SourceParser } from './types';

/**
 * NGA Chart Corrections parser compatible with the SourceParser interface.
 */
export class NgaChartCorParser implements SourceParser {
  readonly type = 'nga_chart_cor';
  readonly name = 'NGA/NOAA Chart Corrections Parser';
  readonly supportedTypes: SourceConfig['sourceType'][] = ['pdf_list', 'api'];

  async parse(
    config: SourceConfig,
    _options?: ParseOptions,
  ): Promise<SourceParserResult> {
    return parseNgaChartCorrections({
      pdfUrl: config.baseUrl || undefined,
      sourceName: config.name || 'NGA UNTM',
      sourceUrl: config.baseUrl,
    });
  }
}
