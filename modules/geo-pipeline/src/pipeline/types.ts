// ============================================
// @marinegis/geo-pipeline — Pipeline Types
// ============================================
// Generic ETL pipeline type definitions.
// Domain-agnostic: suitable for any data processing workflow.

// ─── Pipeline Stage ──────────────────────────────────────────────────

/** All standard pipeline stage identifiers. */
export type PipelineStage =
  | 'acquire'
  | 'store_raw'
  | 'parse'
  | 'normalize'
  | 'store'
  | 'done'
  | 'error';

/** Status of a pipeline run or individual stage. */
export type PipelineStatus = 'pending' | 'running' | 'done' | 'error';

// ─── Stage Info ──────────────────────────────────────────────────────

/** Runtime information about a pipeline stage during execution. */
export interface StageInfo {
  /** The stage identifier. */
  id: PipelineStage;
  /** Human-readable stage label. */
  label: string;
  /** Human-readable stage description. */
  description: string;
  /** Current execution status of this stage. */
  status: 'pending' | 'running' | 'done' | 'error' | 'skipped';
  /** Time in milliseconds the stage took to execute (set after completion). */
  duration?: number;
  /** Number of items processed in this stage (set after completion). */
  itemCount?: number;
  /** Error message if the stage failed. */
  error?: string;
}

// ─── Stage Definition ────────────────────────────────────────────────

/** Static definition of a pipeline stage (before execution). */
export interface StageDefinition {
  /** The stage identifier. */
  id: PipelineStage;
  /** Human-readable stage label. */
  label: string;
  /** Human-readable description of what this stage does. */
  description: string;
}

// ─── Pipeline Config ─────────────────────────────────────────────────

/** Configuration for a pipeline execution run. */
export interface PipelineConfig {
  /** Type of the data source. */
  sourceType: string;
  /** URL to fetch data from (optional — rawContent or sample data can be used instead). */
  sourceUrl?: string;
  /** Human-readable name for the data source. */
  sourceName?: string;
  /** Identifier for the parser to use during the parse stage. */
  parserType?: string;
  /** Raw content to process directly (skips fetching). */
  rawContent?: string;
  /** If true, use built-in sample data instead of fetching. */
  useSampleData?: boolean;
  /** If true, automatically save processed items during the store stage. */
  autoSave?: boolean;
}

// ─── Pipeline Result ─────────────────────────────────────────────────

/** Result of a pipeline execution run. */
export interface PipelineResult {
  /** Whether the pipeline completed without errors. */
  success: boolean;
  /** Unique identifier for this pipeline run. */
  runId: string;
  /** Per-stage execution details. */
  stages: StageInfo[];
  /** Number of raw data sources acquired. */
  rawCount: number;
  /** Number of items parsed. */
  parsedCount: number;
  /** Number of items normalized. */
  normalizedCount: number;
  /** Number of items saved to storage. */
  savedCount: number;
  /** Number of items skipped (e.g., duplicates). */
  skippedCount: number;
  /** Number of items that encountered errors during processing. */
  errorCount: number;
  /** Error messages collected during execution. */
  errors: string[];
  /** Total execution time in milliseconds. */
  elapsedMs: number;
  /** Optional GeoJSON output produced during normalization. */
  geojson?: Record<string, unknown>;
}

// ─── Data Item ───────────────────────────────────────────────────────

/**
 * A generic data item produced during pipeline processing.
 * Domain-agnostic: the shape of properties is up to the consuming application.
 */
export interface DataItem {
  /** Unique identifier for this item. */
  id?: string;
  /** Human-readable title or name. */
  title?: string;
  /** Source URL this item was derived from. */
  sourceUrl?: string;
  /** Source name this item was derived from. */
  sourceName?: string;
  /** Reference ID from the upstream data source (for deduplication). */
  referenceId?: string;
  /** Geographic latitude (degrees). */
  latitude?: number | null;
  /** Geographic longitude (degrees). */
  longitude?: number | null;
  /** GeoJSON geometry object for this item. */
  geojson?: Record<string, unknown> | null;
  /** Arbitrary domain-specific properties. */
  properties?: Record<string, unknown>;
  /** Raw content associated with this item. */
  rawContent?: string;
}

// ─── Storage Adapter ─────────────────────────────────────────────────

/**
 * Abstracts all database/storage operations for the pipeline.
 *
 * This is the critical decoupling point: the pipeline engine never imports
 * Prisma or any specific ORM. Instead, the consuming project provides a
 * StorageAdapter implementation that maps these generic methods to its
 * own database schema.
 */
export interface StorageAdapter {
  /** Create a new pipeline run record. Returns the run ID. */
  createRun(config: PipelineConfig): Promise<string>;

  /** Update an existing pipeline run record with arbitrary data. */
  updateRun(runId: string, data: Record<string, unknown>): Promise<void>;

  /** Retrieve a pipeline run by ID. Returns null if not found. */
  getRun(runId: string): Promise<Record<string, unknown> | null>;

  /** List pipeline runs, most recent first, up to the given limit. */
  listRuns(limit: number): Promise<Record<string, unknown>[]>;

  /** Create a raw data source record. Returns the source ID. */
  createRawSource(data: Record<string, unknown>): Promise<string>;

  /** Update an existing raw data source record. */
  updateRawSource(id: string, data: Record<string, unknown>): Promise<void>;

  /** Store a single processed item. */
  storeItem(data: Record<string, unknown>): Promise<void>;

  /** Check whether an item matching the query already exists (for deduplication). */
  itemExists(query: Record<string, unknown>): Promise<boolean>;
}

// ─── Pipeline Hooks ──────────────────────────────────────────────────

/**
 * Optional lifecycle hooks for pipeline execution.
 *
 * Implement these to add custom behavior at each stage transition
 * (e.g., logging, metrics, WebSocket notifications).
 */
export interface PipelineHooks {
  /** Called when a pipeline stage begins execution. */
  onStageStart?(stage: PipelineStage, runId: string): Promise<void>;
  /** Called when a pipeline stage completes (success or error). */
  onStageEnd?(stage: PipelineStage, runId: string, info: StageInfo): Promise<void>;
  /** Called for each item after it is successfully parsed. */
  onItemParsed?(item: DataItem, runId: string): Promise<void>;
  /** Called for each item after it is successfully stored. */
  onItemStored?(item: DataItem, runId: string): Promise<void>;
  /** Called when an error occurs during any stage. */
  onError?(error: Error, stage: PipelineStage, runId: string): Promise<void>;
}

// ─── Pipeline Engine Options ─────────────────────────────────────────

/**
 * Configuration options for constructing a PipelineEngine instance.
 */
export interface PipelineEngineOptions {
  /** Required: storage adapter for database operations. */
  storage: StorageAdapter;
  /** Optional: lifecycle hooks. */
  hooks?: PipelineHooks;
  /** Optional: custom stage definitions (defaults to the standard 6-stage pipeline). */
  stageDefinitions?: StageDefinition[];
  /** Optional: custom parser function — converts raw content to structured data items. */
  parseFn?: (rawContent: string, config: PipelineConfig, runId: string) => Promise<DataItem[]>;
  /** Optional: custom deduplication function — returns true if item already exists. */
  dedupFn?: (item: DataItem, storage: StorageAdapter) => Promise<boolean>;
  /** Optional: custom normalization function — transforms/validates an item. Return null to reject. */
  normalizeFn?: (item: DataItem) => DataItem | null;
  /** Optional: custom GeoJSON builder — converts processed items into a FeatureCollection. */
  buildGeoJsonFn?: (items: DataItem[]) => Record<string, unknown> | undefined;
}
