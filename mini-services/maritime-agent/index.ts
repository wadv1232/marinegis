import { Hono } from 'hono';
import { cors } from 'hono/cors';
import ZAI from 'z-ai-web-dev-sdk';
import { db } from './prisma';

const app = new Hono();
app.use('*', cors());

// ============ Types ============
interface GeoJSONPoint {
  type: 'Point';
  coordinates: [number, number]; // [lng, lat]
}

interface GeoJSONPolygon {
  type: 'Polygon';
  coordinates: [number, number][][];
}

interface GeoJSONGeometry {
  type: string;
  coordinates: number[][] | number[][][] | [number, number];
}

interface MaritimeNoticeResult {
  title: string;
  summary: string;
  content: string;
  sourceUrl: string;
  sourceName: string;
  referenceId: string;
  publishedAt: string | null;
  noticeType: string;
  region: string;
  country: string;
  seaArea: string;
  severity: string;
  latitude: number | null;
  longitude: number | null;
  geoType: string;
  geojson: GeoJSONGeometry | null;
  keywords: string[];
  confidence: number;
}

interface AgentConfig {
  name: string;
  country: string;
  organization: string;
  description: string;
  sourceType: string; // 'web_search' | 'pdf_list' | 'web_page' | 'api' | 'rss'
  searchConfig: {
    keywords: string[];
    regions: string[];
    noticeTypes: string[];
    languages: string[];
  };
  baseUrl?: string; // For PDF/API sources
  _baseUrl?: string; // Internal URL for predefined sources
  _pdfPattern?: string; // Internal PDF URL pattern for predefined sources
  _listUrl?: string; // Internal list page URL for web_page sources
  _detailPattern?: string; // Internal detail page URL pattern for web_page sources
}

interface PdfExtractionResult {
  title: string;
  content: string;
  referenceId: string;
  publishedAt: string | null;
  chartNumbers: string[];
  description: string;
  coordinates: { lat: number; lng: number }[];
}

// ============ Source Parser Interface ============
interface SourceParseResult {
  notices: MaritimeNoticeResult[];
  errors: string[];
  metadata: {
    sourceType: string;
    parserName: string;
    totalProcessed: number;
    successCount: number;
    errorCount: number;
    elapsedMs: number;
  };
}

interface SourceParser {
  name: string;
  supportedTypes: string[];
  /**
   * Parse from a data source configuration
   * @returns Parsed notices
   */
  parse(config: AgentConfig & { baseUrl: string }): Promise<SourceParseResult>;
}

// ============ Predefined Maritime Data Sources ============
const MARITIME_SOURCES: Record<string, AgentConfig> = {
  imo_navigational: {
    name: 'IMO Navigational Warnings',
    country: 'International',
    organization: 'International Maritime Organization',
    description: 'IMO NAVAREA warnings and navigational notices worldwide',
    sourceType: 'web_search',
    searchConfig: {
      keywords: ['IMO navigational warning', 'NAVAREA warning', 'maritime safety information'],
      regions: ['worldwide'],
      noticeTypes: ['navigational_warning'],
      languages: ['en']
    }
  },
  noaa_marad_us: {
    name: 'US NOAA/MARAD Maritime Advisories',
    country: 'United States',
    organization: 'NOAA / MARAD',
    description: 'US maritime advisories, navigation warnings, and safety broadcasts',
    sourceType: 'web_search',
    searchConfig: {
      keywords: ['NOAA maritime advisory', 'USCG navigation warning', 'MARAD advisory', 'NTM United States'],
      regions: ['North America', 'Pacific', 'Atlantic'],
      noticeTypes: ['navigational_warning', 'maritime_advisory', 'weather_warning'],
      languages: ['en']
    }
  },
  ukho_ntm: {
    name: 'UK Hydrographic Office NTM',
    country: 'United Kingdom',
    organization: 'UK Hydrographic Office (UKHO)',
    description: 'UKHO Notices to Mariners for chart corrections',
    sourceType: 'web_search',
    searchConfig: {
      keywords: ['UKHO notices to mariners', 'Admiralty notice to mariners', 'UK chart correction'],
      regions: ['Europe', 'North Atlantic', 'Mediterranean'],
      noticeTypes: ['chart_correction', 'correction_notice'],
      languages: ['en']
    }
  },
  msa_china: {
    name: 'China MSA Maritime Notices',
    country: 'China',
    organization: 'Maritime Safety Administration (MSA)',
    description: 'China MSA navigational warnings and maritime safety notices',
    sourceType: 'web_search',
    searchConfig: {
      keywords: ['中国海事局航行警告', 'MSA China navigational warning', 'maritime notice China', '航行通告'],
      regions: ['East Asia', 'South China Sea', 'East China Sea'],
      noticeTypes: ['navigational_warning', 'restricted_area'],
      languages: ['zh', 'en']
    }
  },
  jmsa_japan: {
    name: 'Japan Maritime Safety Agency',
    country: 'Japan',
    organization: 'Japan Coast Guard / JMSA',
    description: 'Japanese maritime safety notices and navigational warnings',
    sourceType: 'web_search',
    searchConfig: {
      keywords: ['Japan Coast Guard navigational warning', 'JMSA maritime notice', '日本航行警報'],
      regions: ['East Asia', 'North Pacific', 'Sea of Japan'],
      noticeTypes: ['navigational_warning', 'weather_warning'],
      languages: ['en', 'ja']
    }
  },
  amsa_australia: {
    name: 'AMSA Australia Maritime Notices',
    country: 'Australia',
    organization: 'Australian Maritime Safety Authority',
    description: 'AMSA notices to mariners and maritime safety notices',
    sourceType: 'web_search',
    searchConfig: {
      keywords: ['AMSA notice to mariners', 'Australia maritime safety', 'Australian navigational warning'],
      regions: ['Oceania', 'Indian Ocean', 'South Pacific'],
      noticeTypes: ['navigational_warning', 'maritime_advisory'],
      languages: ['en']
    }
  },
  india_dgshipping: {
    name: 'India DG Shipping Notices',
    country: 'India',
    organization: 'Directorate General of Shipping',
    description: 'Indian maritime notices, navigational warnings for Indian waters',
    sourceType: 'web_search',
    searchConfig: {
      keywords: ['India DG shipping notice', 'Indian navigational warning', 'Indian maritime advisory'],
      regions: ['Indian Ocean', 'Arabian Sea', 'Bay of Bengal'],
      noticeTypes: ['navigational_warning', 'maritime_advisory'],
      languages: ['en']
    }
  },
  recaap_piracy: {
    name: 'ReCAAP Piracy Reports',
    country: 'International',
    organization: 'ReCAAP ISC',
    description: 'Regional Cooperation Agreement on Combating Piracy and Armed Robbery',
    sourceType: 'web_search',
    searchConfig: {
      keywords: ['ReCAAP piracy report', 'piracy incident Asia', 'armed robbery ship', 'SEA piracy alert'],
      regions: ['Southeast Asia', 'Strait of Malacca', 'South China Sea'],
      noticeTypes: ['piracy_warning'],
      languages: ['en']
    }
  },
  emsa_europe: {
    name: 'EMSA Europe Maritime',
    country: 'European Union',
    organization: 'European Maritime Safety Agency',
    description: 'EMSA maritime safety information and notices for European waters',
    sourceType: 'web_search',
    searchConfig: {
      keywords: ['EMSA maritime safety', 'Europe navigational warning', 'EU maritime notice'],
      regions: ['Europe', 'Mediterranean', 'Baltic Sea', 'North Sea'],
      noticeTypes: ['navigational_warning', 'maritime_advisory', 'environmental'],
      languages: ['en']
    }
  },
  nm_uk: {
    name: 'UK Admiralty NM',
    country: 'United Kingdom',
    organization: 'UK Admiralty',
    description: 'Weekly Admiralty Notices to Mariners, NM and Tracings',
    sourceType: 'web_search',
    searchConfig: {
      keywords: ['Admiralty weekly NM', 'UK notices to mariners weekly', 'Admiralty chart update'],
      regions: ['Worldwide'],
      noticeTypes: ['chart_correction', 'correction_notice'],
      languages: ['en']
    }
  },

  // ============ PDF Sources ============
  msa_china_pdf: {
    name: 'China MSA PDF Corrections',
    country: 'China',
    organization: 'Maritime Safety Administration (MSA)',
    description: '中国海事局改正通告PDF - pnp.chart.msa.gov.cn',
    sourceType: 'pdf_list',
    searchConfig: {
      keywords: ['改正通告'],
      regions: ['南海', '东海', '黄海', '渤海'],
      noticeTypes: ['chart_correction', 'correction_notice'],
      languages: ['zh']
    },
    _baseUrl: 'https://pnp.chart.msa.gov.cn/CorrectionPdf/index/2025',
    _pdfPattern: '/CorrectionPdf/Download/{id}?y=2025'
  },
  ukho_weekly_pdf: {
    name: 'UKHO Weekly Notices to Mariners PDF',
    country: 'United Kingdom',
    organization: 'UK Hydrographic Office',
    description: 'UK Admiralty Weekly NM PDF notices',
    sourceType: 'pdf_list',
    searchConfig: {
      keywords: ['weekly notices to mariners', 'admiralty NM'],
      regions: ['Worldwide'],
      noticeTypes: ['chart_correction', 'correction_notice'],
      languages: ['en']
    }
  },

  // ============ Web Page Sources ============
  echart_cn: {
    name: '中国电子海图改正通告 (echart.cn)',
    country: '中国',
    organization: '交通运输部海事局',
    description: '中国电子海图改正通告 - notice.echart.cn，含海图改正示意图VLM识别',
    sourceType: 'echart_cn',
    searchConfig: {
      keywords: ['改正通告', '电子海图', '航海通告'],
      regions: ['渤海', '黄海', '东海', '南海'],
      noticeTypes: ['correction_notice', 'chart_correction'],
      languages: ['zh']
    },
    _baseUrl: 'https://notice.echart.cn/web/'
  },
  noaa_official: {
    name: 'NOAA Navigation Center',
    country: 'United States',
    organization: 'National Oceanic and Atmospheric Administration',
    description: 'NOAA航行警告和Notice to Mariners',
    sourceType: 'noaa',
    searchConfig: {
      keywords: ['NOAA navigation warning', 'Notice to Mariners'],
      regions: ['North America', 'Pacific', 'Atlantic'],
      noticeTypes: ['navigational_warning', 'chart_correction'],
      languages: ['en']
    },
    _baseUrl: 'https://navcenter.noaa.gov/'
  },
  noaa_navcenter: {
    name: 'NOAA Navigation Center',
    country: 'United States',
    organization: 'National Oceanic and Atmospheric Administration',
    description: 'NOAA航行警告和航海安全信息',
    sourceType: 'web_search',
    searchConfig: {
      keywords: ['NOAA navigational warning', 'USCG safety broadcast', 'NM USA'],
      regions: ['North America', 'Pacific', 'Atlantic'],
      noticeTypes: ['navigational_warning', 'weather_warning', 'maritime_advisory'],
      languages: ['en']
    }
  }
};

