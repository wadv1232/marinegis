// ============================================
// @marinegis/geo-pipeline — GeoJSON Types
// ============================================
// GeoJSON type definitions based on RFC 7946.
// Domain-agnostic: suitable for any geospatial application.

// ─── Geometry Types ──────────────────────────────────────────────────

/** All valid GeoJSON geometry type names per RFC 7946. */
export const VALID_GEOMETRY_TYPES = [
  'Point',
  'MultiPoint',
  'LineString',
  'MultiLineString',
  'Polygon',
  'MultiPolygon',
  'GeometryCollection',
] as const;

/** Union of all valid GeoJSON geometry type strings. */
export type GeoJsonGeometryType = (typeof VALID_GEOMETRY_TYPES)[number];

// ─── Coordinate Types ────────────────────────────────────────────────

/** A single [lng, lat] position. Per RFC 7946, longitude precedes latitude. */
export type Position = [number, number] | [number, number, number] | [number, number, number, number];

/** Array of positions (MultiPoint / LineString coordinates). */
export type PositionArray = Position[];

/** Array of linear rings (Polygon / MultiLineString coordinates).
 *  Per RFC 7946, the first ring is the exterior, subsequent rings are holes. */
export type RingArray = PositionArray[];

/** Array of polygon coordinate arrays (MultiPolygon coordinates). */
export type PolygonArray = RingArray[];

// ─── Geometry Objects ────────────────────────────────────────────────

/** GeoJSON Point geometry. */
export interface GeoJsonPoint {
  type: 'Point';
  coordinates: Position;
}

/** GeoJSON MultiPoint geometry. */
export interface GeoJsonMultiPoint {
  type: 'MultiPoint';
  coordinates: PositionArray;
}

/** GeoJSON LineString geometry. */
export interface GeoJsonLineString {
  type: 'LineString';
  coordinates: PositionArray;
}

/** GeoJSON MultiLineString geometry. */
export interface GeoJsonMultiLineString {
  type: 'MultiLineString';
  coordinates: RingArray;
}

/** GeoJSON Polygon geometry. */
export interface GeoJsonPolygon {
  type: 'Polygon';
  coordinates: RingArray;
}

/** GeoJSON MultiPolygon geometry. */
export interface GeoJsonMultiPolygon {
  type: 'MultiPolygon';
  coordinates: PolygonArray;
}

/** GeoJSON GeometryCollection — contains zero or more geometry objects. */
export interface GeoJsonGeometryCollection {
  type: 'GeometryCollection';
  geometries: GeoJsonGeometry[];
}

/** Discriminated union of all GeoJSON geometry types. */
export type GeoJsonGeometry =
  | GeoJsonPoint
  | GeoJsonMultiPoint
  | GeoJsonLineString
  | GeoJsonMultiLineString
  | GeoJsonPolygon
  | GeoJsonMultiPolygon
  | GeoJsonGeometryCollection;

// ─── Feature Types ───────────────────────────────────────────────────

/** Generic feature properties — any string-keyed mapping of unknown values. */
export type FeatureProperties = Record<string, unknown>;

/** A GeoJSON Feature with typed geometry and generic properties. */
export interface GeoJsonFeature {
  type: 'Feature';
  geometry: GeoJsonGeometry | null;
  properties: FeatureProperties;
  id?: string | number;
}

/** A GeoJSON FeatureCollection with optional metadata. */
export interface GeoJsonFeatureCollection {
  type: 'FeatureCollection';
  features: GeoJsonFeature[];
  metadata?: Record<string, unknown>;
}

// ─── Validation Result ───────────────────────────────────────────────

/** Result of validating a GeoJSON feature or geometry. */
export interface GeoJsonValidationResult {
  /** Whether the input passed all validation checks. */
  valid: boolean;
  /** Human-readable validation error messages. */
  errors: string[];
  /** Non-fatal validation warnings. */
  warnings: string[];
  /** Extracted geometry information, or null if geometry is invalid/missing. */
  geometry: {
    type: GeoJsonGeometryType;
    coordinates: number[] | number[][] | number[][][] | number[][][][];
    centroid?: { lat: number; lng: number };
  } | null;
  /** Validated/normalized feature properties. */
  properties: FeatureProperties;
}

// ─── Property Validation Schema ──────────────────────────────────────

/** Schema definition for a single property field. */
export interface PropertySchema {
  /** The property key name. */
  field: string;
  /** Expected type of the value ('string' | 'number' | 'boolean' | 'object' | 'array'). */
  type?: 'string' | 'number' | 'boolean' | 'object' | 'array';
  /** If set, the value must be one of these allowed values. */
  enum?: (string | number | boolean)[];
  /** Whether this field is required. Defaults to false. */
  required?: boolean;
  /** Maximum string length (for string fields). */
  maxLength?: number;
  /** Custom validation function. Return an error string or null if valid. */
  validate?: (value: unknown) => string | null;
  /** Default value to use when the field is missing and not required. */
  defaultValue?: unknown;
}

/** Configuration for property validation against a schema. */
export interface PropertyValidationConfig {
  /** Array of property schemas to validate against. */
  schemas: PropertySchema[];
  /** When true, properties not defined in schemas produce warnings. Defaults to false. */
  strict?: boolean;
}
