'use client';

// =============================================================================
// MaritimeMap — thin wrapper around @marinegis/geo-map GeoMap component
// =============================================================================
// Adds maritime-specific configuration (ESRI Ocean tiles, severity colors,
// nautical popup template, dark-themed popup CSS) on top of the generic
// GeoMap component from the @marinegis/geo-map module.
// =============================================================================

import { useState, useCallback, useMemo, useEffect } from 'react';

import dynamic from 'next/dynamic';
import {
  ESRI_OCEAN_TILE_LAYER,
  OPENSEA_MAP_TILE_LAYER,
} from '@marinegis/geo-map';
import type {
  GeoMapControls,
  MapItem,
  LegendItem,
  MapLayerConfig,
} from '@marinegis/geo-map';

// GeoMap requires browser APIs (leaflet) — load dynamically on client only
const GeoMap = dynamic(
  () => import('@marinegis/geo-map/geo-map').then((m) => m.GeoMap),
  { ssr: false },
);

// ---------------------------------------------------------------------------
// Public types (backward-compatible API — consumers import these)
// ---------------------------------------------------------------------------

export interface MapNotice {
  id: string;
  title: string;
  noticeType: string;
  severity: 'emergency' | 'warning' | 'advisory' | 'info';
  latitude: number;
  longitude: number;
  sourceName: string;
  country?: string;
  seaArea?: string;
  publishedAt?: string;
}

/** Map control methods — structurally identical to GeoMapControls */
export type MapControls = GeoMapControls;

export interface MaritimeMapProps {
  notices: MapNotice[];
  selectedNoticeId?: string | null;
  onSelectNotice?: (id: string) => void;
  onMapControls?: (controls: MapControls) => void;
  highlightNoticeIds?: Set<string>;
  className?: string;
  /** Override tile layers (skips internal API fetch) */
  tileLayers?: MapLayerConfig[];
  /** Index of the active base layer (0-based, only counts non-overlay layers) */
  activeLayerIndex?: number;
}

// ---------------------------------------------------------------------------
// Maritime constants
// ---------------------------------------------------------------------------

const SEVERITY_COLORS: Record<string, string> = {
  emergency: '#ef4444',
  warning: '#f97316',
  advisory: '#eab308',
  info: '#06b6d4',
};

const SEVERITY_LABELS: Record<string, string> = {
  emergency: 'Emergency',
  warning: 'Warning',
  advisory: 'Advisory',
  info: 'Info',
};

/** Priority config for GeoMap — drives marker colors, popup badges, legend */
const SEVERITY_PRIORITY_CONFIG: Record<string, { color: string; label: string; rank: number }> = {
  emergency: { color: '#ef4444', label: '紧急 Emergency', rank: 0 },
  warning:  { color: '#f97316', label: '警告 Warning',   rank: 1 },
  advisory: { color: '#eab308', label: '建议 Advisory',  rank: 2 },
  info:     { color: '#06b6d4', label: '信息 Info',      rank: 3 },
};

/** Maritime tile layers: ESRI Ocean base + OpenSeaMap seamark overlay */
const MARITIME_TILE_LAYERS = [ESRI_OCEAN_TILE_LAYER, OPENSEA_MAP_TILE_LAYER];

// ---------------------------------------------------------------------------
// API config → MapLayerConfig conversion
// ---------------------------------------------------------------------------

interface ApiLayerConfig {
  id: string;
  name: string;
  layerType: string;
  url: string;
  attribution: string;
  maxZoom: number;
  minZoom: number;
  opacity: number;
  isDefault: boolean;
  subdomains: string;
  previewUrl: string;
  group: string;
}

function apiLayerToMapLayer(l: ApiLayerConfig): MapLayerConfig {
  return {
    url: l.url,
    attribution: l.attribution || undefined,
    name: l.name,
    maxZoom: l.maxZoom ?? 18,
    minZoom: l.minZoom ?? 0,
    opacity: l.opacity ?? 1,
    isOverlay: l.layerType === 'overlay',
    visible: l.layerType === 'overlay' ? true : l.isDefault,
  };
}

// ---------------------------------------------------------------------------
// Maritime popup CSS (dark theme with cyan/teal accents)
// ---------------------------------------------------------------------------

const MARITIME_POPUP_STYLE_ID = 'maritime-popup-styles';