// ============ Region Coordinate Mapping ============
const REGION_COORDS: Record<string, { lat: number; lng: number }> = {
  'South China Sea': { lat: 12.5, lng: 114.0 },
  'East China Sea': { lat: 30.0, lng: 125.0 },
  'Sea of Japan': { lat: 39.0, lng: 134.0 },
  'Strait of Malacca': { lat: 2.5, lng: 101.0 },
  'North Pacific': { lat: 35.0, lng: 160.0 },
  'South Pacific': { lat: -20.0, lng: 160.0 },
  'Indian Ocean': { lat: -10.0, lng: 75.0 },
  'Arabian Sea': { lat: 18.0, lng: 65.0 },
  'Bay of Bengal': { lat: 14.0, lng: 88.0 },
  'Mediterranean': { lat: 36.0, lng: 18.0 },
  'North Atlantic': { lat: 45.0, lng: -30.0 },
  'North Sea': { lat: 56.0, lng: 3.0 },
  'Baltic Sea': { lat: 58.0, lng: 20.0 },
  'Persian Gulf': { lat: 26.5, lng: 52.0 },
  'Red Sea': { lat: 21.0, lng: 38.0 },
  'Gulf of Aden': { lat: 12.5, lng: 48.0 },
  'Caribbean': { lat: 15.0, lng: -75.0 },
  'Gulf of Mexico': { lat: 26.0, lng: -90.0 },
  'English Channel': { lat: 50.0, lng: -1.5 },
  'East Africa': { lat: -5.0, lng: 42.0 },
  'West Africa': { lat: 5.0, lng: -5.0 },
  'Southeast Asia': { lat: 5.0, lng: 110.0 },
  'Oceania': { lat: -25.0, lng: 135.0 },
  'North America': { lat: 40.0, lng: -100.0 },
  'Europe': { lat: 50.0, lng: 10.0 },
  'Antarctica': { lat: -75.0, lng: 0.0 },
  'Worldwide': { lat: 20.0, lng: 0.0 },
  // Chinese sea regions
  '南海': { lat: 12.5, lng: 114.0 },
  '东海': { lat: 30.0, lng: 125.0 },
  '黄海': { lat: 35.0, lng: 122.0 },
  '渤海': { lat: 38.5, lng: 119.5 },
  '台湾海峡': { lat: 23.5, lng: 118.5 },
};

const COUNTRY_COORDS: Record<string, { lat: number; lng: number }> = {
  'China': { lat: 35.0, lng: 105.0 },
  'Japan': { lat: 36.0, lng: 138.0 },
  'United States': { lat: 37.0, lng: -95.0 },
  'United Kingdom': { lat: 54.0, lng: -2.0 },
  'Australia': { lat: -25.0, lng: 134.0 },
  'India': { lat: 21.0, lng: 78.0 },
  'Singapore': { lat: 1.35, lng: 103.82 },
  'Malaysia': { lat: 4.0, lng: 110.0 },
  'Indonesia': { lat: -5.0, lng: 120.0 },
  'Philippines': { lat: 13.0, lng: 122.0 },
  'South Korea': { lat: 35.9, lng: 127.8 },
  'Germany': { lat: 51.0, lng: 10.0 },
  'France': { lat: 46.0, lng: 2.0 },
  'Netherlands': { lat: 52.1, lng: 5.3 },
  'Italy': { lat: 42.5, lng: 12.5 },
  'Greece': { lat: 39.0, lng: 22.0 },
  'Turkey': { lat: 39.0, lng: 35.0 },
  'Egypt': { lat: 26.8, lng: 30.8 },
  'Saudi Arabia': { lat: 24.0, lng: 45.0 },
  'UAE': { lat: 23.4, lng: 53.8 },
  'Iran': { lat: 32.4, lng: 53.7 },
  'Pakistan': { lat: 30.4, lng: 69.3 },
  'Sri Lanka': { lat: 7.9, lng: 80.8 },
  'Bangladesh': { lat: 23.7, lng: 90.4 },
  'Thailand': { lat: 15.9, lng: 100.9 },
  'Vietnam': { lat: 14.1, lng: 108.3 },
  'Brazil': { lat: -14.2, lng: -51.9 },
  'Nigeria': { lat: 9.1, lng: 8.7 },
  'South Africa': { lat: -30.6, lng: 22.9 },
  'Kenya': { lat: -0.02, lng: 37.9 },
  'Tanzania': { lat: -6.4, lng: 34.9 },
  'Mozambique': { lat: -18.7, lng: 35.5 },
  'International': { lat: 20.0, lng: 0.0 },
};

// ============ ZAI Instance ============
let zaiInstance: any = null;

async function getZAI() {
  if (!zaiInstance) {
    zaiInstance = await ZAI.create();
  }
  return zaiInstance;
}

// ============ Geo-Extraction using LLM ============
async function extractGeoInfo(text: string, title: string, region: string, country: string): Promise<{
  latitude: number | null;
  longitude: number | null;
  geoType: string;
  geojson: GeoJSONGeometry | null;
  seaArea: string;
  subRegion: string;
}> {
  try {
    const zai = await getZAI();
    const prompt = `You are a GIS analyst specializing in maritime geography. Extract geographic information from this maritime notice.

Title: ${title}
Content: ${text.substring(0, 2000)}
Region hint: ${region}
Country hint: ${country}

Return ONLY valid JSON (no markdown) with these fields:
- latitude: number or null (WGS84)
- longitude: number or null (WGS84)
- geoType: "point", "polygon", or "line"
- seaArea: specific sea/ocean name or empty string
- subRegion: specific sub-region name or empty string

If the notice mentions specific coordinates, use them. If it mentions a known sea area or port, estimate approximate coordinates. If no location info, use the region hint for approximate location.`;

    const completion = await zai.chat.completions.create({
      messages: [
        { role: 'assistant', content: 'You are a GIS analyst. Extract geographic information and return ONLY valid JSON.' },
        { role: 'user', content: prompt }
      ],
      thinking: { type: 'disabled' }
    });

    const responseText = completion.choices[0]?.message?.content || '';
    // Extract JSON from response
    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      let geojson: GeoJSONGeometry | null = null;
      
      if (parsed.latitude && parsed.longitude) {
        geojson = {
          type: 'Point',
          coordinates: [parsed.longitude, parsed.latitude]
        };
      }
      
      return {
        latitude: parsed.latitude || null,
        longitude: parsed.longitude || null,
        geoType: parsed.geoType || 'point',
        geojson,
        seaArea: parsed.seaArea || '',
        subRegion: parsed.subRegion || ''
      };
    }
  } catch (e) {
    console.error('Geo extraction error:', e);
  }

  // Fallback: use region/country coords
  const coords = REGION_COORDS[region] || COUNTRY_COORDS[country] || { lat: 20, lng: 0 };
  return {
    latitude: coords.lat,
    longitude: coords.lng,
    geoType: 'point',
    geojson: {
      type: 'Point',
      coordinates: [coords.lng, coords.lat]
    },
    seaArea: region,
    subRegion: ''
  };
}

// ============ Classify Notice Type ============
function classifyNoticeType(title: string, content: string): string {
  const text = (title + ' ' + content).toLowerCase();
  
  if (text.includes('piracy') || text.includes('armed robbery') || text.includes('hijack')) return 'piracy_warning';
  if (text.includes('search and rescue') || text.includes('sar') || text.includes('distress')) return 'search_and_rescue';
  if (text.includes('military exercise') || text.includes('firing practice') || text.includes('gunnery')) return 'military_exercise';
  if (text.includes('weather') || text.includes('cyclone') || text.includes('typhoon') || text.includes('storm') || text.includes('tsunami')) return 'weather_warning';
  if (text.includes('restricted area') || text.includes('prohibited area') || text.includes('exclusion zone')) return 'restricted_area';
  if (text.includes('chart correction') || text.includes('notice to mariners') || text.includes('ntm')) return 'chart_correction';
  if (text.includes('correction') || text.includes('amendment')) return 'correction_notice';
  if (text.includes('environmental') || text.includes('oil spill') || text.includes('pollution') || text.includes('marine pollution')) return 'environmental';
  if (text.includes('navigational warning') || text.includes('navarea') || text.includes('navtex')) return 'navigational_warning';
  if (text.includes('maritime advisory') || text.includes('safety advisory')) return 'maritime_advisory';
  
  return 'navigational_warning';
}

// ============ Determine Severity ============
function determineSeverity(title: string, content: string): string {
  const text = (title + ' ' + content).toLowerCase();
  
  if (text.includes('emergency') || text.includes('urgent') || text.includes('immediate danger') || text.includes('mayday')) return 'emergency';
  if (text.includes('warning') || text.includes('danger') || text.includes('hazard') || text.includes('caution')) return 'warning';
  if (text.includes('advisory') || text.includes('precaution')) return 'advisory';
  
  return 'info';
}

// ============ Extract Keywords ============
function extractKeywords(title: string, content: string): string[] {
  const text = (title + ' ' + content).toLowerCase();
  const keywords: string[] = [];
  
  const keywordPatterns = [
    'piracy', 'armed robbery', 'hijacking', 'storm', 'typhoon', 'cyclone', 'hurricane',
    'tsunami', 'earthquake', 'volcanic', 'oil spill', 'pollution', 'restricted area',
    'military exercise', 'firing', 'navigational warning', 'chart correction',
    'search and rescue', 'distress', 'fog', 'ice', 'heavy weather', 'grounding',
    'collision', 'sinking', 'fire', 'explosion', 'container loss', 'derelict',
    'mine', 'unexploded ordnance', 'submarine', 'cable', 'pipeline',
    'buoy', 'lighthouse', 'light vessel', 'vts', 'port', 'anchorage',
    'channel', 'strait', 'canal', 'traffic separation', 'tss'
  ];
  
  for (const kw of keywordPatterns) {
    if (text.includes(kw)) {
      keywords.push(kw);
    }
  }
  
  return [...new Set(keywords)].slice(0, 10);
}

