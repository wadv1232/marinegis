'use client';

// =============================================================================
// @marinegis/geo-map - GeoMap Component
// =============================================================================
// Core generic map component built on Leaflet. Displays configurable tile
// layers, clustered markers, popups, legends, and supports item selection,
// zoom/pan, and fullscreen — all without domain-specific dependencies.
// =============================================================================

import {
  useEffect,
  useRef,
  useState,
  useCallback,
  type CSSProperties,
} from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

import type { MapItem, GeoMapProps, GeoMapControls, LegendItem } from '../types';
import { useMapResize } from '../hooks/useMapResize';
import { clusterItems, buildPriorityRank } from '../utils/clustering';
import { formatCoordinates } from '../utils/geo';
import { MapLegend } from './MapLegend';
import { cn } from '../utils/cn';

// ---------------------------------------------------------------------------
// Defaults
// ---------------------------------------------------------------------------

const DEFAULT_CENTER: L.LatLngTuple = [20, 0];
const DEFAULT_ZOOM = 2;
const DEFAULT_COLOR = '#3b82f6';

const DEFAULT_POPUP_STYLE_ID = 'geo-map-popup-styles';

const DEFAULT_POPUP_STYLE = `
  .geo-map-popup .leaflet-popup-content-wrapper {
    background: rgba(10, 15, 30, 0.95) !important;
    color: #e2e8f0 !important;
    border-radius: 10px !important;
    border: 1px solid rgba(100, 116, 139, 0.2) !important;
    box-shadow: 0 8px 32px rgba(0,0,0,0.5) !important;
    padding: 0 !important;
  }
  .geo-map-popup .leaflet-popup-content {
    margin: 12px 14px !important;
    line-height: 1.5;
  }
  .geo-map-popup .leaflet-popup-tip {
    background: rgba(10, 15, 30, 0.95) !important;
    border: 1px solid rgba(100, 116, 139, 0.2) !important;
    box-shadow: 0 4px 12px rgba(0,0,0,0.3) !important;
  }
  .geo-map-popup .leaflet-popup-close-button {
    color: rgba(148, 163, 184, 0.6) !important;
    font-size: 18px !important;
    top: 6px !important;
    right: 8px !important;
  }
  .geo-map-popup .leaflet-popup-close-button:hover {
    color: #e2e8f0 !important;
  }
  .geo-map-popup .leaflet-tooltip {
    background: rgba(10, 15, 30, 0.9) !important;
    color: #cbd5e1 !important;
    border: 1px solid rgba(100, 116, 139, 0.2) !important;
    border-radius: 6px !important;
    padding: 4px 8px !important;
    font-size: 12px !important;
    box-shadow: 0 4px 12px rgba(0,0,0,0.3) !important;
  }
  .geo-map-popup .leaflet-tooltip-top:before {
    border-top-color: rgba(10, 15, 30, 0.9) !important;
  }
  .geo-map-popup .leaflet-tooltip-bottom:before {
    border-bottom-color: rgba(10, 15, 30, 0.9) !important;
  }
  .geo-map-popup .leaflet-tooltip-left:before {
    border-left-color: rgba(10, 15, 30, 0.9) !important;
  }
  .geo-map-popup .leaflet-tooltip-right:before {
    border-right-color: rgba(10, 15, 30, 0.9) !important;
  }
  .geo-map-marker,
  .geo-map-cluster-marker {
    background: transparent !important;
    border: none !important;
  }
  @keyframes geo-map-pulse-ring {
    0% { transform: translate(-50%, -50%) scale(0.8); opacity: 0.8; }
    70% { transform: translate(-50%, -50%) scale(1.6); opacity: 0; }
    100% { transform: translate(-50%, -50%) scale(1.6); opacity: 0; }
  }
  .geo-map-marker-highlight {
    animation: geo-map-bounce 0.6s ease-out;
  }
  @keyframes geo-map-bounce {
    0% { transform: scale(0.3); opacity: 0; }
    50% { transform: scale(1.2); opacity: 1; }
    100% { transform: scale(1); opacity: 1; }
  }
`;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Resolve the display color for a map item based on categoryConfig and priorityConfig.
 */
