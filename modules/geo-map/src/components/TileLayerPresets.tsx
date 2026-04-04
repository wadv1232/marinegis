// =============================================================================
// @marinegis/geo-map - Tile Layer Presets
// =============================================================================
// Pre-configured tile layer options for common map basemaps.
// Import the `tileLayerPresets` record to quickly switch between basemaps.
// =============================================================================

import type { MapLayerConfig } from '../types';

// ---------------------------------------------------------------------------
// Individual Presets
// ---------------------------------------------------------------------------

/**
 * OpenStreetMap standard tile layer.
 *
 * Free to use with attribution. Good general-purpose basemap.
 * Max zoom: 19
 */
export const OSM_TILE_LAYER: MapLayerConfig = {
  url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
  attribution:
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  name: 'OpenStreetMap',
  maxZoom: 19,
  isOverlay: false,
  visible: true,
};

/**
 * ESRI Ocean Basemap tile layer.
 *
 * Nautical-themed basemap with blue ocean rendering. Ideal for maritime applications.
 * Max zoom: 18
 */
export const ESRI_OCEAN_TILE_LAYER: MapLayerConfig = {
  url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Ocean/World_Ocean_Base/MapServer/tile/{z}/{y}/{x}',
  attribution:
    '&copy; <a href="https://www.esri.com/">Esri</a> &mdash; Ocean Basemap &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  name: 'ESRI Ocean',
  maxZoom: 18,
  isOverlay: false,
  visible: true,
};

/**
 * OpenSeaMap overlay tile layer.
 *
 * Seamark annotations (buoys, lights, depth areas, etc.) rendered on top of
 * a base layer. Pair with ESRI Ocean for a nautical chart appearance.
 * Max zoom: 18
 */
export const OPENSEA_MAP_TILE_LAYER: MapLayerConfig = {
  url: 'https://tiles.openseamap.org/seamark/{z}/{x}/{y}.png',
  attribution:
    '&copy; <a href="https://www.openseamap.org/">OpenSeaMap</a>',
  name: 'OpenSeaMap',
  maxZoom: 18,
  isOverlay: true,
  visible: true,
  opacity: 0.9,
};

/**
 * ESRI World Imagery (satellite) tile layer.
 *
 * High-resolution satellite imagery basemap.
 * Max zoom: 18
 */
export const SATELLITE_TILE_LAYER: MapLayerConfig = {
  url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  attribution:
    '&copy; <a href="https://www.esri.com/">Esri</a>, Maxar, Earthstar Geographics',
  name: 'Satellite',
  maxZoom: 18,
  isOverlay: false,
  visible: false,
};

/**
 * OpenTopoMap tile layer.
 *
 * Topographic map with contour lines, elevation shading, and trail markers.
 * Great for outdoor and terrain-focused applications.
 * Max zoom: 17
 */
export const TOPO_TILE_LAYER: MapLayerConfig = {
  url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
  attribution:
    '&copy; <a href="https://opentopomap.org">OpenTopoMap</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/">CC-BY-SA</a>)',
  name: 'Topographic',
  maxZoom: 17,
  isOverlay: false,
  visible: false,
};

// ---------------------------------------------------------------------------
// Presets Record
// ---------------------------------------------------------------------------

/**
 * Record of all available tile layer presets, keyed by name.
 *
 * @example
 * ```ts
 * import { tileLayerPresets } from '@marinegis/geo-map';
 *
 * // Use the satellite basemap
 * <GeoMap tileLayers={[tileLayerPresets.satellite]} />
 *
 * // Use ocean basemap with seamark overlay
 * <GeoMap tileLayers={[
 *   tileLayerPresets.ocean,
 *   tileLayerPresets.seamarks,
 * ]} />
 * ```
 */
export const tileLayerPresets: Record<string, MapLayerConfig> = {
  osm: OSM_TILE_LAYER,
  ocean: ESRI_OCEAN_TILE_LAYER,
  seamarks: OPENSEA_MAP_TILE_LAYER,
  satellite: SATELLITE_TILE_LAYER,
  topo: TOPO_TILE_LAYER,
};

/**
 * Get a tile layer preset by name.
 *
 * @param name - Preset name ('osm', 'ocean', 'seamarks', 'satellite', 'topo')
 * @returns The matching `MapLayerConfig`, or `undefined` if not found
 */
export function getTileLayerPreset(name: string): MapLayerConfig | undefined {
  return tileLayerPresets[name];
}

/**
 * Get an array of all base layer presets (non-overlay).
 *
 * @returns Array of base tile layer configurations
 */
export function getBaseLayerPresets(): MapLayerConfig[] {
  return Object.values(tileLayerPresets).filter((l) => !l.isOverlay);
}

/**
 * Get an array of all overlay layer presets.
 *
 * @returns Array of overlay tile layer configurations
 */
export function getOverlayPresets(): MapLayerConfig[] {
  return Object.values(tileLayerPresets).filter((l) => l.isOverlay);
}
