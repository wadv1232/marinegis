// =============================================================================
// @marinegis/geo-map - GeoJSON Centroid Extraction
// =============================================================================
// Extracts the centroid (geographic center) from any GeoJSON geometry type.
// Useful for positioning markers on features represented as polygons,
// lines, or multi-geometries.
// =============================================================================

/**
 * GeoJSON geometry types per RFC 7946.
 */
export type GeoJsonGeometryType =
  | 'Point'
  | 'MultiPoint'
  | 'LineString'
  | 'MultiLineString'
  | 'Polygon'
  | 'MultiPolygon'
  | 'GeometryCollection';

/**
 * Minimal (loose) GeoJSON Geometry representation.
 *
 * Uses `unknown` for coordinate nesting to allow any valid GeoJSON depth.
 * Named `LooseGeoJsonGeometry` to avoid collision with the stricter
 * discriminated union in `@marinegis/geo-pipeline`.
 */
export interface LooseGeoJsonGeometry {
  type: GeoJsonGeometryType;
  coordinates: unknown;
  geometries?: LooseGeoJsonGeometry[];
}

/**
 * Extract the centroid (geographic center) from a GeoJSON geometry.
 *
 * Handles all standard GeoJSON geometry types:
 * - **Point**: Returns the point itself
 * - **MultiPoint**: Average of all points
 * - **LineString**: Average of all vertices
 * - **MultiLineString**: Average of all vertices in the first line
 * - **Polygon**: Average of the exterior ring vertices
 * - **MultiPolygon**: Average of the exterior ring of the first polygon
 * - **GeometryCollection**: Recursively extracts from the first geometry
 *
 * @param geometry - A GeoJSON geometry object
 * @returns Centroid as `{ lat, lng }`, or `null` if extraction fails
 *
 * @example
 * ```ts
 * // Point
 * extractCentroid({
 *   type: 'Point',
 *   coordinates: [-0.09, 51.505],
 * }); // { lat: 51.505, lng: -0.09 }
 *
 * // Polygon (London box)
 * extractCentroid({
 *   type: 'Polygon',
 *   coordinates: [[[-0.1, 51.5], [0.1, 51.5], [0.1, 51.6], [-0.1, 51.6], [-0.1, 51.5]]],
 * }); // { lat: ~51.55, lng: ~0 }
 *
 * // GeometryCollection
 * extractCentroid({
 *   type: 'GeometryCollection',
 *   geometries: [
 *     { type: 'Point', coordinates: [-0.09, 51.505] },
 *   ],
 * }); // { lat: 51.505, lng: -0.09 }
 * ```
 */
export function extractCentroid(
  geometry: LooseGeoJsonGeometry,
): { lat: number; lng: number } | null {
  try {
    switch (geometry.type) {
      case 'Point': {
        const coords = geometry.coordinates as number[];
        if (!Array.isArray(coords) || coords.length < 2) return null;
        return { lat: coords[1], lng: coords[0] };
      }

      case 'MultiPoint':
      case 'LineString': {
        const coords = geometry.coordinates as number[][];
        if (!Array.isArray(coords) || coords.length === 0) return null;
        return {
          lat: coords.reduce((sum, p) => sum + p[1], 0) / coords.length,
          lng: coords.reduce((sum, p) => sum + p[0], 0) / coords.length,
        };
      }

      case 'Polygon':
      case 'MultiLineString': {
        const rings = geometry.coordinates as number[][][];
        if (!Array.isArray(rings) || rings.length === 0) return null;
        const ring = rings[0];
        if (!Array.isArray(ring) || ring.length === 0) return null;
        return {
          lat: ring.reduce((sum, p) => sum + p[1], 0) / ring.length,
          lng: ring.reduce((sum, p) => sum + p[0], 0) / ring.length,
        };
      }

      case 'MultiPolygon': {
        const polygons = geometry.coordinates as number[][][][];
        if (
          !Array.isArray(polygons) ||
          polygons.length === 0 ||
          !Array.isArray(polygons[0]) ||
          polygons[0].length === 0
        ) {
          return null;
        }
        const ring = polygons[0][0];
        if (!Array.isArray(ring) || ring.length === 0) return null;
        return {
          lat: ring.reduce((sum, p) => sum + p[1], 0) / ring.length,
          lng: ring.reduce((sum, p) => sum + p[0], 0) / ring.length,
        };
      }

      case 'GeometryCollection': {
        if (
          !Array.isArray(geometry.geometries) ||
          geometry.geometries.length === 0
        ) {
          return null;
        }
        return extractCentroid(geometry.geometries[0]);
      }

      default:
        return null;
    }
  } catch {
    return null;
  }
}