// ============ Main Agent Run Function (Web Search) ============
async function runAgent(agentConfig: AgentConfig): Promise<MaritimeNoticeResult[]> {
  const zai = await getZAI();
  const results: MaritimeNoticeResult[] = [];
  
  const { keywords, regions, noticeTypes, languages } = agentConfig.searchConfig;
  
  // Build search queries
  const queries = keywords.map(kw => {
    const regionFilter = regions.length > 0 && regions[0] !== 'worldwide' 
      ? ` ${regions[0]} region` : '';
    const year = new Date().getFullYear();
    return `${kw} ${year}${regionFilter} maritime`;
  });

  // Execute searches (limit to avoid rate limiting)
  const uniqueQueries = [...new Set(queries)].slice(0, 3);
  
  for (const query of uniqueQueries) {
    try {
      const searchResults = await zai.functions.invoke('web_search', {
        query: query,
        num: 5,
        recency_days: 30
      });

      if (!Array.isArray(searchResults)) continue;
      
      for (const result of searchResults) {
        try {
          // Read the page content
          const pageResult = await zai.functions.invoke('page_reader', {
            url: result.url
          });

          const pageData = pageResult.data;
          if (!pageData || !pageData.html) continue;
          
          // Clean HTML to text
          const cleanText = pageData.html
            .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
            .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
            .replace(/<[^>]*>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();

          const title = pageData.title || result.name;
          const content = cleanText.substring(0, 5000);
          
          // Classify
          const noticeType = classifyNoticeType(title, content);
          const severity = determineSeverity(title, content);
          const keywords_found = extractKeywords(title, content);
          
          // Extract geo info
          const region = regions[0] || agentConfig.country;
          const geoInfo = await extractGeoInfo(content, title, region, agentConfig.country);
          
          // Determine reference ID from title
          const refMatch = title.match(/\d{4}[\s\-/]\d+|NTM\s*\d+|NM\s*\d+|NAVAREA\s*\w+[\s\-/]\d+|No\.\s*\d+/i);
          const referenceId = refMatch ? refMatch[0].trim() : '';
          
          results.push({
            title: title.substring(0, 500),
            summary: result.snippet || content.substring(0, 300),
            content: content.substring(0, 5000),
            sourceUrl: result.url,
            sourceName: agentConfig.organization,
            referenceId,
            publishedAt: pageData.publishedTime || result.date || null,
            noticeType,
            region,
            country: agentConfig.country,
            seaArea: geoInfo.seaArea,
            severity,
            latitude: geoInfo.latitude,
            longitude: geoInfo.longitude,
            geoType: geoInfo.geoType,
            geojson: geoInfo.geojson,
            keywords: keywords_found,
            confidence: geoInfo.latitude ? 0.75 : 0.45
          });

          console.log(`✓ Fetched: ${title.substring(0, 60)}... [${noticeType}]`);
          
        } catch (pageError) {
          console.error(`✗ Page read failed for ${result.url}:`, pageError);
        }
        
        // Rate limiting delay
        await new Promise(r => setTimeout(r, 1500));
      }
      
    } catch (searchError) {
      console.error(`✗ Search failed for query "${query}":`, searchError);
    }
    
    await new Promise(r => setTimeout(r, 1000));
  }
  
  return results;
}

// ============ PDF List Scraping ============
async function scrapePdfListPage(url: string): Promise<{ title: string; pdfUrls: string[]; metadata: Record<string, string> }> {
  console.log(`📄 Scraping PDF list page: ${url}`);
  
  const zai = await getZAI();
  
  try {
    const pageResult = await zai.functions.invoke('page_reader', {
      url: url
    });

    const pageData = pageResult.data;
    if (!pageData || !pageData.html) {
      console.error('✗ Failed to read PDF list page - no HTML returned');
      return { title: '', pdfUrls: [], metadata: {} };
    }

    const html = pageData.html;
    const pageTitle = pageData.title || '';

    // Extract metadata from the page
    const metadata: Record<string, string> = {
      title: pageTitle,
      url: url,
      scrapedAt: new Date().toISOString()
    };

    // Extract PDF links using multiple regex patterns
    const pdfUrls: string[] = [];
    const seen = new Set<string>();

    // Pattern 1: href with .pdf extension
    const pdfHrefPattern = /href=["']([^"']*\.pdf[^"']*)["']/gi;
    let match;
    while ((match = pdfHrefPattern.exec(html)) !== null) {
      const href = match[1];
      if (!seen.has(href)) {
        seen.add(href);
        // Resolve relative URLs
        let fullUrl = href;
        if (href.startsWith('/')) {
          try {
            const base = new URL(url);
            fullUrl = `${base.protocol}//${base.host}${href}`;
          } catch {
            fullUrl = href;
          }
        } else if (href.startsWith('http')) {
          fullUrl = href;
        } else {
          try {
            fullUrl = new URL(href, url).href;
          } catch {
            fullUrl = href;
          }
        }
        pdfUrls.push(fullUrl);
      }
    }

    // Pattern 2: Kendo Grid data sources - look for download URLs in data attributes or scripts
    // MSA China uses /CorrectionPdf/Download/{guid}?y=2025
    const downloadPattern = /(?:Download|download|pdf|PDF)\/([a-f0-9\-]{8,})/gi;
    while ((match = downloadPattern.exec(html)) !== null) {
      const guid = match[1];
      if (!seen.has(guid)) {
        seen.add(guid);
        // Reconstruct the full URL based on the base
        try {
          const base = new URL(url);
          const constructedUrl = `${base.protocol}//${base.host}/CorrectionPdf/Download/${guid}?y=${new Date().getFullYear()}`;
          pdfUrls.push(constructedUrl);
        } catch {
          pdfUrls.push(`/CorrectionPdf/Download/${guid}?y=${new Date().getFullYear()}`);
        }
      }
    }

    // Pattern 3: Any URL containing "Download" and a GUID-like ID
    const guidDownloadPattern = /["']((?:\/[A-Za-z]+)*\/Download\/[a-f0-9\-]{20,}(?:\?[^"']*)?)["']/gi;
    while ((match = guidDownloadPattern.exec(html)) !== null) {
      const dlUrl = match[1];
      if (!seen.has(dlUrl)) {
        seen.add(dlUrl);
        if (dlUrl.startsWith('/')) {
          try {
            const base = new URL(url);
            pdfUrls.push(`${base.protocol}//${base.host}${dlUrl}`);
          } catch {
            pdfUrls.push(dlUrl);
          }
        } else {
          pdfUrls.push(dlUrl);
        }
      }
    }

    // Pattern 4: JSON data embedded in script tags for Kendo grid data source
    const jsonPatterns = [
      /dataSource[^}]*data\s*:\s*(\[[\s\S]*?\])\s*[,\}]/g,
      /"url"\s*:\s*"([^"]*(?:Download|download|\.pdf)[^"]*)"/g,
      /data\s*:\s*"([^"]*(?:Download|download|\.pdf)[^"]*)"/g
    ];
    
    for (const pattern of jsonPatterns) {
      while ((match = pattern.exec(html)) !== null) {
        const found = match[1] || match[0];
        // Try to extract URLs from this JSON blob
        const innerPdfPattern = /(?:Download|download|\.pdf)[^"']*/g;
        let innerMatch;
        while ((innerMatch = innerPdfPattern.exec(found)) !== null) {
          const innerUrl = innerMatch[0];
          if (!seen.has(innerUrl)) {
            seen.add(innerUrl);
            if (innerUrl.startsWith('/')) {
              try {
                const base = new URL(url);
                pdfUrls.push(`${base.protocol}//${base.host}${innerUrl}`);
              } catch {
                pdfUrls.push(innerUrl);
              }
            } else if (innerUrl.startsWith('http')) {
              pdfUrls.push(innerUrl);
            }
          }
        }
      }
    }

    // Pattern 5: Look for links with Chinese text related to corrections
    const correctionLinkPattern = /href=["']([^"']*(?:Correction|correction)[^"']*)["'][^>]*>[^<]*(?:改正|通告|下载|下载|PDF|pdf)/gi;
    while ((match = correctionLinkPattern.exec(html)) !== null) {
      const href = match[1];
      if (!seen.has(href)) {
        seen.add(href);
        if (href.startsWith('/')) {
          try {
            const base = new URL(url);
            pdfUrls.push(`${base.protocol}//${base.host}${href}`);
          } catch {
            pdfUrls.push(href);
          }
        } else if (href.startsWith('http')) {
          pdfUrls.push(href);
        }
      }
    }

    console.log(`📄 Found ${pdfUrls.length} PDF URLs on page: ${pageTitle}`);

    // Also try to extract any useful text metadata from the page
    // Remove scripts and styles for clean text
    const cleanText = html
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    metadata.pageText = cleanText.substring(0, 3000);

    // Extract year from URL or page
    const yearMatch = url.match(/(?:index|year|=)(\d{4})/i) || pageTitle.match(/(\d{4})/);
    if (yearMatch) {
      metadata.year = yearMatch[1];
    }

    return { title: pageTitle, pdfUrls, metadata };
  } catch (error: any) {
    console.error(`✗ PDF list page scraping failed: ${error.message}`);
    return { title: '', pdfUrls: [], metadata: {} };
  }
}

// ============ PDF Content Extraction via VLM ============
async function extractPdfContent(pdfUrl: string, language: string = 'en'): Promise<PdfExtractionResult | null> {
  console.log(`🔍 Extracting content from PDF: ${pdfUrl.substring(0, 80)}...`);
  
  try {
    const zai = await getZAI();

    const isChinese = language.includes('zh');
    
    const extractionPrompt = isChinese
      ? `你是一个海事文件分析专家。请从这个PDF中提取航海改正通告的结构化数据。

请返回以下JSON格式（不要markdown）：
{
  "title": "通告标题",
  "content": "PDF完整文本内容",
  "referenceId": "通告编号/参考号",
  "publishedAt": "YYYY-MM-DD格式日期",
  "chartNumbers": ["受影响的海图编号列表"],
  "description": "改正内容的简要描述",
  "coordinates": [{"lat": 纬度数字, "lng": 经度数字}]
}

如果文中提到经纬度坐标，请提取。如果没有坐标信息，coordinates返回空数组。
日期尽量从文档内容中提取。chartNumbers提取所有海图编号。`
      : `Extract maritime correction notice data from this PDF document.

Return ONLY valid JSON (no markdown) with these fields:
{
  "title": "notice title",
  "content": "full text content from the PDF",
  "referenceId": "notice number or reference ID",
  "publishedAt": "YYYY-MM-DD format date",
  "chartNumbers": ["list of affected chart numbers"],
  "description": "brief description of what the correction is about",
  "coordinates": [{"lat": latitude_number, "lng": longitude_number}]
}

If coordinates (latitude/longitude) are mentioned anywhere in the document, extract them.
If no coordinates found, return empty array for coordinates.
Extract all chart numbers mentioned. If no date found, use null.`;

    const response = await zai.chat.completions.createVision({
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: extractionPrompt },
            { type: 'file_url', file_url: { url: pdfUrl } }
          ]
        }
      ],
      thinking: { type: 'disabled' }
    });

    const responseText = response.choices[0]?.message?.content || '';
    
    // Parse JSON from response
    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      console.log(`✓ PDF extracted: "${parsed.title || 'untitled'}" [${parsed.referenceId || 'no-ref'}]`);
      
      return {
        title: parsed.title || '',
        content: parsed.content || '',
        referenceId: parsed.referenceId || '',
        publishedAt: parsed.publishedAt || null,
        chartNumbers: parsed.chartNumbers || [],
        description: parsed.description || '',
        coordinates: parsed.coordinates || []
      };
    } else {
      console.warn(`⚠ PDF content response was not valid JSON: ${responseText.substring(0, 200)}`);
      // Return the raw text as content
      return {
        title: '',
        content: responseText,
        referenceId: '',
        publishedAt: null,
        chartNumbers: [],
        description: '',
        coordinates: []
      };
    }
  } catch (error: any) {
    console.error(`✗ PDF extraction failed for ${pdfUrl.substring(0, 60)}: ${error.message}`);
    return null;
  }
}

// ============ Web Page Scraping (for notice.echart.cn etc.) ============
interface WebPageNoticeItem {
  title: string;
  url: string;
  date: string;
  type: string;
  snippet: string;
}

async function scrapeWebPageList(listUrl: string): Promise<WebPageNoticeItem[]> {
  console.log(`🌐 [WebPage] Scraping list page: ${listUrl}`);
  const items: WebPageNoticeItem[] = [];

  try {
    const zai = await getZAI();
    console.log(`🌐 [WebPage] ZAI instance obtained, calling page_reader...`);
    const pageResult = await zai.functions.invoke('page_reader', { url: listUrl });
    console.log(`🌐 [WebPage] page_reader response received`);
    const pageData = pageResult.data;

    if (!pageData || !pageData.html) {
      console.error('✗ Failed to read web page list - no HTML returned');
      return items;
    }

    const html = pageData.html;
    const cleanText = html
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    // Use LLM to extract notice items from the page HTML
    const extractionPrompt = `你是海事文件分析专家。请从这个中国海事电子海图中心(notice.echart.cn)的网页中提取航海通告列表的结构化数据。

页面文本内容：
${cleanText.substring(0, 8000)}

请返回以下JSON格式（不要markdown包裹）：
[
  {
    "title": "通告标题",
    "url": "通告详情页完整URL（如果页面中有链接）",
    "date": "发布日期YYYY-MM-DD",
    "type": "通告类型（correction_notice/navigational_warning/chart_correction等）",
    "snippet": "通告摘要或内容片段"
  }
]

如果没有找到任何通告信息，返回空数组 []。
请尽可能多地提取通告条目，最多20条。
日期尽量从内容中提取，如果没有日期就用null。`;

    const completion = await zai.chat.completions.create({
      messages: [
        { role: 'assistant', content: '你是海事文件分析专家，从网页中提取结构化通告数据。只返回JSON。' },
        { role: 'user', content: extractionPrompt }
      ],
      thinking: { type: 'disabled' }
    });

    const responseText = completion.choices[0]?.message?.content || '';
    const jsonMatch = responseText.match(/\[[\s\S]*\]/);

    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item.title) {
            items.push({
              title: String(item.title).substring(0, 500),
              url: String(item.url || ''),
              date: String(item.date || ''),
              type: String(item.type || 'navigational_warning'),
              snippet: String(item.snippet || item.title || '')
            });
          }
        }
      }
    }

    console.log(`🌐 Extracted ${items.length} notice items from list page`);
  } catch (error: any) {
    console.error(`✗ Web page list scraping failed: ${error.message}`);
  }

  return items;
}

