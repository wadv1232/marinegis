// =============================================================================
// @marinegis/geo-map - Generic Map Types
// =============================================================================
// Framework-agnostic React types for geospatial data visualization.
// These types are domain-independent and can be used for maritime, logistics,
// environmental, or any other geospatial application.
// =============================================================================

import type L from 'leaflet';

// ---------------------------------------------------------------------------
// Core Data Types
// ---------------------------------------------------------------------------

/**
 * Represents a generic geospatial item to be displayed on the map.
 *
 * The `category` and `priority` fields drive marker styling through
 * `CategoryConfig` and `PriorityConfig`. Any additional domain-specific
 * properties can be passed via the index signature `[key: string]: unknown`.
 *
 * @example
 * ```ts
 * const item: MapItem = {
 *   id: '1',
 *   title: 'Warehouse A',
 *   latitude: 51.505,
 *   longitude: -0.09,
 *   category: 'facility',
 *   priority: 'normal',
 *   capacity: 500,
 * };
 * ```
 */
export interface MapItem {
  /** Unique identifier for this item */
  id: string;
  /** Display title shown in popups and tooltips */
  title: string;
  /** Latitude in decimal degrees (-90 to 90) */
  latitude: number;
  /** Longitude in decimal degrees (-180 to 180) */
  longitude: number;
  /** Category key used to look up display configuration from `categoryConfig` */
  category?: string;
  /** Priority / severity key used to look up display configuration from `priorityConfig` */
  priority?: string;
  /** Extensible properties for domain-specific data */
  [key: string]: unknown;
}

// ---------------------------------------------------------------------------
// Configuration Types
// ---------------------------------------------------------------------------

/**
 * Configuration for a single tile layer that can be added to the map.
 *
 * @example
 * ```ts
 * const layer: MapLayerConfig = {
 *   url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
 *   attribution: '&copy; OpenStreetMap contributors',
 *   name: 'OpenStreetMap',
 *   maxZoom: 19,
 *   isOverlay: false,
 * };
 * ```
 */
export interface MapLayerConfig {
  /** Tile URL template (Leaflet pattern with {z}, {x}, {y}, {s}) */
  url: string;
  /** HTML attribution string for the layer */
  attribution?: string;
  /** Human-readable layer name */
  name: string;
  /** Maximum zoom level (default: 18) */
  maxZoom?: number;
  /** Minimum zoom level (default: 0) */
  minZoom?: number;
  /** Layer opacity (0-1), useful for overlays (default: 1) */
  opacity?: number;
  /** Whether this layer is an overlay (rendered on top of base layers) */
  isOverlay?: boolean;
  /** Whether this layer is initially visible (default: true) */
  visible?: boolean;
}

/**
 * Display configuration for a single category.
 *
 * Used by the map component to style markers based on `MapItem.category`.
 *
 * @example
 * ```ts
 * const categories: Record<string, CategoryConfig> = {
 *   facility: { color: '#3b82f6', icon: 'warehouse', label: 'Facility' },
 *   vehicle:  { color: '#10b981', icon: 'truck',     label: 'Vehicle' },
 * };
 * ```
 */
export interface CategoryConfig {
  /** CSS color for markers and badges */
  color: string;
  /** Icon identifier or SVG path (consumer interprets this) */
  icon?: string;
  /** Human-readable label for legends and tooltips */
  label: string;
}

/**
 * Display configuration for a single priority / severity level.
 *
 * Used by the map component to style markers based on `MapItem.priority`.
 * Typically maps to severity scales like emergency/warning/advisory/info.
 *
 * @example
 * ```ts
 * const priorities: Record<string, PriorityConfig> = {
 *   critical: { color: '#ef4444', label: 'Critical', rank: 0 },
 *   normal:   { color: '#3b82f6', label: 'Normal',   rank: 2 },
 * };
 * ```
 */
export interface PriorityConfig {
  /** CSS color for markers and badges */
  color: string;
  /** Human-readable label for legends and tooltips */
  label: string;
  /** Numeric rank for sort order and cluster dominance (lower = higher priority) */
  rank?: number;
}

// ---------------------------------------------------------------------------
// Callback / Factory Types
// ---------------------------------------------------------------------------

/**
 * Factory function that receives a `MapItem` and returns a Leaflet `DivIcon`.
 *
 * Allows consumers to fully customize marker appearance per-item.
 * The map component falls back to a default icon when no factory is provided.
 *
 * @param item - The map item to create an icon for
 * @param isHighlighted - Whether the item is currently highlighted (selected or focused)
 * @returns A Leaflet DivIcon to use for the marker
 */
