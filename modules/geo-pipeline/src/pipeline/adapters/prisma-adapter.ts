// ============================================
// @marinegis/geo-pipeline — Prisma Storage Adapter
// ============================================
// A StorageAdapter implementation backed by Prisma.
//
// This is an OPTIONAL helper — only import this when your consuming
// project uses Prisma. The core pipeline module has no Prisma dependency.
//
// The adapter uses configurable model names so it works with any Prisma
// schema that has the expected field structure.

import type { StorageAdapter, PipelineConfig } from '../types';

// ─── Adapter Configuration ───────────────────────────────────────────

/**
 * Configuration for the Prisma-based storage adapter.
 *
 * @typeParam T - The PrismaClient type (usually inferred automatically)
 */
export interface PrismaAdapterConfig {
  /** A PrismaClient instance (e.g., `new PrismaClient()`). */
  db: Record<string, any>;
  /** Override the Prisma model names used for each entity. */
  modelNames?: {
    /** Model name for pipeline runs (default: 'pipelineRun'). */
    pipelineRun?: string;
    /** Model name for raw data sources (default: 'rawDataSource'). */
    rawDataSource?: string;
    /** Model name for stored items (default: 'maritimeNotice'). */
    item?: string;
  };
}

// ─── Factory Function ────────────────────────────────────────────────

/**
 * Creates a StorageAdapter backed by Prisma.
 *
 * The adapter expects the following fields on each model:
 *
 * **PipelineRun model** (or custom name):
 *   - `id` (string, auto-generated)
 *   - `sourceName` (string)
 *   - `parserType` (string)
 *   - `status` (string)
 *   - `stage` (string)
 *   - `config` (string, JSON)
 *   - `triggeredBy` (string)
 *   - `progress` (number)
 *   - `rawCount`, `parsedCount`, `savedCount`, `skippedCount`, `errorCount` (number)
 *   - `errors` (string, JSON)
 *   - `elapsedMs` (number)
 *   - `finishedAt` (DateTime, optional)
 *
 * **RawDataSource model** (or custom name):
 *   - `id` (string, auto-generated)
 *   - `sourceUrl` (string)
 *   - `sourceName` (string)
 *   - `format` (string)
 *   - `rawContent` (string)
 *   - `status` (string)
 *   - `parserType` (string)
 *   - `fileSize` (number)
 *   - `pipelineRunId` (string)
 *   - `parsedData` (string, optional)
 *   - `normalizedData` (string, optional)
 *   - `itemCount` (number, optional)
 *   - `noticeCount` (number, optional)
 *
 * **Item model** (or custom name):
 *   - `id` (string, auto-generated)
 *   - Any fields you need to store — the adapter passes data through
 *
 * @param config - Adapter configuration with Prisma client and optional model names
 * @returns A StorageAdapter instance
 *
 * @example
 * ```ts
 * import { PrismaClient } from '@prisma/client';
 * import { createPrismaAdapter } from '@marinegis/geo-pipeline/pipeline/adapters/prisma-adapter';
 *
 * const prisma = new PrismaClient();
 * const adapter = createPrismaAdapter({ db: prisma });
 *
 * const engine = new PipelineEngine({ storage: adapter });
 * ```
 */
export function createPrismaAdapter(config: PrismaAdapterConfig): StorageAdapter {
  const db = config.db;
  const models = {
    pipelineRun: config.modelNames?.pipelineRun || 'pipelineRun',
    rawDataSource: config.modelNames?.rawDataSource || 'rawDataSource',
    item: config.modelNames?.item || 'maritimeNotice',
  };

  return {
    async createRun(pipelineConfig: PipelineConfig): Promise<string> {
      const model = db[models.pipelineRun] as any;
      const record = await model.create({
        data: {
          sourceName: pipelineConfig.sourceName || 'Unknown Source',
          parserType: pipelineConfig.parserType || pipelineConfig.sourceType,
          status: 'running',
          stage: 'acquire',
          config: JSON.stringify(pipelineConfig),
          triggeredBy: 'manual',
        },
      });
      return record.id;
    },

    async updateRun(runId: string, data: Record<string, unknown>): Promise<void> {
      const model = db[models.pipelineRun] as any;
      await model.update({
        where: { id: runId },
        data,
      });
    },

    async getRun(runId: string): Promise<Record<string, unknown> | null> {
      const model = db[models.pipelineRun] as any;
      const record = await model.findUnique({
        where: { id: runId },
      });
      if (!record) return null;
      return serializeRun(record);
    },

    async listRuns(limit: number): Promise<Record<string, unknown>[]> {
      const model = db[models.pipelineRun] as any;
      const records = await model.findMany({
        orderBy: { createdAt: 'desc' },
        take: limit,
      });
      return records.map(serializeRun);
    },

    async createRawSource(data: Record<string, unknown>): Promise<string> {
      const model = db[models.rawDataSource] as any;
      const record = await model.create({ data });
      return record.id;
    },

    async updateRawSource(id: string, data: Record<string, unknown>): Promise<void> {
      const model = db[models.rawDataSource] as any;
      await model.update({
        where: { id },
        data,
      });
    },

    async storeItem(data: Record<string, unknown>): Promise<void> {
      const model = db[models.item] as any;
      await model.create({ data });
    },

    async itemExists(query: Record<string, unknown>): Promise<boolean> {
      const model = db[models.item] as any;
      const record = await model.findFirst({ where: query });
      return record !== null;
    },
  };
}

// ─── Serialization Helper ────────────────────────────────────────────

/**
 * Serialize a Prisma run record into a plain object with ISO date strings.
 */
function serializeRun(record: any): Record<string, unknown> {
  return {
    id: record.id,
    sourceName: record.sourceName,
    parserType: record.parserType,
    status: record.status,
    stage: record.stage,
    progress: record.progress,
    rawCount: record.rawCount,
    parsedCount: record.parsedCount,
    savedCount: record.savedCount,
    skippedCount: record.skippedCount ?? 0,
    errorCount: record.errorCount,
    elapsedMs: record.elapsedMs,
    triggeredBy: record.triggeredBy,
    config: record.config ? JSON.parse(record.config) : {},
    errors: record.errors ? JSON.parse(record.errors) : [],
    createdAt: record.createdAt?.toISOString(),
    finishedAt: record.finishedAt?.toISOString(),
  };
}