async function extractWebPageDetail(pageUrl: string, language: string = 'zh'): Promise<PdfExtractionResult | null> {
  console.log(`🌐 [WebPage] Extracting detail from: ${pageUrl.substring(0, 80)}...`);

  try {
    const zai = await getZAI();
    const isChinese = language.includes('zh');

    const detailPrompt = isChinese
      ? `你是海事文件分析专家。请从这个页面中提取航海通告的结构化数据。

请返回JSON格式（不要markdown）：
{
  "title": "通告标题",
  "content": "通告完整内容",
  "referenceId": "通告编号",
  "publishedAt": "YYYY-MM-DD",
  "noticeType": "correction_notice/navigational_warning/chart_correction/...",
  "description": "内容摘要",
  "seaArea": "涉及海域",
  "chartNumbers": ["海图编号列表"],
  "coordinates": [{"lat": 纬度, "lng": 经度}]
}

如果文中提到经纬度坐标，请提取。如果没有坐标信息，coordinates返回空数组。
chartNumbers提取所有海图编号。`
      : `Extract maritime notice structured data from this web page.

Return ONLY valid JSON (no markdown):
{
  "title": "notice title",
  "content": "full notice content",
  "referenceId": "notice reference ID",
  "publishedAt": "YYYY-MM-DD",
  "noticeType": "correction_notice/navigational_warning/chart_correction/...",
  "description": "content summary",
  "seaArea": "sea area name",
  "chartNumbers": ["chart numbers list"],
  "coordinates": [{"lat": latitude, "lng": longitude}]
}`;

    const pageResult = await zai.functions.invoke('page_reader', { url: pageUrl });
    const pageData = pageResult.data;

    if (!pageData || !pageData.html) {
      console.warn(`⚠ No HTML returned for detail page: ${pageUrl}`);
      return null;
    }

    const html = pageData.html;
    const cleanText = html
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    // First try: extract from image attachments if any (VLM)
    const imgUrls: string[] = [];
    const imgPattern = /(?:src|href)=["']([^"']*(?:\.(?:png|jpg|jpeg|gif|bmp|webp))(?:[^"']*)?)["']/gi;
    let imgMatch;
    while ((imgMatch = imgPattern.exec(html)) !== null) {
      let imgUrl = imgMatch[1];
      if (imgUrl.startsWith('//')) imgUrl = 'https:' + imgUrl;
      else if (imgUrl.startsWith('/')) {
        try { imgUrl = new URL(imgUrl, pageUrl).href; } catch { /* skip */ }
      }
      if (imgUrl.startsWith('http')) imgUrls.push(imgUrl);
    }

    // Use LLM to parse the text content
    const completion = await zai.chat.completions.create({
      messages: [
        { role: 'assistant', content: '你是海事文件分析专家，从网页文本中提取结构化通告数据。只返回JSON。' },
        { role: 'user', content: `${detailPrompt}\n\n页面文本内容：\n${cleanText.substring(0, 6000)}` }
      ],
      thinking: { type: 'disabled' }
    });

    const responseText = completion.choices[0]?.message?.content || '';
    const jsonMatch = responseText.match(/\{[\s\S]*\}/);

    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      console.log(`✓ Detail extracted: "${parsed.title || 'untitled'}" [${parsed.referenceId || 'no-ref'}]`);

      // If there are images, try VLM extraction for additional coordinate/geo data
      if (imgUrls.length > 0 && isChinese) {
        try {
          const mainImgUrl = imgUrls[0];
          console.log(`🖼 [WebPage] VLM analyzing image: ${mainImgUrl.substring(0, 80)}...`);

          const imgPrompt = `分析这张海事海图改正示意图。提取以下信息并以JSON格式返回（不要markdown）：
{
  "description": "图片描述",
  "coordinates": [{"lat": 纬度数字, "lng": 经度数字}],
  "seaArea": "涉及海域",
  "chartNumbers": ["海图编号"]
}
如果图片中包含海图改正标记、浮标位置、航标变化等信息，请详细描述。`;

          const visionResponse = await zai.chat.completions.createVision({
            messages: [{
              role: 'user',
              content: [
                { type: 'text', text: imgPrompt },
                { type: 'file_url', file_url: { url: mainImgUrl } }
              ]
            }],
            thinking: { type: 'disabled' }
          });

          const visionText = visionResponse.choices[0]?.message?.content || '';
          const visionJsonMatch = visionText.match(/\{[\s\S]*\}/);
          if (visionJsonMatch) {
            const visionParsed = JSON.parse(visionJsonMatch[0]);
            // Merge VLM extracted coordinates if the text parse didn't find any
            if ((!parsed.coordinates || parsed.coordinates.length === 0) && visionParsed.coordinates && visionParsed.coordinates.length > 0) {
              parsed.coordinates = visionParsed.coordinates;
              parsed._hasImageCoords = true;
            }
            if ((!parsed.chartNumbers || parsed.chartNumbers.length === 0) && visionParsed.chartNumbers) {
              parsed.chartNumbers = visionParsed.chartNumbers;
            }
            if (!parsed.seaArea && visionParsed.seaArea) {
              parsed.seaArea = visionParsed.seaArea;
            }
            parsed._imageDescription = visionParsed.description || '';
            console.log(`🖼 VLM extracted: ${visionParsed.coordinates?.length || 0} coords, ${visionParsed.chartNumbers?.length || 0} charts`);
          }
        } catch (imgError: any) {
          console.error(`⚠ VLM image analysis failed: ${imgError.message}`);
        }
      }

      return {
        title: parsed.title || '',
        content: parsed.content || '',
        referenceId: parsed.referenceId || '',
        publishedAt: parsed.publishedAt || null,
        chartNumbers: parsed.chartNumbers || [],
        description: parsed.description || '',
        coordinates: parsed.coordinates || []
      };
    }

    // Fallback: return raw text as content
    console.warn(`⚠ Detail page response not valid JSON: ${responseText.substring(0, 200)}`);
    return {
      title: pageData.title || '',
      content: cleanText.substring(0, 5000),
      referenceId: '',
      publishedAt: null,
      chartNumbers: [],
      description: cleanText.substring(0, 300),
      coordinates: []
    };
  } catch (error: any) {
    console.error(`✗ Web page detail extraction failed: ${error.message}`);
    return null;
  }
}

async function runWebPageAgent(config: AgentConfig & { baseUrl: string }): Promise<MaritimeNoticeResult[]> {
  const results: MaritimeNoticeResult[] = [];

  const { regions, languages } = config.searchConfig;
  const primaryLanguage = languages[0] || 'zh';
  const primaryRegion = regions[0] || config.country;
  const listUrl = (config as any)._listUrl || config.baseUrl;

  // Step 1: Scrape the list page
  console.log(`\n🌐 [WebPage Agent] Scraping list: ${listUrl}`);
  const noticeItems = await scrapeWebPageList(listUrl);

  if (noticeItems.length === 0) {
    console.log(`🌐 [WebPage Agent] No notice items found on list page. Trying direct page analysis...`);
    // Fallback: analyze the list page itself as a single notice
    try {
      const extracted = await extractWebPageDetail(listUrl, primaryLanguage);
      if (extracted) {
        const title = extracted.title || `WebPage from ${config.name}`;
        const content = extracted.content || '';
        const noticeType = extracted.referenceId ? classifyNoticeType(title, content) : 'navigational_warning';
        const severity = determineSeverity(title, content);
        const keywords_found = extractKeywords(title, content);
        const geoInfo = await extractGeoInfo(content, title, primaryRegion, config.country);

        let latitude: number | null = geoInfo.latitude;
        let longitude: number | null = geoInfo.longitude;
        let geojson: GeoJSONGeometry | null = geoInfo.geojson;
        let confidence = geoInfo.latitude ? 0.7 : 0.35;

        if (extracted.coordinates && extracted.coordinates.length > 0) {
          const coord = extracted.coordinates[0];
          latitude = coord.lat;
          longitude = coord.lng;
          geojson = { type: 'Point', coordinates: [coord.lng, coord.lat] };
          confidence = 0.85;
        }

        results.push({
          title: title.substring(0, 500),
          summary: extracted.description || content.substring(0, 300),
          content: content.substring(0, 5000),
          sourceUrl: listUrl,
          sourceName: config.organization,
          referenceId: extracted.referenceId || '',
          publishedAt: extracted.publishedAt || null,
          noticeType,
          region: primaryRegion,
          country: config.country,
          seaArea: geoInfo.seaArea || extracted.description?.match(/(南海|东海|黄海|渤海|台湾海峡|太平洋|印度洋)/)?.[1] || '',
          severity,
          latitude,
          longitude,
          geoType: 'point',
          geojson,
          keywords: keywords_found,
          confidence
        });
      }
    } catch (fallbackErr: any) {
      console.error(`✗ Fallback analysis failed: ${fallbackErr.message}`);
    }
    return results;
  }

  // Step 2: For each notice item, try to get detail page
  const itemsToProcess = noticeItems.slice(0, 5);
  console.log(`🌐 [WebPage Agent] Processing ${itemsToProcess.length} notice items...`);

  for (let i = 0; i < itemsToProcess.length; i++) {
    const item = itemsToProcess[i];
    console.log(`🌐 [WebPage Agent] Item ${i + 1}/${itemsToProcess.length}: ${item.title.substring(0, 60)}...`);

    try {
      let extracted: PdfExtractionResult | null = null;

      // Try to fetch detail page if we have a valid URL
      if (item.url && (item.url.startsWith('http') || item.url.startsWith('/'))) {
        let detailUrl = item.url;
        if (item.url.startsWith('/')) {
          try {
            detailUrl = new URL(item.url, listUrl).href;
          } catch {
            detailUrl = item.url;
          }
        }
        extracted = await extractWebPageDetail(detailUrl, primaryLanguage);
      }

      // If detail page extraction failed, create notice from list item info
      const title = extracted?.title || item.title;
      const content = extracted?.content || item.snippet || item.title;
      const description = extracted?.description || item.snippet || '';

      const noticeType = classifyNoticeType(title, content);
      const severity = determineSeverity(title, content);
      const keywords_found = extractKeywords(title, content);
      const geoInfo = await extractGeoInfo(content, title, primaryRegion, config.country);

      let latitude: number | null = geoInfo.latitude;
      let longitude: number | null = geoInfo.longitude;
      let geojson: GeoJSONGeometry | null = geoInfo.geojson;
      let confidence = geoInfo.latitude ? 0.7 : 0.4;

      // Use extracted coordinates if available
      if (extracted?.coordinates && extracted.coordinates.length > 0) {
        const coord = extracted.coordinates[0];
        latitude = coord.lat;
        longitude = coord.lng;
        geojson = { type: 'Point', coordinates: [coord.lng, coord.lat] };
        confidence = 0.9;
      }

      // Determine reference ID
      const refId = extracted?.referenceId || title.match(/\d{4}[\s\-\/]?\d+|第\d+号|No\.?\s*\d+/i)?.[0]?.trim() || '';

      // Extract sea area from content (Chinese sea areas)
      const seaAreaMatch = (title + ' ' + content).match(/(南海|东海|黄海|渤海|台湾海峡|北部湾|琼州海峡|太平洋|印度洋|渤海海峡)/);
      const seaArea = geoInfo.seaArea || seaAreaMatch?.[1] || '';

      // Determine published date
      const publishedAt = extracted?.publishedAt || (item.date && item.date !== 'null' ? item.date : null);

      const sourceUrl = (extracted && item.url) ? (
        item.url.startsWith('http') ? item.url : new URL(item.url.startsWith('/') ? item.url : '/' + item.url, listUrl).href
      ) : listUrl;

      results.push({
        title: title.substring(0, 500),
        summary: description || content.substring(0, 300),
        content: content.substring(0, 5000),
        sourceUrl,
        sourceName: config.organization,
        referenceId: refId,
        publishedAt,
        noticeType,
        region: primaryRegion,
        country: config.country,
        seaArea,
        severity,
        latitude,
        longitude,
        geoType: 'point',
        geojson,
        keywords: keywords_found,
        confidence
      });

      console.log(`✓ WebPage item: "${title.substring(0, 60)}" [${noticeType}] confidence=${confidence.toFixed(2)}`);
    } catch (itemError: any) {
      console.error(`✗ WebPage item ${i + 1} failed: ${itemError.message}`);
    }

    // Rate limiting delay between items
    await new Promise(r => setTimeout(r, 2000));
  }

  return results;
}

