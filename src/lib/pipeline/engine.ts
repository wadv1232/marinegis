// ============================================
// Maritime GIS - Unified Data Pipeline Engine
// ============================================
// Orchestrates the full data flow:
//   ACQUIRE → STORE_RAW → PARSE → NORMALIZE → STORE → DISPLAY
//
// Each stage is independently testable and the pipeline
// tracks execution status in the PipelineRun DB model.

import { db } from '@/lib/db';
import type { ParsedNotice } from '@/lib/parsers/types';
import { parseNgaChartCorrections } from '@/lib/parsers/nga-chart-cor-parser';
import {
  validateGeoJsonFeature,
  buildMaritimeGeoJsonFeature,
  buildMaritimeFeatureCollection,
  type MaritimeFeatureProperties,
} from './geojson-schema';

// ─── Pipeline Stage Types ───────────────────────────────────────────

export type PipelineStage = 'acquire' | 'store_raw' | 'parse' | 'normalize' | 'store' | 'done' | 'error';
export type PipelineStatus = 'pending' | 'running' | 'done' | 'error';

export interface PipelineStageInfo {
  id: PipelineStage;
  label: string;
  description: string;
  status: 'pending' | 'running' | 'done' | 'error' | 'skipped';
  duration?: number;
  itemCount?: number;
  error?: string;
}

export interface PipelineConfig {
  sourceType: 'pdf' | 'webpage' | 'text' | 'api';
  sourceUrl?: string;
  sourceName?: string;
  parserType?: string;
  rawContent?: string;
  useSampleData?: boolean;
  autoSave?: boolean;
}

export interface PipelineResult {
  success: boolean;
  runId: string;
  stages: PipelineStageInfo[];
  rawCount: number;
  parsedCount: number;
  normalizedCount: number;
  savedCount: number;
  skippedCount: number;
  errorCount: number;
  errors: string[];
  elapsedMs: number;
  geojson?: Record<string, unknown>;
}

// ─── Stage Definitions ──────────────────────────────────────────────

const STAGE_DEFINITIONS: Array<{ id: PipelineStage; label: string; description: string }> = [
  { id: 'acquire', label: '采集数据', description: '从网页/PDF获取原始数据' },
  { id: 'store_raw', label: '原始入库', description: '存储原始内容到数据库' },
  { id: 'parse', label: '解析提取', description: 'LVM + 正则表达式解析结构化数据' },
  { id: 'normalize', label: '规范化', description: 'GeoJSON Schema 约束验证' },
  { id: 'store', label: '入库', description: '保存为标准海事通告记录' },
  { id: 'done', label: '完成', description: '数据已就绪，可地图呈现' },
];

function createStages(): PipelineStageInfo[] {
  return STAGE_DEFINITIONS.map((s) => ({
    ...s,
    status: 'pending' as const,
  }));
}

// ─── Pipeline Executor ──────────────────────────────────────────────

/**
 * Execute the full maritime data pipeline.
 *
 * Flow: ACQUIRE → STORE_RAW → PARSE → NORMALIZE → STORE → DISPLAY
 */
