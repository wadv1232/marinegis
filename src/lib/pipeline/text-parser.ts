// ============================================
// Maritime GIS - Enhanced Maritime Text Parser
// ============================================
// Parses unstructured/semi-structured maritime text into ParsedNotice[].
//
// Capabilities:
//   1. Coordinate extraction (DMS / DDM / DD / Compact) → decimal degrees
//   2. Maritime keyword classification (notice type + severity)
//   3. Sea area / country / region detection
//   4. Notice structure splitting (title, summary, reference ID, dates)
//
// References:
//   - ParsedNotice type: src/lib/parsers/types.ts
//   - Coordinate patterns inspired by src/lib/parsers/nga-chart-cor-parser.ts

import type { ParsedNotice } from '@/lib/parsers/types';

// ─── Coordinate Conversion ───────────────────────────────────────────

/**
 * Convert Degrees-Minutes-Seconds to Decimal Degrees.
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
 * Convert Decimal Degrees Minutes to Decimal Degrees.
 * e.g. 26° 12.6' = 26 + 12.6/60
 */
function ddmToDecimal(
  deg: number,
  min: number,
  dir: 'N' | 'S' | 'E' | 'W',
): number {
  let decimal = deg + min / 60;
  if (dir === 'S' || dir === 'W') decimal = -decimal;
  return Math.round(decimal * 10000) / 10000;
}

// ─── Coordinate Regex Patterns ───────────────────────────────────────

/**
 * Pattern 1: DMS — Degrees°Minutes'Seconds"Direction
 *   26°12'36"N 127°43'18"E
 *   26° 12′ 36″ N  127° 43′ 18″ E
 *   Handles various quote/apostrophe styles: ' ′ " ″
 */
const DMS_PATTERN =
  /(\d{1,3})\s*°\s*(\d{1,2})\s*[''′]\s*(\d{1,2}(?:\.\d+)?)\s*[""″]\s*([NS])\s*[,;]?\s*(\d{1,3})\s*°\s*(\d{1,2})\s*[''′]\s*(\d{1,2}(?:\.\d+)?)\s*[""″]\s*([EW])/gi;

/**
 * Pattern 2: DDM — Degrees°Minutes.decimal'Direction (most common maritime)
 *   26°12.6'N 127°43.3'E
 *   26° 12.6′ N   127° 43.3′ E
 *   The decimal point inside the minutes field distinguishes this from DMS.
 *   Requirement: minutes group contains a decimal point.
 */
const DDM_PATTERN =
  /(\d{1,3})\s*°\s*(\d{1,2}\.\d+)\s*[''′]\s*([NS])\s*[,;]?\s*(\d{1,3})\s*°\s*(\d{1,2}\.\d+)\s*[''′]\s*([EW])/gi;

/**
 * Pattern 3: DD — Decimal Degrees with direction
 *   26.21°N 127.72°E
 *   26.21 N 127.72 E
 *   26.21°N, 127.72°E
 */
const DD_PATTERN =
  /(\d{1,3}\.\d+)\s*[°]?\s*([NS])\s*[,;]?\s*(\d{1,3}\.\d+)\s*[°]?\s*([EW])/gi;

/**
 * Pattern 4: Compact — space-separated without symbols
 *   26 12.6N 127 43.3E
 *   26 12.6 N 127 43.3 E
 *   The second number has a decimal, distinguishing DDM from integer-only patterns.
 */
/**
 * Pattern 5: DDM Integer — Degrees°WholeMinutes'Direction (no decimal, no seconds)
 *   10°00'N 055°00'E  — common in boundary definitions, military exercise areas
 *   Distinguished from DMS by having direction letter immediately after the apostrophe
 */
const DDM_INT_PATTERN =
  /(\d{1,3})\s*°\s*(\d{1,2})\s*[''′]\s*([NS])\s*[,;\s]\s*(\d{1,3})\s*°\s*(\d{1,2})\s*[''′]\s*([EW])/gi;

/**
 * Pattern 6: Compact DDM — space-separated with decimal minutes
 *   26 12.6N 127 43.3E
 */
const COMPACT_DDM_PATTERN =
  /(\d{1,3})\s+(\d{1,2}\.\d+)\s*([NS])\s*[,;]?\s*(\d{1,3})\s+(\d{1,2}\.\d+)\s*([EW])/gi;