// ============ PDF Agent Runner ============
async function runPdfAgent(config: AgentConfig & { baseUrl: string }): Promise<MaritimeNoticeResult[]> {
  const results: MaritimeNoticeResult[] = [];
  
  // Step 1: Scrape the PDF list page
  console.log(`\n📄 [PDF Agent] Scraping list page: ${config.baseUrl}`);
  const listResult = await scrapePdfListPage(config.baseUrl);
  
  let pdfUrls = listResult.pdfUrls;
  const { regions, languages } = config.searchConfig;
  const primaryLanguage = languages[0] || 'en';
  const primaryRegion = regions[0] || config.country;
  
  // If no PDF URLs found from scraping, try web search as fallback
  if (pdfUrls.length === 0) {
    console.log(`📄 [PDF Agent] No direct PDF URLs found. Falling back to web search...`);
    const zai = await getZAI();
    
    // Search for PDF files from the source
    const searchQueries = config.searchConfig.keywords.map(kw => {
      return `${kw} ${config.organization} filetype:pdf ${new Date().getFullYear()}`;
    }).slice(0, 2);
    
    for (const query of searchQueries) {
      try {
        const searchResults = await zai.functions.invoke('web_search', {
          query: query,
          num: 5
        });
        
        if (Array.isArray(searchResults)) {
          for (const result of searchResults) {
            if (result.url && (result.url.includes('.pdf') || result.url.toLowerCase().includes('download'))) {
              pdfUrls.push(result.url);
            }
          }
        }
      } catch (e) {
        console.error(`✗ Fallback search failed:`, e);
      }
    }
  }
  
  if (pdfUrls.length === 0) {
    console.log(`📄 [PDF Agent] No PDF URLs found at all. Returning empty results.`);
    // Still return a placeholder result based on the page text if available
    if (listResult.metadata.pageText) {
      const pageText = listResult.metadata.pageText;
      const noticeType = classifyNoticeType(listResult.title, pageText);
      const severity = determineSeverity(listResult.title, pageText);
      const keywords_found = extractKeywords(listResult.title, pageText);
      const geoInfo = await extractGeoInfo(pageText, listResult.title, primaryRegion, config.country);
      
      results.push({
        title: listResult.title || `PDF listing from ${config.name}`,
        summary: pageText.substring(0, 300),
        content: pageText.substring(0, 5000),
        sourceUrl: config.baseUrl,
        sourceName: config.organization,
        referenceId: '',
        publishedAt: listResult.metadata.year ? `${listResult.metadata.year}-01-01` : null,
        noticeType,
        region: primaryRegion,
        country: config.country,
        seaArea: geoInfo.seaArea,
        severity,
        latitude: geoInfo.latitude,
        longitude: geoInfo.longitude,
        geoType: geoInfo.geoType,
        geojson: geoInfo.geojson,
        keywords: keywords_found,
        confidence: 0.3
      });
    }
    return results;
  }
  
  console.log(`📄 [PDF Agent] Found ${pdfUrls.length} PDF URLs. Processing up to 5...`);
  
  // Step 2: Extract content from each PDF (limit to 5 to avoid rate limits)
  const pdfsToProcess = pdfUrls.slice(0, 5);
  
  for (let i = 0; i < pdfsToProcess.length; i++) {
    const pdfUrl = pdfsToProcess[i];
    console.log(`📄 [PDF Agent] Processing PDF ${i + 1}/${pdfsToProcess.length}: ${pdfUrl.substring(0, 80)}...`);
    
    try {
      // Extract content via VLM
      const extracted = await extractPdfContent(pdfUrl, primaryLanguage);
      
      if (!extracted) {
        console.log(`✗ Failed to extract content from PDF ${i + 1}`);
        continue;
      }
      
      const title = extracted.title || `PDF Notice ${i + 1}`;
      const content = extracted.content || '';
      const description = extracted.description || '';
      
      // Classify notice type
      const noticeType = classifyNoticeType(title, content);
      const severity = determineSeverity(title, content);
      const keywords_found = extractKeywords(title, content);
      
      // Extract geo info from content
      const geoInfo = await extractGeoInfo(content, title, primaryRegion, config.country);
      
      // Use extracted coordinates if available
      let latitude: number | null = geoInfo.latitude;
      let longitude: number | null = geoInfo.longitude;
      let geojson: GeoJSONGeometry | null = geoInfo.geojson;
      let confidence = geoInfo.latitude ? 0.75 : 0.45;
      
      if (extracted.coordinates && extracted.coordinates.length > 0) {
        const coord = extracted.coordinates[0];
        latitude = coord.lat;
        longitude = coord.lng;
        geojson = {
          type: 'Point',
          coordinates: [coord.lng, coord.lat]
        };
        confidence = 0.9; // High confidence when we have direct coordinates from PDF
      }
      
      results.push({
        title: title.substring(0, 500),
        summary: description || content.substring(0, 300),
        content: content.substring(0, 5000),
        sourceUrl: pdfUrl,
        sourceName: config.organization,
        referenceId: extracted.referenceId || '',
        publishedAt: extracted.publishedAt || null,
        noticeType,
        region: primaryRegion,
        country: config.country,
        seaArea: geoInfo.seaArea,
        severity,
        latitude,
        longitude,
        geoType: 'point',
        geojson,
        keywords: keywords_found,
        confidence
      });
      
      console.log(`✓ PDF processed: "${title.substring(0, 60)}" [${noticeType}] confidence=${confidence.toFixed(2)}`);
      
    } catch (pdfError: any) {
      console.error(`✗ PDF processing error for ${pdfUrl.substring(0, 60)}: ${pdfError.message}`);
    }
    
    // Rate limiting delay between PDFs (5-15 seconds per PDF, add buffer)
    await new Promise(r => setTimeout(r, 3000));
  }
  
  return results;
}

// ============ Source Parser Implementations ============

