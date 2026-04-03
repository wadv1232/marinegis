// ============================================
// @marinegis/geo-pipeline — Main Entry Point
// ============================================
// Reusable GeoJSON validation and data pipeline engine
// for geospatial data processing.
//
// Usage:
//   import { PipelineEngine, validateGeoJsonFeature, buildGeoJsonFeature } from '@marinegis/geo-pipeline';

// ─── GeoJSON Sub-Module ──────────────────────────────────────────────
export {
  // Types
  VALID_GEOMETRY_TYPES,
  type GeoJsonGeometryType,
  type Position,
  type PositionArray,
  type RingArray,
  type PolygonArray,
  type GeoJsonPoint,
  type GeoJsonMultiPoint,
  type GeoJsonLineString,
  type GeoJsonMultiLineString,
  type GeoJsonPolygon,
  type GeoJsonMultiPolygon,
  type GeoJsonGeometryCollection,
  type GeoJsonGeometry,
  type FeatureProperties,
  type GeoJsonFeature,
  type GeoJsonFeatureCollection,
  type GeoJsonValidationResult,
  type PropertySchema,
  type PropertyValidationConfig,
} from './geojson';

export {
  // Validators
  validateCoordinate,
  validateCoordinatesRecursive,
  extractCentroid,
  validateProperties,
  validateGeoJsonFeature,
  validateGeoJsonGeometry,
  // Builders
  buildGeoJsonFeature,
  buildGeoJsonFeatureCollection,
  buildBboxFeature,
  buildCircleFeature,
  buildMultiPointFeature,
} from './geojson';

// ─── Pipeline Sub-Module ─────────────────────────────────────────────
export {
  // Types
  type PipelineStage,
  type PipelineStatus,
  type StageInfo,
  type StageDefinition,
  type PipelineConfig,
  type PipelineResult,
  type DataItem,
  type StorageAdapter,
  type PipelineHooks,
  type PipelineEngineOptions,
} from './pipeline';

export {
  // Engine
  PipelineEngine,
  // Stage definitions
  DEFAULT_STAGES,
  // Prisma adapter
  createPrismaAdapter,
} from './pipeline';

export type { PrismaAdapterConfig } from './pipeline';
