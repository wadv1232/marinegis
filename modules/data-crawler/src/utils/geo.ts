// ============================================
// @marinegis/data-crawler - GeoJSON Utilities
// ============================================
// Generic GeoJSON builders and geographic calculation functions.
// Domain-agnostic — no maritime-specific types or constants.

// ─── GeoJSON Builders ────────────────────────────────────────────

/**
 * Build a GeoJSON Point geometry.
 *
 * @param lat - Latitude in decimal degrees
 * @param lng - Longitude in decimal degrees
 * @returns GeoJSON Point geometry object
 *
 * @example
 * ```ts
 * const point = buildPointGeoJSON(39.9042, 116.4074);
 * // { type: 'Point', coordinates: [116.4074, 39.9042] }
 * ```
 */
export function buildPointGeoJSON(
  lat: number,
  lng: number,
): Record<string, unknown> {
  return {
    type: 'Point',
    coordinates: [lng, lat], // GeoJSON uses [longitude, latitude] order
  };
}

/**
 * Build a GeoJSON Polygon geometry from a bounding box.
 *
 * Creates a rectangular polygon from the given coordinate bounds.
 * The polygon is closed (first and last coordinates are the same).
 *
 * @param minLat - Minimum latitude (south boundary)
 * @param minLng - Minimum longitude (west boundary)
 * @param maxLat - Maximum latitude (north boundary)
 * @param maxLng - Maximum longitude (east boundary)
 * @returns GeoJSON Polygon geometry object
 *
 * @example
 * ```ts
 * const bbox = buildBboxGeoJSON(35.0, 115.0, 40.0, 120.0);
 * ```
 */
export function buildBboxGeoJSON(
  minLat: number,
  minLng: number,
  maxLat: number,
  maxLng: number,
): Record<string, unknown> {
  return {
    type: 'Polygon',
    coordinates: [
      [
        [minLng, minLat], // SW corner
        [maxLng, minLat], // SE corner
        [maxLng, maxLat], // NE corner
        [minLng, maxLat], // NW corner
        [minLng, minLat], // Close the ring
      ],
    ],
  };
}

/**
 * Build a GeoJSON Polygon geometry approximating a circle.
 *
 * Uses a regular polygon with a configurable number of sides
 * to approximate a circle on the Earth's surface. Default is 32 sides.
 * Radius is specified in nautical miles.
 *
 * Note: This is a simple approximation that works well for small radii.
 * For large radii or high precision, consider using a geodesic library.
 *
 * @param centerLat - Center latitude in decimal degrees
 * @param centerLng - Center longitude in decimal degrees
 * @param radiusNm - Radius in nautical miles
 * @param sides - Number of polygon sides for the approximation (default: 32)
 * @returns GeoJSON Polygon geometry object
 *
 * @example
 * ```ts
 * // 10-nautical-mile circle around Tokyo Bay
 * const circle = buildCircleGeoJSON(35.3369, 139.7673, 10);
 * ```
 */
export function buildCircleGeoJSON(
  centerLat: number,
  centerLng: number,
  radiusNm: number,
  sides: number = 32,
): Record<string, unknown> {
  const coordinates: number[][] = [];
  for (let i = 0; i <= sides; i++) {
    const angle = (2 * Math.PI * i) / sides;
    // Convert nautical miles to degrees (1 nm ≈ 1/60 degree of latitude)
    const dLat = (radiusNm * Math.cos(angle)) / 60;
    // Adjust longitude for latitude (degrees of longitude shrink at higher latitudes)
    const dLng = (radiusNm * Math.sin(angle)) / (60 * Math.cos((centerLat * Math.PI) / 180));
    coordinates.push([centerLng + dLng, centerLat + dLat]);
  }
  return {
    type: 'Polygon',
    coordinates: [coordinates],
  };
}

// ─── Distance Calculation ────────────────────────────────────────

/**
 * Calculate the great-circle distance between two points using the Haversine formula.
 *
 * Returns the distance in kilometers. This is more accurate than simple
 * Euclidean distance for geographic coordinates.
 *
 * @param lat1 - Latitude of the first point in decimal degrees
 * @param lng1 - Longitude of the first point in decimal degrees
 * @param lat2 - Latitude of the second point in decimal degrees
 * @param lng2 - Longitude of the second point in decimal degrees
 * @returns Distance in kilometers
 *
 * @example
 * ```ts
 * const distKm = haversineDistance(35.6762, 139.6503, 39.9042, 116.4074);
 * // ~2089 km (Tokyo to Beijing)
 * ```
 */
export function haversineDistance(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6371; // Earth's mean radius in kilometers
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

/**
 * Convert degrees to radians.
 * @internal
 */
function toRad(degrees: number): number {
  return (degrees * Math.PI) / 180;
}
