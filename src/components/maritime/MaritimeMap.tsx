'use client';

// =============================================================================
// MaritimeMap — enhanced wrapper around @marinegis/geo-map GeoMap component
// =============================================================================
// Adds maritime-specific configuration (ESRI Ocean tiles, severity colors,
// nautical popup template, dark-themed popup CSS) and overlay data provider
// support on top of the generic GeoMap component.
// =============================================================================

import { useState, useCallback, useMemo, useEffect, useRef } from 'react';

import dynamic from 'next/dynamic';
import { Database, Eye, EyeOff, Loader2, ChevronDown, ChevronRight } from 'lucide-react';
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

/** Info about an overlay provider for external consumers */
export interface OverlayProviderInfo {
  id: string;
  name: string;
  category: string;
  iconColor: string;
  icon: string;
  visible: boolean;
  loading: boolean;
  itemCount: number;
}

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
  /** Callback when overlay providers are loaded from config */
  onOverlayProvidersLoaded?: (providers: OverlayProviderInfo[]) => void;
}

// ---------------------------------------------------------------------------
// Overlay provider config type (from /api/map/config response)
// ---------------------------------------------------------------------------

interface OverlayProviderConfig {
  id: string;
  name: string;
  providerType: string;
  category: string;
  iconColor: string;
  icon: string;
  clusteringEnabled: boolean;
  clusterRadius: number;
  visibleByDefault: boolean;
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
  onOverlayProvidersLoaded,
}: MaritimeMapProps) {
  // ── Severity filter state ────────────────────────────────────────────
  const [visibleSeverities, setVisibleSeverities] = useState<Set<string>>(
    () => new Set(['emergency', 'warning', 'advisory', 'info']),
  );

  // ── Tile layer config ────────────────────────────────────────────────
  const [loadedTileLayers, setLoadedTileLayers] = useState<MapLayerConfig[] | null>(null);

  // ── Overlay provider state ───────────────────────────────────────────
  const [overlayProviders, setOverlayProviders] = useState<OverlayProviderConfig[]>([]);
  const [overlayItems, setOverlayItems] = useState<MapItem[]>([]);
  const [overlayLoading, setOverlayLoading] = useState<Record<string, boolean>>({});
  const [overlayVisible, setOverlayVisible] = useState<Record<string, boolean>>({});
  const [overlayError, setOverlayError] = useState<Record<string, string>>({});
  const [showOverlayPanel, setShowOverlayPanel] = useState(true);

  // AbortControllers for cancelling in-flight requests
  const abortControllersRef = useRef<Record<string, AbortController>>({});

  // ── Fetch tile layers + overlay providers from config on mount ───────
  useEffect(() => {
    fetch('/api/map/config')
      .then((r) => r.json())
      .then((res) => {
        if (res.success && res.data) {
          // Tile layers
          const base = (res.data.baseLayers || []).map(apiLayerToMapLayer);
          const overlay = (res.data.overlayLayers || []).map(apiLayerToMapLayer);
          setLoadedTileLayers([...base, ...overlay]);

          // Overlay providers
          const providers: OverlayProviderConfig[] = res.data.overlayProviders || [];
          setOverlayProviders(providers);

          // Set initial visibility based on visibleByDefault
          const vis: Record<string, boolean> = {};
          for (const p of providers) {
            vis[p.id] = p.visibleByDefault;
          }
          setOverlayVisible(vis);

          // Notify parent about loaded providers
          if (onOverlayProvidersLoaded && providers.length > 0) {
            onOverlayProvidersLoaded(
              providers.map((p) => ({
                id: p.id,
                name: p.name,
                category: p.category,
                iconColor: p.iconColor,
                icon: p.icon,
                visible: p.visibleByDefault,
                loading: false,
                itemCount: 0,
              })),
            );
          }
        }
      })
      .catch(() => {
        // Fall back to presets — setLoadedTileLayers stays null
      });
  }, [onOverlayProvidersLoaded]);

  // ── Fetch overlay data for a specific provider ───────────────────────
  const fetchOverlayData = useCallback(async (providerId: string) => {
    // Cancel any in-flight request for this provider
    const prev = abortControllersRef.current[providerId];
    if (prev) prev.abort();

    const controller = new AbortController();
    abortControllersRef.current[providerId] = controller;

    setOverlayLoading((prev) => ({ ...prev, [providerId]: true }));
    setOverlayError((prev) => ({ ...prev, [providerId]: '' }));

    try {
      const res = await fetch(`/api/map/overlay/${providerId}?pageSize=200`, {
        signal: controller.signal,
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const json = await res.json();
      // Unwrap the nested { success, data } structure
      const body = json.data || json;
      const rawItems: Array<Record<string, unknown>> = body.items || [];

      // Filter out items with null/invalid coordinates and convert to MapItem
      const items: MapItem[] = rawItems
        .filter(
          (item) =>
            item.latitude != null &&
            item.longitude != null &&
            typeof item.latitude === 'number' &&
            typeof item.longitude === 'number',
        )
        .map((item) => {
          const properties = (item.properties || {}) as Record<string, unknown>;
          return {
            id: `overlay:${providerId}:${item.id as string}`,
            title: (item.title as string) || '',
            latitude: item.latitude as number,
            longitude: item.longitude as number,
            category: `overlay:${providerId}`,
            priority: (properties.severity as string) || undefined,
            noticeType: (item.type as string) || undefined,
            summary: (item.summary as string) || undefined,
            sourceName: (properties.sourceName as string) || undefined,
            country: (properties.country as string) || undefined,
            seaArea: (properties.seaArea as string) || undefined,
            publishedAt: (properties.publishedAt as string) || undefined,
          };
        });

      // Replace old items from this provider with new ones
      setOverlayItems((prev) => {
        const filtered = prev.filter((i) => !i.id.startsWith(`overlay:${providerId}:`));
        return [...filtered, ...items];
      });

      // Notify parent of updated item counts
      if (onOverlayProvidersLoaded) {
        onOverlayProvidersLoaded(
          overlayProviders.map((p) => {
            const providerItems = items.filter((i) =>
              i.id.startsWith(`overlay:${p.id}:`),
            );
            const existingItems = (overlayItems || []).filter((i) =>
              i.id.startsWith(`overlay:${p.id}:`),
            );
            return {
              id: p.id,
              name: p.name,
              category: p.category,
              iconColor: p.iconColor,
              icon: p.icon,
              visible: overlayVisible[p.id] ?? p.visibleByDefault,
              loading: p.id === providerId ? false : overlayLoading[p.id] ?? false,
              itemCount: p.id === providerId
                ? providerItems.length
                : existingItems.length,
            };
          }),
        );
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setOverlayError((prev) => ({
          ...prev,
          [providerId]: 'Failed to load',
        }));
      }
    } finally {
      if (abortControllersRef.current[providerId] === controller) {
        setOverlayLoading((prev) => ({ ...prev, [providerId]: false }));
      }
    }
  }, [overlayProviders, overlayVisible, overlayLoading, overlayItems, onOverlayProvidersLoaded]);

  // ── Fetch overlay data for all visible providers on mount/change ─────
  useEffect(() => {
    for (const provider of overlayProviders) {
      if (overlayVisible[provider.id]) {
        fetchOverlayData(provider.id);
      } else {
        // Remove items for hidden providers
        setOverlayItems((prev) =>
          prev.filter((i) => !i.id.startsWith(`overlay:${provider.id}:`)),
        );
      }
    }
  }, [overlayProviders, overlayVisible]);

  // ── Cleanup abort controllers on unmount ─────────────────────────────
  useEffect(() => {
    const controllers = abortControllersRef.current;
    return () => {
      for (const controller of Object.values(controllers)) {
        controller.abort();
      }
    };
  }, []);

  // ── Tile layer resolution ────────────────────────────────────────────
  const effectiveTileLayers = propsTileLayers ?? loadedTileLayers ?? MARITIME_TILE_LAYERS;

  // ── Severity toggle handler ──────────────────────────────────────────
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

  // ── Category toggle handler (handles overlay provider toggles from legend)
  const handleToggleCategory = useCallback(
    (key: string) => {
      if (key.startsWith('overlay:')) {
        const providerId = key.replace('overlay:', '');
        setOverlayVisible((prev) => ({
          ...prev,
          [providerId]: !prev[providerId],
        }));
      }
    },
    [],
  );

  // ── Toggle overlay provider (for the floating panel) ─────────────────
  const toggleOverlayProvider = useCallback((providerId: string) => {
    setOverlayVisible((prev) => ({
      ...prev,
      [providerId]: !prev[providerId],
    }));
  }, []);

  // ── Convert MapNotice[] → MapItem[] ──────────────────────────────────
  const noticeItems: MapItem[] = useMemo(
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

  // ── Filter overlay items by visibility ───────────────────────────────
  const visibleOverlayItems: MapItem[] = useMemo(() => {
    const visibleProviderIds = new Set(
      overlayProviders.filter((p) => overlayVisible[p.id]).map((p) => p.id),
    );
    if (visibleProviderIds.size === 0) return [];
    return overlayItems.filter((i) => {
      // Extract provider ID from category: "overlay:providerId:itemId"
      const category = i.category as string | undefined;
      if (!category?.startsWith('overlay:')) return false;
      const providerId = category.split(':')[1];
      return visibleProviderIds.has(providerId);
    });
  }, [overlayItems, overlayVisible, overlayProviders]);

  // ── Merge all items (notices + visible overlays) ────────────────────
  const allItems: MapItem[] = useMemo(
    () => [...noticeItems, ...visibleOverlayItems],
    [noticeItems, visibleOverlayItems],
  );

  // ── Build legend items (severity + overlay providers) ────────────────
  const legendItems: LegendItem[] = useMemo(() => {
    // Severity entries
    const severityLegend = Object.entries(SEVERITY_PRIORITY_CONFIG).map(([key, cfg]) => ({
      key: `priority:${key}`,
      label: cfg.label,
      color: cfg.color,
      visible: visibleSeverities.has(key),
    }));

    // Overlay provider entries
    const overlayLegend = overlayProviders.map((p) => {
      const count = overlayItems.filter((i) =>
        i.id.startsWith(`overlay:${p.id}:`),
      ).length;
      return {
        key: `overlay:${p.id}`,
        label: p.name,
        color: p.iconColor,
        count,
        visible: overlayVisible[p.id] ?? p.visibleByDefault,
      } satisfies LegendItem;
    });

    return [...severityLegend, ...overlayLegend];
  }, [visibleSeverities, overlayProviders, overlayVisible, overlayItems]);

  // ── Compute overlay provider info (for external consumers) ──────────
  const overlayProviderInfo: OverlayProviderInfo[] = useMemo(() => {
    return overlayProviders.map((p) => {
      const count = overlayItems.filter((i) =>
        i.id.startsWith(`overlay:${p.id}:`),
      ).length;
      return {
        id: p.id,
        name: p.name,
        category: p.category,
        iconColor: p.iconColor,
        icon: p.icon,
        visible: overlayVisible[p.id] ?? p.visibleByDefault,
        loading: overlayLoading[p.id] ?? false,
        itemCount: count,
      };
    });
  }, [overlayProviders, overlayItems, overlayVisible, overlayLoading]);

  // ── Count visible overlay items ──────────────────────────────────────
  const visibleOverlayCount = useMemo(() => {
    return visibleOverlayItems.length;
  }, [visibleOverlayItems]);

  // ── Render ───────────────────────────────────────────────────────────
  const hasOverlayProviders = overlayProviders.length > 0;

  return (
    <div className="relative w-full h-full">
      {/* ── GeoMap ──────────────────────────────────────────────────── */}
      <GeoMap
        items={allItems}
        selectedItemId={selectedNoticeId}
        onSelectItem={onSelectNotice}
        onMapControls={onMapControls}
        highlightItemIds={highlightNoticeIds}
        visiblePriorities={visibleSeverities}
        onTogglePriority={handleTogglePriority}
        onToggleCategory={handleToggleCategory}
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

      {/* ── Overlay Provider Controls Panel (floating) ──────────────── */}
      {hasOverlayProviders && (
        <div className="absolute top-12 left-3 z-[1000]">
          <div
            className="bg-slate-900/90 backdrop-blur-sm border border-slate-700/50 rounded-lg shadow-md overflow-hidden"
            style={{ minWidth: 180 }}
          >
            {/* Panel header / toggle */}
            <button
              onClick={() => setShowOverlayPanel((v) => !v)}
              className="w-full flex items-center gap-2 px-3 py-2 hover:bg-slate-800/60 transition-colors"
            >
              <Database className="h-3.5 w-3.5 text-cyan-400/80" />
              <span className="text-[11px] font-semibold text-slate-300">
                Overlay Data
              </span>
              {visibleOverlayCount > 0 && (
                <span className="ml-auto text-[10px] font-medium text-cyan-400 bg-cyan-500/10 px-1.5 py-0.5 rounded-full">
                  {visibleOverlayCount}
                </span>
              )}
              {showOverlayPanel ? (
                <ChevronDown className="h-3 w-3 text-slate-500 ml-0.5" />
              ) : (
                <ChevronRight className="h-3 w-3 text-slate-500 ml-0.5" />
              )}
            </button>

            {/* Provider list */}
            {showOverlayPanel && (
              <div className="border-t border-slate-700/40 px-1.5 py-1.5 space-y-0.5 max-h-64 overflow-y-auto">
                {overlayProviders.map((provider) => {
                  const isVisible = overlayVisible[provider.id] ?? provider.visibleByDefault;
                  const isLoading = overlayLoading[provider.id] ?? false;
                  const hasError = !!overlayError[provider.id];
                  const itemCount = overlayItems.filter((i) =>
                    i.id.startsWith(`overlay:${provider.id}:`),
                  ).length;

                  return (
                    <button
                      key={provider.id}
                      onClick={() => toggleOverlayProvider(provider.id)}
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md transition-colors text-left group"
                      style={{
                        backgroundColor: isVisible
                          ? `${provider.iconColor}10`
                          : 'transparent',
                      }}
                    >
                      {/* Visibility icon */}
                      <span className="shrink-0">
                        {isVisible ? (
                          <Eye
                            className="h-3 w-3"
                            style={{ color: provider.iconColor }}
                          />
                        ) : (
                          <EyeOff className="h-3 w-3 text-slate-600" />
                        )}
                      </span>

                      {/* Color dot */}
                      <span
                        className="shrink-0 size-2 rounded-full"
                        style={{
                          backgroundColor: isVisible ? provider.iconColor : '#475569',
                          opacity: isVisible ? 1 : 0.4,
                        }}
                      />

                      {/* Provider name */}
                      <span
                        className="text-[11px] truncate flex-1 transition-colors"
                        style={{
                          color: isVisible ? '#cbd5e1' : '#64748b',
                        }}
                      >
                        {provider.name}
                      </span>

                      {/* Loading spinner */}
                      {isLoading && (
                        <Loader2 className="h-3 w-3 text-cyan-400 animate-spin shrink-0" />
                      )}

                      {/* Error indicator */}
                      {hasError && !isLoading && (
                        <span className="text-[9px] text-red-400 shrink-0">!</span>
                      )}

                      {/* Item count badge */}
                      {!isLoading && isVisible && itemCount > 0 && (
                        <span
                          className="text-[9px] shrink-0 px-1 py-0.5 rounded"
                          style={{
                            backgroundColor: `${provider.iconColor}15`,
                            color: provider.iconColor,
                          }}
                        >
                          {itemCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default MaritimeMap;