/**
 * Pattern 7: Compact integer — space-separated, minutes only (no decimal)
 *   26 12N 127 43E
 */
const COMPACT_INT_PATTERN =
  /(\d{1,3})\s+(\d{1,2})\s*([NS])\s+[,;\s]*\s*(\d{1,3})\s+(\d{1,2})\s*([EW])/gi;

// ─── Coordinate Extraction ───────────────────────────────────────────

interface CoordinatePair {
  latitude: number;
  longitude: number;
  /** Source text snippet for traceability */
  source: string;
  /** Which pattern matched */
  format: 'DMS' | 'DDM' | 'DD' | 'Compact';
}

/**
 * Extract all coordinate pairs from text, trying patterns in specificity order.
 * More specific patterns (DMS) are tried first to avoid false positives.
 */
function extractCoordinates(text: string): CoordinatePair[] {
  const results: CoordinatePair[] = [];
  const seen = new Set<string>();

  const tryAdd = (lat: number, lng: number, source: string, format: CoordinatePair['format']) => {
    // Validate ranges
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return;
    const key = `${lat},${lng}`;
    if (seen.has(key)) return;
    seen.add(key);
    results.push({ latitude: lat, longitude: lng, source, format });
  };

  // 1. DMS (most specific — has degrees, minutes, seconds, direction)
  DMS_PATTERN.lastIndex = 0;
  let m;
  while ((m = DMS_PATTERN.exec(text)) !== null) {
    const lat = dmsToDecimal(+m[1], +m[2], +m[3], m[4] as 'N' | 'S');
    const lng = dmsToDecimal(+m[5], +m[6], +m[7], m[8] as 'E' | 'W');
    tryAdd(lat, lng, m[0], 'DMS');
  }

  // 2. DDM (degrees, decimal minutes — decimal point in minutes field)
  DDM_PATTERN.lastIndex = 0;
  while ((m = DDM_PATTERN.exec(text)) !== null) {
    const lat = ddmToDecimal(+m[1], +m[2], m[3] as 'N' | 'S');
    const lng = ddmToDecimal(+m[4], +m[5], m[6] as 'E' | 'W');
    tryAdd(lat, lng, m[0], 'DDM');
  }

  // 3. Decimal degrees
  DD_PATTERN.lastIndex = 0;
  while ((m = DD_PATTERN.exec(text)) !== null) {
    const latDir = m[2] as 'N' | 'S';
    const lngDir = m[4] as 'E' | 'W';
    let lat = +m[1];
    let lng = +m[3];
    if (latDir === 'S') lat = -lat;
    if (lngDir === 'W') lng = -lng;
    tryAdd(lat, lng, m[0], 'DD');
  }

  // 4. DDM Integer (degrees°whole_minutes'direction — no decimal, no seconds)
  DDM_INT_PATTERN.lastIndex = 0;
  while ((m = DDM_INT_PATTERN.exec(text)) !== null) {
    const lat = ddmToDecimal(+m[1], +m[2], m[3] as 'N' | 'S');
    const lng = ddmToDecimal(+m[4], +m[5], m[6] as 'E' | 'W');
    tryAdd(lat, lng, m[0], 'DDM');
  }

  // 5. Compact DDM (space-separated with decimal minutes)
  COMPACT_DDM_PATTERN.lastIndex = 0;
  while ((m = COMPACT_DDM_PATTERN.exec(text)) !== null) {
    const lat = ddmToDecimal(+m[1], +m[2], m[3] as 'N' | 'S');
    const lng = ddmToDecimal(+m[4], +m[5], m[6] as 'E' | 'W');
    tryAdd(lat, lng, m[0], 'Compact');
  }

  // 6. Compact integer (space-separated whole minutes — treat as DDM with 0 decimal)
  COMPACT_INT_PATTERN.lastIndex = 0;
  while ((m = COMPACT_INT_PATTERN.exec(text)) !== null) {
    const lat = ddmToDecimal(+m[1], +m[2], m[3] as 'N' | 'S');
    const lng = ddmToDecimal(+m[4], +m[5], m[6] as 'E' | 'W');
    tryAdd(lat, lng, m[0], 'Compact');
  }

  return results;
}

// ─── Maritime Keyword Classification ─────────────────────────────────