const MARITIME_POPUP_STYLE = `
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
// Helpers
// ---------------------------------------------------------------------------

function formatDate(iso?: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return iso;
  }
}

/** Maritime-specific popup template for GeoMap */
function maritimePopupTemplate(item: MapItem): string {
  const severity = item.priority as string | undefined;
  const color = severity ? (SEVERITY_COLORS[severity] ?? '#06b6d4') : '#06b6d4';
  const severityLabel = severity ? (SEVERITY_LABELS[severity] ?? severity) : 'Info';
  const noticeType = item.noticeType as string | undefined;
  const sourceName = item.sourceName as string | undefined;
  const country = item.country as string | undefined;
  const seaArea = item.seaArea as string | undefined;
  const publishedAt = item.publishedAt as string | undefined;

  return `
    <div style="
      font-family:system-ui,-apple-system,sans-serif;
      color:#bae6fd;
      min-width:220px;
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
        ${sourceName ? `<div><strong style="color:#bae6fd;">Source:</strong> ${sourceName}</div>` : ''}
        ${country ? `<div><strong style="color:#bae6fd;">Country:</strong> ${country}</div>` : ''}
        ${seaArea ? `<div><strong style="color:#bae6fd;">Sea Area:</strong> ${seaArea}</div>` : ''}
        ${publishedAt ? `<div><strong style="color:#bae6fd;">Published:</strong> ${formatDate(publishedAt)}</div>` : ''}
      </div>
    </div>
  `;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function MaritimeMap({
  notices,
  selectedNoticeId,
  onSelectNotice,
  onMapControls,
  highlightNoticeIds,
  className,
  tileLayers: propsTileLayers,
  activeLayerIndex,
}: MaritimeMapProps) {
  // Severity filter state (managed here, passed to GeoMap as visiblePriorities)
  const [visibleSeverities, setVisibleSeverities] = useState<Set<string>>(
    () => new Set(['emergency', 'warning', 'advisory', 'info']),
  );

  // Fetch tile layer config from API on mount
  const [loadedTileLayers, setLoadedTileLayers] = useState<MapLayerConfig[] | null>(null);

  useEffect(() => {
    fetch('/api/map/config')
      .then((r) => r.json())
      .then((res) => {
        if (res.success && res.data) {
          const base = (res.data.baseLayers || []).map(apiLayerToMapLayer);
          const overlay = (res.data.overlayLayers || []).map(apiLayerToMapLayer);
          setLoadedTileLayers([...base, ...overlay]);
        }
      })
      .catch(() => {
        // Fall back to presets — setLoadedTileLayers stays null
      });
  }, []);

  // Priority: props > API config > preset fallback
  const effectiveTileLayers = propsTileLayers ?? loadedTileLayers ?? MARITIME_TILE_LAYERS;

  const handleTogglePriority = useCallback((severity: string) => {
    setVisibleSeverities((prev) => {
      const next = new Set(prev);
      if (next.has(severity)) {
        next.delete(severity);
      } else {
        next.add(severity);
      }
      return next;
    });
  }, []);

  // Convert MapNotice[] → MapItem[] (severity → priority, extra fields via index)
  const mapItems: MapItem[] = useMemo(
    () =>
      notices.map((n) => ({
        id: n.id,
        title: n.title,
        latitude: n.latitude,
        longitude: n.longitude,
        priority: n.severity,
        noticeType: n.noticeType,
        sourceName: n.sourceName,
        country: n.country,
        seaArea: n.seaArea,
        publishedAt: n.publishedAt,
      })),
    [notices],
  );

  // Legend items without count (backward-compatible with original appearance)
  const legendItems: LegendItem[] = useMemo(
    () =>
      Object.entries(SEVERITY_PRIORITY_CONFIG).map(([key, cfg]) => ({
        key: `priority:${key}`,
        label: cfg.label,
        color: cfg.color,
        visible: visibleSeverities.has(key),
      })),
    [visibleSeverities],
  );

  return (
    <GeoMap
      items={mapItems}
      selectedItemId={selectedNoticeId}
      onSelectItem={onSelectNotice}
      onMapControls={onMapControls}
      highlightItemIds={highlightNoticeIds}
      visiblePriorities={visibleSeverities}
      onTogglePriority={handleTogglePriority}
      tileLayers={effectiveTileLayers}
      activeLayerIndex={activeLayerIndex}
      priorityConfig={SEVERITY_PRIORITY_CONFIG}
      popupTemplate={maritimePopupTemplate}
      popupStyleId={MARITIME_POPUP_STYLE_ID}
      popupStyleContent={MARITIME_POPUP_STYLE}
      defaultCenter={[20, 110] as [number, number]}
      defaultZoom={2}
      className={className}
      legendItems={legendItems}
      showLegend
      clusteringOptions={{ radiusPx: 40, maxZoom: 6 }}
    />
  );
}

export default MaritimeMap;
