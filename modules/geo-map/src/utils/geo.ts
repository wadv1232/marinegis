// =============================================================================
// @marinegis/geo-map - Generic Geo Utilities
// =============================================================================
// Common geographic computation functions used across map components.
// Pure functions with no side effects or external dependencies.
// =============================================================================

/**
 * Format geographic coordinates as a human-readable string.
 *
 * Supports two formats:
 * - `'dd'` (default): Decimal degrees, e.g. `51.5050°N  0.0900°W`
 * - `'dms'`: Degrees, minutes, seconds, e.g. `51°30'18"N  0°05'24"W`
 *
 * @param lat - Latitude in decimal degrees
 * @param lng - Longitude in decimal degrees
 * @param format - Output format: 'dd' or 'dms' (default: 'dd')
 * @returns Formatted coordinate string
 *
 * @example
 * ```ts
 * formatCoordinates(51.505, -0.09);              // "51.5050°N  0.0900°W"
 * formatCoordinates(51.505, -0.09, 'dms');       // "51°30'18.0"N  0°05'24.0"W"
 * formatCoordinates(-33.8568, 151.2153);          // "33.8568°S  151.2153°E"
 * ```
 */
export function formatCoordinates(
  lat: number,
  lng: number,
  format: 'dd' | 'dms' = 'dd',
): string {
  if (format === 'dms') {
    return `${decimalToDms(lat, true)}  ${decimalToDms(lng, false)}`;
  }

  const latDir = lat >= 0 ? 'N' : 'S';
  const lngDir = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}°${latDir}  ${Math.abs(lng).toFixed(4)}°${lngDir}`;
}

/**
 * Convert a decimal degree value to DMS (degrees, minutes, seconds) string.
 *
 * @param decimal - Decimal degree value
 * @param isLat - Whether this is a latitude (uses N/S) vs longitude (uses E/W)
 * @returns DMS formatted string, e.g. `51°30'18.0"N`
 */
function decimalToDms(decimal: number, isLat: boolean): string {
  const dir = isLat
    ? decimal >= 0 ? 'N' : 'S'
    : decimal >= 0 ? 'E' : 'W';
  const abs = Math.abs(decimal);
  const degrees = Math.floor(abs);
  const minutesFloat = (abs - degrees) * 60;
  const minutes = Math.floor(minutesFloat);
  const seconds = (minutesFloat - minutes) * 60;
  return `${degrees}°${String(minutes).padStart(2, '0')}'${seconds.toFixed(1)}"${dir}`;
}

/**
 * Calculate the great-circle distance between two points using the
 * Haversine formula.
 *
 * @param lat1 - Latitude of the first point in decimal degrees
 * @param lng1 - Longitude of the first point in decimal degrees
 * @param lat2 - Latitude of the second point in decimal degrees
 * @param lng2 - Longitude of the second point in decimal degrees
 * @returns Distance in kilometers
 *
 * @example
 * ```ts
 * distanceBetween(51.505, -0.09, 48.8566, 2.3522); // ~334.7 km (London to Paris)
 * ```
 */
export function distanceBetween(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6371; // Earth's mean radius in km
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Convert degrees to radians.
 */
function toRad(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/**
 * Compute the center point from a geographic bounding box.
 *
 * @param bounds - Bounding box with north, south, east, west edges
 * @returns Center point as { lat, lng }
 *
 * @example
 * ```ts
 * boundsToCenter({
 *   north: 52.0,
 *   south: 50.0,
 *   east: 1.0,
 *   west: -1.0,
 * }); // { lat: 51, lng: 0 }
 * ```
 */
export function boundsToCenter(bounds: {
  north: number;
  south: number;
  east: number;
  west: number;
}): { lat: number; lng: number } {
  return {
    lat: (bounds.north + bounds.south) / 2,
    lng: (bounds.east + bounds.west) / 2,
  };
}

/**
 * Check whether a geographic point lies within a bounding box.
 *
 * @param lat - Latitude of the point
 * @param lng - Longitude of the point
 * @param bounds - Bounding box with north, south, east, west edges
 * @returns `true` if the point is inside (or on the edge of) the bounds
 *
 * @example
 * ```ts
 * isPointInBounds(51.5, -0.1, {
 *   north: 52.0, south: 50.0, east: 1.0, west: -1.0,
 * }); // true
 * ```
 */
export function isPointInBounds(
  lat: number,
  lng: number,
  bounds: {
    north: number;
    south: number;
    east: number;
    west: number;
  },
): boolean {
  return (
    lat >= bounds.south &&
    lat <= bounds.north &&
    lng >= bounds.west &&
    lng <= bounds.east
  );
}
