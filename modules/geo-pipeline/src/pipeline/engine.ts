// ============================================
// @marinegis/geo-pipeline — Pipeline Engine
// ============================================
// Generic ETL pipeline engine with pluggable storage, parsing,
// normalization, deduplication, and GeoJSON building.
//
// The engine is designed to be completely domain-agnostic:
//   - All database operations go through a StorageAdapter
//   - Parsing logic is injected via options.parseFn
//   - Normalization logic is injected via options.normalizeFn
//   - Deduplication logic is injected via options.dedupFn
//   - GeoJSON building is injected via options.buildGeoJsonFn

import { DEFAULT_STAGES } from './stages';
import {
  validateGeoJsonFeature,
  buildGeoJsonFeature,
  buildGeoJsonFeatureCollection,
} from '../geojson';
import type {
  PipelineStage,
  StageInfo,
  PipelineConfig,
  PipelineResult,
  StorageAdapter,
  PipelineHooks,
  StageDefinition,
  DataItem,
  PipelineEngineOptions,
} from './types';

// ─── PipelineEngine ──────────────────────────────────────────────────

/**
 * A configurable ETL pipeline engine.
 *
 * Usage:
 * ```ts
 * const engine = new PipelineEngine({
 *   storage: myAdapter,
 *   parseFn: (raw, config, runId) => parseMyData(raw),
 *   normalizeFn: (item) => normalizeMyData(item),
 *   dedupFn: (item, storage) => storage.itemExists({ referenceId: item.referenceId }),
 * });
 *
 * const result = await engine.execute({
 *   sourceType: 'csv',
 *   sourceUrl: 'https://example.com/data.csv',
 *   sourceName: 'My Dataset',
 * });
 * ```
 */
export class PipelineEngine {
  private storage: StorageAdapter;
  private hooks: PipelineHooks | undefined;
  private stageDefinitions: StageDefinition[];
  private parseFn: ((rawContent: string, config: PipelineConfig, runId: string) => Promise<DataItem[]>) | undefined;
  private dedupFn: ((item: DataItem, storage: StorageAdapter) => Promise<boolean>) | undefined;
  private normalizeFn: ((item: DataItem) => DataItem | null) | undefined;
  private buildGeoJsonFn: ((items: DataItem[]) => Record<string, unknown> | undefined) | undefined;

  constructor(options: PipelineEngineOptions) {
    this.storage = options.storage;
    this.hooks = options.hooks;
    this.stageDefinitions = options.stageDefinitions ?? DEFAULT_STAGES;
    this.parseFn = options.parseFn;
    this.dedupFn = options.dedupFn;
    this.normalizeFn = options.normalizeFn;
    this.buildGeoJsonFn = options.buildGeoJsonFn;
  }

  // ─── Public API ──────────────────────────────────────────────────