type NoticeType =
  | 'navigational_warning'
  | 'weather_warning'
  | 'restricted_area'
  | 'piracy_warning'
  | 'search_and_rescue'
  | 'environmental'
  | 'chart_correction';

type Severity = 'emergency' | 'warning' | 'advisory' | 'info';

/** Keyword → notice-type mapping. Order matters: first match wins. */
const NOTICE_TYPE_RULES: Array<{ keywords: string[]; type: NoticeType }> = [
  {
    keywords: ['piracy', 'pirate', 'hijack', 'hijacking', 'armed robbery', 'boarded'],
    type: 'piracy_warning',
  },
  {
    keywords: ['sar', 'search and rescue', 'distress', 'mayday', 'epirb', 'man overboard', 'pan-pan'],
    type: 'search_and_rescue',
  },
  {
    keywords: ['restricted', 'prohibited', 'exclusion', 'military', 'firing', 'danger zone', 'warfare'],
    type: 'restricted_area',
  },
  {
    keywords: ['oil spill', 'pollution', 'marine pollution', 'hazardous material', 'hazmat', 'spill'],
    type: 'environmental',
  },
  {
    keywords: ['chart correction', 'ntm', 'notice to mariners', 'chart update', 'sailing direction'],
    type: 'chart_correction',
  },
  {
    keywords: ['storm', 'typhoon', 'cyclone', 'gale', 'tsunami', 'hurricane', 'weather warning', 'weather advisory', 'swell', 'heavy weather'],
    type: 'weather_warning',
  },
  {
    keywords: ['warning', 'hazard', 'danger', 'caution', 'obstruction', 'navigational'],
    type: 'navigational_warning',
  },
];

/** Severity rules. Order: highest severity first. First match wins. */
const SEVERITY_RULES: Array<{ keywords: string[]; severity: Severity }> = [
  {
    keywords: ['emergency', 'immediate danger', 'mayday', 'distress', 'vital', 'urgent', 'critical'],
    severity: 'emergency',
  },
  {
    keywords: ['warning', 'danger', 'hazard', 'prohibited', 'restricted', 'severe', 'storm', 'typhoon', 'cyclone', 'tsunami', 'hurricane'],
    severity: 'warning',
  },
  {
    keywords: ['advisory', 'caution', 'exercise', 'temporary', 'gale', 'heavy weather'],
    severity: 'advisory',
  },
  {
    keywords: ['notice', 'information', 'chart correction', 'ntm', 'update', 'amendment'],
    severity: 'info',
  },
];

/** Maritime feature keywords for tagging */
const MARITIME_FEATURE_KEYWORDS = [
  'buoy', 'light', 'beacon', 'lighthouse', 'depth', 'shoal', 'wreck', 'channel',
  'sounding', 'foul', 'rock', 'reef', 'sand', 'mud', 'tower', 'steeple',
  'cable', 'pipeline', 'anchorage', 'restricted', 'danger', 'caution',
  'obstruction', 'pilot', 'tss', 'traffic separation', 'route', 'fairway',
  'berth', 'port', 'harbour', 'harbor', 'dock', 'pier', 'jetty',
  'current', 'tidal', 'wind', 'visibility', 'fog', 'ice',
  'fishing', 'submarine', 'mine', 'explosive', 'munitions',
];

/**
 * Classify a block of text by notice type.
 */
function classifyNoticeType(text: string): NoticeType {
  const lower = text.toLowerCase();
  for (const rule of NOTICE_TYPE_RULES) {
    if (rule.keywords.some((kw) => lower.includes(kw))) {
      return rule.type;
    }
  }
  return 'navigational_warning'; // default
}

/**
 * Detect severity from text content.
 */
function detectSeverity(text: string): Severity {
  const lower = text.toLowerCase();
  for (const rule of SEVERITY_RULES) {
    if (rule.keywords.some((kw) => lower.includes(kw))) {
      return rule.severity;
    }
  }
  return 'info'; // default
}

/**
 * Extract feature keywords from text.
 */
function extractFeatureKeywords(text: string): string[] {
  const lower = text.toLowerCase();
  const found = MARITIME_FEATURE_KEYWORDS.filter((kw) => lower.includes(kw));
  return [...new Set(found)].slice(0, 10);
}

// ─── Sea Area / Region Detection ─────────────────────────────────────

