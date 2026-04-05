// ============================================
// @marinegis/geo-pipeline — GeoJSON Validators
// ============================================
// Domain-agnostic GeoJSON validation functions based on RFC 7946.
// Extracted from the maritime GIS pipeline; all maritime-specific
// logic has been removed for generic reusability.

import {
  VALID_GEOMETRY_TYPES,
  type GeoJsonGeometryType,
  type GeoJsonValidationResult,
  type FeatureProperties,
  type PropertyValidationConfig,
  type PropertySchema,
} from './types';

// ─── Coordinate Validation ───────────────────────────────────────────

/**
 * Validates a single [lng, lat] coordinate pair.
 *
 * Per RFC 7946:
 *   - Longitude must be in [-180, 180]
 *   - Latitude must be in [-90, 90]
 *   - Both values must be finite numbers
 *
 * @param coord - An array expected to contain at least [longitude, latitude]
 * @returns An error string if invalid, or null if valid
 */
export function validateCoordinate(coord: number[]): string | null {
  if (!Array.isArray(coord) || coord.length < 2) {
    return `Invalid coordinate: expected [lng, lat], got ${JSON.stringify(coord)}`;
  }
  const [lng, lat] = coord;

  if (typeof lng !== 'number' || isNaN(lng)) return `Invalid longitude: ${lng}`;
  if (typeof lat !== 'number' || isNaN(lat)) return `Invalid latitude: ${lat}`;
  if (lng < -180 || lng > 180) return `Longitude out of range: ${lng}`;
  if (lat < -90 || lat > 90) return `Latitude out of range: ${lat}`;

  return null;
}

/**
 * Recursively validates coordinate arrays based on geometry type and nesting depth.
 *
 * Each GeoJSON geometry type has a different coordinate nesting structure:
 *   - Point: [lng, lat]
 *   - MultiPoint / LineString: [[lng, lat], ...]
 *   - Polygon / MultiLineString: [[[lng, lat], ...], ...]
 *   - MultiPolygon: [[[[lng, lat], ...], ...], ...]
 *
 * @param coordinates - The coordinates array to validate
 * @param type - The GeoJSON geometry type
 * @param depth - Current nesting depth (used internally for recursion)
 * @returns An error string if invalid, or null if valid
 */
export function validateCoordinatesRecursive(
  coordinates: unknown,
  type: GeoJsonGeometryType,
  depth: number = 0,
): string | null {
  if (!Array.isArray(coordinates)) {
    return `Coordinates must be an array, got ${typeof coordinates}`;
  }

  // Point: depth 0 is the coordinate itself
  if (type === 'Point' && depth === 0) {
    return validateCoordinate(coordinates as number[]);
  }

  // MultiPoint / LineString: depth 0 is array of positions
  if ((type === 'MultiPoint' || type === 'LineString') && depth === 0) {
    for (let i = 0; i < coordinates.length; i++) {
      const err = validateCoordinate(coordinates[i] as number[]);
      if (err) return `Position [${i}]: ${err}`;
    }
    return null;
  }

  // Polygon / MultiLineString: depth <= 1 is rings
  if ((type === 'Polygon' || type === 'MultiLineString') && depth <= 1) {
    for (let i = 0; i < coordinates.length; i++) {
      const err = validateCoordinatesRecursive(coordinates[i], type, depth + 1);
      if (err) return `Ring [${i}]: ${err}`;
    }
    return null;
  }

  // MultiPolygon: depth <= 2 is polygons
  if (type === 'MultiPolygon' && depth <= 2) {
    for (let i = 0; i < coordinates.length; i++) {
      const err = validateCoordinatesRecursive(coordinates[i], type, depth + 1);
      if (err) return `Polygon [${i}]: ${err}`;
    }
    return null;
  }

  // GeometryCollection or unknown nesting — try to recurse further
  for (let i = 0; i < coordinates.length; i++) {
    if (Array.isArray(coordinates[i]) && Array.isArray((coordinates[i] as unknown[])[0])) {
      const err = validateCoordinatesRecursive(coordinates[i], type, depth + 1);
      if (err) return `[${i}]: ${err}`;
    } else {
      const err = validateCoordinate(coordinates[i] as number[]);
      if (err) return `[${i}]: ${err}`;
    }
  }

  return null;
}