export type MarkerIconFactory = (
  item: MapItem,
  isHighlighted?: boolean,
) => L.DivIcon;

/**
 * Function that generates HTML content for a Leaflet popup.
 *
 * Receives the `MapItem` and returns an HTML string for the popup body.
 * The map component wraps this in the standard popup container.
 *
 * @param item - The map item to generate popup content for
 * @returns HTML string for the popup
 */
export type PopupTemplate = (item: MapItem) => string;

// ---------------------------------------------------------------------------
// Clustering Types
// ---------------------------------------------------------------------------

/**
 * A group of nearby items merged into a single cluster marker.
 *
 * Produced by the clustering utility when multiple items are within
 * the pixel-radius threshold at the current zoom level.
 */
export interface ClusteredGroup {
  /** Geographic center of the cluster */
  center: { lat: number; lng: number };
  /** Items grouped into this cluster */
  items: MapItem[];
  /** Number of items in the cluster */
  count: number;
  /** Dominant category key (the category with the most items, or highest priority) */
  category: string;
}

/**
 * Options for controlling the clustering behavior.
 */
export interface ClusteringOptions {
  /** Pixel radius for cluster grouping (default: 40) */
  radiusPx?: number;
  /** Zoom level at which clustering is disabled (default: 12) */
  maxZoom?: number;
  /** Whether clustering is enabled at all (default: true) */
  enabled?: boolean;
}

// ---------------------------------------------------------------------------
// Legend Types
// ---------------------------------------------------------------------------

/**
 * A single item displayed in the map legend.
 *
 * @example
 * ```ts
 * const item: LegendItem = {
 *   key: 'emergency',
 *   label: 'Emergency',
 *   color: '#ef4444',
 *   count: 12,
 * };
 * ```
 */
export interface LegendItem {
  /** Unique key for this legend entry */
  key: string;
  /** Human-readable label */
  label: string;
  /** CSS color for the swatch/marker */
  color: string;
  /** Optional item count badge */
  count?: number;
  /** Whether this legend item is currently visible/active (default: true) */
  visible?: boolean;
}

// ---------------------------------------------------------------------------
// Controls Types
// ---------------------------------------------------------------------------

/**
 * Map control methods exposed to parent components.
 *
 * Pass these to external toolbars or panels so they can manipulate the map
 * without directly accessing the Leaflet instance.
 */
export interface GeoMapControls {
  /** Zoom in one level */
  zoomIn: () => void;
  /** Zoom out one level */
  zoomOut: () => void;
  /** Reset the map to the default center and zoom */
  resetView: () => void;
  /** Toggle browser fullscreen mode for the map container */
  toggleFullscreen: () => void;
  /** Whether the map is currently in fullscreen mode */
  isFullscreen: boolean;
}

// ---------------------------------------------------------------------------
// Component Props
// ---------------------------------------------------------------------------

/**
 * Props for the main `GeoMap` component.
 *
 * This is the primary entry point for the map module. It handles map
 * initialization, tile layers, marker rendering, clustering, item selection,
 * and fullscreen support.
 *
 * @example
 * ```tsx
 * <GeoMap
 *   items={myItems}
 *   selectedItemId={selectedId}
 *   onSelectItem={handleSelect}
 *   categoryConfig={categories}
 *   defaultCenter={[20, 110]}
 *   defaultZoom={3}
 * />
 * ```
 */
export interface GeoMapProps {
  /** Array of geospatial items to display as markers */
  items: MapItem[];
  /** ID of the currently selected item (opens its popup and pans to it) */
  selectedItemId?: string | null;
  /** Callback when an item marker is clicked */
  onSelectItem?: (id: string) => void;
  /** Callback that receives map control methods for external use */
  onMapControls?: (controls: GeoMapControls) => void;
  /** Set of item IDs that should be highlighted with a pulse animation */
  highlightItemIds?: Set<string>;
  /** Set of visible category keys (items with hidden categories are not rendered) */
  visibleCategories?: Set<string>;
  /** Set of visible priority keys (items with hidden priorities are not rendered) */
  visiblePriorities?: Set<string>;
  /** Callback when a category filter is toggled */
  onToggleCategory?: (category: string) => void;
  /** Callback when a priority filter is toggled */
  onTogglePriority?: (priority: string) => void;

  // --- Tile layers ---
  /** Array of tile layer configurations (defaults to OpenStreetMap) */
  tileLayers?: MapLayerConfig[];
  /** Index of the initially active base layer in `tileLayers` */
  activeLayerIndex?: number;

  // --- Styling ---
  /** Category display configuration keyed by category string */
  categoryConfig?: Record<string, CategoryConfig>;
  /** Priority display configuration keyed by priority string */
  priorityConfig?: Record<string, PriorityConfig>;
  /** Default color for items with no matching category or priority config */
  defaultColor?: string;