export async function executePipeline(config: PipelineConfig): Promise<PipelineResult> {
  const startTime = Date.now();
  const stages = createStages();
  const errors: string[] = [];
  let rawCount = 0;
  let parsedCount = 0;
  let normalizedCount = 0;
  let savedCount = 0;
  let skippedCount = 0;
  let errorCount = 0;
  let parsedNotices: ParsedNotice[] = [];
  let rawDataSourceId = '';

  const sourceName = config.sourceName || 'Unknown Source';
  const parserType = config.parserType || (config.sourceType === 'pdf' ? 'nga_chart_cor' : 'web_search');

  // ── Create PipelineRun record ──────────────────────────────────
  const pipelineRun = await db.pipelineRun.create({
    data: {
      sourceName,
      parserType,
      status: 'running',
      stage: 'acquire',
      config: JSON.stringify(config),
      triggeredBy: 'manual',
    },
  });

  // ── Stage 1: ACQUIRE ───────────────────────────────────────────
  stages[0].status = 'running';
  let acquiredRawContent = config.rawContent || '';
  const runTimestamp = Date.now();

  try {
    if (config.useSampleData || !config.sourceUrl) {
      // Use sample data if no URL provided — include run timestamp so duplicates are handled gracefully
      acquiredRawContent = `__SAMPLE_DATA__\nRUN_ID:${pipelineRun.id}\nTIMESTAMP:${runTimestamp}`;
      rawCount = 1;
    } else if (config.rawContent) {
      // Use provided raw content directly
      rawCount = 1;
    } else {
      // Download from URL
      const response = await fetch(config.sourceUrl!, {
        signal: AbortSignal.timeout(60000),
        headers: { 'User-Agent': 'MaritimeGIS-Pipeline/1.0' },
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      const buffer = await response.arrayBuffer();

      if (config.sourceType === 'pdf') {
        // Extract text from PDF using pdftotext
        const { spawnSync } = await import('child_process');
        const fs = await import('fs');
        const os = await import('os');
        const path = await import('path');
        const crypto = await import('crypto');

        const tmpDir = os.tmpdir();
        const tmpId = crypto.randomBytes(8).toString('hex');
        const tmpPdf = path.join(tmpDir, `pipe-${tmpId}.pdf`);
        const tmpTxt = path.join(tmpDir, `pipe-${tmpId}.txt`);

        try {
          fs.writeFileSync(tmpPdf, Buffer.from(buffer));
          const result = spawnSync('/usr/bin/pdftotext', ['-layout', '-enc', 'UTF-8', tmpPdf, tmpTxt], { timeout: 30000, encoding: 'utf-8' });
          if (result.error) throw new Error(`pdftotext failed: ${result.error.message}`);
          if (result.status !== 0) throw new Error(`pdftotext exit code ${result.status}`);
          acquiredRawContent = fs.readFileSync(tmpTxt, 'utf-8');
        } finally {
          try { fs.unlinkSync(tmpPdf); } catch { /* */ }
          try { fs.unlinkSync(tmpTxt); } catch { /* */ }
        }
      } else {
        acquiredRawContent = new TextDecoder().decode(buffer);
      }
      rawCount = 1;
    }

    stages[0].status = 'done';
    stages[0].duration = Date.now() - startTime;
    stages[0].itemCount = rawCount;
  } catch (err) {
    stages[0].status = 'error';
    stages[0].error = err instanceof Error ? err.message : String(err);
    errors.push(`ACQUIRE failed: ${stages[0].error}`);
    errorCount++;
    await updatePipelineRun(pipelineRun.id, 'error', 'acquire', 0, errors, Date.now() - startTime);
    return buildResult(pipelineRun.id, stages, rawCount, parsedCount, normalizedCount, savedCount, skippedCount, errorCount, errors, Date.now() - startTime);
  }

  // ── Stage 2: STORE_RAW ─────────────────────────────────────────
  stages[1].status = 'running';
  try {
    const rawSource = await db.rawDataSource.create({
      data: {
        sourceUrl: config.sourceUrl || '',
        sourceName,
        format: config.sourceType,
        rawContent: acquiredRawContent.substring(0, 100000), // Limit raw content size
        status: 'pending',
        parserType,
        fileSize: acquiredRawContent.length,
        pipelineRunId: pipelineRun.id,
      },
    });
    rawDataSourceId = rawSource.id;

    await db.pipelineRun.update({
      where: { id: pipelineRun.id },
      data: { rawCount: 1, stage: 'store_raw' },
    });

    stages[1].status = 'done';
    stages[1].duration = Date.now() - startTime;
    stages[1].itemCount = 1;
  } catch (err) {
    stages[1].status = 'error';
    stages[1].error = err instanceof Error ? err.message : String(err);
    errors.push(`STORE_RAW failed: ${stages[1].error}`);
    errorCount++;
    await updatePipelineRun(pipelineRun.id, 'error', 'store_raw', 10, errors, Date.now() - startTime);
    return buildResult(pipelineRun.id, stages, rawCount, parsedCount, normalizedCount, savedCount, skippedCount, errorCount, errors, Date.now() - startTime);
  }

  // ── Stage 3: PARSE ─────────────────────────────────────────────
  stages[2].status = 'running';
  try {
    if (parserType === 'nga_chart_cor') {
      const parseResult = await parseNgaChartCorrections({
        pdfUrl: config.sourceUrl,
        sourceName,
        sourceUrl: config.sourceUrl || `builtin://sample-run-${pipelineRun.id.slice(-8)}`,
        useSampleData: config.useSampleData || !config.sourceUrl,
      });
      parsedNotices = parseResult.notices;

      // For sample data, append runId to referenceId to avoid duplicate detection
      if ((config.useSampleData || !config.sourceUrl) && parsedNotices.length > 0) {
        for (const notice of parsedNotices) {
          if (notice.referenceId) {
            notice.referenceId = `${notice.referenceId}-run-${pipelineRun.id.slice(-6)}`;
          }
          // Use unique sourceUrl per run to prevent title-based dedup
          notice.sourceUrl = `builtin://sample-run-${pipelineRun.id.slice(-8)}`;
        }
      }

      if (parseResult.error) {
        errors.push(`Parse warning: ${parseResult.error}`);
      }
    } else {
      // Generic text parser: split by lines and create basic notices
      parsedNotices = parseGenericText(acquiredRawContent, sourceName, config.sourceUrl || '');
    }

    parsedCount = parsedNotices.length;

    // Update raw source with parsed data
    await db.rawDataSource.update({
      where: { id: rawDataSourceId },
      data: {
        status: 'parsed',
        parsedData: JSON.stringify(parsedNotices.slice(0, 100)), // Store first 100 items
        itemCount: parsedCount,
      },
    });

    stages[2].status = 'done';
    stages[2].duration = Date.now() - startTime;
    stages[2].itemCount = parsedCount;
  } catch (err) {
    stages[2].status = 'error';
    stages[2].error = err instanceof Error ? err.message : String(err);
    errors.push(`PARSE failed: ${stages[2].error}`);
    errorCount++;
    await updatePipelineRun(pipelineRun.id, 'error', 'parse', 30, errors, Date.now() - startTime);
    return buildResult(pipelineRun.id, stages, rawCount, parsedCount, normalizedCount, savedCount, skippedCount, errorCount, errors, Date.now() - startTime);
  }

  // ── Stage 4: NORMALIZE (GeoJSON Schema Validation) ─────────────
  stages[3].status = 'running';
  const validatedFeatures: Array<Record<string, unknown>> = [];
  const normalizedNotices: ParsedNotice[] = [];

  try {
    for (const notice of parsedNotices) {
      if (notice.latitude !== null && notice.longitude !== null) {
        // Build standardized GeoJSON Feature
        const feature = buildMaritimeGeoJsonFeature({
          latitude: notice.latitude,
          longitude: notice.longitude,
          properties: {
            referenceId: notice.referenceId,
            noticeType: notice.noticeType,
            severity: notice.severity as MaritimeFeatureProperties['severity'],
            seaArea: notice.seaArea || undefined,
            country: notice.country || undefined,
            region: notice.region || undefined,
            sourceName: notice.sourceName,
            confidence: notice.confidence,
            description: notice.summary || undefined,
            keywords: notice.keywords,
            publishedAt: notice.publishedAt || undefined,
          },
        });

        // Validate against schema
        const validation = validateGeoJsonFeature(feature);
        if (validation.valid) {
          validatedFeatures.push(feature);
          // Update notice with validated geojson
          notice.geojson = feature.geometry as Record<string, unknown>;
          if (validation.geometry?.centroid) {
            notice.latitude = validation.geometry.centroid.lat;
            notice.longitude = validation.geometry.centroid.lng;
          }
          if (validation.properties.noticeType) notice.noticeType = validation.properties.noticeType;
          if (validation.properties.severity) notice.severity = validation.properties.severity;
          if (validation.properties.confidence) notice.confidence = validation.properties.confidence;
          normalizedNotices.push(notice);
        } else {
          errors.push(`Normalization warning for "${notice.title}": ${validation.errors.join(', ')}`);
        }
      } else {
        // No coordinates — keep but mark lower confidence
        notice.confidence = Math.min(notice.confidence, 0.3);
        normalizedNotices.push(notice);
      }
    }

    normalizedCount = normalizedNotices.length;

    // Build normalized GeoJSON FeatureCollection
    let normalizedGeojson: Record<string, unknown> | undefined;
    if (validatedFeatures.length > 0) {
      normalizedGeojson = buildMaritimeFeatureCollection(validatedFeatures, {
        source: sourceName,
        parser: parserType,
        totalFeatures: validatedFeatures.length,
        schema: 'maritime-gis-v1',
        createdAt: new Date().toISOString(),
      });
    }

    // Update raw source with normalized data
    await db.rawDataSource.update({
      where: { id: rawDataSourceId },
      data: {
        status: 'normalized',
        normalizedData: JSON.stringify(normalizedGeojson || {}),
        itemCount: normalizedCount,
      },
    });

    stages[3].status = 'done';
    stages[3].duration = Date.now() - startTime;
    stages[3].itemCount = normalizedCount;
  } catch (err) {
    stages[3].status = 'error';
    stages[3].error = err instanceof Error ? err.message : String(err);
    errors.push(`NORMALIZE failed: ${stages[3].error}`);
    errorCount++;
    await updatePipelineRun(pipelineRun.id, 'error', 'normalize', 50, errors, Date.now() - startTime);
    return buildResult(pipelineRun.id, stages, rawCount, parsedCount, normalizedCount, savedCount, skippedCount, errorCount, errors, Date.now() - startTime);
  }

  // ── Stage 5: STORE (Save to MaritimeNotice) ────────────────────
  stages[4].status = 'running';
  try {
    if (config.autoSave !== false) {
      // Find or create agent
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
            searchConfig: JSON.stringify({ parserType, pipelineRunId: pipelineRun.id }),
            status: 'active',
            noticeCount: 0,
          },
        });
      }

      for (const notice of normalizedNotices) {
        try {
          if (!notice.title) { skippedCount++; continue; }

          // Duplicate check
          let exists = false;
          if (notice.referenceId) {
            const found = await db.maritimeNotice.findFirst({ where: { referenceId: notice.referenceId } });
            if (found) exists = true;
          }
          if (!exists && notice.sourceUrl) {
            const since = new Date(Date.now() - 30 * 86400000);
            const found = await db.maritimeNotice.findFirst({
              where: { title: { contains: notice.title.substring(0, 80) }, sourceUrl: notice.sourceUrl, createdAt: { gte: since } },
            });
            if (found) exists = true;
          }
          if (exists) { skippedCount++; continue; }

          const hasCoords = notice.latitude != null && notice.longitude != null && !isNaN(notice.latitude) && !isNaN(notice.longitude);
          await db.maritimeNotice.create({
            data: {
              agentId: agent.id,
              title: notice.title.substring(0, 500),
              summary: (notice.summary || '').substring(0, 1000),
              content: (notice.content || '').substring(0, 5000),
              noticeType: notice.noticeType || 'navigational_warning',
              severity: notice.severity || 'advisory',
              seaArea: notice.seaArea || '',
              country: notice.country || '',
              region: notice.region || '',
              latitude: hasCoords ? notice.latitude : null,
              longitude: hasCoords ? notice.longitude : null,
              geoType: hasCoords ? 'point' : '',
              geojson: notice.geojson ? JSON.stringify(notice.geojson) : '{}',
              sourceUrl: notice.sourceUrl || '',
              sourceName: notice.sourceName || sourceName,
              referenceId: notice.referenceId || '',
              publishedAt: notice.publishedAt ? new Date(notice.publishedAt) : null,
              keywords: Array.isArray(notice.keywords) ? JSON.stringify(notice.keywords) : '[]',
              confidence: typeof notice.confidence === 'number' ? Math.min(Math.max(notice.confidence, 0), 1) : 0.5,
              status: 'active',
              userId: null,
              isVerified: false,
            },
          });
          savedCount++;
        } catch (err) {
          errorCount++;
          errors.push(`Save error: ${err instanceof Error ? err.message : String(err)}`);
        }
      }

      // Update agent stats
      await db.maritimeAgent.update({
        where: { id: agent.id },
        data: { noticeCount: { increment: savedCount }, lastRunAt: new Date(), lastRunStatus: 'success', lastRunError: '' },
      });

      // Update raw source
      await db.rawDataSource.update({
        where: { id: rawDataSourceId },
        data: { status: 'stored', noticeCount: savedCount },
      });
    }

    stages[4].status = 'done';
    stages[4].duration = Date.now() - startTime;
    stages[4].itemCount = savedCount;
  } catch (err) {
    stages[4].status = 'error';
    stages[4].error = err instanceof Error ? err.message : String(err);
    errors.push(`STORE failed: ${stages[4].error}`);
    errorCount++;
  }

  // ── Stage 6: DONE ──────────────────────────────────────────────
  stages[5].status = 'done';
  stages[5].duration = Date.now() - startTime;

  const elapsedMs = Date.now() - startTime;
  await updatePipelineRun(
    pipelineRun.id,
    stages.some((s) => s.status === 'error') ? 'error' : 'done',
    'done',
    100,
    errors,
    elapsedMs,
    { rawCount, parsedCount, savedCount, skippedCount, errorCount },
  );

  return buildResult(pipelineRun.id, stages, rawCount, parsedCount, normalizedCount, savedCount, skippedCount, errorCount, errors, elapsedMs);
}