const echartCnParser: SourceParser = {
  name: 'EchartCnParser',
  supportedTypes: ['echart_cn', 'web_page'],

  async parse(config) {
    const startTime = Date.now();
    const notices: MaritimeNoticeResult[] = [];
    const errors: string[] = [];
    let linksToProcessCount = 0;

    const zai = await getZAI();
    const baseUrl = config.baseUrl || 'https://notice.echart.cn/web/';

    try {
      // Step 1: Scrape the list page
      console.log(`🇨🇳 [EchartCn] Scraping list page: ${baseUrl}`);
      const pageResult = await zai.functions.invoke('page_reader', { url: baseUrl });
      const pageData = pageResult.data;

      if (!pageData || !pageData.html) {
        throw new Error('Failed to read echart.cn list page');
      }

      const html = pageData.html;

      // Step 2: Extract notice links from the page
      const noticeLinks: { title: string; url: string; date: string }[] = [];

      // Pattern: extract links that look like notice entries
      const linkPattern = /href=["']([^"']*(?:notice|detail|web)[^"']*)["'][^>]*>([^<]+)/gi;
      let match;
      while ((match = linkPattern.exec(html)) !== null) {
        let url = match[1];
        const title = match[2].trim();
        if (url.startsWith('/')) {
          try { url = new URL(url, baseUrl).href; } catch { url = url; }
        } else if (!url.startsWith('http')) {
          try { url = new URL(url, baseUrl).href; } catch { url = url; }
        }
        if (title.length > 3 && title.length < 200) {
          noticeLinks.push({ title, url, date: '' });
        }
      }

      // Step 3: Visit each detail page (limit to 5)
      const linksToProcess = noticeLinks.slice(0, 5);
      linksToProcessCount = linksToProcess.length;
      console.log(`🇨🇳 [EchartCn] Found ${noticeLinks.length} links, processing ${linksToProcess.length}`);

      for (let i = 0; i < linksToProcess.length; i++) {
        const link = linksToProcess[i];
        console.log(`🇨🇳 [EchartCn] Processing ${i + 1}/${linksToProcess.length}: ${link.title.substring(0, 50)}...`);

        try {
          // Get detail page content
          const detailResult = await zai.functions.invoke('page_reader', { url: link.url });
          const detailData = detailResult.data;

          if (!detailData || !detailData.html) {
            errors.push(`Failed to read detail page: ${link.url}`);
            continue;
          }

          // Extract text content
          const detailHtml = detailData.html;
          const cleanText = detailHtml
            .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
            .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
            .replace(/<[^>]*>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();

          // Extract image URLs for VLM analysis
          const imgUrls: string[] = [];
          const imgPattern = /src=["']([^"']*\.(?:jpg|jpeg|png|gif|webp))["']/gi;
          let imgMatch;
          while ((imgMatch = imgPattern.exec(detailHtml)) !== null) {
            let imgUrl = imgMatch[1];
            if (imgUrl.startsWith('/')) {
              try { imgUrl = new URL(imgUrl, link.url).href; } catch { /* keep */ }
            } else if (!imgUrl.startsWith('http')) {
              try { imgUrl = new URL(imgUrl, link.url).href; } catch { /* keep */ }
            }
            imgUrls.push(imgUrl);
          }

          // Use VLM to analyze the FIRST image (chart correction diagram) for GIS data
          let geoInfo = { latitude: null as number | null, longitude: null as number | null, seaArea: '', subRegion: '', geoType: 'point' as string, geojson: null as GeoJSONGeometry | null };
          let vlmExtractedData: { chartNumbers: string[]; coordinates: { lat: number; lng: number }[]; description: string; seaArea?: string } | null = null;

          if (imgUrls.length > 0) {
            console.log(`🇨🇳 [EchartCn] Found ${imgUrls.length} images, analyzing first with VLM...`);
            try {
              const visionResponse = await zai.chat.completions.createVision({
                messages: [{
                  role: 'user',
                  content: [
                    { type: 'text', text: `你是海事海图分析专家。请分析这张中国电子海图改正示意图，提取GIS数据。\n\n返回JSON格式（不要markdown）：\n{\n  "chartNumbers": ["受影响的海图编号列表"],\n  "description": "改正内容的简要描述",\n  "coordinates": [{"lat": 纬度数字, "lng": 经度数字}],\n  "seaArea": "所在海域名称"\n}\n\n如果没有坐标信息，coordinates返回空数组。` },
                    { type: 'file_url', file_url: { url: imgUrls[0] } }
                  ]
                }],
                thinking: { type: 'disabled' }
              });

              const visionText = visionResponse.choices[0]?.message?.content || '';
              const jsonMatch = visionText.match(/\{[\s\S]*\}/);
              if (jsonMatch) {
                const parsed = JSON.parse(jsonMatch[0]);
                vlmExtractedData = parsed;
                console.log(`🇨🇳 [EchartCn] VLM extracted: ${parsed.description || 'no desc'}, charts: ${parsed.chartNumbers?.length || 0}`);
              }
            } catch (imgErr: any) {
              console.error(`🇨🇳 [EchartCn] VLM analysis failed:`, imgErr.message);
            }
          }

          // Use LLM to extract geo info from text if VLM didn't find coordinates
          if (!vlmExtractedData?.coordinates?.length) {
            geoInfo = await extractGeoInfo(cleanText.substring(0, 3000), link.title, config.searchConfig.regions?.[0] || '', config.country);
          } else {
            const coord = vlmExtractedData.coordinates[0];
            geoInfo.latitude = coord.lat;
            geoInfo.longitude = coord.lng;
            geoInfo.geoType = 'point';
            geoInfo.geojson = { type: 'Point', coordinates: [coord.lng, coord.lat] };
            if (vlmExtractedData.seaArea) geoInfo.seaArea = vlmExtractedData.seaArea;
          }

          // Build the notice
          const noticeType = classifyNoticeType(link.title, cleanText);
          const severity = determineSeverity(link.title, cleanText);
          const keywords = extractKeywords(link.title, cleanText);

          notices.push({
            title: link.title.substring(0, 500),
            summary: vlmExtractedData?.description || cleanText.substring(0, 300),
            content: cleanText.substring(0, 5000),
            sourceUrl: link.url,
            sourceName: config.organization || '中国海事局(echart.cn)',
            referenceId: '',
            publishedAt: null,
            noticeType,
            region: config.searchConfig.regions?.[0] || config.country,
            country: config.country || '中国',
            seaArea: geoInfo.seaArea,
            severity,
            latitude: geoInfo.latitude,
            longitude: geoInfo.longitude,
            geoType: geoInfo.geoType,
            geojson: geoInfo.geojson,
            keywords,
            confidence: geoInfo.latitude ? 0.85 : 0.5,
          });

          console.log(`✅ [EchartCn] Parsed: "${link.title.substring(0, 40)}..."`);

        } catch (err: any) {
          errors.push(`Detail parse error for ${link.url}: ${err.message}`);
        }

        await new Promise(r => setTimeout(r, 3000)); // Rate limiting
      }

    } catch (err: any) {
      errors.push(`List page error: ${err.message}`);
    }

    return {
      notices,
      errors,
      metadata: {
        sourceType: 'echart_cn',
        parserName: 'EchartCnParser',
        totalProcessed: linksToProcessCount,
        successCount: notices.length,
        errorCount: errors.length,
        elapsedMs: Date.now() - startTime,
      }
    };
  }
};

const noaaParser: SourceParser = {
  name: 'NoaaParser',
  supportedTypes: ['noaa', 'web_search'],

  async parse(config) {
    const startTime = Date.now();
    const notices: MaritimeNoticeResult[] = [];
    const errors: string[] = [];

    const zai = await getZAI();

    // Use web search to find recent NOAA notices
    const searchQueries = [
      `site:navcenter.noaa.gov navigation warning ${new Date().getFullYear()}`,
      `NOAA Notice to Mariners weekly ${new Date().getFullYear()}`,
    ].slice(0, 2);

    for (const query of searchQueries) {
      try {
        console.log(`🇺🇸 [NOAA] Searching: ${query}`);
        const searchResults = await zai.functions.invoke('web_search', {
          query, num: 5, recency_days: 30
        });

        if (!Array.isArray(searchResults)) continue;

        for (const result of searchResults) {
          if (!result.url?.includes('noaa') && !result.url?.includes('navcenter')) continue;

          try {
            console.log(`🇺🇸 [NOAA] Reading: ${result.url.substring(0, 80)}`);
            const pageResult = await zai.functions.invoke('page_reader', { url: result.url });
            const pageData = pageResult.data;

            if (!pageData?.html) continue;

            const cleanText = pageData.html
              .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
              .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
              .replace(/<[^>]*>/g, ' ')
              .replace(/\s+/g, ' ')
              .trim();

            const title = pageData.title || result.name;
            const noticeType = classifyNoticeType(title, cleanText);
            const severity = determineSeverity(title, cleanText);
            const keywords = extractKeywords(title, cleanText);
            const geoInfo = await extractGeoInfo(cleanText.substring(0, 3000), title, 'North America', 'United States');

            notices.push({
              title: title.substring(0, 500),
              summary: result.snippet || cleanText.substring(0, 300),
              content: cleanText.substring(0, 5000),
              sourceUrl: result.url,
              sourceName: config.organization || 'NOAA',
              referenceId: '',
              publishedAt: pageData.publishedTime || null,
              noticeType,
              region: 'North America',
              country: 'United States',
              seaArea: geoInfo.seaArea,
              severity,
              latitude: geoInfo.latitude,
              longitude: geoInfo.longitude,
              geoType: geoInfo.geoType,
              geojson: geoInfo.geojson,
              keywords,
              confidence: geoInfo.latitude ? 0.8 : 0.4,
            });

            console.log(`✅ [NOAA] Parsed: "${title.substring(0, 50)}"`);

          } catch (err: any) {
            errors.push(`NOAA page read error: ${err.message}`);
          }

          await new Promise(r => setTimeout(r, 2000));
        }
      } catch (err: any) {
        errors.push(`NOAA search error: ${err.message}`);
      }

      await new Promise(r => setTimeout(r, 1000));
    }

    return {
      notices,
      errors,
      metadata: {
        sourceType: 'noaa',
        parserName: 'NoaaParser',
        totalProcessed: searchQueries.length,
        successCount: notices.length,
        errorCount: errors.length,
        elapsedMs: Date.now() - startTime,
      }
    };
  }
};

// ============ Parser Registry ============
const PARSER_REGISTRY: Record<string, SourceParser> = {
  echart_cn: echartCnParser,
  noaa: noaaParser,
  pdf_list: {
    name: 'PdfListParser',
    supportedTypes: ['pdf_list'],
    async parse(config) {
      const startTime = Date.now();
      const results = await runPdfAgent(config);
      return {
        notices: results,
        errors: [],
        metadata: {
          sourceType: 'pdf_list',
          parserName: 'PdfListParser',
          totalProcessed: results.length,
          successCount: results.length,
          errorCount: 0,
          elapsedMs: Date.now() - startTime,
        }
      };
    }
  },
  web_search: {
    name: 'WebSearchParser',
    supportedTypes: ['web_search'],
    async parse(config) {
      const startTime = Date.now();
      const results = await runAgent(config);
      return {
        notices: results,
        errors: [],
        metadata: {
          sourceType: 'web_search',
          parserName: 'WebSearchParser',
          totalProcessed: results.length,
          successCount: results.length,
          errorCount: 0,
          elapsedMs: Date.now() - startTime,
        }
      };
    }
  },
};

// ============ Scheduler ============

interface SchedulerEntry {
  sourceId: string;
  sourceName: string;
  sourceType: string;
  intervalMs: number;
  timer: ReturnType<typeof setInterval> | null;
  nextRunAt: Date | null;
  lastRunAt: Date | null;
}

const schedulerEntries: Map<string, SchedulerEntry> = new Map();
let schedulerInitialized = false;

/** Parse a simple interval string like '6h', '30m', '1d' into milliseconds */
function parseInterval(interval: string): number | null {
  const match = interval.trim().match(/^(\d+(?:\.\d+)?)\s*(h|m|s|d)$/i);
  if (!match) return null;
  const value = parseFloat(match[1]);
  const unit = match[2].toLowerCase();
  switch (unit) {
    case 's': return value * 1000;
    case 'm': return value * 60 * 1000;
    case 'h': return value * 60 * 60 * 1000;
    case 'd': return value * 24 * 60 * 60 * 1000;
    default: return null;
  }
}

/** Stop all scheduler timers */
function stopAllTimers() {
  for (const [sourceId, entry] of schedulerEntries.entries()) {
    if (entry.timer) {
      clearInterval(entry.timer);
      entry.timer = null;
      console.log(`⏹ Stopped timer for source: ${entry.sourceName} (${sourceId})`);
    }
  }
  schedulerEntries.clear();
}

/** Execute a scheduled crawl for a single source */
async function executeScheduledCrawl(sourceId: string, triggeredBy: string) {
  const entry = schedulerEntries.get(sourceId);
  if (!entry) return;

  console.log(`\n⏰ [Scheduler] Running scheduled crawl for: ${entry.sourceName} (${sourceId}) [${triggeredBy}]`);
  entry.lastRunAt = new Date();

  // Find the predefined source config
  const predefinedSource = MARITIME_SOURCES[sourceId];
  if (!predefinedSource) {
    console.error(`[Scheduler] Source ${sourceId} not found in predefined sources`);
    return;
  }

  try {
    // Create crawl log entry
    const crawlLog = await db.crawlLog.create({
      data: {
        sourceId,
        sourceName: predefinedSource.name,
        sourceType: predefinedSource.sourceType,
        status: 'running',
        triggeredBy,
      },
    });

    const startTime = Date.now();
    const parser = PARSER_REGISTRY[predefinedSource.sourceType];
    const baseUrl = predefinedSource._baseUrl || predefinedSource.baseUrl || '';
    const config = { ...predefinedSource, baseUrl: baseUrl || '' };

    let parseResult: SourceParseResult;
    if (parser) {
      parseResult = await parser.parse(config);
    } else {
      let notices: MaritimeNoticeResult[];
      if (predefinedSource.sourceType === 'pdf_list' && baseUrl) {
        notices = await runPdfAgent(config);
      } else if (predefinedSource.sourceType === 'web_page' && baseUrl) {
        notices = await runWebPageAgent(config);
      } else {
        notices = await runAgent(predefinedSource);
      }
      parseResult = {
        notices,
        errors: [],
        metadata: {
          sourceType: predefinedSource.sourceType,
          parserName: 'FallbackHandler',
          totalProcessed: notices.length,
          successCount: notices.length,
          errorCount: 0,
          elapsedMs: Date.now() - startTime,
        },
      };
    }

    const elapsed = Date.now() - startTime;

    // Update crawl log
    await db.crawlLog.update({
      where: { id: crawlLog.id },
      data: {
        status: parseResult.errors.length > 0 ? 'success' : 'success',
        noticeCount: parseResult.notices.length,
        errorCount: parseResult.errors.length,
        errors: JSON.stringify(parseResult.errors),
        parserUsed: parseResult.metadata.parserName,
        elapsedMs: elapsed,
        finishedAt: new Date(),
      },
    });

    // Update DataSource lastCrawlAt and noticeCount if the source exists in DB
    try {
      await db.dataSource.update({
        where: { id: sourceId },
        data: {
          lastCrawlAt: new Date(),
          noticeCount: { increment: parseResult.notices.length },
        },
      }).catch(() => { /* source may not exist in DB */ });
    } catch { /* ignore */ }

    console.log(`✅ [Scheduler] Crawl completed for ${predefinedSource.name}: ${parseResult.notices.length} notices in ${(elapsed / 1000).toFixed(1)}s`);
  } catch (error: any) {
    console.error(`❌ [Scheduler] Crawl failed for ${entry.sourceName}: ${error.message}`);
    // Update crawl log to failed
    try {
      await db.crawlLog.updateMany({
        where: { sourceId, status: 'running' },
        data: {
          status: 'failed',
          errors: JSON.stringify([error.message]),
          finishedAt: new Date(),
        },
      });
    } catch { /* ignore */ }
  }
}

/** Load scheduled sources from database and predefined sources, start timers */
async function initializeScheduler() {
  if (schedulerInitialized) return;
  schedulerInitialized = true;

  console.log('\n🕐 Initializing crawl scheduler...');
  stopAllTimers();

  let dbSourceCount = 0;

  // Load enabled DataSources from DB that have schedules
  try {
    const dbSources = await db.dataSource.findMany({
      where: { enabled: true },
    });

    for (const source of dbSources) {
      const interval = source.crawlInterval || source.schedule;
      if (!interval) continue;

      const intervalMs = parseInterval(interval);
      if (!intervalMs) {
        console.log(`⚠ Skipping ${source.name}: invalid interval "${interval}"`);
        continue;
      }

      // Start timer
      const timer = setInterval(() => {
        executeScheduledCrawl(source.id, 'scheduled').catch(() => {});
      }, intervalMs);

      const nextRun = new Date(Date.now() + intervalMs);
      schedulerEntries.set(source.id, {
        sourceId: source.id,
        sourceName: source.name,
        sourceType: source.sourceType,
        intervalMs,
        timer,
        nextRunAt: nextRun,
        lastRunAt: source.lastCrawlAt || null,
      });

      dbSourceCount++;
      console.log(`  ✅ DB source: ${source.name} — interval: ${interval} (${Math.round(intervalMs / 60000)}min)`);
    }
  } catch (dbErr: any) {
    console.error(`⚠ Failed to load DB sources for scheduler: ${dbErr.message}`);
  }

  console.log(`🕐 Scheduler initialized: ${schedulerEntries.size} sources (${dbSourceCount} from DB)`);
}

// ============ API Routes ============

// Get all predefined sources
app.get('/api/sources', (c) => {
  return c.json({
    success: true,
    sources: MARITIME_SOURCES
  });
});

// Get single source
app.get('/api/sources/:id', (c) => {
  const id = c.req.param('id');
  const source = MARITIME_SOURCES[id];
  if (!source) {
    return c.json({ success: false, error: 'Source not found' }, 404);
  }
  return c.json({ success: true, source });
});

// Run a predefined agent (using Parser Registry)
app.post('/api/run/:sourceId', async (c) => {
  const sourceId = c.req.param('sourceId');
  const source = MARITIME_SOURCES[sourceId];

  if (!source) {
    return c.json({ success: false, error: 'Source not found' }, 404);
  }

  try {
    const parser = PARSER_REGISTRY[source.sourceType];
    console.log(`\n🚀 Running agent: ${source.name} [${source.sourceType}] via ${parser?.name || 'fallback'}`);
    const startTime = Date.now();

    // Create a CrawlLog entry
    let crawlLogId = '';
    try {
      const crawlLog = await db.crawlLog.create({
        data: {
          sourceId,
          sourceName: source.name,
          sourceType: source.sourceType,
          status: 'running',
          triggeredBy: 'manual',
        },
      });
      crawlLogId = crawlLog.id;
    } catch { /* DB may not be available */ }

    const baseUrl = source._baseUrl || source.baseUrl || '';
    const config = { ...source, baseUrl: baseUrl || '' };

    // Use parser if available, otherwise fallback to existing logic
    let parseResult: SourceParseResult;

    if (parser) {
      parseResult = await parser.parse(config);
    } else {
      // Fallback to existing logic for unsupported source types (e.g. web_page)
      let notices: MaritimeNoticeResult[];
      if (source.sourceType === 'pdf_list' && baseUrl) {
        notices = await runPdfAgent(config);
      } else if (source.sourceType === 'web_page' && baseUrl) {
        notices = await runWebPageAgent(config);
      } else {
        notices = await runAgent(source);
      }
      parseResult = {
        notices,
        errors: [],
        metadata: {
          sourceType: source.sourceType,
          parserName: 'FallbackHandler',
          totalProcessed: notices.length,
          successCount: notices.length,
          errorCount: 0,
          elapsedMs: Date.now() - startTime,
        }
      };
    }

    const elapsed = Date.now() - startTime;

    // Update CrawlLog with results
    if (crawlLogId) {
      try {
        await db.crawlLog.update({
          where: { id: crawlLogId },
          data: {
            status: 'success',
            noticeCount: parseResult.notices.length,
            errorCount: parseResult.errors.length,
            errors: JSON.stringify(parseResult.errors),
            parserUsed: parseResult.metadata.parserName,
            elapsedMs: elapsed,
            finishedAt: new Date(),
          },
        });
      } catch { /* ignore */ }
    }

    // Update DataSource lastCrawlAt and noticeCount if the source exists in DB
    try {
      await db.dataSource.update({
        where: { id: sourceId },
        data: {
          lastCrawlAt: new Date(),
          noticeCount: { increment: parseResult.notices.length },
        },
      }).catch(() => { /* source may not exist in DB */ });
    } catch { /* ignore */ }

    console.log(`\n✅ Agent "${source.name}" completed in ${(elapsed / 1000).toFixed(1)}s`);
    console.log(`   Parsed ${parseResult.notices.length} notices (${parseResult.errors.length} errors) via ${parseResult.metadata.parserName}`);
    if (parseResult.errors.length > 0) {
      console.log(`   Errors: ${parseResult.errors.join('; ')}`);
    }

    return c.json({
      success: true,
      agentName: source.name,
      sourceType: source.sourceType,
      parserUsed: parseResult.metadata.parserName,
      noticeCount: parseResult.notices.length,
      elapsedMs: elapsed,
      crawlLogId,
      errors: parseResult.errors,
      notices: parseResult.notices,
    });
  } catch (error: any) {
    // Update CrawlLog to failed
    try {
      await db.crawlLog.updateMany({
        where: { sourceId, status: 'running' },
        data: {
          status: 'failed',
          errors: JSON.stringify([error.message]),
          finishedAt: new Date(),
        },
      });
    } catch { /* ignore */ }

    return c.json({ success: false, error: error.message }, 500);
  }
});

// Run a custom agent
app.post('/api/run-custom', async (c) => {
  const body = await c.req.json();
  const config: AgentConfig = body;
  
  if (!config.name || !config.searchConfig?.keywords?.length) {
    return c.json({ 
      success: false, 
      error: 'Agent config requires name and searchConfig.keywords' 
    }, 400);
  }
  
  try {
    console.log(`\n🚀 Running custom agent: ${config.name} [${config.sourceType}]`);
    const startTime = Date.now();
    
    let notices: MaritimeNoticeResult[];
    
    if (config.sourceType === 'pdf_list' && config.baseUrl) {
      notices = await runPdfAgent({ ...config, baseUrl: config.baseUrl });
    } else if (config.sourceType === 'web_page' && config.baseUrl) {
      notices = await runWebPageAgent({ ...config, baseUrl: config.baseUrl });
    } else {
      notices = await runAgent(config);
    }
    
    const elapsed = Date.now() - startTime;
    console.log(`\n✅ Custom agent completed in ${(elapsed/1000).toFixed(1)}s`);
    console.log(`   Found ${notices.length} notices\n`);
    
    return c.json({
      success: true,
      agentName: config.name,
      sourceType: config.sourceType || 'web_search',
      noticeCount: notices.length,
      elapsedMs: elapsed,
      notices
    });
  } catch (error: any) {
    return c.json({
      success: false,
      error: error.message
    }, 500);
  }
});

// POST /api/crawl — Unified crawl endpoint for DB-based and predefined sources
// Accepts: { sourceId?, sourceName, sourceType, baseUrl?, country?, region?, organization?, config?, timeoutMs? }
// config: { keywords[], regions[], noticeTypes[], languages[] }
app.post('/api/crawl', async (c) => {
  const body = await c.req.json();
  const {
    sourceId,
    sourceName,
    sourceType,
    baseUrl,
    country,
    region,
    organization,
    config,
    timeoutMs,
  } = body;

  console.log(`\n🚀 [Crawl] Received crawl request for: ${sourceName || sourceId} [${sourceType}]`);

  // Declare outside try-catch so error handler can access it
  let crawlLogId = '';

  try {
    // Create a CrawlLog entry
    try {
      const crawlLog = await db.crawlLog.create({
        data: {
          sourceId: sourceId || null,
          sourceName: sourceName || '',
          sourceType: sourceType || '',
          status: 'running',
          triggeredBy: 'api',
        },
      });
      crawlLogId = crawlLog.id;
      console.log(`📋 [Crawl] CrawlLog created: ${crawlLogId}`);
    } catch (dbErr: any) {
      console.warn(`⚠ [Crawl] Failed to create CrawlLog: ${dbErr.message}`);
    }

    // Build agent config from request body
    const agentConfig: AgentConfig = {
      name: sourceName || 'Unknown',
      country: country || '',
      organization: organization || '',
      description: '',
      sourceType: sourceType || 'web_search',
      searchConfig: config?.keywords ? {
        keywords: config.keywords,
        regions: config.regions || [],
        noticeTypes: config.noticeTypes || [],
        languages: config.languages || ['en'],
      } : {
        keywords: [sourceName || 'maritime notice'],
        regions: region ? [region] : [],
        noticeTypes: [],
        languages: ['en'],
      },
      baseUrl: baseUrl || '',
    };

    const crawlBaseUrl = baseUrl || '';
    const effectiveSourceType = sourceType || 'web_search';
    const crawlTimeoutMs = typeof timeoutMs === 'number' && timeoutMs > 0 ? Math.min(timeoutMs, 600000) : 180000;

    // Determine parser strategy: PARSER_REGISTRY → predefined source → fallback handler
    let parserName = 'FallbackHandler';
    let parseResult: SourceParseResult;
    const startTime = Date.now();

    // Helper: create a SourceParseResult from raw notices
    const buildResult = (notices: MaritimeNoticeResult[], errors: string[], name: string): SourceParseResult => ({
      notices,
      errors,
      metadata: {
        sourceType: effectiveSourceType,
        parserName: name,
        totalProcessed: notices.length,
        successCount: notices.length,
        errorCount: errors.length,
        elapsedMs: Date.now() - startTime,
      },
    });

    // Strategy 1: Check PARSER_REGISTRY by sourceType first (works for DB-based sources)
    const registryParser = PARSER_REGISTRY[effectiveSourceType];

    // Strategy 2: Check if sourceId matches a predefined source (may have a different sourceType)
    const predefined = sourceId ? MARITIME_SOURCES[sourceId] : null;
    const predefinedParser = predefined ? PARSER_REGISTRY[predefined.sourceType] : null;

    if (registryParser) {
      // Use the parser from PARSER_REGISTRY for this sourceType
      parserName = registryParser.name;
      console.log(`🔌 [Crawl] Using PARSER_REGISTRY parser: ${parserName} for type ${effectiveSourceType}`);
      const parserConfig = { ...agentConfig, baseUrl: crawlBaseUrl || agentConfig.baseUrl || '' };
      parseResult = await Promise.race([
        registryParser.parse(parserConfig),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error(`Crawl timed out after ${Math.round(crawlTimeoutMs / 1000)}s`)), crawlTimeoutMs)
        ),
      ]);
    } else if (predefined) {
      // Use predefined source config
      const predefinedSourceType = predefined.sourceType;
      console.log(`📌 [Crawl] Using predefined source: ${predefined.name} [${predefinedSourceType}]`);

      if (predefinedParser) {
        parserName = predefinedParser.name;
        const cfg = { ...predefined, baseUrl: predefined._baseUrl || predefined.baseUrl || '' };
        parseResult = await Promise.race([
          predefinedParser.parse(cfg),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error(`Crawl timed out after ${Math.round(crawlTimeoutMs / 1000)}s`)), crawlTimeoutMs)
          ),
        ]);
      } else {
        // Fallback handlers for predefined sources without a parser
        const cfg = { ...predefined, baseUrl: predefined._baseUrl || predefined.baseUrl || '' };
        let notices: MaritimeNoticeResult[];

        if (predefinedSourceType === 'pdf_list' && (cfg.baseUrl || cfg._baseUrl)) {
          parserName = 'PdfListFallback';
          notices = await runPdfAgent(cfg);
        } else if (predefinedSourceType === 'web_page' && (cfg.baseUrl || cfg._baseUrl)) {
          parserName = 'WebPageFallback';
          notices = await runWebPageAgent(cfg);
        } else if (predefinedSourceType === 'web_search') {
          parserName = 'WebSearchFallback';
          notices = await runAgent(predefined);
        } else {
          parserName = 'GenericFallback';
          notices = await runAgent(predefined);
        }
        parseResult = buildResult(notices, [], parserName);
      }
    } else {
      // No predefined source, no registry parser — use fallback handlers based on sourceType
      console.log(`🔧 [Crawl] Using fallback handler for type: ${effectiveSourceType}`);
      let notices: MaritimeNoticeResult[];
      const errors: string[] = [];

      switch (effectiveSourceType) {
        case 'pdf_list':
          if (!crawlBaseUrl) {
            errors.push('baseUrl is required for pdf_list source type');
            notices = [];
            parserName = 'PdfListError';
          } else {
            parserName = 'PdfListFallback';
            notices = await runPdfAgent({ ...agentConfig, baseUrl: crawlBaseUrl });
          }
          break;
        case 'web_page':
          if (!crawlBaseUrl) {
            errors.push('baseUrl is required for web_page source type');
            notices = [];
            parserName = 'WebPageError';
          } else {
            parserName = 'WebPageFallback';
            notices = await runWebPageAgent({ ...agentConfig, baseUrl: crawlBaseUrl });
          }
          break;
        case 'web_search':
          parserName = 'WebSearchFallback';
          notices = await runAgent(agentConfig);
          break;
        case 'api':
        case 'rss':
          // API and RSS types fall back to web search with source name as keyword
          parserName = `${effectiveSourceType}Fallback`;
          console.log(`⚠ [Crawl] Source type '${effectiveSourceType}' not directly supported, falling back to web search`);
          notices = await runAgent(agentConfig);
          break;
        default:
          parserName = 'GenericFallback';
          console.log(`⚠ [Crawl] Unknown source type '${effectiveSourceType}', falling back to web search`);
          notices = await runAgent(agentConfig);
          break;
      }
      parseResult = buildResult(notices, errors, parserName);
    }

    const elapsed = Date.now() - startTime;

    // Update CrawlLog with results
    if (crawlLogId) {
      try {
        await db.crawlLog.update({
          where: { id: crawlLogId },
          data: {
            status: 'success',
            noticeCount: parseResult.notices.length,
            errorCount: parseResult.errors.length,
            errors: JSON.stringify(parseResult.errors),
            parserUsed: parseResult.metadata.parserName,
            elapsedMs: elapsed,
            finishedAt: new Date(),
          },
        });
      } catch (updateErr: any) {
        console.warn(`⚠ [Crawl] Failed to update CrawlLog: ${updateErr.message}`);
      }
    }

    // Update DataSource in DB (lastCrawlAt, noticeCount increment)
    if (sourceId) {
      try {
        await db.dataSource.update({
          where: { id: sourceId },
          data: {
            lastCrawlAt: new Date(),
            noticeCount: { increment: parseResult.notices.length },
          },
        }).catch(() => { /* source may not exist in DB */ });
      } catch { /* ignore */ }
    }

    console.log(`✅ [Crawl] ${sourceName || sourceId}: ${parseResult.notices.length} notices in ${(elapsed / 1000).toFixed(1)}s [${parseResult.metadata.parserName}]`);
    if (parseResult.errors.length > 0) {
      console.log(`   ⚠ Errors: ${parseResult.errors.join('; ')}`);
    }

    return c.json({
      success: true,
      agentName: sourceName,
      sourceType: effectiveSourceType,
      parserUsed: parseResult.metadata.parserName,
      noticeCount: parseResult.notices.length,
      elapsedMs: elapsed,
      crawlLogId,
      errors: parseResult.errors,
      notices: parseResult.notices,
    });
  } catch (error: any) {
    const isTimeout = error.message?.includes('timed out');
    const errorStatus = isTimeout ? 'timeout' : 'failed';
    console.error(`❌ [Crawl] ${errorStatus} for ${sourceName || sourceId}: ${error.message}`);

    // Update CrawlLog to failed/timeout (prefer crawlLogId for precision)
    if (crawlLogId) {
      try {
        await db.crawlLog.update({
          where: { id: crawlLogId },
          data: {
            status: errorStatus,
            errors: JSON.stringify([error.message]),
            elapsedMs: Date.now(),
            finishedAt: new Date(),
          },
        });
      } catch { /* ignore */ }
    } else if (sourceId) {
      try {
        await db.crawlLog.updateMany({
          where: { sourceId, status: 'running' },
          data: {
            status: errorStatus,
            errors: JSON.stringify([error.message]),
            finishedAt: new Date(),
          },
        });
      } catch { /* ignore */ }
    }

    return c.json({ success: false, error: error.message, status: errorStatus }, isTimeout ? 504 : 500);
  }
});