/**
 * Known sea areas / bodies of water.
 * Stored as sorted array (longest first) to ensure greedy matching.
 */
const SEA_AREAS: Array<{ names: string[]; canonical: string }> = [
  { names: ['Strait of Malacca', 'Malacca Strait'], canonical: 'Strait of Malacca' },
  { names: ['Gulf of Aden', 'Aden Gulf'], canonical: 'Gulf of Aden' },
  { names: ['Gulf of Mexico', 'Mexico Gulf'], canonical: 'Gulf of Mexico' },
  { names: ['Persian Gulf', 'Arabian Gulf', 'Gulf of Arabia'], canonical: 'Persian Gulf' },
  { names: ['Bay of Bengal', 'Bengal Bay'], canonical: 'Bay of Bengal' },
  { names: ['South China Sea', 'South China'], canonical: 'South China Sea' },
  { names: ['East China Sea', 'East China'], canonical: 'East China Sea' },
  { names: ['Sea of Japan', 'Japan Sea', 'East Sea'], canonical: 'Sea of Japan' },
  { names: ['Philippine Sea', 'Philippines Sea'], canonical: 'Philippine Sea' },
  { names: ['Indian Ocean'], canonical: 'Indian Ocean' },
  { names: ['Pacific Ocean', 'South Pacific', 'North Pacific', 'Western Pacific'], canonical: 'Pacific Ocean' },
  { names: ['Atlantic Ocean', 'North Atlantic', 'South Atlantic'], canonical: 'Atlantic Ocean' },
  { names: ['Arabian Sea'], canonical: 'Arabian Sea' },
  { names: ['Mediterranean', 'Mediterranean Sea'], canonical: 'Mediterranean' },
  { names: ['Red Sea'], canonical: 'Red Sea' },
  { names: ['Caribbean Sea', 'Caribbean'], canonical: 'Caribbean' },
  { names: ['English Channel', 'Channel'], canonical: 'English Channel' },
  { names: ['North Sea'], canonical: 'North Sea' },
  { names: ['Baltic Sea', 'Baltic'], canonical: 'Baltic Sea' },
  { names: ['Black Sea'], canonical: 'Black Sea' },
  { names: ['Andaman Sea'], canonical: 'Andaman Sea' },
  { names: ['Java Sea'], canonical: 'Java Sea' },
  { names: ['Celebes Sea', 'Sulawesi Sea'], canonical: 'Celebes Sea' },
  { names: ['Sulu Sea'], canonical: 'Sulu Sea' },
  { names: ['Gulf of Guinea', 'Guinea Gulf'], canonical: 'Gulf of Guinea' },
  { names: ['Gulf of Oman', 'Oman Gulf'], canonical: 'Gulf of Oman' },
  { names: ['Strait of Hormuz', 'Hormuz Strait'], canonical: 'Strait of Hormuz' },
  { names: ['Strait of Singapore', 'Singapore Strait'], canonical: 'Strait of Singapore' },
  { names: ['Lombok Strait'], canonical: 'Lombok Strait' },
  { names: ['Sunda Strait'], canonical: 'Sunda Strait' },
  { names: ['Bering Sea'], canonical: 'Bering Sea' },
  { names: ['Sea of Okhotsk', 'Okhotsk Sea'], canonical: 'Sea of Okhotsk' },
  { names: ['Yellow Sea'], canonical: 'Yellow Sea' },
  { names: ['Arafura Sea'], canonical: 'Arafura Sea' },
  { names: ['Coral Sea'], canonical: 'Coral Sea' },
  { names: ['Tasman Sea'], canonical: 'Tasman Sea' },
  { names: ['Mozambique Channel'], canonical: 'Mozambique Channel' },
];

// Sort sea area entries by longest name first for greedy matching
const SORTED_SEA_AREAS = [...SEA_AREAS].sort(
  (a, b) => Math.max(...b.names.map((n) => n.length)) - Math.max(...a.names.map((n) => n.length)),
);

/**
 * Known country names. Sorted longest-first for greedy matching.
 */