// ─── Pipeline History ───────────────────────────────────────────────

export async function getPipelineRuns(limit: number = 10): Promise<Array<Record<string, unknown>>> {
  const runs = await db.pipelineRun.findMany({
    orderBy: { createdAt: 'desc' },
    take: limit,
  });
  return runs.map((r) => ({
    id: r.id,
    sourceName: r.sourceName,
    parserType: r.parserType,
    status: r.status,
    stage: r.stage,
    progress: r.progress,
    rawCount: r.rawCount,
    parsedCount: r.parsedCount,
    savedCount: r.savedCount,
    skippedCount: r.skippedCount,
    errorCount: r.errorCount,
    elapsedMs: r.elapsedMs,
    triggeredBy: r.triggeredBy,
    createdAt: r.createdAt.toISOString(),
    finishedAt: r.finishedAt?.toISOString(),
  }));
}

export async function getPipelineRun(runId: string): Promise<Record<string, unknown> | null> {
  const run = await db.pipelineRun.findUnique({
    where: { id: runId },
    include: { rawSources: true },
  });
  if (!run) return null;
  return {
    ...run,
    config: JSON.parse(run.config || '{}'),
    errors: JSON.parse(run.errors || '[]'),
    createdAt: run.createdAt.toISOString(),
    finishedAt: run.finishedAt?.toISOString(),
    rawSources: run.rawSources.map((rs) => ({
      id: rs.id,
      sourceUrl: rs.sourceUrl,
      sourceName: rs.sourceName,
      format: rs.format,
      status: rs.status,
      parserType: rs.parserType,
      fileSize: rs.fileSize,
      itemCount: rs.itemCount,
      noticeCount: rs.noticeCount,
      error: rs.error,
      createdAt: rs.createdAt.toISOString(),
    })),
  };
}

