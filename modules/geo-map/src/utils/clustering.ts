// =============================================================================
// @marinegis/geo-map - Marker Clustering Utility
// =============================================================================
// Grid-based clustering algorithm for Leaflet markers. Groups nearby items
// into cluster markers at low zoom levels and displays individual markers
// at high zoom levels.
// =============================================================================

import type { MapItem, ClusteredGroup, ClusteringOptions } from '../types';

/** Default clustering options */
const DEFAULT_OPTIONS: Required<ClusteringOptions> = {
  radiusPx: 40,
  maxZoom: 12,
  enabled: true,
};

/**
 * Project a geographic coordinate to pixel coordinates on the map using
 * the Web Mercator projection (EPSG:3857).
 *
 * @param lat - Latitude in decimal degrees
 * @param lng - Longitude in decimal degrees
 * @param mapSize - The pixel dimensions of the map container
 * @returns Pixel coordinates { x, y }
 */
function projectToPixels(
  lat: number,
  lng: number,
  mapSize: { x: number; y: number },
): { x: number; y: number } {
  const x = ((lng + 180) / 360) * mapSize.x;
  const latRad = (lat * Math.PI) / 180;
  const y =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) *
    mapSize.y;
  return { x, y };
}

/**
 * Determine the dominant category in a group of items.
 *
 * If `priorityConfig` ranking is available, the highest-priority category wins.
 * Otherwise, the category with the most items is returned.
 *
 * @param items - Items in the cluster
 * @param priorityRank - Optional map of priority keys to numeric rank (lower = higher priority)
 * @returns The dominant category key
 */
function dominantCategory(
  items: MapItem[],
  priorityRank?: Record<string, number>,
): string {
  if (items.length === 0) return 'default';

  const counts: Record<string, number> = {};
  for (const item of items) {
    const cat = item.category ?? item.priority ?? 'default';
    counts[cat] = (counts[cat] || 0) + 1;
  }

  // If priority ranking is available, prefer highest priority
  if (priorityRank) {
    const ranked = Object.entries(counts).sort(
      ([aKey], [bKey]) =>
        (priorityRank[aKey] ?? 999) - (priorityRank[bKey] ?? 999),
    );
    return ranked[0]?.[0] ?? 'default';
  }

  // Otherwise, pick the category with the most items
  let bestKey = 'default';
  let bestCount = 0;
  for (const [key, count] of Object.entries(counts)) {
    if (count > bestCount) {
      bestCount = count;
      bestKey = key;
    }
  }
  return bestKey;
}

/**
 * Compute the geographic centroid of a group of items.
 *
 * @param items - Items to compute centroid for
 * @returns { lat, lng } centroid coordinates
 */
function computeCentroid(items: MapItem[]): { lat: number; lng: number } {
  let lat = 0;
  let lng = 0;
  for (const item of items) {
    lat += item.latitude;
    lng += item.longitude;
  }
  return {
    lat: lat / items.length,
    lng: lng / items.length,
  };
}

/**
 * Cluster nearby map items into groups at low zoom levels.
 *
 * Uses a grid-based approach: each item is projected to pixel coordinates,
 * then grouped with nearby items within `radiusPx`. At or above `maxZoom`,
 * clustering is disabled and all items are returned as singles.
 *
 * @param items - Array of map items to cluster
 * @param zoom - Current map zoom level
 * @param mapSize - Pixel dimensions of the map container
 * @param options - Clustering behavior options
 * @param priorityRank - Optional priority ranking map for cluster dominance
 * @returns Object with `clusters` (groups) and `singles` (individual items)
 *
 * @example
 * ```ts
 * const { clusters, singles } = clusterItems(
 *   items,
 *   map.getZoom(),
 *   map.getSize(),
 *   { radiusPx: 40, maxZoom: 12, enabled: true },
 * );
 * ```
 */
export function clusterItems(
  items: MapItem[],
  zoom: number,
  mapSize: { x: number; y: number },
  options?: ClusteringOptions,
  priorityRank?: Record<string, number>,
): { clusters: ClusteredGroup[]; singles: MapItem[] } {
  if (items.length === 0) {
    return { clusters: [], singles: [] };
  }

  const opts = { ...DEFAULT_OPTIONS, ...options };

  if (!opts.enabled || zoom >= opts.maxZoom) {
    return { clusters: [], singles: items };
  }

  // Cache projected pixel coordinates
  const pointCache = new Map<string, { x: number; y: number }>();
  function getPoint(item: MapItem): { x: number; y: number } {
    if (pointCache.has(item.id)) return pointCache.get(item.id)!;
    const p = projectToPixels(item.latitude, item.longitude, mapSize);
    pointCache.set(item.id, p);
    return p;
  }

  const assigned = new Set<string>();
  const clusters: ClusteredGroup[] = [];

  for (let i = 0; i < items.length; i++) {
    if (assigned.has(items[i].id)) continue;

    const pi = getPoint(items[i]);
    const group: MapItem[] = [items[i]];
    assigned.add(items[i].id);

    for (let j = i + 1; j < items.length; j++) {
      if (assigned.has(items[j].id)) continue;

      const pj = getPoint(items[j]);
      const dx = pi.x - pj.x;
      const dy = pi.y - pj.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist < opts.radiusPx) {
        group.push(items[j]);
        assigned.add(items[j].id);
      }
    }

    if (group.length > 1) {
      const center = computeCentroid(group);
      const category = dominantCategory(group, priorityRank);

      clusters.push({
        center,
        items: group,
        count: group.length,
        category,
      });
    }
  }

  const singles = items.filter((item) => !assigned.has(item.id));
  return { clusters, singles };
}

/**
 * Build a priority rank map from a PriorityConfig record.
 *
 * Lower `rank` values indicate higher priority. Items with lower rank
 * dominate when determining cluster color.
 *
 * @param priorityConfig - Record of priority key to PriorityConfig
 * @returns Map of priority key to numeric rank
 */
export function buildPriorityRank(
  priorityConfig?: Record<string, { rank?: number }>,
): Record<string, number> {
  if (!priorityConfig) return {};
  const rank: Record<string, number> = {};
  for (const [key, config] of Object.entries(priorityConfig)) {
    rank[key] = config.rank ?? 999;
  }
  return rank;
}
