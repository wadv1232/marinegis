// =============================================================================
// @marinegis/geo-map - Barrel Exports
// =============================================================================
// Re-exports all public APIs from the geo-map module.
// Import from this index file for convenient access:
//
//   import { GeoMap, MapToolbar, MapLegend, tileLayerPresets } from '@marinegis/geo-map';
// =============================================================================

// --- Components ---
export { GeoMap } from './components/GeoMap';
export { MapToolbar } from './components/MapToolbar';
export { MapLegend } from './components/MapLegend';
export {
  OSM_TILE_LAYER,
  ESRI_OCEAN_TILE_LAYER,
  OPENSEA_MAP_TILE_LAYER,
  SATELLITE_TILE_LAYER,
  TOPO_TILE_LAYER,
  tileLayerPresets,
  getTileLayerPreset,
  getBaseLayerPresets,
  getOverlayPresets,
} from './components/TileLayerPresets';

// --- Hooks ---
export { useMapResize } from './hooks/useMapResize';

// --- Utilities ---
export { clusterItems, buildPriorityRank } from './utils/clustering';
export {
  formatCoordinates,
  distanceBetween,
  boundsToCenter,
  isPointInBounds,
} from './utils/geo';
export { extractCentroid } from './utils/center';
export type { GeoJsonGeometry, GeoJsonGeometryType } from './utils/center';

// --- Types ---
export type {
  // Core data
  MapItem,
  // Configuration
  MapLayerConfig,
  CategoryConfig,
  PriorityConfig,
  ClusteringOptions,
  // Callbacks / factories
  MarkerIconFactory,
  PopupTemplate,
  // Clustering results
  ClusteredGroup,
  // Legend
  LegendItem,
  // Controls
  GeoMapControls,
  // Component props
  GeoMapProps,
  MapToolbarProps,
  MapLegendProps,
} from './types';
