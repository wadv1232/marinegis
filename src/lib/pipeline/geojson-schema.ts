// ============================================
// Maritime GIS - GeoJSON Schema Validation
// ============================================
// Validates GeoJSON output against RFC 7946 with maritime-specific constraints.
// Uses @marinegis/geo-pipeline for core validation and building,
// with maritime-specific property validation layered on top.

// ─── Re-exports from @marinegis/geo-pipeline ─────────────────────────

export {
  VALID_GEOMETRY_TYPES,
  validateCoordinate,
  validateCoordinatesRecursive,
  extractCentroid,
  buildGeoJsonFeature,
  buildGeoJsonFeatureCollection,
} from '@marinegis/geo-pipeline';

export type {
  GeoJsonGeometryType,
} from '@marinegis/geo-pipeline';

// ─── Maritime-Specific Types ──────────────────────────────────────────

/** Maritime-specific feature properties extending the generic FeatureProperties. */
export interface MaritimeFeatureProperties {
  referenceId?: string;
  noticeType?: string;
  severity?: 'emergency' | 'warning' | 'advisory' | 'info';
  chartNumber?: string;
  correctionType?: 'delete' | 'add' | 'change' | 'insert';
  seaArea?: string;
  country?: string;
  region?: string;
  sourceName?: string;
  confidence?: number;
  description?: string;
  keywords?: string[];
  publishedAt?: string;
}

/** Maritime validation result with typed properties. */
export interface GeoJsonValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  geometry: {
    type: GeoJsonGeometryType;
    coordinates: number[] | number[][] | number[][][] | number[][][][];
    centroid?: { lat: number; lng: number };
  } | null;
  properties: MaritimeFeatureProperties;
}

// ─── Maritime-Specific Property Validation ────────────────────────────

const VALID_NOTICE_TYPES = [
  'navigational_warning', 'correction_notice', 'maritime_advisory',
  'weather_warning', 'restricted_area', 'chart_correction',
  'piracy_warning', 'search_and_rescue', 'military_exercise', 'environmental',
] as const;

const VALID_SEVERITIES = ['emergency', 'warning', 'advisory', 'info'] as const;

/**
 * Validates maritime-specific feature properties.
 *
 * Validates noticeType against the allowed enum, severity against allowed values,
 * and applies length constraints to string fields.
 */
function validateMaritimeProperties(props: Record<string, unknown>): {
  valid: boolean;
  errors: string[];
  warnings: string[];
  normalized: MaritimeFeatureProperties;
} {
  const errors: string[] = [];
  const warnings: string[] = [];
  const n: MaritimeFeatureProperties = {};

  if (props.referenceId !== undefined) n.referenceId = String(props.referenceId).substring(0, 200);
  if (props.noticeType !== undefined) {
    if (typeof props.noticeType === 'string' && (VALID_NOTICE_TYPES as readonly string[]).includes(props.noticeType)) {
      n.noticeType = props.noticeType;
    } else {
      warnings.push(`Unknown noticeType "${props.noticeType}"`);
      n.noticeType = 'navigational_warning';
    }
  }
  if (props.severity !== undefined) {
    if ((VALID_SEVERITIES as readonly string[]).includes(props.severity as string)) {
      n.severity = props.severity as MaritimeFeatureProperties['severity'];
    } else {
      warnings.push(`Unknown severity "${props.severity}"`);
      n.severity = 'advisory';
    }
  }
  if (props.confidence !== undefined) {
    const c = Number(props.confidence);
    n.confidence = isNaN(c) ? 0.5 : Math.min(Math.max(c, 0), 1);
  }
  if (props.chartNumber !== undefined) n.chartNumber = String(props.chartNumber).substring(0, 20);
  if (props.correctionType !== undefined) n.correctionType = String(props.correctionType) as MaritimeFeatureProperties['correctionType'];
  if (props.seaArea !== undefined) n.seaArea = String(props.seaArea).substring(0, 200);
  if (props.country !== undefined) n.country = String(props.country).substring(0, 100);
  if (props.region !== undefined) n.region = String(props.region).substring(0, 200);
  if (props.sourceName !== undefined) n.sourceName = String(props.sourceName).substring(0, 200);
  if (props.description !== undefined) n.description = String(props.description).substring(0, 5000);
  if (props.publishedAt !== undefined) n.publishedAt = String(props.publishedAt);
  if (Array.isArray(props.keywords)) {
    n.keywords = props.keywords.filter((k): k is string => typeof k === 'string').slice(0, 10);
  }

  return { valid: errors.length === 0, errors, warnings, normalized: n };
}

// ─── Main Validators ────────────────────────────────────────────────

// Import module validators for internal use
import {
  validateGeoJsonFeature as moduleValidateGeoJsonFeature,
  buildGeoJsonFeature as moduleBuildGeoJsonFeature,
  buildGeoJsonFeatureCollection as moduleBuildGeoJsonFeatureCollection,
} from '@marinegis/geo-pipeline';

/**
 * Validates a GeoJSON Feature object with maritime-specific property validation.
 *
 * Uses the module's coordinate and geometry validation, then applies
 * maritime-specific property validation (noticeType, severity, etc.).
 */
export function validateGeoJsonFeature(feature: unknown): GeoJsonValidationResult {
  // Use module's validation for geometry/coordinate checks
  const baseResult = moduleValidateGeoJsonFeature(feature);

  // Re-validate properties with maritime-specific rules
  const props = (feature && typeof feature === 'object')
    ? (feature as Record<string, unknown>).properties
    : undefined;
  const propResult = validateMaritimeProperties(
    (typeof props === 'object' && props !== null) ? props as Record<string, unknown> : {},
  );

  // Merge errors and warnings
  const errors = [...baseResult.errors, ...propResult.errors];
  const warnings = [...baseResult.warnings, ...propResult.warnings];

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    geometry: baseResult.geometry as GeoJsonValidationResult['geometry'],
    properties: propResult.normalized,
  };
}

/**
 * Validates a GeoJSON geometry object (without Feature wrapper).
 * Wraps in a Feature for full validation including maritime property rules.
 */
export function validateGeoJsonGeometry(geom: Record<string, unknown>, props?: Record<string, unknown>): GeoJsonValidationResult {
  return validateGeoJsonFeature({ type: 'Feature', geometry: geom, properties: props || {} });
}

// ─── Builders ─────────────────────────────────────────────────────────

/**
 * Builds a maritime GeoJSON Feature with schema tag.
 *
 * Wraps the module's buildGeoJsonFeature, adding the maritime-gis-v1 schema marker.
 */
export function buildMaritimeGeoJsonFeature(opts: {
  latitude: number;
  longitude: number;
  properties?: MaritimeFeatureProperties;
}): Record<string, unknown> {
  const { latitude, longitude, properties = {} } = opts;
  const feature = moduleBuildGeoJsonFeature(latitude, longitude, {
    ...properties,
    schema: 'maritime-gis-v1',
  });
  return feature;
}

/**
 * Builds a maritime GeoJSON FeatureCollection.
 * Delegates to the module's builder.
 */
export function buildMaritimeFeatureCollection(
  features: Array<Record<string, unknown>>,
  metadata?: Record<string, unknown>,
): Record<string, unknown> {
  return moduleBuildGeoJsonFeatureCollection(features, metadata);
}