// ─── Centroid Extraction ─────────────────────────────────────────────

/**
 * Extracts the centroid (geometric center) from any GeoJSON geometry.
 *
 * For complex geometries (Polygon, MultiPolygon), the centroid is computed
 * from the first ring/polygon only — a simplified approach suitable for
 * most geospatial applications.
 *
 * @param type - The GeoJSON geometry type
 * @param coordinates - The coordinates array
 * @returns `{ lat, lng }` centroid, or null if extraction fails
 */
export function extractCentroid(
  type: GeoJsonGeometryType,
  coordinates: number[] | number[][] | number[][][] | number[][][][],
): { lat: number; lng: number } | null {
  try {
    switch (type) {
      case 'Point': {
        return {
          lat: (coordinates as number[])[1],
          lng: (coordinates as number[])[0],
        };
      }
      case 'MultiPoint':
      case 'LineString': {
        const coords = coordinates as number[][];
        return {
          lat: coords.reduce((sum, p) => sum + p[1], 0) / coords.length,
          lng: coords.reduce((sum, p) => sum + p[0], 0) / coords.length,
        };
      }
      case 'Polygon':
      case 'MultiLineString': {
        const ring = (coordinates as number[][][])[0];
        return {
          lat: ring.reduce((sum, p) => sum + p[1], 0) / ring.length,
          lng: ring.reduce((sum, p) => sum + p[0], 0) / ring.length,
        };
      }
      case 'MultiPolygon': {
        const poly = (coordinates as number[][][][])[0][0];
        return {
          lat: poly.reduce((sum, c) => sum + c[1], 0) / poly.length,
          lng: poly.reduce((sum, c) => sum + c[0], 0) / poly.length,
        };
      }
      default:
        return null;
    }
  } catch {
    return null;
  }
}

// ─── Property Validation ─────────────────────────────────────────────

/**
 * Validates feature properties against an optional schema configuration.
 *
 * When no config is provided, properties pass through as-is with no errors.
 * When config is provided:
 *   - Required fields missing from props produce errors
 *   - Type mismatches produce errors
 *   - Enum violations produce errors
 *   - Custom validate() functions are invoked
 *   - maxLength constraints are enforced on strings
 *   - In strict mode, unknown properties produce warnings
 *
 * @param props - The properties object to validate
 * @param config - Optional validation configuration
 * @returns Validation result with normalized properties
 */
export function validateProperties(
  props: Record<string, unknown>,
  config?: PropertyValidationConfig,
): { valid: boolean; errors: string[]; warnings: string[]; normalized: FeatureProperties } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const normalized: FeatureProperties = {};

  if (!config || !config.schemas || config.schemas.length === 0) {
    // No schema — pass through all properties as-is
    return { valid: true, errors, warnings, normalized: { ...props } };
  }

  const strict = config.strict === true;
  const knownFields = new Set<string>();

  for (const schema of config.schemas) {
    knownFields.add(schema.field);
    const value = props[schema.field];

    // Handle missing values
    if (value === undefined) {
      if (schema.required) {
        errors.push(`Missing required field: "${schema.field}"`);
      } else if (schema.defaultValue !== undefined) {
        normalized[schema.field] = schema.defaultValue;
      }
      continue;
    }

    // Type check
    if (schema.type) {
      const actualType = Array.isArray(value) ? 'array' : typeof value;
      if (actualType !== schema.type) {
        errors.push(`Field "${schema.field}": expected ${schema.type}, got ${actualType}`);
        continue;
      }
    }

    // Enum check
    if (schema.enum && schema.enum.length > 0) {
      if (!schema.enum.includes(value as string | number | boolean)) {
        errors.push(`Field "${schema.field}": value "${value}" is not in allowed values [${schema.enum.join(', ')}]`);
        continue;
      }
    }

    // maxLength check for strings
    if (schema.maxLength && typeof value === 'string' && value.length > schema.maxLength) {
      normalized[schema.field] = value.substring(0, schema.maxLength);
      warnings.push(`Field "${schema.field}": truncated to ${schema.maxLength} characters`);
    } else {
      normalized[schema.field] = value;
    }

    // Custom validation
    if (schema.validate) {
      const customError = schema.validate(value);
      if (customError) {
        errors.push(`Field "${schema.field}": ${customError}`);
      }
    }
  }

  // Strict mode: warn on unknown fields
  if (strict) {
    for (const key of Object.keys(props)) {
      if (!knownFields.has(key)) {
        warnings.push(`Unknown property: "${key}"`);
      }
    }
  }

  return { valid: errors.length === 0, errors, warnings, normalized };
}

