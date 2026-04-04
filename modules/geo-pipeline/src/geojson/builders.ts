// ============================================
// @marinegis/geo-pipeline — GeoJSON Builders
// ============================================
// Domain-agnostic GeoJSON construction helpers.
// These builders create well-formed GeoJSON objects with built-in
// coordinate validation, making it easy to produce valid output.

// ─── Feature Builders ────────────────────────────────────────────────

/**
 * Builds a GeoJSON Point Feature with coordinate validation.
 *
 * Coordinates are rounded to 5 decimal places (~1m precision) to avoid
 * floating-point noise.
 *
 * @param lat - Latitude in degrees [-90, 90]
 * @param lng - Longitude in degrees [-180, 180]
 * @param properties - Optional feature properties
 * @returns A valid GeoJSON Feature object
 * @throws Error if coordinates are out of range
 */
export function buildGeoJsonFeature(
  lat: number,
  lng: number,
  properties?: Record<string, unknown>,
): Record<string, unknown> {
  if (lat < -90 || lat > 90) throw new Error(`Latitude out of range: ${lat}`);
  if (lng < -180 || lng > 180) throw new Error(`Longitude out of range: ${lng}`);

  return {
    type: 'Feature',
    geometry: {
      type: 'Point',
      coordinates: [
        Math.round(lng * 100000) / 100000,
        Math.round(lat * 100000) / 100000,
      ],
    },
    properties: {
      ...properties,
      createdAt: new Date().toISOString(),
    },
  };
}

/**
 * Builds a GeoJSON FeatureCollection from an array of features.
 *
 * @param features - Array of GeoJSON Feature objects
 * @param metadata - Optional metadata to attach to the collection
 * @returns A valid GeoJSON FeatureCollection object
 */
export function buildGeoJsonFeatureCollection(
  features: Array<Record<string, unknown>>,
  metadata?: Record<string, unknown>,
): Record<string, unknown> {
  return {
    type: 'FeatureCollection',
    features,
    ...(metadata ? { metadata } : {}),
  };
}

/**
 * Builds a GeoJSON Polygon Feature representing a bounding box.
 *
 * The polygon is constructed as a closed linear ring following the
 * GeoJSON RFC 7946 convention (first point = last point).
 *
 * @param minLat - Southern boundary latitude
 * @param minLng - Western boundary longitude
 * @param maxLat - Northern boundary latitude
 * @param maxLng - Eastern boundary longitude
 * @param properties - Optional feature properties
 * @returns A GeoJSON Polygon Feature representing the bounding box
 * @throws Error if any coordinate is out of range
 */
export function buildBboxFeature(
  minLat: number,
  minLng: number,
  maxLat: number,
  maxLng: number,
  properties?: Record<string, unknown>,
): Record<string, unknown> {
  if (minLat < -90 || minLat > 90 || maxLat < -90 || maxLat > 90) {
    throw new Error(`Latitude out of range: minLat=${minLat}, maxLat=${maxLat}`);
  }
  if (minLng < -180 || minLng > 180 || maxLng < -180 || maxLng > 180) {
    throw new Error(`Longitude out of range: minLng=${minLng}, maxLng=${maxLng}`);
  }

  const round = (v: number) => Math.round(v * 100000) / 100000;
  const ring = [
    [round(minLng), round(minLat)],
    [round(maxLng), round(minLat)],
    [round(maxLng), round(maxLat)],
    [round(minLng), round(maxLat)],
    [round(minLng), round(minLat)], // close the ring
  ];

  return {
    type: 'Feature',
    geometry: {
      type: 'Polygon',
      coordinates: [ring],
    },
    properties: {
      ...properties,
      bbox: { minLat, minLng, maxLat, maxLng },
      createdAt: new Date().toISOString(),
    },
  };
}

/**
 * Builds a GeoJSON Polygon Feature approximating a circle.
 *
 * The circle is approximated by a regular polygon with the specified number
 * of sides. 32 sides provides a visually smooth circle while keeping the
 * coordinate array compact.
 *
 * @param centerLat - Center latitude in degrees
 * @param centerLng - Center longitude in degrees
 * @param radiusNm - Radius in nautical miles
 * @param properties - Optional feature properties
 * @param sides - Number of polygon sides (default 32)
 * @returns A GeoJSON Polygon Feature approximating the circle
 * @throws Error if center coordinates are out of range
 */
export function buildCircleFeature(
  centerLat: number,
  centerLng: number,
  radiusNm: number,
  properties?: Record<string, unknown>,
  sides: number = 32,
): Record<string, unknown> {
  if (centerLat < -90 || centerLat > 90) throw new Error(`Center latitude out of range: ${centerLat}`);
  if (centerLng < -180 || centerLng > 180) throw new Error(`Center longitude out of range: ${centerLng}`);
  if (radiusNm < 0) throw new Error(`Radius must be non-negative: ${radiusNm}`);

  const round = (v: number) => Math.round(v * 100000) / 100000;
  // Convert radius from nautical miles to degrees (1 nm ≈ 1/60 degree of latitude)
  const radiusDegLat = radiusNm / 60;
  // Adjust for longitude convergence at the given latitude
  const radiusDegLng = radiusDegLat / Math.cos((centerLat * Math.PI) / 180);

  const ring: [number, number][] = [];
  for (let i = 0; i <= sides; i++) {
    const angle = (2 * Math.PI * i) / sides;
    const lat = centerLat + radiusDegLat * Math.sin(angle);
    const lng = centerLng + radiusDegLng * Math.cos(angle);
    ring.push([round(lng), round(lat)]);
  }

  return {
    type: 'Feature',
    geometry: {
      type: 'Polygon',
      coordinates: [ring],
    },
    properties: {
      ...properties,
      center: { lat: round(centerLat), lng: round(centerLng) },
      radiusNm,
      createdAt: new Date().toISOString(),
    },
  };
}

/**
 * Builds a GeoJSON MultiPoint Feature from an array of coordinates.
 *
 * Each coordinate is validated before inclusion. Invalid coordinates
 * produce a warning but are skipped rather than throwing an error.
 *
 * @param coords - Array of { lat, lng } coordinate objects
 * @param properties - Optional feature properties
 * @returns A GeoJSON MultiPoint Feature
 * @throws Error if no valid coordinates are provided
 */
export function buildMultiPointFeature(
  coords: Array<{ lat: number; lng: number }>,
  properties?: Record<string, unknown>,
): Record<string, unknown> {
  if (!coords || coords.length === 0) {
    throw new Error('At least one coordinate is required for MultiPoint');
  }

  const round = (v: number) => Math.round(v * 100000) / 100000;
  const positions: [number, number][] = [];

  for (let i = 0; i < coords.length; i++) {
    const { lat, lng } = coords[i];
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      throw new Error(`Coordinate [${i}] out of range: lat=${lat}, lng=${lng}`);
    }
    positions.push([round(lng), round(lat)]);
  }

  return {
    type: 'Feature',
    geometry: {
      type: 'MultiPoint',
      coordinates: positions,
    },
    properties: {
      ...properties,
      pointCount: positions.length,
      createdAt: new Date().toISOString(),
    },
  };
}
