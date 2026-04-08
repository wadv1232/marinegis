'use client';

// =============================================================================
// MaritimeMiniMap — lightweight, embeddable map widget for Maritime GIS
// =============================================================================
// A simplified wrapper around @marinegis/geo-map GeoMap component suitable for
// embedding in dashboards, panels, and detail views. Uses the same maritime
// tile layers, severity colors, and dark popup theme as the full MaritimeMap.
// =============================================================================

import { useMemo } from 'react';

import dynamic from 'next/dynamic';
import {
  ESRI_OCEAN_TILE_LAYER,
  OPENSEA_MAP_TILE_LAYER,
} from '@marinegis/geo-map';
import type { MapItem, LegendItem } from '@marinegis/geo-map';

import { cn } from '@/lib/utils';

// GeoMap requires browser APIs (leaflet) — load dynamically on client only
const GeoMap = dynamic(
  () => import('@marinegis/geo-map/geo-map').then((m) => m.GeoMap),
  { ssr: false },
);

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface MaritimeMiniMapProps {
  /** MapItem[] data points to display on the map */
  items: Array<{
    id: string;
    title: string;
    latitude: number;
    longitude: number;
    severity?: string;     // emergency/warning/advisory/info
    noticeType?: string;   // navigational_warning, etc.
    sourceName?: string;
    country?: string;
    seaArea?: string;
  }>;
  /** Currently selected item ID - highlights marker and opens popup */
  selectedId?: string | null;
  /** Callback when a marker is clicked */
  onSelectItem?: (id: string) => void;
  /** CSS class name for the container */
  className?: string;
  /** Show the floating legend (default: true) */
  showLegend?: boolean;
  /** Default center [lat, lng] (default: [20, 110] for Asia-Pacific) */
  defaultCenter?: [number, number];
  /** Default zoom (default: 2) */
  defaultZoom?: number;
  /** Whether to auto-fit bounds to all items (default: true) */
  fitBounds?: boolean;
}

// ---------------------------------------------------------------------------
// Maritime constants
// ---------------------------------------------------------------------------

const SEVERITY_PRIORITY_CONFIG: Record<string, { color: string; label: string; rank: number }> = {
  emergency: { color: '#ef4444', label: '紧急', rank: 0 },
  warning:  { color: '#f97316', label: '警告', rank: 1 },
  advisory: { color: '#eab308', label: '建议', rank: 2 },
  info:     { color: '#06b6d4', label: '信息', rank: 3 },
};

const SEVERITY_LABELS: Record<string, string> = {
  emergency: '紧急',
  warning: '警告',
  advisory: '建议',
  info: '信息',
};

/** Maritime tile layers: ESRI Ocean base + OpenSeaMap seamark overlay */
const MARITIME_TILE_LAYERS = [ESRI_OCEAN_TILE_LAYER, OPENSEA_MAP_TILE_LAYER];

// ---------------------------------------------------------------------------
// Maritime popup CSS (dark theme — scoped by popupStyleId)
// ---------------------------------------------------------------------------

