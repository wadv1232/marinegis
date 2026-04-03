// ============================================
// Maritime GIS - GeoJSON Schema Validation
// ============================================
// Validates GeoJSON output against RFC 7946 with maritime-specific constraints.
// Ensures all geographic data follows a standardized format before database storage.

const VALID_GEOMETRY_TYPES = [
  'Point', 'MultiPoint', 'LineString', 'MultiLineString',
  'Polygon', 'MultiPolygon', 'GeometryCollection',
] as const;

export type GeoJsonGeometryType = (typeof VALID_GEOMETRY_TYPES)[number];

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

function validateCoordinate(coord: number[]): string | null {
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

function validateCoordinatesRecursive(
  coordinates: unknown, type: GeoJsonGeometryType, depth: number = 0,
): string | null {
  if (!Array.isArray(coordinates)) return `Coordinates must be an array, got ${typeof coordinates}`;

  if (type === 'Point' && depth === 0) return validateCoordinate(coordinates as number[]);
  if ((type === 'MultiPoint' || type === 'LineString') && depth === 0) {
    for (let i = 0; i < coordinates.length; i++) {
      const err = validateCoordinate(coordinates[i] as number[]);
      if (err) return `Position [${i}]: ${err}`;
    }
    return null;
  }
  if ((type === 'Polygon' || type === 'MultiLineString') && depth <= 1) {
    for (let i = 0; i < coordinates.length; i++) {
      const err = validateCoordinatesRecursive(coordinates[i], type, depth + 1);
      if (err) return `Ring [${i}]: ${err}`;
    }
    return null;
  }
  if (type === 'MultiPolygon' && depth <= 2) {
    for (let i = 0; i < coordinates.length; i++) {
      const err = validateCoordinatesRecursive(coordinates[i], type, depth + 1);
      if (err) return `Polygon [${i}]: ${err}`;
    }
    return null;
  }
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

function extractCentroid(
  type: GeoJsonGeometryType,
  coordinates: number[] | number[][] | number[][][] | number[][][][],
): { lat: number; lng: number } | null {
  try {
    switch (type) {
      case 'Point':
        return { lat: (coordinates as number[])[1], lng: (coordinates as number[])[0] };
      case 'MultiPoint':
      case 'LineString': {
        const c = coordinates as number[][];
        return { lat: c.reduce((s, p) => s + p[1], 0) / c.length, lng: c.reduce((s, p) => s + p[0], 0) / c.length };
      }
      case 'Polygon':
      case 'MultiLineString': {
        const r = (coordinates as number[][][])[0];
        return { lat: r.reduce((s, p) => s + p[1], 0) / r.length, lng: r.reduce((s, p) => s + p[0], 0) / r.length };
      }
      case 'MultiPolygon': {
        const p = (coordinates as number[][][][])[0][0];
        return { lat: p.reduce((s, c) => s + c[1], 0) / p.length, lng: p.reduce((s, c) => s + c[0], 0) / p.length };
      }
      default: return null;
    }
  } catch { return null; }
}

function validateProperties(props: Record<string, unknown>): {
  valid: boolean; errors: string[]; warnings: string[]; normalized: MaritimeFeatureProperties;
} {
  const errors: string[] = [];
  const warnings: string[] = [];
  const n: MaritimeFeatureProperties = {};

  const validTypes = ['navigational_warning', 'correction_notice', 'maritime_advisory', 'weather_warning', 'restricted_area', 'chart_correction', 'piracy_warning', 'search_and_rescue', 'military_exercise', 'environmental'];
  const validSev = ['emergency', 'warning', 'advisory', 'info'];

  if (props.referenceId !== undefined) n.referenceId = String(props.referenceId).substring(0, 200);
  if (props.noticeType !== undefined) {
    if (typeof props.noticeType === 'string' && validTypes.includes(props.noticeType)) {
      n.noticeType = props.noticeType;
    } else { warnings.push(`Unknown noticeType "${props.noticeType}"`); n.noticeType = 'navigational_warning'; }
  }
  if (props.severity !== undefined) {
    if (validSev.includes(props.severity as string)) n.severity = props.severity as MaritimeFeatureProperties['severity'];
    else { warnings.push(`Unknown severity "${props.severity}"`); n.severity = 'advisory'; }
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
  if (Array.isArray(props.keywords)) n.keywords = props.keywords.filter((k): k is string => typeof k === 'string').slice(0, 10);

  return { valid: errors.length === 0, errors, warnings, normalized: n };
}

// ─── Main Validators ────────────────────────────────────────────────

export function validateGeoJsonFeature(feature: unknown): GeoJsonValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!feature || typeof feature !== 'object') return { valid: false, errors: ['Input must be a GeoJSON Feature'], warnings, geometry: null, properties: {} };

  const f = feature as Record<string, unknown>;
  if (f.type !== 'Feature') return { valid: false, errors: [`Expected type "Feature", got "${f.type}"`], warnings, geometry: null, properties: {} };
  if (!f.geometry || typeof f.geometry !== 'object') return { valid: false, errors: ['Missing "geometry"'], warnings, geometry: null, properties: {} };

  const geom = f.geometry as Record<string, unknown>;
  if (!geom.type || typeof geom.type !== 'string') return { valid: false, errors: ['Geometry missing "type"'], warnings, geometry: null, properties: {} };

  const geomType = geom.type as GeoJsonGeometryType;
  if (!VALID_GEOMETRY_TYPES.includes(geomType)) return { valid: false, errors: [`Unknown geometry type: "${geomType}"`], warnings, geometry: null, properties: {} };
  if (!Array.isArray(geom.coordinates)) return { valid: false, errors: ['Missing "coordinates" array'], warnings, geometry: null, properties: {} };

  const coordErr = validateCoordinatesRecursive(geom.coordinates, geomType);
  if (coordErr) errors.push(coordErr);

  const props = (typeof f.properties === 'object' && f.properties !== null) ? f.properties as Record<string, unknown> : {};
  const propResult = validateProperties(props);
  errors.push(...propResult.errors);
  warnings.push(...propResult.warnings);

  const centroid = extractCentroid(geomType, geom.coordinates as number[] | number[][] | number[][][] | number[][][][]);

  return { valid: errors.length === 0, errors, warnings, geometry: { type: geomType, coordinates: geom.coordinates as number[] | number[][] | number[][][] | number[][][][], centroid: centroid || undefined }, properties: propResult.normalized };
}

export function validateGeoJsonGeometry(geom: Record<string, unknown>, props?: Record<string, unknown>): GeoJsonValidationResult {
  return validateGeoJsonFeature({ type: 'Feature', geometry: geom, properties: props || {} });
}

export function buildMaritimeGeoJsonFeature(opts: { latitude: number; longitude: number; properties?: MaritimeFeatureProperties }): Record<string, unknown> {
  const { latitude, longitude, properties = {} } = opts;
  if (latitude < -90 || latitude > 90) throw new Error(`Latitude out of range: ${latitude}`);
  if (longitude < -180 || longitude > 180) throw new Error(`Longitude out of range: ${longitude}`);
  return {
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [Math.round(longitude * 10000) / 10000, Math.round(latitude * 10000) / 10000] },
    properties: { ...properties, createdAt: new Date().toISOString(), schema: 'maritime-gis-v1' },
  };
}

export function buildMaritimeFeatureCollection(features: Array<Record<string, unknown>>, metadata?: Record<string, unknown>): Record<string, unknown> {
  return { type: 'FeatureCollection', features, ...(metadata ? { metadata } : {}) };
}
