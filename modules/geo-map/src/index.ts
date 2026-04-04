// =============================================================================
// @marinegis/geo-map - Barrel Exports
// =============================================================================
// Re-exports all public APIs EXCEPT GeoMap (which requires browser/leaflet).
//
// For GeoMap, use the dedicated path alias:
//   import { GeoMap } from '@marinegis/geo-map/geo-map';
//
// Or with next/dynamic for SSR safety:
//   import dynamic from 'next/dynamic';
//   const GeoMap = dynamic(
//     () => import('@marinegis/geo-map/geo-map').then(m => m.GeoMap),
//     { ssr: false }
//   );
// =============================================================================

// --- Components (GeoMap excluded — see above) ---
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
export { useLayerProviders } from './hooks/useLayerProviders';
export type { UseLayerProvidersResult } from './hooks/useLayerProviders';

// --- Providers (LayerProvider abstraction) ---
export {
  StaticLayerProvider,
  RestApiLayerProvider,
  LayerProviderRegistry,
} from './providers';
export type {
  LayerProvider,
  LayerQuery,
  LayerQueryResult,
  RestApiProviderConfig,
  StaticLayerProviderConfig,
} from './providers';

// --- Utilities ---
export { clusterItems, buildPriorityRank } from './utils/clustering';
export {
  formatCoordinates,
  distanceBetween,
  boundsToCenter,
  isPointInBounds,
} from './utils/geo';
export { extractCentroid } from './utils/center';
export type { LooseGeoJsonGeometry, GeoJsonGeometryType } from './utils/center';
export { cn } from './utils/cn';

// --- Types ---
export type {
  // Core data
  MapItem,
  GeoJsonGeometryType as GeoMapGeometryType,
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