const MINI_MAP_POPUP_STYLE = `
  .geo-map-popup .leaflet-popup-content-wrapper {
    background: rgba(10, 37, 64, 0.95) !important;
    color: #e0f2fe !important;
    border-radius: 10px !important;
    border: 1px solid rgba(56, 189, 248, 0.15) !important;
    box-shadow: 0 8px 32px rgba(0,0,0,0.6) !important;
    padding: 0 !important;
  }
  .geo-map-popup .leaflet-popup-content {
    margin: 12px 14px !important;
  }
  .geo-map-popup .leaflet-popup-tip {
    background: rgba(10, 37, 64, 0.95) !important;
    border: 1px solid rgba(56, 189, 248, 0.15) !important;
    box-shadow: 0 4px 12px rgba(0,0,0,0.4) !important;
  }
  .geo-map-popup .leaflet-popup-close-button {
    color: rgba(125, 211, 252, 0.6) !important;
    font-size: 18px !important;
    top: 6px !important;
    right: 8px !important;
  }
  .geo-map-popup .leaflet-popup-close-button:hover {
    color: #e0f2fe !important;
  }
  .geo-map-popup .leaflet-tooltip {
    background: rgba(10, 37, 64, 0.9) !important;
    color: #bae6fd !important;
    border: 1px solid rgba(56, 189, 248, 0.2) !important;
    border-radius: 6px !important;
    padding: 4px 8px !important;
    font-size: 12px !important;
    box-shadow: 0 4px 12px rgba(0,0,0,0.4) !important;
  }
  .geo-map-popup .leaflet-tooltip-top:before {
    border-top-color: rgba(10, 37, 64, 0.9) !important;
  }
  .geo-map-popup .leaflet-tooltip-bottom:before {
    border-bottom-color: rgba(10, 37, 64, 0.9) !important;
  }
  .geo-map-popup .leaflet-tooltip-left:before {
    border-left-color: rgba(10, 37, 64, 0.9) !important;
  }
  .geo-map-popup .leaflet-tooltip-right:before {
    border-right-color: rgba(10, 37, 64, 0.9) !important;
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
// Popup template (compact — suited for mini-map embedding)
// ---------------------------------------------------------------------------

function miniMapPopupTemplate(item: MapItem): string {
  const severity = item.priority as string | undefined;
  const color = severity ? (SEVERITY_PRIORITY_CONFIG[severity]?.color ?? '#06b6d4') : '#06b6d4';
  const severityLabel = severity ? (SEVERITY_LABELS[severity] ?? severity) : '信息';
  const noticeType = item.noticeType as string | undefined;
  const sourceName = item.sourceName as string | undefined;
  const country = item.country as string | undefined;
  const seaArea = item.seaArea as string | undefined;

  return `
    <div style="
      font-family:system-ui,-apple-system,sans-serif;
      color:#bae6fd;
      min-width:180px;
      line-height:1.5;
    ">
      <div style="
        font-size:13px;font-weight:600;
        margin-bottom:6px;
        color:#e0f2fe;
      ">${item.title}</div>
      <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:8px;">
        <span style="
          display:inline-block;padding:1px 8px;border-radius:9999px;
          font-size:11px;font-weight:600;
          background:${color}22;color:${color};
          border:1px solid ${color}44;
        ">${severityLabel}</span>
        ${noticeType ? `<span style="
          display:inline-block;padding:1px 8px;border-radius:9999px;
          font-size:11px;font-weight:500;
          background:rgba(56,189,248,0.1);color:#7dd3fc;
          border:1px solid rgba(56,189,248,0.15);
        ">${noticeType}</span>` : ''}
      </div>
      <div style="font-size:12px;color:#7dd3fc;">
        ${sourceName ? `<div><strong style="color:#bae6fd;">来源:</strong> ${sourceName}</div>` : ''}
        ${country ? `<div><strong style="color:#bae6fd;">国家:</strong> ${country}</div>` : ''}
        ${seaArea ? `<div><strong style="color:#bae6fd;">海域:</strong> ${seaArea}</div>` : ''}
      </div>
    </div>
  `;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function MaritimeMiniMap({
  items,
  selectedId,
  onSelectItem,
  className,
  showLegend = true,
  defaultCenter = [20, 110],
  defaultZoom = 2,
  fitBounds = true,
}: MaritimeMiniMapProps) {
  // Convert props.items to MapItem[]
  const mapItems: MapItem[] = useMemo(
    () =>
      items.map((item) => ({
        id: item.id,
        title: item.title,
        latitude: item.latitude,
        longitude: item.longitude,
        priority: item.severity,
        noticeType: item.noticeType,
        sourceName: item.sourceName,
        country: item.country,
        seaArea: item.seaArea,
      })),
    [items],
  );

  return (
    <div className={cn('relative bg-[#0a1929] overflow-hidden', className)}>
      <GeoMap
        items={mapItems}
        selectedItemId={selectedId}
        onSelectItem={onSelectItem}
        tileLayers={MARITIME_TILE_LAYERS}
        priorityConfig={SEVERITY_PRIORITY_CONFIG}
        popupTemplate={miniMapPopupTemplate}
        popupStyleId="maritime-mini-map-styles"
        popupStyleContent={MINI_MAP_POPUP_STYLE}
        defaultCenter={defaultCenter}
        defaultZoom={defaultZoom}
        fitBounds={fitBounds}
        showLegend={showLegend}
        clusteringOptions={{ radiusPx: 40, maxZoom: 6 }}
      />
    </div>
  );
}

export default MaritimeMiniMap;