// ─── Main Validators ─────────────────────────────────────────────────

/**
 * Validates a complete GeoJSON Feature object.
 *
 * Checks:
 *   - Input is a non-null object
 *   - `type` is "Feature"
 *   - `geometry` is present and valid
 *   - `properties` is valid (optional schema validation)
 *   - Coordinates are within valid ranges
 *
 * @param feature - The value to validate as a GeoJSON Feature
 * @returns Detailed validation result
 */
export function validateGeoJsonFeature(feature: unknown): GeoJsonValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!feature || typeof feature !== 'object') {
    return {
      valid: false,
      errors: ['Input must be a GeoJSON Feature object'],
      warnings,
      geometry: null,
      properties: {},
    };
  }

  const f = feature as Record<string, unknown>;

  if (f.type !== 'Feature') {
    return {
      valid: false,
      errors: [`Expected type "Feature", got "${f.type}"`],
      warnings,
      geometry: null,
      properties: {},
    };
  }

  if (!f.geometry || typeof f.geometry !== 'object') {
    return {
      valid: false,
      errors: ['Missing "geometry" object'],
      warnings,
      geometry: null,
      properties: {},
    };
  }

  const geom = f.geometry as Record<string, unknown>;

  if (!geom.type || typeof geom.type !== 'string') {
    return {
      valid: false,
      errors: ['Geometry missing "type" field'],
      warnings,
      geometry: null,
      properties: {},
    };
  }

  const geomType = geom.type as GeoJsonGeometryType;

  if (!VALID_GEOMETRY_TYPES.includes(geomType)) {
    return {
      valid: false,
      errors: [`Unknown geometry type: "${geomType}"`],
      warnings,
      geometry: null,
      properties: {},
    };
  }

  if (!Array.isArray(geom.coordinates)) {
    return {
      valid: false,
      errors: ['Missing "coordinates" array'],
      warnings,
      geometry: null,
      properties: {},
    };
  }

  // Validate coordinates recursively
  const coordErr = validateCoordinatesRecursive(geom.coordinates, geomType);
  if (coordErr) {
    errors.push(coordErr);
  }

  // Validate properties
  const props =
    typeof f.properties === 'object' && f.properties !== null
      ? (f.properties as Record<string, unknown>)
      : {};

  const propResult = validateProperties(props);
  errors.push(...propResult.errors);
  warnings.push(...propResult.warnings);

  // Extract centroid
  const centroid = extractCentroid(
    geomType,
    geom.coordinates as number[] | number[][] | number[][][] | number[][][][],
  );

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    geometry: {
      type: geomType,
      coordinates: geom.coordinates as number[] | number[][] | number[][][] | number[][][][],
      centroid: centroid || undefined,
    },
    properties: propResult.normalized,
  };
}

/**
 * Validates a GeoJSON geometry object (without Feature wrapper).
 *
 * Internally wraps the geometry in a Feature for validation, then returns
 * the full validation result.
 *
 * @param geometry - The geometry object to validate
 * @param properties - Optional properties to include in validation
 * @returns Detailed validation result
 */
export function validateGeoJsonGeometry(
  geometry: unknown,
  properties?: Record<string, unknown>,
): GeoJsonValidationResult {
  return validateGeoJsonFeature({
    type: 'Feature',
    geometry,
    properties: properties || {},
  });
}