const COUNTRIES: string[] = [
  'United Kingdom', 'United States', 'United Arab Emirates', 'Saudi Arabia',
  'South Korea', 'North Korea', 'New Zealand', 'South Africa',
  'Papua New Guinea', 'Sri Lanka', 'El Salvador',
  'Philippines', 'Singapore', 'Malaysia', 'Indonesia', 'Thailand', 'Vietnam',
  'Cambodia', 'Myanmar', 'Bangladesh', 'India', 'Pakistan', 'Iran', 'Iraq',
  'Oman', 'Yemen', 'Egypt', 'Libya', 'Tunisia', 'Algeria', 'Morocco',
  'Turkey', 'Greece', 'Italy', 'Spain', 'France', 'Portugal', 'Germany',
  'Netherlands', 'Belgium', 'Norway', 'Denmark', 'Sweden', 'Finland',
  'Russia', 'Ukraine', 'Romania', 'Bulgaria', 'Georgia',
  'China', 'Japan', 'Taiwan', 'Australia',
  'Brazil', 'Argentina', 'Chile', 'Peru', 'Colombia', 'Ecuador',
  'Nigeria', 'Ghana', 'Senegal', 'Kenya', 'Tanzania', 'Mozambique',
  'Madagascar', 'Mauritius', 'Seychelles', 'Maldives',
  'Canada', 'Mexico', 'Cuba', 'Jamaica', 'Trinidad and Tobago',
  'Panama', 'Costa Rica', 'Honduras', 'Guatemala',
  'Qatar', 'Bahrain', 'Kuwait', 'Jordan', 'Israel', 'Lebanon', 'Syria',
  'Somalia', 'Djibouti', 'Eritrea', 'Sudan', 'Ethiopia',
  'Brunei', 'East Timor', 'Fiji', 'Solomon Islands', 'Vanuatu',
  'Micronesia', 'Marshall Islands', 'Palau',
].sort((a, b) => b.length - a.length);

/**
 * Detect sea area(s) from text.
 */
function detectSeaArea(text: string): string {
  const lower = text.toLowerCase();
  for (const area of SORTED_SEA_AREAS) {
    for (const name of area.names) {
      if (lower.includes(name.toLowerCase())) {
        return area.canonical;
      }
    }
  }
  return '';
}

/**
 * Detect country from text.
 */
function detectCountry(text: string): string {
  const lower = text.toLowerCase();
  for (const country of COUNTRIES) {
    if (lower.includes(country.toLowerCase())) {
      return country;
    }
  }
  return '';
}

/**
 * Derive a region string from sea area or country.
 */
function detectRegion(seaArea: string, country: string): string {
  if (seaArea) {
    // Map sea areas to broader regions
    const seaRegionMap: Record<string, string> = {
      'South China Sea': 'Southeast Asia',
      'East China Sea': 'East Asia',
      'Sea of Japan': 'East Asia',
      'Philippine Sea': 'Western Pacific',
      'Indian Ocean': 'Indian Ocean',
      'Pacific Ocean': 'Pacific',
      'Atlantic Ocean': 'Atlantic',
      'Arabian Sea': 'Middle East / Indian Ocean',
      'Bay of Bengal': 'South Asia',
      'Persian Gulf': 'Middle East',
      'Gulf of Aden': 'Middle East',
      'Gulf of Oman': 'Middle East',
      'Strait of Hormuz': 'Middle East',
      'Strait of Malacca': 'Southeast Asia',
      'Strait of Singapore': 'Southeast Asia',
      'Mediterranean': 'Mediterranean',
      'Red Sea': 'Middle East',
      'Caribbean': 'Caribbean',
      'Gulf of Mexico': 'Gulf of Mexico',
      'English Channel': 'Northwest Europe',
      'North Sea': 'Northwest Europe',
      'Baltic Sea': 'Northern Europe',
      'Black Sea': 'Eastern Europe',
    };
    return seaRegionMap[seaArea] || seaArea;
  }
  if (country) {
    // Map countries to regions
    const countryRegionMap: Record<string, string> = {
      'China': 'East Asia',
      'Japan': 'East Asia',
      'South Korea': 'East Asia',
      'North Korea': 'East Asia',
      'Taiwan': 'East Asia',
      'Philippines': 'Southeast Asia',
      'Vietnam': 'Southeast Asia',
      'Malaysia': 'Southeast Asia',
      'Indonesia': 'Southeast Asia',
      'Thailand': 'Southeast Asia',
      'Singapore': 'Southeast Asia',
      'Myanmar': 'Southeast Asia',
      'Cambodia': 'Southeast Asia',
      'Brunei': 'Southeast Asia',
      'India': 'South Asia',
      'Sri Lanka': 'South Asia',
      'Bangladesh': 'South Asia',
      'Pakistan': 'South Asia',
      'Saudi Arabia': 'Middle East',
      'Iran': 'Middle East',
      'Iraq': 'Middle East',
      'Oman': 'Middle East',
      'Yemen': 'Middle East',
      'UAE': 'Middle East',
      'United Arab Emirates': 'Middle East',
      'Qatar': 'Middle East',
      'Kuwait': 'Middle East',
      'Bahrain': 'Middle East',
      'Egypt': 'North Africa / Middle East',
      'Somalia': 'East Africa',
      'Nigeria': 'West Africa',
      'Australia': 'Oceania',
    };
    return countryRegionMap[country] || country;
  }
  return '';
}