function resolveColor(
  item: MapItem,
  categoryConfig?: Record<string, { color: string }>,
  priorityConfig?: Record<string, { color: string }>,
  defaultColor?: string,
): string {
  if (item.category && categoryConfig?.[item.category]) {
    return categoryConfig[item.category].color;
  }
  if (item.priority && priorityConfig?.[item.priority]) {
    return priorityConfig[item.priority].color;
  }
  return defaultColor ?? DEFAULT_COLOR;
}

/**
 * Create a default marker DivIcon with a pin shape.
 */
function createDefaultMarkerIcon(
  color: string,
  isHighlighted: boolean = false,
): L.DivIcon {
  const highlightClass = isHighlighted ? 'geo-map-marker-highlight' : '';
  const highlightRing = isHighlighted
    ? `<div style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:40px;height:40px;border-radius:50%;border:3px solid ${color};opacity:0.6;animation:geo-map-pulse-ring 1.5s ease-out infinite;pointer-events:none;"></div>`
    : '';

  const html = `
    <div class="${highlightClass}" style="position:relative;width:28px;height:36px;">
      ${highlightRing}
      <div style="
        position:absolute;top:0;left:50%;transform:translateX(-50%);
        width:24px;height:24px;border-radius:50%;
        background:${color};
        border:2px solid rgba(255,255,255,0.9);
        box-shadow:0 2px 8px rgba(0,0,0,0.4);
        z-index:2;
      "></div>
      <div style="
        position:absolute;bottom:0;left:50%;transform:translateX(-50%);
        width:0;height:0;
        border-left:7px solid transparent;
        border-right:7px solid transparent;
        border-top:10px solid ${color};
        filter:drop-shadow(0 2px 4px rgba(0,0,0,0.3));
        z-index:2;
      "></div>
    </div>
  `;

  return L.divIcon({
    html,
    className: 'geo-map-marker',
    iconSize: [28, 36],
    iconAnchor: [14, 36],
    popupAnchor: [0, -38],
    tooltipAnchor: [14, -8],
  });
}

/**
 * Create a cluster marker DivIcon showing the count.
 */