  // --- Custom rendering ---
  /** Custom popup HTML template */
  popupTemplate?: PopupTemplate;
  /** Custom marker icon factory */
  markerIconFactory?: MarkerIconFactory;

  // --- Clustering ---
  /** Clustering behavior options */
  clusteringOptions?: ClusteringOptions;

  // --- Map viewport ---
  /** Initial map center as [latitude, longitude] (default: [20, 0]) */
  defaultCenter?: L.LatLngTuple;
  /** Initial map zoom level (default: 2) */
  defaultZoom?: number;
  /** Whether to auto-fit bounds to all visible items on first load (default: true) */
  fitBounds?: boolean;
  /** Padding in pixels when fitting bounds (default: [40, 40]) */
  fitBoundsPadding?: L.PointExpression;

  // --- Popup styling ---
  /** Custom CSS for Leaflet popups (injected into document head) */
  popupStyleId?: string;
  /** Custom CSS content for popup styling */
  popupStyleContent?: string;

  // --- Layout ---
  /** Additional CSS class for the outer wrapper div */
  className?: string;

  // --- Legend ---
  /** Whether to show the built-in legend (default: true) */
  showLegend?: boolean;
  /** Custom legend items (auto-generated from categoryConfig if not provided) */
  legendItems?: LegendItem[];
  /** Position of the legend on the map (default: 'bottom-right') */
  legendPosition?: 'bottom-left' | 'bottom-right' | 'top-left' | 'top-right';

  // --- Scale ---
  /** Whether to show the scale bar (default: true) */
  showScale?: boolean;
  /** Position of the scale control (default: 'bottomleft') */
  scalePosition?: L.ControlPosition;
  /** Whether to show imperial units on the scale (default: true) */
  scaleImperial?: boolean;
  /** Whether to show metric units on the scale (default: true) */
  scaleMetric?: boolean;
}

/**
 * Props for the generic `MapToolbar` component.
 *
 * The toolbar provides zoom, reset, fullscreen, and toggle buttons.
 * All labels and icons are passed as props for i18n support and
 * framework independence.
 */
export interface MapToolbarProps {
  /** Whether the layers panel is currently visible */
  layersVisible: boolean;
  /** Whether the items list panel is currently visible */
  listVisible: boolean;
  /** Whether the map is in fullscreen mode */
  isFullscreen: boolean;
  /** Toggle layers panel visibility */
  onToggleLayers: () => void;
  /** Toggle items list panel visibility */
  onToggleList: () => void;
  /** Zoom in one level */
  onZoomIn: () => void;
  /** Zoom out one level */
  onZoomOut: () => void;
  /** Reset the map view to defaults */
  onResetView: () => void;
  /** Toggle fullscreen mode */
  onFullscreen: () => void;
  /** Additional CSS class for the toolbar container */
  className?: string;

  // --- i18n labels ---
  /** Label for the layers button (default: 'Layers') */
  labelLayers?: string;
  /** Label for the list button (default: 'List') */
  labelList?: string;
  /** Label for zoom in (default: 'Zoom In') */
  labelZoomIn?: string;
  /** Label for zoom out (default: 'Zoom Out') */
  labelZoomOut?: string;
  /** Label for reset view (default: 'Reset View') */
  labelResetView?: string;
  /** Label for fullscreen enter (default: 'Fullscreen') */
  labelFullscreen?: string;
  /** Label for fullscreen exit (default: 'Exit Fullscreen') */
  labelExitFullscreen?: string;

  // --- Icon component overrides ---
  /**
   * Override the icon rendering for each button.
   * If not provided, simple inline SVG icons are used.
   *
   * The callback receives the action name and should return a React node.
   */
  renderIcon?: (action: string) => React.ReactNode;
}

/**
 * Props for the generic `MapLegend` component.
 *
 * The legend displays a floating panel with configurable items,
 * coordinates, and zoom level.
 */
export interface MapLegendProps {
  /** Legend items to display */
  items: LegendItem[];
  /** Callback when a legend item is toggled on/off */
  onToggleItem?: (key: string) => void;
  /** Current mouse coordinates as a formatted string */
  coords?: string;
  /** Current map zoom level */
  zoomLevel?: number;
  /** Position of the legend on the map */
  position?: 'bottom-left' | 'bottom-right' | 'top-left' | 'top-right';
  /** Additional CSS class for the legend container */
  className?: string;
  /** Header label for the legend (default: 'Legend') */
  title?: string;
  /** Whether clicking legend items is enabled (default: true) */
  interactive?: boolean;
}
