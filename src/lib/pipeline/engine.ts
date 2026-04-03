// ============================================
// Maritime GIS - Unified Data Pipeline Engine
// ============================================
// Orchestrates the full maritime data flow using @marinegis/geo-pipeline:
//   ACQUIRE → STORE_RAW → PARSE → NORMALIZE → STORE → DONE
//
// Each stage is independently testable and the pipeline
// tracks execution status in the PipelineRun DB model.
//
// This module wraps the generic PipelineEngine with maritime-specific
// adapters, parse functions, and normalization logic defined in adapter.ts.

import { db } from '@/lib/db';
import { PipelineEngine } from '@marinegis/geo-pipeline';
import type { MaritimeContext } from './adapter';
import { buildMaritimeEngineOptions } from './adapter';

// ─── Pipeline Stage Types (re-exported for consumers) ────────────────

export type PipelineStage = 'acquire' | 'store_raw' | 'parse' | 'normalize' | 'store' | 'done' | 'error';
export type PipelineStatus = 'pending' | 'running' | 'done' | 'error';

/** Runtime information about a pipeline stage during execution. */
export interface PipelineStageInfo {
  id: PipelineStage;
  label: string;
  description: string;
  status: 'pending' | 'running' | 'done' | 'error' | 'skipped';
  duration?: number;
  itemCount?: number;
  error?: string;
}

/** Configuration for a pipeline execution run. */
export interface PipelineConfig {
  sourceType: 'pdf' | 'webpage' | 'text' | 'api';
  sourceUrl?: string;
  sourceName?: string;
  parserType?: string;
  rawContent?: string;
  useSampleData?: boolean;
  autoSave?: boolean;
}

/** Result of a pipeline execution run. */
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

// ─── Pipeline Executor ──────────────────────────────────────────────

/**
 * Execute the full maritime data pipeline.
 *
 * Uses the @marinegis/geo-pipeline PipelineEngine with maritime-specific
 * adapter, parse/normalize/dedup functions injected via adapter.ts.
 *
 * Flow: ACQUIRE → STORE_RAW → PARSE → NORMALIZE → STORE → DONE
 */
export async function executePipeline(config: PipelineConfig): Promise<PipelineResult> {
  const sourceName = config.sourceName || 'Unknown Source';
  const parserType = config.parserType || (config.sourceType === 'pdf' ? 'nga_chart_cor' : 'web_search');

  // Build maritime-specific engine options (adapter + injectable functions)
  const { options, context } = buildMaritimeEngineOptions(sourceName, parserType);

  // Create the pipeline engine with maritime options
  const engine = new PipelineEngine(options);

  // Execute the pipeline with the module-compatible config
  const moduleConfig = {
    sourceType: config.sourceType,
    sourceUrl: config.sourceUrl,
    sourceName,
    parserType,
    rawContent: config.rawContent,
    useSampleData: config.useSampleData,
    autoSave: config.autoSave,
  };

  const result = await engine.execute(moduleConfig);

  // Update MaritimeAgent stats after pipeline completes
  if (context.agentId && context.savedCount > 0) {
    try {
      await db.maritimeAgent.update({
        where: { id: context.agentId },
        data: {
          noticeCount: { increment: context.savedCount },
          lastRunAt: new Date(),
          lastRunStatus: result.success ? 'success' : 'error',
          lastRunError: result.errors.length > 0 ? result.errors.slice(0, 3).join('; ') : '',
        },
      });
    } catch {
      // Non-fatal: don't fail pipeline if agent stats update fails
    }
  }

  // Map module result to our PipelineResult type (structurally identical)
  return {
    success: result.success,
    runId: result.runId,
    stages: result.stages as PipelineStageInfo[],
    rawCount: result.rawCount,
    parsedCount: result.parsedCount,
    normalizedCount: result.normalizedCount,
    savedCount: result.savedCount,
    skippedCount: result.skippedCount,
    errorCount: result.errorCount,
    errors: result.errors,
    elapsedMs: result.elapsedMs,
    geojson: result.geojson,
  };
}

// ─── Pipeline History ───────────────────────────────────────────────

/**
 * Retrieve pipeline run history from the database.
 *
 * Uses direct Prisma queries to include rawSources relationship
 * which the generic adapter's listRuns doesn't support.
 */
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

/**
 * Retrieve a single pipeline run by ID with raw sources included.
 *
 * Uses direct Prisma queries for the rawSources include
 * which provides the full data traceability chain.
 */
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