// ─── Notice Structure Parsing ────────────────────────────────────────

/**
 * Split raw text into logical notice blocks.
 *
 * Strategy:
 * 1. If text has clear section headers (numbered, dated, or keyword-prefixed),
 *    split on those boundaries.
 * 2. If text has blank-line-separated paragraphs of substantial length,
 *    each paragraph becomes a block.
 * 3. Otherwise, the entire text is one block.
 */
function splitIntoNoticeBlocks(text: string): string[] {
  const blocks: string[] = [];

  // Normalise line endings
  const normalised = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  // Strategy 1: Split on notice-like section headers
  //    Patterns like:
  //      1. / A. / [2025-01-15] / NM 32/25 / WARNING: / Notice No.
  const sectionHeaderPattern = /^(?:(?:\d+[\.\)]|(?:[A-Z]\s*[\.\)]))\s+|[\[\(]?\d{4}[-/]\d{2}[-/]\d{2}[\]\)]?\s+|(?:NM|NOTICE)\s*[\d/]+\s*|(?:(?:NAVIGATIONAL|WEATHER|SAFETY|SECURITY|PIRACY|SAR)\s+)?(?:WARNING|ADVISORY|NOTICE|ALERT|BROADCAST)\s*:?\s+|Notice\s+(?:No\.?|Number)\s+[\d/]+\s*)/gim;
  // Note: "Ref:" lines are NOT treated as section headers to keep references attached to their parent notice

  const lines = normalised.split('\n');
  let currentBlock: string[] = [];
  let hasSections = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      // Empty line — potential block separator
      if (currentBlock.length > 0) {
        const joined = currentBlock.join('\n').trim();
        if (joined.length > 10) {
          blocks.push(joined);
        }
        currentBlock = [];
      }
      continue;
    }

    // Check if this line starts a new section
    const isSectionHeader = sectionHeaderPattern.test(trimmed);
    sectionHeaderPattern.lastIndex = 0; // reset for next test

    if (isSectionHeader && currentBlock.length > 0) {
      hasSections = true;
      const joined = currentBlock.join('\n').trim();
      if (joined.length > 10) {
        blocks.push(joined);
      }
      currentBlock = [trimmed];
    } else {
      currentBlock.push(trimmed);
    }
  }

  // Flush remaining block
  if (currentBlock.length > 0) {
    const joined = currentBlock.join('\n').trim();
    if (joined.length > 10) {
      blocks.push(joined);
    }
  }

  // Strategy 2: If no sections were found, try splitting by double blank lines
  // (often used to separate distinct notices)
  if (!hasSections && blocks.length <= 1) {
    const doubleBlankBlocks = normalised.split(/\n\s*\n/).map((b) => b.trim()).filter((b) => b.length > 20);
    if (doubleBlankBlocks.length > 1) {
      return doubleBlankBlocks;
    }
  }

  // Strategy 3: If still only one block and it's long (>2000 chars),
  // split by paragraph (single blank line) into individual blocks
  if (blocks.length <= 1 && normalised.length > 2000) {
    const paragraphBlocks = normalised.split(/\n\s*\n/).map((b) => b.trim()).filter((b) => b.length > 20);
    if (paragraphBlocks.length > 1) {
      return paragraphBlocks;
    }
  }

  // Ensure we have at least one block
  if (blocks.length === 0) {
    const trimmed = normalised.trim();
    if (trimmed.length > 0) {
      blocks.push(trimmed);
    }
  }

  return blocks;
}