// Run a PDF source agent
app.post('/api/run-pdf', async (c) => {
  const body = await c.req.json();
  const { baseUrl, country, organization, name, keywords, regions, languages, noticeTypes } = body;
  
  // Validate required fields
  if (!baseUrl) {
    return c.json({ 
      success: false, 
      error: 'baseUrl is required for PDF sources' 
    }, 400);
  }
  
  if (!name) {
    return c.json({ 
      success: false, 
      error: 'name is required' 
    }, 400);
  }
  
  // Build config
  const config: AgentConfig & { baseUrl: string } = {
    name: name || 'Custom PDF Source',
    country: country || 'Unknown',
    organization: organization || 'Unknown',
    description: `Custom PDF source from ${baseUrl}`,
    sourceType: 'pdf_list',
    searchConfig: {
      keywords: keywords || ['correction notice'],
      regions: regions || ['Worldwide'],
      noticeTypes: noticeTypes || ['chart_correction', 'correction_notice'],
      languages: languages || ['en']
    },
    baseUrl: baseUrl
  };
  
  try {
    console.log(`\n🚀 Running PDF agent: ${config.name}`);
    console.log(`   Base URL: ${baseUrl}`);
    const startTime = Date.now();
    
    const notices = await runPdfAgent(config);
    
    const elapsed = Date.now() - startTime;
    console.log(`\n✅ PDF Agent "${config.name}" completed in ${(elapsed/1000).toFixed(1)}s`);
    console.log(`   Found ${notices.length} notices\n`);
    
    return c.json({
      success: true,
      agentName: config.name,
      sourceType: 'pdf_list',
      noticeCount: notices.length,
      elapsedMs: elapsed,
      notices
    });
  } catch (error: any) {
    return c.json({
      success: false,
      error: error.message
    }, 500);
  }
});

