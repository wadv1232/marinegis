// ============================================
// Maritime GIS - Pipeline Adapter
// ============================================
// Bridges the @marinegis/geo-pipeline module's generic PipelineEngine
// with maritime-specific business logic:
//   - MaritimeAgent auto-creation and stats tracking
//   - MaritimeNotice storage with maritime-specific fields
//   - Maritime deduplication (referenceId + title/sourceUrl)
//   - NGA chart corrections parser integration
//   - Maritime GeoJSON normalization

import { db } from '@/lib/db';
import type { ParsedNotice } from '@/lib/parsers/types';
import { parseNgaChartCorrections } from '@/lib/parsers/nga-chart-cor-parser';
import {
  createPrismaAdapter,
  buildGeoJsonFeature,
  buildGeoJsonFeatureCollection,
  validateGeoJsonFeature as moduleValidateGeoJsonFeature,
} from '@marinegis/geo-pipeline';
import type {
  StorageAdapter,
  PipelineConfig,
  DataItem,
  StageDefinition,
  PipelineEngineOptions,
} from '@marinegis/geo-pipeline';

// ─── Maritime Context ─────────────────────────────────────────────────

/** Runtime context shared across pipeline stages for maritime operations. */
export interface MaritimeContext {
  /** Resolved MaritimeAgent ID (lazily created during store stage). */
  agentId?: string;
  /** Number of items successfully saved. */
  savedCount: number;
}

// ─── Maritime Stage Definitions ───────────────────────────────────────

/** Chinese-labeled stage definitions matching the original pipeline UI. */
export const MARITIME_STAGES: StageDefinition[] = [
  { id: 'acquire', label: '采集数据', description: '从网页/PDF获取原始数据' },
  { id: 'store_raw', label: '原始入库', description: '存储原始内容到数据库' },
  { id: 'parse', label: '解析提取', description: 'LVM + 正则表达式解析结构化数据' },
  { id: 'normalize', label: '规范化', description: 'GeoJSON Schema 约束验证' },
  { id: 'store', label: '入库', description: '保存为标准海事通告记录' },
  { id: 'done', label: '完成', description: '数据已就绪，可地图呈现' },
];

// ─── Maritime Storage Adapter Factory ─────────────────────────────────

/**
 * Creates a maritime-specific StorageAdapter backed by Prisma.
 *
 * Wraps the module's PrismaAdapter for pipelineRun and rawDataSource operations,
 * while overriding storeItem and itemExists with maritime-specific logic:
 *   - storeItem: Finds/creates MaritimeAgent, stores MaritimeNotice with all maritime fields
 *   - itemExists: Checks both referenceId and title+sourceUrl for deduplication
 *
 * @param sourceName - Name of the data source (used for agent lookup/creation)
 * @param parserType - Parser type identifier (used for agent lookup/creation)
 * @param pipelineRunId - The pipeline run ID (stored in agent's searchConfig)
 */