  /**
   * Execute the full pipeline with the given configuration.
   *
   * Runs through all configured stages sequentially:
   *   ACQUIRE → STORE_RAW → PARSE → NORMALIZE → STORE → DONE
   *
   * @param config - Pipeline configuration
   * @returns Complete pipeline result with per-stage details
   */
  async execute(config: PipelineConfig): Promise<PipelineResult> {
    const startTime = Date.now();
    const stages = this.createStages();
    const errors: string[] = [];
    let rawCount = 0;
    let parsedCount = 0;
    let normalizedCount = 0;
    let savedCount = 0;
    let skippedCount = 0;
    let errorCount = 0;

    // Runtime state shared between stages
    let acquiredRawContent = '';
    let rawDataSourceId = '';
    let parsedItems: DataItem[] = [];

    const sourceName = config.sourceName || 'Unknown Source';
    const parserType = config.parserType || config.sourceType;

    // ── Create pipeline run ────────────────────────────────────────
    let runId: string;
    try {
      runId = await this.storage.createRun({
        ...config,
        sourceName,
        parserType,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return this.buildResult(
        'unknown',
        stages,
        0, 0, 0, 0, 0, 0,
        [`Failed to create pipeline run: ${msg}`],
        Date.now() - startTime,
      );
    }

    // ── Stage 1: ACQUIRE ───────────────────────────────────────────
    const acquireStage = stages[0];
    if (!acquireStage) {
      return this.buildResult(runId, stages, 0, 0, 0, 0, 0, 0, ['No acquire stage found'], Date.now() - startTime);
    }
    acquireStage.status = 'running';
    await this.fireHook('onStageStart', 'acquire', runId);

    try {
      if (config.useSampleData || !config.sourceUrl) {
        // Use sample data or empty content
        acquiredRawContent = config.rawContent || `__SAMPLE_DATA__\nRUN_ID:${runId}\nTIMESTAMP:${Date.now()}`;
        rawCount = 1;
      } else if (config.rawContent) {
        acquiredRawContent = config.rawContent;
        rawCount = 1;
      } else {
        // Fetch from URL
        const response = await fetch(config.sourceUrl!, {
          signal: AbortSignal.timeout(60000),
          headers: { 'User-Agent': 'GeoPipeline/1.0' },
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        const buffer = await response.arrayBuffer();

        if (config.sourceType === 'pdf') {
          acquiredRawContent = await this.extractPdfText(buffer);
        } else {
          acquiredRawContent = new TextDecoder().decode(buffer);
        }
        rawCount = 1;
      }

      acquireStage.status = 'done';
      acquireStage.duration = Date.now() - startTime;
      acquireStage.itemCount = rawCount;
      await this.fireStageEnd('acquire', runId, acquireStage);
    } catch (err) {
      acquireStage.status = 'error';
      acquireStage.error = err instanceof Error ? err.message : String(err);
      errors.push(`ACQUIRE failed: ${acquireStage.error}`);
      errorCount++;
      await this.updateRunError(runId, 'acquire', 0, errors, Date.now() - startTime);
      await this.fireStageEnd('acquire', runId, acquireStage);
      return this.buildResult(runId, stages, rawCount, parsedCount, normalizedCount, savedCount, skippedCount, errorCount, errors, Date.now() - startTime);
    }

    // ── Stage 2: STORE_RAW ────────────────────────────────────────
    if (stages.length > 1) {
      const storeRawStage = stages[1];
      storeRawStage.status = 'running';
      await this.fireHook('onStageStart', 'store_raw', runId);

      try {
        rawDataSourceId = await this.storage.createRawSource({
          sourceUrl: config.sourceUrl || '',
          sourceName,
          format: config.sourceType,
          rawContent: acquiredRawContent.substring(0, 100000),
          status: 'pending',
          parserType,
          fileSize: acquiredRawContent.length,
          pipelineRunId: runId,
        });

        await this.storage.updateRun(runId, { rawCount: 1, stage: 'store_raw' });

        storeRawStage.status = 'done';
        storeRawStage.duration = Date.now() - startTime;
        storeRawStage.itemCount = 1;
        await this.fireStageEnd('store_raw', runId, storeRawStage);
      } catch (err) {
        storeRawStage.status = 'error';
        storeRawStage.error = err instanceof Error ? err.message : String(err);
        errors.push(`STORE_RAW failed: ${storeRawStage.error}`);
        errorCount++;
        await this.updateRunError(runId, 'store_raw', 10, errors, Date.now() - startTime);
        await this.fireStageEnd('store_raw', runId, storeRawStage);
        return this.buildResult(runId, stages, rawCount, parsedCount, normalizedCount, savedCount, skippedCount, errorCount, errors, Date.now() - startTime);
      }
    }

    // ── Stage 3: PARSE ─────────────────────────────────────────────
    if (stages.length > 2) {
      const parseStage = stages[2];
      parseStage.status = 'running';
      await this.fireHook('onStageStart', 'parse', runId);

      try {
        if (this.parseFn) {
          parsedItems = await this.parseFn(acquiredRawContent, config, runId);
        } else {
          // Default: generic text parser — splits by lines
          parsedItems = this.parseGenericText(acquiredRawContent, sourceName, config.sourceUrl || '');
        }

        parsedCount = parsedItems.length;

        // Update raw source with parsed data
        if (rawDataSourceId) {
          await this.storage.updateRawSource(rawDataSourceId, {
            status: 'parsed',
            parsedData: JSON.stringify(parsedItems.slice(0, 100)),
            itemCount: parsedCount,
          });
        }

        parseStage.status = 'done';
        parseStage.duration = Date.now() - startTime;
        parseStage.itemCount = parsedCount;
        await this.fireStageEnd('parse', runId, parseStage);
      } catch (err) {
        parseStage.status = 'error';
        parseStage.error = err instanceof Error ? err.message : String(err);
        errors.push(`PARSE failed: ${parseStage.error}`);
        errorCount++;
        await this.updateRunError(runId, 'parse', 30, errors, Date.now() - startTime);
        await this.fireStageEnd('parse', runId, parseStage);
        return this.buildResult(runId, stages, rawCount, parsedCount, normalizedCount, savedCount, skippedCount, errorCount, errors, Date.now() - startTime);
      }
    }

    // ── Stage 4: NORMALIZE ────────────────────────────────────────
    if (stages.length > 3) {
      const normalizeStage = stages[3];
      normalizeStage.status = 'running';
      await this.fireHook('onStageStart', 'normalize', runId);

      try {
        const normalizedItems: DataItem[] = [];
        const validatedFeatures: Array<Record<string, unknown>> = [];

        for (const item of parsedItems) {
          try {
            let processed: DataItem | null = item;

            // Apply custom normalization
            if (this.normalizeFn) {
              processed = this.normalizeFn(item);
            } else {
              // Default normalization: validate coordinates and build GeoJSON
              processed = this.defaultNormalize(item);
            }

            if (!processed) {
              skippedCount++;
              continue;
            }

            // Build GeoJSON feature for items with coordinates
            if (
              processed.latitude !== null &&
              processed.latitude !== undefined &&
              processed.longitude !== null &&
              processed.longitude !== undefined
            ) {
              const feature = buildGeoJsonFeature(
                processed.latitude,
                processed.longitude,
                processed.properties || {},
              );
              const validation = validateGeoJsonFeature(feature);
              if (validation.valid) {
                processed.geojson = feature.geometry as Record<string, unknown>;
                if (validation.geometry?.centroid) {
                  processed.latitude = validation.geometry.centroid.lat;
                  processed.longitude = validation.geometry.centroid.lng;
                }
                validatedFeatures.push(feature);
              } else {
                errors.push(
                  `Normalization warning for "${item.title || 'unnamed'}": ${validation.errors.join(', ')}`,
                );
              }
            }

            normalizedItems.push(processed);
            await this.fireHook('onItemParsed', processed, runId);
          } catch (itemErr) {
            errorCount++;
            errors.push(
              `Item normalization error: ${itemErr instanceof Error ? itemErr.message : String(itemErr)}`,
            );
          }
        }

        normalizedCount = normalizedItems.length;

        // Build GeoJSON FeatureCollection
        let geojson: Record<string, unknown> | undefined;
        if (this.buildGeoJsonFn) {
          geojson = this.buildGeoJsonFn(normalizedItems);
        } else if (validatedFeatures.length > 0) {
          geojson = buildGeoJsonFeatureCollection(validatedFeatures, {
            source: sourceName,
            parser: parserType,
            totalFeatures: validatedFeatures.length,
            createdAt: new Date().toISOString(),
          });
        }

        // Update raw source with normalized data
        if (rawDataSourceId) {
          await this.storage.updateRawSource(rawDataSourceId, {
            status: 'normalized',
            normalizedData: JSON.stringify(geojson || {}),
            itemCount: normalizedCount,
          });
        }

        // Replace parsedItems with normalized for the store stage
        parsedItems = normalizedItems;

        normalizeStage.status = 'done';
        normalizeStage.duration = Date.now() - startTime;
        normalizeStage.itemCount = normalizedCount;
        await this.fireStageEnd('normalize', runId, normalizeStage);
      } catch (err) {
        normalizeStage.status = 'error';
        normalizeStage.error = err instanceof Error ? err.message : String(err);
        errors.push(`NORMALIZE failed: ${normalizeStage.error}`);
        errorCount++;
        await this.updateRunError(runId, 'normalize', 50, errors, Date.now() - startTime);
        await this.fireStageEnd('normalize', runId, normalizeStage);
        return this.buildResult(runId, stages, rawCount, parsedCount, normalizedCount, savedCount, skippedCount, errorCount, errors, Date.now() - startTime);
      }
    }

    // ── Stage 5: STORE ─────────────────────────────────────────────
    if (stages.length > 4 && config.autoSave !== false) {
      const storeStage = stages[4];
      storeStage.status = 'running';
      await this.fireHook('onStageStart', 'store', runId);

      try {
        for (const item of parsedItems) {
          try {
            if (!item.title && !item.referenceId) {
              skippedCount++;
              continue;
            }

            // Deduplication check
            if (this.dedupFn) {
              const exists = await this.dedupFn(item, this.storage);
              if (exists) {
                skippedCount++;
                continue;
              }
            } else {
              // Default dedup: check by referenceId
              if (item.referenceId) {
                const exists = await this.storage.itemExists({ referenceId: item.referenceId });
                if (exists) {
                  skippedCount++;
                  continue;
                }
              }
            }

            await this.storage.storeItem({
              title: (item.title || '').substring(0, 500),
              latitude: item.latitude,
              longitude: item.longitude,
              geojson: item.geojson ? JSON.stringify(item.geojson) : null,
              sourceUrl: item.sourceUrl || '',
              sourceName: item.sourceName || sourceName,
              referenceId: item.referenceId || '',
              properties: item.properties,
              rawContent: item.rawContent,
              pipelineRunId: runId,
            });
            savedCount++;
            await this.fireHook('onItemStored', item, runId);
          } catch (itemErr) {
            errorCount++;
            errors.push(`Save error: ${itemErr instanceof Error ? itemErr.message : String(itemErr)}`);
          }
        }

        // Update raw source status
        if (rawDataSourceId) {
          await this.storage.updateRawSource(rawDataSourceId, {
            status: 'stored',
            noticeCount: savedCount,
          });
        }

        storeStage.status = 'done';
        storeStage.duration = Date.now() - startTime;
        storeStage.itemCount = savedCount;
        await this.fireStageEnd('store', runId, storeStage);
      } catch (err) {
        storeStage.status = 'error';
        storeStage.error = err instanceof Error ? err.message : String(err);
        errors.push(`STORE failed: ${storeStage.error}`);
        errorCount++;
        await this.fireStageEnd('store', runId, storeStage);
      }
    } else if (stages.length > 4) {
      // Store stage skipped (autoSave === false)
      stages[4].status = 'skipped';
      stages[4].duration = Date.now() - startTime;
    }

    // ── Stage 6: DONE ──────────────────────────────────────────────
    const doneStage = stages.find((s) => s.id === 'done');
    if (doneStage) {
      doneStage.status = 'done';
      doneStage.duration = Date.now() - startTime;
      await this.fireHook('onStageStart', 'done', runId);
      await this.fireStageEnd('done', runId, doneStage);
    }

    // ── Finalize run ───────────────────────────────────────────────
    const elapsedMs = Date.now() - startTime;
    const hasErrors = stages.some((s) => s.status === 'error');

    try {
      await this.storage.updateRun(runId, {
        status: hasErrors ? 'error' : 'done',
        stage: 'done',
        progress: 100,
        errors: JSON.stringify(errors),
        elapsedMs,
        rawCount,
        parsedCount,
        normalizedCount,
        savedCount,
        skippedCount,
        errorCount,
        finishedAt: new Date().toISOString(),
      });
    } catch {
      // Non-fatal: don't fail the pipeline if final update fails
    }

    // Get geojson if built during normalize stage
    let geojson: Record<string, unknown> | undefined;
    if (this.buildGeoJsonFn) {
      geojson = this.buildGeoJsonFn(parsedItems);
    }

    return this.buildResult(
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
      geojson,
    );
  }

  /**
   * Retrieve pipeline run history from storage.
   *
   * @param limit - Maximum number of runs to return (default 10)
   * @returns Array of run records, most recent first
   */
  async getRunHistory(limit: number = 10): Promise<Record<string, unknown>[]> {
    return this.storage.listRuns(limit);
  }

  /**
   * Retrieve a single pipeline run by ID.
   *
   * @param runId - The pipeline run identifier
   * @returns The run record, or null if not found
   */
  async getRun(runId: string): Promise<Record<string, unknown> | null> {
    return this.storage.getRun(runId);
  }

  // ─── Private Helpers ─────────────────────────────────────────────

  /**
   * Create initialized StageInfo array from definitions.
   */
  private createStages(): StageInfo[] {
    return this.stageDefinitions.map((def) => ({
      ...def,
      status: 'pending' as const,
    }));
  }

  /**
   * Build a PipelineResult object.
   */
  private buildResult(
    runId: string,
    stages: StageInfo[],
    rawCount: number,
    parsedCount: number,
    normalizedCount: number,
    savedCount: number,
    skippedCount: number,
    errorCount: number,
    errors: string[],
    elapsedMs: number,
    geojson?: Record<string, unknown>,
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
      geojson,
    };
  }

  /**
   * Update the pipeline run record with error state.
   */
  private async updateRunError(
    runId: string,
    stage: string,
    progress: number,
    errors: string[],
    elapsedMs: number,
  ): Promise<void> {
    try {
      await this.storage.updateRun(runId, {
        status: 'error',
        stage,
        progress,
        errors: JSON.stringify(errors),
        elapsedMs,
        finishedAt: new Date().toISOString(),
      });
    } catch {
      // Non-fatal
    }
  }

  /**
   * Extract text content from a PDF buffer using pdftotext.
   * Falls back to raw text extraction if pdftotext is unavailable.
   */
  private async extractPdfText(buffer: ArrayBuffer): Promise<string> {
    try {
      const { spawnSync } = await import('child_process');
      const fs = await import('fs');
      const os = await import('os');
      const path = await import('path');
      const crypto = await import('crypto');

      const tmpDir = os.tmpdir();
      const tmpId = crypto.randomBytes(8).toString('hex');
      const tmpPdf = path.join(tmpDir, `geo-pipe-${tmpId}.pdf`);
      const tmpTxt = path.join(tmpDir, `geo-pipe-${tmpId}.txt`);

      try {
        fs.writeFileSync(tmpPdf, Buffer.from(buffer));
        const result = spawnSync(
          '/usr/bin/pdftotext',
          ['-layout', '-enc', 'UTF-8', tmpPdf, tmpTxt],
          { timeout: 30000, encoding: 'utf-8' },
        );
        if (result.error) throw new Error(`pdftotext failed: ${result.error.message}`);
        if (result.status !== 0) throw new Error(`pdftotext exit code ${result.status}`);
        return fs.readFileSync(tmpTxt, 'utf-8');
      } finally {
        try { fs.unlinkSync(tmpPdf); } catch { /* ignore */ }
        try { fs.unlinkSync(tmpTxt); } catch { /* ignore */ }
      }
    } catch {
      // Fallback: try to decode as text
      return new TextDecoder().decode(buffer);
    }
  }

  /**
   * Default generic text parser — splits content by lines.
   */
  private parseGenericText(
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
      });
    }

    return items;
  }

  /**
   * Default item normalization — validates coordinates and returns the item.
   * Returns null if the item has no title and no referenceId.
   */
  private defaultNormalize(item: DataItem): DataItem | null {
    if (!item.title && !item.referenceId) return null;
    return item;
  }

  /**
   * Fire a lifecycle hook if defined, catching any errors.
   */
  private async fireHook(
    hookName: 'onStageStart' | 'onStageEnd' | 'onItemParsed' | 'onItemStored' | 'onError',
    ...args: unknown[]
  ): Promise<void> {
    if (!this.hooks || !this.hooks[hookName]) return;
    try {
      await (this.hooks[hookName] as (...a: unknown[]) => Promise<void>)(...args);
    } catch {
      // Hooks should never break the pipeline
    }
  }

  /**
   * Fire the onStageEnd hook with a StageInfo object.
   */
  private async fireStageEnd(stage: PipelineStage, runId: string, info: StageInfo): Promise<void> {
    await this.fireHook('onStageEnd', stage, runId, info);
  }
}