// ============ Crawl Log Endpoints ============

// GET /api/crawl-logs — List recent crawl logs
app.get('/api/crawl-logs', async (c) => {
  try {
    const url = new URL(c.req.url);
    const limit = parseInt(url.searchParams.get('limit') || '50', 10);
    const status = url.searchParams.get('status') || '';
    const sourceId = url.searchParams.get('sourceId') || '';

    const where: Record<string, unknown> = {};
    if (status) where.status = status;
    if (sourceId) where.sourceId = sourceId;

    const logs = await db.crawlLog.findMany({
      where: Object.keys(where).length > 0 ? where : undefined,
      orderBy: { createdAt: 'desc' },
      take: Math.min(limit, 200),
    });

    return c.json({ success: true, logs, count: logs.length });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

// GET /api/crawl-logs/:id — Get single crawl log details
app.get('/api/crawl-logs/:id', async (c) => {
  try {
    const id = c.req.param('id');
    const log = await db.crawlLog.findUnique({ where: { id } });

    if (!log) {
      return c.json({ success: false, error: 'Crawl log not found' }, 404);
    }

    return c.json({ success: true, log });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

// ============ Scheduler Endpoints ============

// POST /api/scheduler/reload — Reload schedule config from DB
app.post('/api/scheduler/reload', async (c) => {
  try {
    stopAllTimers();
    schedulerInitialized = false;
    await initializeScheduler();

    const entries = Array.from(schedulerEntries.values()).map(e => ({
      sourceId: e.sourceId,
      sourceName: e.sourceName,
      intervalMs: e.intervalMs,
      nextRunAt: e.nextRunAt?.toISOString() || null,
    }));

    return c.json({
      success: true,
      message: 'Scheduler reloaded',
      scheduledSources: entries.length,
      sources: entries,
    });
  } catch (error: any) {
    return c.json({ success: false, error: error.message }, 500);
  }
});

// GET /api/scheduler/status — Get current scheduler status
app.get('/api/scheduler/status', (c) => {
  const entries = Array.from(schedulerEntries.values()).map(e => ({
    sourceId: e.sourceId,
    sourceName: e.sourceName,
    sourceType: e.sourceType,
    intervalMs: e.intervalMs,
    intervalDisplay: `${Math.round(e.intervalMs / 60000)}min`,
    nextRunAt: e.nextRunAt?.toISOString() || null,
    lastRunAt: e.lastRunAt?.toISOString() || null,
    isActive: !!e.timer,
  }));

  return c.json({
    success: true,
    initialized: schedulerInitialized,
    totalTimers: schedulerEntries.size,
    uptime: process.uptime(),
    sources: entries,
  });
});

// Health check
app.get('/api/health', (c) => {
  return c.json({
    success: true,
    status: 'running',
    uptime: process.uptime(),
    availableSources: Object.keys(MARITIME_SOURCES).length,
    pdfSources: Object.values(MARITIME_SOURCES).filter(s => s.sourceType === 'pdf_list').length,
    webPageSources: Object.values(MARITIME_SOURCES).filter(s => s.sourceType === 'web_page').length,
    parserSources: Object.values(MARITIME_SOURCES).filter(s => !!PARSER_REGISTRY[s.sourceType]).length,
    registeredParsers: Object.keys(PARSER_REGISTRY).length,
    scheduledSources: schedulerEntries.size,
  });
});

// ============ Start Server ============
const PORT = 3003;
console.log(`\n🌊 Maritime Agent Service starting on port ${PORT}...`);
console.log(`📋 Available sources: ${Object.keys(MARITIME_SOURCES).length}`);
console.log(`📄 PDF sources: ${Object.values(MARITIME_SOURCES).filter(s => s.sourceType === 'pdf_list').length}`);
console.log(`🌐 Web page sources: ${Object.values(MARITIME_SOURCES).filter(s => s.sourceType === 'web_page').length}`);
console.log(`🔌 Registered parsers: ${Object.keys(PARSER_REGISTRY).join(', ')}`);
console.log(`📊 Parser-matched sources: ${Object.values(MARITIME_SOURCES).filter(s => !!PARSER_REGISTRY[s.sourceType]).length}`);

// Handle uncaught errors
process.on('uncaughtException', (err) => {
  console.error('❌ Uncaught Exception:', err);
});

process.on('unhandledRejection', (reason) => {
  console.error('❌ Unhandled Rejection:', reason);
});

Bun.serve({
  port: PORT,
  hostname: '0.0.0.0',
  fetch: app.fetch,
  idleTimeout: 255, // Max timeout in seconds for long-running agent tasks
  development: false,
});

console.log(`✅ Maritime Agent Service running at http://localhost:${PORT}`);

// Initialize scheduler after server starts
initializeScheduler().catch((err) => {
  console.error('⚠ Scheduler initialization failed:', err);
});