function createClusterIcon(count: number, color: string): L.DivIcon {
  const size = Math.min(44, 28 + count * 2);
  const fontSize = Math.min(14, 10 + count);
  const html = `
    <div style="
      width:${size}px;height:${size}px;border-radius:50%;
      background:${color};
      border:3px solid rgba(255,255,255,0.85);
      box-shadow:0 2px 12px rgba(0,0,0,0.5);
      display:flex;align-items:center;justify-content:center;
      color:#fff;font-weight:700;font-size:${fontSize}px;
      font-family:system-ui,sans-serif;
    ">${count}</div>
  `;

  return L.divIcon({
    html,
    className: 'geo-map-cluster-marker',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

/**
 * Build a default popup content HTML string for a map item.
 */
function buildDefaultPopup(
  item: MapItem,
  categoryConfig?: Record<string, { color: string; label: string }>,
  priorityConfig?: Record<string, { color: string; label: string }>,
): string {
  const category = item.category
    ? categoryConfig?.[item.category]
    : undefined;
  const priority = item.priority
    ? priorityConfig?.[item.priority]
    : undefined;

  const color = category?.color ?? priority?.color ?? DEFAULT_COLOR;
  const categoryLabel = category?.label ?? item.category;
  const priorityLabel = priority?.label ?? item.priority;

  let badgesHtml = '';
  if (categoryLabel) {
    badgesHtml += `<span style="display:inline-block;padding:1px 8px;border-radius:9999px;font-size:11px;font-weight:600;background:${color}22;color:${color};border:1px solid ${color}44;">${categoryLabel}</span> `;
  }
  if (priorityLabel && priorityLabel !== categoryLabel) {
    const pColor = priority?.color ?? DEFAULT_COLOR;
    badgesHtml += `<span style="display:inline-block;padding:1px 8px;border-radius:9999px;font-size:11px;font-weight:500;background:${pColor}15;color:${pColor};border:1px solid ${pColor}33;">${priorityLabel}</span>`;
  }

  // Collect additional properties (excluding known fields)
  const knownKeys = new Set(['id', 'title', 'latitude', 'longitude', 'category', 'priority']);
  const extraProps = Object.entries(item).filter(([key]) => !knownKeys.has(key));
  let detailsHtml = '';
  for (const [key, value] of extraProps) {
    if (value === undefined || value === null) continue;
    const displayKey = key.replace(/([A-Z])/g, ' $1').replace(/^./, (s) => s.toUpperCase());
    const displayValue = typeof value === 'object' ? JSON.stringify(value) : String(value);
    detailsHtml += `<div style="font-size:12px;color:#94a3b8;"><strong style="color:#cbd5e1;">${displayKey}:</strong> ${displayValue}</div>`;
  }

  return `
    <div style="font-family:system-ui,-apple-system,sans-serif;color:#e2e8f0;min-width:200px;line-height:1.5;">
      <div style="font-size:13px;font-weight:600;margin-bottom:6px;color:#f1f5f9;">${item.title}</div>
      ${badgesHtml ? `<div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:8px;">${badgesHtml}</div>` : ''}
      ${detailsHtml}
    </div>
  `;
}

/**
 * Inject popup and marker CSS styles into the document head.
 * Only injects once; subsequent calls are no-ops.
 */
function injectStyles(styleId: string, styleContent: string): void {
  if (document.getElementById(styleId)) return;
  const style = document.createElement('style');
  style.id = styleId;
  style.textContent = styleContent;
  document.head.appendChild(style);
}

/**
 * Build legend items from categoryConfig and priorityConfig.
 */
function buildLegendItems(
  items: MapItem[],
  categoryConfig?: Record<string, { color: string; label: string }>,
  priorityConfig?: Record<string, { color: string; label: string }>,
  visibleCategories?: Set<string>,
  visiblePriorities?: Set<string>,
): LegendItem[] {
  const legend: LegendItem[] = [];

  if (categoryConfig) {
    for (const [key, config] of Object.entries(categoryConfig)) {
      const count = items.filter((i) => i.category === key).length;
      legend.push({
        key,
        label: config.label,
        color: config.color,
        count,
        visible: visibleCategories ? visibleCategories.has(key) : true,
      });
    }
  }

  if (priorityConfig) {
    for (const [key, config] of Object.entries(priorityConfig)) {
      // Avoid duplicate legend entries if priority key matches a category key
      if (categoryConfig?.[key]) continue;
      const count = items.filter((i) => i.priority === key).length;
      legend.push({
        key: `priority:${key}`,
        label: config.label,
        color: config.color,
        count,
        visible: visiblePriorities ? visiblePriorities.has(key) : true,
      });
    }
  }

  return legend;
}



// ---------------------------------------------------------------------------
// Default Tile Layers
// ---------------------------------------------------------------------------

const DEFAULT_TILE_LAYERS = [
  {
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    name: 'OpenStreetMap',
    maxZoom: 19,
    isOverlay: false,
    visible: true,
  },
];

// ---------------------------------------------------------------------------
// GeoMap Component
// ---------------------------------------------------------------------------

/**
 * Generic Leaflet-based map component for geospatial data visualization.
 *
 * @see {@link GeoMapProps} for full prop documentation
 */
export function GeoMap({
  items,
  selectedItemId,
  onSelectItem,
  onMapControls,
  highlightItemIds,
  visibleCategories,
  visiblePriorities,
  onToggleCategory,
  onTogglePriority,
  tileLayers = DEFAULT_TILE_LAYERS,
  activeLayerIndex = 0,
  categoryConfig,
  priorityConfig,
  defaultColor,
  popupTemplate,
  markerIconFactory,
  clusteringOptions,
  defaultCenter = DEFAULT_CENTER,
  defaultZoom = DEFAULT_ZOOM,
  fitBounds = true,
  fitBoundsPadding = [40, 40] as L.PointExpression,
  popupStyleId = DEFAULT_POPUP_STYLE_ID,
  popupStyleContent = DEFAULT_POPUP_STYLE,
  className,
  showLegend = true,
  legendItems: externalLegendItems,
  legendPosition = 'bottom-right',
  showScale = true,
  scalePosition = 'bottomleft',
  scaleImperial = true,
  scaleMetric = true,
}: GeoMapProps) {
  // Refs
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const fullscreenWrapperRef = useRef<HTMLDivElement>(null);
  const baseLayersRef = useRef<L.TileLayer[]>([]);

  // State
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [coords, setCoords] = useState('');
  const [zoomLevel, setZoomLevel] = useState(defaultZoom);

  // Build priority rank map for cluster dominance
  const priorityRank = buildPriorityRank(priorityConfig);

  // Use the resize hook
  useMapResize(mapRef, containerRef);

  // -----------------------------------------------------------------------
  // Filter toggles
  // -----------------------------------------------------------------------
  const handleToggleCategory = useCallback(
    (key: string) => {
      onToggleCategory?.(key);
    },
    [onToggleCategory],
  );

  const handleTogglePriority = useCallback(
    (key: string) => {
      // Strip the "priority:" prefix if present
      const cleanKey = key.startsWith('priority:') ? key.slice(9) : key;
      onTogglePriority?.(cleanKey);
    },
    [onTogglePriority],
  );

  // -----------------------------------------------------------------------
  // Map control methods (exposed to parent)
  // -----------------------------------------------------------------------
  const zoomIn = useCallback(() => {
    mapRef.current?.zoomIn();
  }, []);

  const zoomOut = useCallback(() => {
    mapRef.current?.zoomOut();
  }, []);

  const resetView = useCallback(() => {
    mapRef.current?.setView(defaultCenter, defaultZoom, { animate: true });
  }, [defaultCenter, defaultZoom]);

  const toggleFullscreen = useCallback(() => {
    if (!fullscreenWrapperRef.current) return;
    if (!document.fullscreenElement) {
      fullscreenWrapperRef.current.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  }, []);

  // Expose controls to parent via callback
  useEffect(() => {
    onMapControls?.({
      zoomIn,
      zoomOut,
      resetView,
      toggleFullscreen,
      get isFullscreen() {
        return isFullscreen;
      },
    });
  }, [onMapControls, zoomIn, zoomOut, resetView, toggleFullscreen, isFullscreen]);

  // Listen for fullscreen change events (e.g., user presses Esc)
  useEffect(() => {
    const handler = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handler);
    return () => document.removeEventListener('fullscreenchange', handler);
  }, []);

  // -----------------------------------------------------------------------
  // Initialize map
  // -----------------------------------------------------------------------
  useEffect(() => {
    if (!containerRef.current) return;

    // Inject popup/marker styles
    injectStyles(popupStyleId, popupStyleContent);

    const map = L.map(containerRef.current, {
      center: defaultCenter,
      zoom: defaultZoom,
      zoomControl: false,
      attributionControl: true,
    });

    // Add tile layers
    const baseLayers: L.TileLayer[] = [];
    const overlayLayers: L.TileLayer[] = [];

    for (const layerConfig of tileLayers) {
      const tileLayer = L.tileLayer(layerConfig.url, {
        attribution: layerConfig.attribution,
        maxZoom: layerConfig.maxZoom ?? 18,
        minZoom: layerConfig.minZoom ?? 0,
        opacity: layerConfig.opacity ?? 1,
      });

      if (layerConfig.isOverlay) {
        overlayLayers.push(tileLayer);
        if (layerConfig.visible !== false) {
          tileLayer.addTo(map);
        }
      } else {
        baseLayers.push(tileLayer);
      }
    }

    // Add the active base layer (or the first one)
    if (baseLayers.length > 0) {
      baseLayers[Math.min(activeLayerIndex, baseLayers.length - 1)].addTo(map);
    }
    baseLayersRef.current = baseLayers;

    // Scale control
    if (showScale) {
      L.control.scale({
        position: scalePosition,
        imperial: scaleImperial,
        metric: scaleMetric,
        maxWidth: 150,
      }).addTo(map);
    }

    // Markers layer
    const markersLayer = L.layerGroup().addTo(map);
    markersLayerRef.current = markersLayer;

    // Add the geo-map-popup CSS class for scoped popup styles
    map.getContainer().classList.add('geo-map-popup');

    // Mouse move → show coordinates
    map.on('mousemove', (e: L.LeafletMouseEvent) => {
      setCoords(formatCoordinates(e.latlng.lat, e.latlng.lng));
    });

    // Listen for zoom changes
    map.on('zoomend', () => {
      setZoomLevel(map.getZoom());
    });

    mapRef.current = map;

    // Handle window resize
    const handleResize = () => {
      map.invalidateSize();
    };
    window.addEventListener('resize', handleResize);

    // Invalidate size after delays to handle flex layout timing
    setTimeout(() => map.invalidateSize(), 100);
    setTimeout(() => map.invalidateSize(), 500);

    return () => {
      window.removeEventListener('resize', handleResize);
      markersLayerRef.current = null;
      baseLayersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, []); // map init runs once

  // -----------------------------------------------------------------------
  // Switch base tile layer when activeLayerIndex changes
  // -----------------------------------------------------------------------
  useEffect(() => {
    const map = mapRef.current;
    const baseLayers = baseLayersRef.current;
    if (!map || baseLayers.length === 0) return;

    // Remove all base layers
    for (const bl of baseLayers) {
      map.removeLayer(bl);
    }
    // Add the newly active one
    const idx = Math.min(activeLayerIndex, baseLayers.length - 1);
    baseLayers[idx].addTo(map);
  }, [activeLayerIndex]);

  // -----------------------------------------------------------------------
  // Update markers when items or filters change
  // -----------------------------------------------------------------------
  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    // Clear existing markers
    layer.clearLayers();

    // Filter items by visible categories and priorities
    const filtered = items.filter((item) => {
      if (item.category && visibleCategories && !visibleCategories.has(item.category)) {
        return false;
      }
      if (item.priority && visiblePriorities && !visiblePriorities.has(item.priority)) {
        return false;
      }
      return true;
    });

    if (filtered.length === 0) return;

    const mapSize = map.getSize();
    const { clusters, singles } = clusterItems(
      filtered,
      zoomLevel,
      mapSize,
      clusteringOptions,
      priorityRank,
    );

    // Add cluster markers
    for (const group of clusters) {
      const color =
        categoryConfig?.[group.category]?.color ??
        priorityConfig?.[group.category]?.color ??
        defaultColor ??
        DEFAULT_COLOR;
      const icon = createClusterIcon(group.count, color);
      const marker = L.marker([group.center.lat, group.center.lng], { icon });

      marker.bindTooltip(`${group.count} items clustered`);
      marker.on('click', () => {
        const bounds = L.latLngBounds(
          group.items.map(
            (item) => [item.latitude, item.longitude] as L.LatLngTuple,
          ),
        );
        map.fitBounds(bounds, {
          padding: [50, 50],
          maxZoom: Math.max(zoomLevel + 2, 8),
        });
      });

      layer.addLayer(marker);
    }

    // Add single markers
    for (const item of singles) {
      const color = resolveColor(item, categoryConfig, priorityConfig, defaultColor);
      const isHighlighted = highlightItemIds?.has(item.id) ?? false;

      const icon = markerIconFactory
        ? markerIconFactory(item, isHighlighted)
        : createDefaultMarkerIcon(color, isHighlighted);

      const marker = L.marker([item.latitude, item.longitude], { icon });

      marker.bindTooltip(item.title, {
        direction: 'top',
        offset: [0, -4],
      });

      const popupHtml = popupTemplate
        ? popupTemplate(item)
        : buildDefaultPopup(item, categoryConfig, priorityConfig);

      marker.bindPopup(popupHtml, {
        maxWidth: 300,
        minWidth: 200,
        closeButton: true,
      });

      marker.on('click', () => {
        onSelectItem?.(item.id);
      });

      layer.addLayer(marker);
    }

    // Fit bounds to all visible items (only on initial load at default zoom)
    if (fitBounds && filtered.length > 0 && zoomLevel === defaultZoom) {
      const bounds = L.latLngBounds(
        filtered.map(
          (item) => [item.latitude, item.longitude] as L.LatLngTuple,
        ),
      );
      map.fitBounds(bounds, {
        padding: fitBoundsPadding,
        maxZoom: 10,
      });
    }
  }, [items, visibleCategories, visiblePriorities, zoomLevel, highlightItemIds]);

  // -----------------------------------------------------------------------
  // Handle selected item — open its popup
  // -----------------------------------------------------------------------
  useEffect(() => {
    if (
      !selectedItemId ||
      !mapRef.current ||
      !markersLayerRef.current
    ) {
      return;
    }

    const map = mapRef.current;
    const layer = markersLayerRef.current;

    // Close all popups first
    layer.eachLayer((l) => {
      if (l instanceof L.Marker) {
        l.closePopup();
      }
    });

    // Find the item and open popup
    const item = items.find((i) => i.id === selectedItemId);
    if (item) {
      map.setView(
        [item.latitude, item.longitude],
        Math.max(map.getZoom(), 6),
        { animate: true },
      );

      setTimeout(() => {
        layer.eachLayer((l) => {
          if (l instanceof L.Marker) {
            const pos = l.getLatLng();
            if (
              Math.abs(pos.lat - item.latitude) < 0.001 &&
              Math.abs(pos.lng - item.longitude) < 0.001
            ) {
              l.openPopup();
            }
          }
        });
      }, 300);
    }
  }, [selectedItemId, items]);

  // -----------------------------------------------------------------------
  // Auto-focus map on highlighted items
  // -----------------------------------------------------------------------
  useEffect(() => {
    if (!highlightItemIds || highlightItemIds.size === 0 || !mapRef.current) {
      return;
    }

    const highlightedItems = items.filter((item) =>
      highlightItemIds.has(item.id),
    );
    if (highlightedItems.length === 0) return;

    const bounds = L.latLngBounds(
      highlightedItems.map(
        (item) => [item.latitude, item.longitude] as L.LatLngTuple,
      ),
    );
    mapRef.current.fitBounds(bounds, {
      padding: [60, 60],
      maxZoom: 8,
      animate: true,
    });
  }, [highlightItemIds, items]);

  // -----------------------------------------------------------------------
  // Build legend items
  // -----------------------------------------------------------------------
  const legendItems: LegendItem[] =
    externalLegendItems ??
    buildLegendItems(
      items,
      categoryConfig,
      priorityConfig,
      visibleCategories,
      visiblePriorities,
    );

  // -----------------------------------------------------------------------
  // Render
  // -----------------------------------------------------------------------
  const wrapperStyle: CSSProperties | undefined = isFullscreen
    ? { position: 'fixed', inset: 0, zIndex: 9999 }
    : undefined;

  const positionClasses: Record<string, string> = {
    'bottom-right': 'bottom-3 right-3',
    'bottom-left': 'bottom-3 left-3',
    'top-right': 'top-3 right-3',
    'top-left': 'top-3 left-3',
  };

  return (
    <div
      ref={fullscreenWrapperRef}
      style={wrapperStyle ?? undefined}
      className={cn('absolute inset-0 overflow-hidden', className)}
    >
      {/* Map container */}
      <div ref={containerRef} className="h-full w-full" style={{ minHeight: 0 }} />

      {/* Built-in legend */}
      {showLegend && legendItems.length > 0 && (
        <div
          className={cn(
            'absolute z-[1000]',
            positionClasses[legendPosition] ?? positionClasses['bottom-right'],
          )}
        >
          <MapLegend
            items={legendItems}
            onToggleItem={(key) => {
              if (key.startsWith('priority:')) {
                handleTogglePriority(key);
              } else {
                handleToggleCategory(key);
              }
            }}
            coords={coords}
            zoomLevel={zoomLevel}
            position={legendPosition}
          />
        </div>
      )}
    </div>
  );
}

export default GeoMap;