export function createMaritimeStorage(
  sourceName: string,
  parserType: string,
  pipelineRunId: string,
): { storage: StorageAdapter; context: MaritimeContext } {
  // Create base Prisma adapter for pipeline run and raw data source operations
  const base = createPrismaAdapter({
    db: db as unknown as Record<string, unknown>,
    modelNames: {
      pipelineRun: 'pipelineRun',
      rawDataSource: 'rawDataSource',
      item: 'maritimeNotice',
    },
  });

  const context: MaritimeContext = { savedCount: 0 };

  const storage: StorageAdapter = {
    // ── Delegate to base adapter for pipeline run operations ──
    createRun: base.createRun,
    updateRun: base.updateRun,
    getRun: base.getRun,
    listRuns: base.listRuns,
    createRawSource: base.createRawSource,
    updateRawSource: base.updateRawSource,

    // ── Maritime-specific store: MaritimeNotice with agent management ──
    async storeItem(data: Record<string, unknown>): Promise<void> {
      // Lazily find or create the MaritimeAgent
      if (!context.agentId) {
        let agent = await db.maritimeAgent.findFirst({
          where: { OR: [{ name: sourceName }, { sourceType: parserType }] },
        });
        if (!agent) {
          agent = await db.maritimeAgent.create({
            data: {
              name: sourceName,
              country: 'International',
              organization: 'Data Pipeline',
              description: `Pipeline: ${parserType}`,
              sourceType: parserType,
              searchConfig: JSON.stringify({ parserType, pipelineRunId }),
              status: 'active',
              noticeCount: 0,
            },
          });
        }
        context.agentId = agent.id;
      }

      // Extract maritime-specific properties from the DataItem properties map
      const props = (data.properties || {}) as Record<string, unknown>;
      const hasCoords =
        data.latitude != null &&
        data.longitude != null &&
        !isNaN(Number(data.latitude)) &&
        !isNaN(Number(data.longitude));

      await db.maritimeNotice.create({
        data: {
          agentId: context.agentId,
          title: String(data.title || '').substring(0, 500),
          summary: String(props.summary || '').substring(0, 1000),
          content: String(props.content || '').substring(0, 5000),
          noticeType: String(props.noticeType || 'navigational_warning'),
          severity: String(props.severity || 'advisory'),
          seaArea: String(props.seaArea || ''),
          country: String(props.country || ''),
          region: String(props.region || ''),
          latitude: hasCoords ? Number(data.latitude) : null,
          longitude: hasCoords ? Number(data.longitude) : null,
          geoType: hasCoords ? 'point' : '',
          geojson: data.geojson ? JSON.stringify(data.geojson) : '{}',
          sourceUrl: String(data.sourceUrl || ''),
          sourceName: String(data.sourceName || sourceName),
          referenceId: String(data.referenceId || ''),
          publishedAt: props.publishedAt ? new Date(String(props.publishedAt)) : null,
          keywords: Array.isArray(props.keywords) ? JSON.stringify(props.keywords) : '[]',
          confidence:
            typeof props.confidence === 'number'
              ? Math.min(Math.max(Number(props.confidence), 0), 1)
              : 0.5,
          status: 'active',
          userId: null,
          isVerified: false,
        },
      });
      context.savedCount++;
    },

    // ── Maritime-specific dedup: referenceId + title/sourceUrl ──
    async itemExists(query: Record<string, unknown>): Promise<boolean> {
      // Check by referenceId first
      if (query.referenceId) {
        const found = await db.maritimeNotice.findFirst({
          where: { referenceId: String(query.referenceId) },
        });
        if (found) return true;
      }
      // Check by title + sourceUrl within the last 30 days
      if (query.title && query.sourceUrl) {
        const since = new Date(Date.now() - 30 * 86400000);
        const found = await db.maritimeNotice.findFirst({
          where: {
            title: { contains: String(query.title).substring(0, 80) },
            sourceUrl: String(query.sourceUrl),
            createdAt: { gte: since },
          },
        });
        if (found) return true;
      }
      return false;
    },
  };

  return { storage, context };
}

// ─── Maritime Pipeline Functions ──────────────────────────────────────

/**
 * Maritime parse function: converts raw content into DataItems.
 *
 * Uses parseNgaChartCorrections for NGA parser type, falls back to
 * generic text parsing for other types. Handles sample data by
 * appending run-specific IDs to avoid cross-run duplicate detection.
 */
export function createMaritimeParseFn(
  sourceName: string,
  parserType: string,
): (rawContent: string, config: PipelineConfig, engineRunId: string) => Promise<DataItem[]> {
  return async (rawContent: string, config: PipelineConfig, engineRunId: string): Promise<DataItem[]> => {
    if (parserType === 'nga_chart_cor') {
      const parseResult = await parseNgaChartCorrections({
        pdfUrl: config.sourceUrl,
        sourceName,
        sourceUrl: config.sourceUrl || `builtin://sample-run-${engineRunId.slice(-8)}`,
        useSampleData: config.useSampleData || !config.sourceUrl,
      });

      let notices = parseResult.notices as ParsedNotice[];

      // For sample data, append runId to referenceId to avoid duplicate detection
      if ((config.useSampleData || !config.sourceUrl) && notices.length > 0) {
        notices = notices.map((notice) => ({
          ...notice,
          referenceId: notice.referenceId
            ? `${notice.referenceId}-run-${engineRunId.slice(-6)}`
            : notice.referenceId,
          sourceUrl: `builtin://sample-run-${engineRunId.slice(-8)}`,
        }));
      }

      return notices.map(parsedNoticeToDataItem);
    } else {
      // Generic text parser: split by lines and create basic items
      return parseGenericText(rawContent, sourceName, config.sourceUrl || '');
    }
  };
}

/**
 * Maritime normalize function: validates coordinates and builds GeoJSON features.
 *
 * Uses the module's validateGeoJsonFeature for coordinate validation,
 * and the module's buildGeoJsonFeature for GeoJSON construction.
 * Maritime properties are passed through in the properties map.
 */
