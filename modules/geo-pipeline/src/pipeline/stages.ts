// ============================================
// @marinegis/geo-pipeline — Default Stage Definitions
// ============================================

import type { StageDefinition } from './types';

/**
 * Standard 6-stage pipeline definition.
 *
 * ACQUIRE → STORE_RAW → PARSE → NORMALIZE → STORE → DONE
 *
 * Each stage has a fixed ID, label, and description. Stages are executed
 * sequentially; if any stage fails, the pipeline terminates with an error result.
 */
export const DEFAULT_STAGES: StageDefinition[] = [
  { id: 'acquire', label: 'Acquire Data', description: 'Fetch raw data from source' },
  { id: 'store_raw', label: 'Store Raw', description: 'Store raw content' },
  { id: 'parse', label: 'Parse', description: 'Extract structured data' },
  { id: 'normalize', label: 'Normalize', description: 'Validate and normalize data' },
  { id: 'store', label: 'Store', description: 'Save processed items' },
  { id: 'done', label: 'Complete', description: 'Processing complete' },
];
