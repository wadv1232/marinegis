// ============================================
// Maritime GIS - PDF Parser
// ============================================
// Re-exports the module's generic PdfParser for consumers who want
// the generic version, and provides a maritime-specific PdfParser
// that uses the maritime-agent mini-service and maritime notice types.

// ─── Re-export module's generic PDF parser ──────────────────────

export { PdfParser as GenericPdfParser, runPdfSource } from '@marinegis/data-crawler';

// ─── Maritime-Specific PDF Parser ───────────────────────────────
// Kept separate because it:
// - Uses AGENT_SERVICE_URL from maritime constants
// - Maps agent responses with maritime-specific fields (noticeType, seaArea, severity)
// - Provides predefined PDF source helpers for maritime-agent mini-service
// - Returns ParsedNotice[] (maritime type) instead of DataItem[]

import { BaseSourceParser } from './base-parser';
import type {
  SourceParserResult,
  ParsedNotice,
  ParseOptions,
  SourceConfig,
} from './types';
import { AGENT_SERVICE_URL } from '../maritime/constants';

// ─── PDF Parser Types ───────────────────────────────────────────

interface AgentNotice {
  title: string;
  summary: string;
  content: string;
  sourceUrl: string;
  sourceName: string;
  referenceId: string;
  publishedAt: string | null;
  noticeType: string;
  region: string;
  seaArea: string;
  country: string;
  severity: string;
  latitude: number | null;
  longitude: number | null;
  geoType: string;
  geojson: Record<string, unknown>;
  keywords: string[];
  confidence: number;
}

interface AgentRunResponse {
  success: boolean;
  agentName: string;
  sourceType: string;
  noticeCount: number;
  elapsedMs: number;
  notices: AgentNotice[];
  error?: string;
}

// ─── PDF Parser Implementation ──────────────────────────────────

export class PdfParser extends BaseSourceParser {
  readonly type = 'pdf_list';
  readonly name = 'PDF 文件解析器';
  readonly supportedTypes: SourceConfig['sourceType'][] = ['pdf_list'];

  /**
   * Parse PDF notices by delegating to the maritime-agent mini-service.
   */
  protected async executeParse(
    config: SourceConfig,
    _options: ParseOptions,
  ): Promise<ParsedNotice[]> {
    const crawlConfig = config.crawlConfig || {};
    const agentUrl = `${AGENT_SERVICE_URL}/api/run-pdf`;

    try {
      const response = await fetch(agentUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          baseUrl: config.baseUrl,
          name: config.name,
          country: config.country || undefined,
          organization: config.organization || undefined,
          keywords: (crawlConfig.keywords as string[]) || undefined,
          regions: (crawlConfig.regions as string[]) || undefined,
          languages: (crawlConfig.languages as string[]) || undefined,
          noticeTypes: (crawlConfig.noticeTypes as string[]) || undefined,
        }),
        signal: AbortSignal.timeout(_options.timeoutMs || 120000),
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => 'Unknown error');
        throw new Error(`PDF agent returned ${response.status}: ${errorText}`);
      }

      const result = (await response.json()) as AgentRunResponse;

      if (!result.success) {
        throw new Error(result.error || 'PDF agent run failed');
      }

      return (result.notices || []).map(this.mapAgentNotice);
    } catch (error) {
      if (error instanceof Error && error.message.includes('fetch')) {
        console.warn('[PdfParser] Agent service unreachable, returning empty result');
        return [];
      }
      throw error;
    }
  }

  /**
   * Map an agent notice to the standard ParsedNotice format.
   */
  mapAgentNotice(agentNotice: AgentNotice): ParsedNotice {
    return {
      title: agentNotice.title || 'Untitled PDF Notice',
      summary: agentNotice.summary || '',
      content: agentNotice.content || '',
      sourceUrl: agentNotice.sourceUrl || '',
      sourceName: agentNotice.sourceName || '',
      referenceId: agentNotice.referenceId || '',
      publishedAt: agentNotice.publishedAt || null,
      noticeType: agentNotice.noticeType || 'navigational_warning',
      region: agentNotice.region || '',
      country: agentNotice.country || '',
      seaArea: agentNotice.seaArea || '',
      severity: agentNotice.severity || 'info',
      latitude: agentNotice.latitude ?? null,
      longitude: agentNotice.longitude ?? null,
      geoType: agentNotice.geoType || 'point',
      geojson: agentNotice.geojson || null,
      keywords: Array.isArray(agentNotice.keywords) ? agentNotice.keywords : [],
      confidence: agentNotice.confidence ?? 0.5,
    };
  }
}

// ─── Helper: Predefined PDF source IDs ──────────────────────────

/**
 * Check if a source ID corresponds to a predefined PDF source
 * in the maritime-agent mini-service.
 */
export function isPredefinedPdfSource(sourceId: string): boolean {
  const predefinedPdfSources = [
    'msa_china_pdf',
    'pnp_chart_msa',
  ];
  return predefinedPdfSources.includes(sourceId);
}

/**
 * Run a predefined PDF source via the mini-service.
 */
export async function runPredefinedPdfSource(
  sourceId: string,
  timeoutMs: number = 120000,
): Promise<SourceParserResult> {
  const agentUrl = `${AGENT_SERVICE_URL}/api/run/${encodeURIComponent(sourceId)}`;

  const response = await fetch(agentUrl, {
    method: 'POST',
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => 'Unknown error');
    return {
      success: false,
      notices: [],
      error: `Agent service returned ${response.status}: ${errorText}`,
    };
  }

  const result = (await response.json()) as AgentRunResponse;

  if (!result.success) {
    return {
      success: false,
      notices: [],
      error: result.error || 'Agent run failed',
      metadata: {
        sourceUrl: '',
        fetchedAt: new Date().toISOString(),
        totalItems: 0,
        parsedItems: 0,
        parserType: 'pdf_list',
        elapsedTimeMs: result.elapsedMs,
      },
    };
  }

  const parser = new PdfParser();
  return {
    success: true,
    notices: (result.notices || []).map((n) => parser.mapAgentNotice(n)),
    metadata: {
      sourceUrl: sourceId,
      fetchedAt: new Date().toISOString(),
      totalItems: result.noticeCount || 0,
      parsedItems: (result.notices || []).length,
      parserType: 'pdf_list',
      elapsedTimeMs: result.elapsedMs,
    },
  };
}