/**
 * Extract a title from a notice block.
 * Strategy: first non-empty line that looks like a heading (short, possibly all-caps or title-cased).
 */
function extractTitle(block: string): string {
  const lines = block.split('\n').map((l) => l.trim()).filter((l) => l.length > 0);

  for (const line of lines) {
    // Skip lines that look like dates, coordinates, reference numbers, or continuation text
    if (/^\d{4}[-/]\d{2}[-/]\d{2}/.test(line)) continue;
    if (/^(?:ref|reference|notice no|nm)\s*[:\.]/i.test(line)) continue;
    if (/^\d{1,3}\s*°/.test(line)) continue; // coordinate line
    if (/^[-–—•*·]\s/.test(line)) continue; // bullet point
    if (line.length > 200) continue; // too long to be a title

    // Looks like a valid title
    return line.substring(0, 200);
  }

  // Fallback: first line
  return (lines[0] || 'Untitled Notice').substring(0, 200);
}

/**
 * Extract a summary from a notice block.
 * Strategy: first paragraph-like content (up to 500 chars).
 */
function extractSummary(block: string): string {
  // Get first non-title paragraph
  const paragraphs = block.split(/\n\s*\n/).map((p) => p.trim()).filter((p) => p.length > 10);

  if (paragraphs.length > 1) {
    // Use second paragraph (first is likely the title/header)
    return paragraphs[1].replace(/\n/g, ' ').substring(0, 500);
  }

  // Single block — use first line after the title line
  const lines = block.split('\n').map((l) => l.trim()).filter((l) => l.length > 0);
  if (lines.length > 1) {
    return lines.slice(1).join(' ').substring(0, 500);
  }

  // Just return truncated block
  return block.replace(/\n/g, ' ').substring(0, 500);
}

/**
 * Extract a reference ID from a notice block.
 * Patterns: "NM 32/25", "Ref: ABC-123", "Notice No. 2025-042", "NTM 12/2025"
 */
function extractReferenceId(block: string): string {
  const patterns = [
    /(?:NM|N\.?M\.?)\s*(\d{1,4}\s*\/\s*\d{2,4})/i,
    /(?:Notice\s+(?:No\.?|Number))\s*[:\s]*(\S[\d/\-A-Za-z]*)/i,
    /(?:Ref(?:erence)?\.?\s*[:\s]+)([A-Z0-9][\d/\-A-Za-z.]*)/i,
    /(?:NTM)\s*(\d{1,4}\s*\/\s*\d{2,4})/i,
    /(\d{4}[-/]\d{2}[-/]\d{2})[_-]?\d{0,3}/, // date-based IDs
  ];

  for (const pattern of patterns) {
    const match = block.match(pattern);
    if (match && match[1]) {
      return match[1].trim();
    }
  }

  return '';
}

/**
 * Extract a date from a notice block.
 * Returns an ISO string or null.
 */
function extractDate(block: string): string | null {
  // ISO date: 2025-01-15
  const isoMatch = block.match(/(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) {
    const d = new Date(isoMatch[1]);
    if (!isNaN(d.getTime())) return d.toISOString();
  }

  // Long-form date: 15 January 2025
  const longMatch = block.match(/(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})/i);
  if (longMatch) {
    const d = new Date(`${longMatch[1]} ${longMatch[2]} ${longMatch[3]}`);
    if (!isNaN(d.getTime())) return d.toISOString();
  }

  // DD/MM/YYYY or DD.MM.YYYY
  const dmyMatch = block.match(/(\d{1,2})[/\.](\d{1,2})[/\.](\d{4})/);
  if (dmyMatch) {
    const d = new Date(`${dmyMatch[3]}-${dmyMatch[2]}-${dmyMatch[1]}`);
    if (!isNaN(d.getTime())) return d.toISOString();
  }

  // YYYYMMDD
  const compactMatch = block.match(/(20\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])/);
  if (compactMatch) {
    const d = new Date(`${compactMatch[1]}-${compactMatch[2]}-${compactMatch[3]}`);
    if (!isNaN(d.getTime())) return d.toISOString();
  }

  return null;
}

// ─── Build a Single ParsedNotice ─────────────────────────────────────

/**
 * Build a ParsedNotice from a single text block.
 */