// ─── Helpers ────────────────────────────────────────────────────────

function parseGenericText(text: string, sourceName: string, sourceUrl: string): ParsedNotice[] {
  const notices: ParsedNotice[] = [];
  const lines = text.split(/\n/).filter((l) => l.trim().length > 10);

  for (const line of lines.slice(0, 50)) {
    const trimmed = line.trim();
    notices.push({
      title: trimmed.substring(0, 200),
      summary: trimmed.substring(0, 500),
      content: trimmed,
      sourceUrl,
      sourceName,
      referenceId: '',
      publishedAt: new Date().toISOString(),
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
      confidence: 0.3,
      rawContent: trimmed,
    });
  }
  return notices;
}

async function updatePipelineRun(
  id: string,
  status: string,
  stage: string,
  progress: number,
  errors: string[],
  elapsedMs: number,
  counts?: { rawCount: number; parsedCount: number; savedCount: number; skippedCount: number; errorCount: number },
) {
  const data: Record<string, unknown> = {
    status,
    stage,
    progress,
    errors: JSON.stringify(errors),
    elapsedMs,
  };
  if (counts) {
    data.rawCount = counts.rawCount;
    data.parsedCount = counts.parsedCount;
    data.savedCount = counts.savedCount;
    data.skippedCount = counts.skippedCount;
    data.errorCount = counts.errorCount;
  }
  if (status === 'done' || status === 'error') {
    data.finishedAt = new Date();
  }
  await db.pipelineRun.update({
    where: { id },
    data,
  });
}

function buildResult(
  runId: string,
  stages: PipelineStageInfo[],
  rawCount: number,
  parsedCount: number,
  normalizedCount: number,
  savedCount: number,
  skippedCount: number,
  errorCount: number,
  errors: string[],
  elapsedMs: number,
): PipelineResult {
  return {
    success: !stages.some((s) => s.status === 'error'),
    runId,
    stages,
    rawCount,
    parsedCount,
    normalizedCount,
    savedCount,
    skippedCount,
    errorCount,
    errors,
    elapsedMs,
  };
}