export function createMaritimeNormalizeFn(): (item: DataItem) => DataItem | null {
  return (item: DataItem): DataItem | null => {
    if (!item.title) return null;

    // If item has coordinates, build and validate GeoJSON
    if (item.latitude !== null && item.latitude !== undefined &&
        item.longitude !== null && item.longitude !== undefined) {
      const feature = buildGeoJsonFeature(item.latitude, item.longitude, {
        ...item.properties,
        schema: 'maritime-gis-v1',
      });

      const validation = moduleValidateGeoJsonFeature(feature);
      if (validation.valid) {
        item.geojson = feature.geometry as Record<string, unknown>;
        if (validation.geometry?.centroid) {
          item.latitude = validation.geometry.centroid.lat;
          item.longitude = validation.geometry.centroid.lng;
        }
      }
      // Items with invalid coordinates still pass through (lower confidence)
    } else {
      item.confidence = 0.3;
    }

    return item;
  };
}

/**
 * Maritime dedup function: checks both referenceId and title+sourceUrl.
 */
export function createMaritimeDedupFn(): (
  item: DataItem,
  storage: StorageAdapter,
) => Promise<boolean> {
  return async (item: DataItem, storage: StorageAdapter): Promise<boolean> => {
    // Check by referenceId
    if (item.referenceId) {
      const exists = await storage.itemExists({ referenceId: item.referenceId });
      if (exists) return true;
    }
    // Check by title + sourceUrl
    if (item.title && item.sourceUrl) {
      const exists = await storage.itemExists({ title: item.title, sourceUrl: item.sourceUrl });
      if (exists) return true;
    }
    return false;
  };
}

/**
 * Maritime GeoJSON builder: creates a FeatureCollection with maritime metadata.
 */
export function createMaritimeBuildGeoJsonFn(
  sourceName: string,
  parserType: string,
): (items: DataItem[]) => Record<string, unknown> | undefined {
  return (items: DataItem[]): Record<string, unknown> | undefined => {
    const features = items
      .filter((item) => item.geojson)
      .map((item) => ({
        type: 'Feature' as const,
        geometry: item.geojson,
        properties: {
          ...item.properties,
          referenceId: item.referenceId,
          title: item.title,
        },
      }));

    if (features.length === 0) return undefined;

    return buildGeoJsonFeatureCollection(features, {
      source: sourceName,
      parser: parserType,
      totalFeatures: features.length,
      schema: 'maritime-gis-v1',
      createdAt: new Date().toISOString(),
    });
  };
}

// ─── Build PipelineEngine Options ─────────────────────────────────────

/**
 * Builds complete PipelineEngineOptions for maritime pipeline execution.
 *
 * Combines the maritime storage adapter, injectable functions,
 * and Chinese-labeled stage definitions into a single options object.
 */
export function buildMaritimeEngineOptions(
  sourceName: string,
  parserType: string,
): { options: PipelineEngineOptions; context: MaritimeContext } {
  const { storage, context } = createMaritimeStorage(sourceName, parserType, 'pending');

  const options: PipelineEngineOptions = {
    storage,
    stageDefinitions: MARITIME_STAGES,
    parseFn: createMaritimeParseFn(sourceName, parserType),
    normalizeFn: createMaritimeNormalizeFn(),
    dedupFn: createMaritimeDedupFn(),
    buildGeoJsonFn: createMaritimeBuildGeoJsonFn(sourceName, parserType),
  };

  return { options, context };
}

// ─── Helpers ──────────────────────────────────────────────────────────

/**
 * Converts a ParsedNotice (maritime-specific) to a generic DataItem.
 */
function parsedNoticeToDataItem(notice: ParsedNotice): DataItem {
  return {
    title: notice.title,
    sourceUrl: notice.sourceUrl,
    sourceName: notice.sourceName,
    referenceId: notice.referenceId,
    latitude: notice.latitude,
    longitude: notice.longitude,
    geojson: notice.geojson,
    properties: {
      summary: notice.summary,
      content: notice.content,
      noticeType: notice.noticeType,
      severity: notice.severity,
      seaArea: notice.seaArea,
      country: notice.country,
      region: notice.region,
      confidence: notice.confidence,
      description: notice.summary,
      keywords: notice.keywords,
      publishedAt: notice.publishedAt,
      rawContent: notice.rawContent,
    },
    rawContent: notice.rawContent,
  };
}

/**
 * Generic text parser — splits content by lines into basic DataItems.
 */
function parseGenericText(
  text: string,
  sourceName: string,
  sourceUrl: string,
): DataItem[] {
  const items: DataItem[] = [];
  const lines = text.split(/\n/).filter((l) => l.trim().length > 10);

  for (const line of lines.slice(0, 50)) {
    const trimmed = line.trim();
    items.push({
      title: trimmed.substring(0, 200),
      sourceUrl,
      sourceName,
      rawContent: trimmed,
      latitude: null,
      longitude: null,
      geojson: null,
      properties: {
        noticeType: 'navigational_warning',
        severity: 'info',
        confidence: 0.3,
      },
    });
  }

  return items;
}