function buildNotice(
  block: string,
  sourceUrl: string,
  sourceName: string,
  globalCoords: CoordinatePair[],
): ParsedNotice {
  // Extract coordinates from this block first
  const blockCoords = extractCoordinates(block);
  const coords = blockCoords.length > 0 ? blockCoords : globalCoords;

  const hasCoords = coords.length > 0;
  const primaryCoord = coords[0] || null;

  // Classify
  const noticeType = classifyNoticeType(block);
  const severity = detectSeverity(block);
  const seaArea = detectSeaArea(block);
  const country = detectCountry(block);
  const region = detectRegion(seaArea, country);
  const featureKeywords = extractFeatureKeywords(block);

  // Structure
  const title = extractTitle(block);
  const summary = extractSummary(block);
  const referenceId = extractReferenceId(block);
  const publishedAt = extractDate(block);

  // Combine all keywords
  const allKeywords = [...new Set([
    noticeType,
    ...featureKeywords,
    ...(seaArea ? [seaArea.toLowerCase().replace(/\s+/g, '_')] : []),
    ...(country ? [country.toLowerCase().replace(/\s+/g, '_')] : []),
  ])].slice(0, 12);

  // Confidence scoring
  let confidence: number;
  if (hasCoords && referenceId) {
    confidence = 0.9;  // coordinates + reference = high confidence
  } else if (hasCoords) {
    confidence = 0.85; // coordinates found
  } else if (referenceId) {
    confidence = 0.5;  // reference but no coordinates
  } else if (noticeType !== 'navigational_warning') {
    confidence = 0.5;  // classified type but no coords
  } else {
    confidence = 0.3;  // minimal information
  }

  return {
    title,
    summary,
    content: block,
    sourceUrl,
    sourceName,
    referenceId,
    publishedAt,
    noticeType,
    region,
    country,
    seaArea,
    severity,
    latitude: primaryCoord?.latitude ?? null,
    longitude: primaryCoord?.longitude ?? null,
    geoType: hasCoords ? 'point' : '',
    geojson: primaryCoord
      ? {
          type: 'Point' as const,
          coordinates: [primaryCoord.longitude, primaryCoord.latitude],
        }
      : null,
    keywords: allKeywords,
    confidence,
    rawContent: block,
  };
}

// ─── Main Exported Function ──────────────────────────────────────────

/**
 * Parse maritime text into an array of ParsedNotice objects.
 *
 * This function handles:
 *   - Structured notices (numbered sections, date headers, etc.)
 *   - Semi-structured text (paragraph-separated blocks)
 *   - Unstructured text (treated as a single block)
 *
 * Coordinate formats supported:
 *   DMS: 26°12'36"N 127°43'18"E
 *   DDM: 26°12.6'N 127°43.3'E
 *   DD:  26.21°N 127.72°E
 *   Compact: 26 12.6N 127 43.3E
 *
 * @param text      - Raw text content to parse
 * @param sourceUrl - URL of the data source (for traceability)
 * @param sourceName - Human-readable name of the data source
 * @returns Array of ParsedNotice, one per detected notice block
 */
export function parseMaritimeText(
  text: string,
  sourceUrl: string,
  sourceName: string,
): ParsedNotice[] {
  if (!text || text.trim().length === 0) return [];

  // Extract global coordinates from the full text (fallback for blocks without coords)
  const globalCoords = extractCoordinates(text);

  // Split text into notice blocks
  const blocks = splitIntoNoticeBlocks(text);

  // Build ParsedNotice for each block
  const notices: ParsedNotice[] = [];
  for (const block of blocks) {
    try {
      const notice = buildNotice(block, sourceUrl, sourceName, globalCoords);
      notices.push(notice);
    } catch (err) {
      // On any per-block error, create a minimal fallback notice
      console.warn('[MaritimeTextParser] Error parsing block:', err);
      notices.push({
        title: extractTitle(block),
        summary: block.substring(0, 500),
        content: block,
        sourceUrl,
        sourceName,
        referenceId: '',
        publishedAt: null,
        noticeType: 'navigational_warning',
        region: '',
        country: '',
        seaArea: '',
        severity: 'info',
        latitude: null,
        longitude: null,
        geoType: '',
        geojson: null,
        keywords: [],
        confidence: 0.1,
        rawContent: block,
      });
    }
  }

  return notices;
}
