'use client';

import {
  useEffect,
  useRef,
  useState,
  useCallback,
  type CSSProperties,
} from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { cn } from '@/lib/utils';
import { MapLegend } from './MapLegend';

// ---------------------------------------------------------------------------
// Types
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

export interface MapControls {
  zoomIn: () => void;
  zoomOut: () => void;
  resetView: () => void;
  toggleFullscreen: () => void;
  isFullscreen: boolean;
}

export interface MaritimeMapProps {
  notices: MapNotice[];
  selectedNoticeId?: string | null;
  onSelectNotice?: (id: string) => void;
  onMapControls?: (controls: MapControls) => void;
  highlightNoticeIds?: Set<string>;
  className?: string;
}

// ---------------------------------------------------------------------------
// Constants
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

const DEFAULT_CENTER: L.LatLngTuple = [20, 110];
const DEFAULT_ZOOM = 2;

const CLUSTER_THRESHOLD_ZOOM = 6;
const CLUSTER_RADIUS_PX = 40;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatCoord(lat: number, lng: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lngDir = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}°${latDir}  ${Math.abs(lng).toFixed(4)}°${lngDir}`;
}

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

function createMarkerIcon(color: string, _title: string, isHighlighted: boolean = false): L.DivIcon {
  const highlightClass = isHighlighted ? 'maritime-marker-highlight' : '';
  const highlightRing = isHighlighted
    ? `<div style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:40px;height:40px;border-radius:50%;border:3px solid ${color};opacity:0.6;animation:maritime-pulse-ring 1.5s ease-out infinite;pointer-events:none;"></div>`
    : '';
  const html = `
    <div class="${highlightClass}" style="position:relative;width:28px;height:36px;">
      ${highlightRing}
      <div
        style="
          position:absolute;top:0;left:50%;transform:translateX(-50%);
          width:24px;height:24px;border-radius:50%;
          background:${color};
          border:2px solid rgba(255,255,255,0.9);
          box-shadow:0 2px 8px rgba(0,0,0,0.4);
          z-index:2;
        "
      ></div>
      <div
        style="
          position:absolute;bottom:0;left:50%;transform:translateX(-50%);
          width:0;height:0;
          border-left:7px solid transparent;
          border-right:7px solid transparent;
          border-top:10px solid ${color};
          filter:drop-shadow(0 2px 4px rgba(0,0,0,0.3));
          z-index:2;
        "
      ></div>
    </div>
  `;

  return L.divIcon({
    html,
    className: 'maritime-marker',
    iconSize: [28, 36],
    iconAnchor: [14, 36],
    popupAnchor: [0, -38],
    tooltipAnchor: [14, -8],
  });
}

function createClusterIcon(count: number, color: string): L.DivIcon {
  const size = Math.min(40, 28 + count * 2);
  const fontSize = Math.min(14, 10 + count);
  const html = `
    <div
      style="
        width:${size}px;height:${size}px;border-radius:50%;
        background:${color};
        border:3px solid rgba(255,255,255,0.85);
        box-shadow:0 2px 12px rgba(0,0,0,0.5);
        display:flex;align-items:center;justify-content:center;
        color:#fff;font-weight:700;font-size:${fontSize}px;
        font-family:system-ui,sans-serif;
      "
    >${count}</div>
  `;

  return L.divIcon({
    html,
    className: 'maritime-cluster-marker',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

function buildPopupContent(notice: MapNotice): string {
  const color = SEVERITY_COLORS[notice.severity] ?? '#06b6d4';
  const severityLabel = SEVERITY_LABELS[notice.severity] ?? notice.severity;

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
      ">${notice.title}</div>
      <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:8px;">
        <span style="
          display:inline-block;padding:1px 8px;border-radius:9999px;
          font-size:11px;font-weight:600;
          background:${color}22;color:${color};
          border:1px solid ${color}44;
        ">${severityLabel}</span>
        <span style="
          display:inline-block;padding:1px 8px;border-radius:9999px;
          font-size:11px;font-weight:500;
          background:rgba(56,189,248,0.1);color:#7dd3fc;
          border:1px solid rgba(56,189,248,0.15);
        ">${notice.noticeType}</span>
      </div>
      <div style="font-size:12px;color:#7dd3fc;">
        ${notice.sourceName ? `<div><strong style="color:#bae6fd;">Source:</strong> ${notice.sourceName}</div>` : ''}
        ${notice.country ? `<div><strong style="color:#bae6fd;">Country:</strong> ${notice.country}</div>` : ''}
        ${notice.seaArea ? `<div><strong style="color:#bae6fd;">Sea Area:</strong> ${notice.seaArea}</div>` : ''}
        ${notice.publishedAt ? `<div><strong style="color:#bae6fd;">Published:</strong> ${formatDate(notice.publishedAt)}</div>` : ''}
      </div>
    </div>
  `;
}

// Simple grid-based clustering for markers at low zoom levels
function clusterMarkers(
  notices: MapNotice[],
  zoom: number,
  mapSize: L.Point,
): { clusters: MapNotice[][]; singles: MapNotice[] } {
  if (zoom >= CLUSTER_THRESHOLD_ZOOM) {
    return { clusters: [], singles: notices };
  }

  const pointCache = new Map<string, { x: number; y: number }>();

  function getPoint(n: MapNotice) {
    const key = n.id;
    if (pointCache.has(key)) return pointCache.get(key)!;
    const x = (n.longitude + 180) / 360;
    const y = (1 - Math.log(Math.tan((n.latitude * Math.PI) / 180) + 1 / Math.cos((n.latitude * Math.PI) / 180)) / Math.PI) / 2;
    const p = { x: x * mapSize.x, y: y * mapSize.y };
    pointCache.set(key, p);
    return p;
  }

  const assigned = new Set<string>();
  const clusters: MapNotice[][] = [];

  for (let i = 0; i < notices.length; i++) {
    if (assigned.has(notices[i].id)) continue;

    const pi = getPoint(notices[i]);
    const group: MapNotice[] = [notices[i]];
    assigned.add(notices[i].id);

    for (let j = i + 1; j < notices.length; j++) {
      if (assigned.has(notices[j].id)) continue;
      const pj = getPoint(notices[j]);
      const dx = pi.x - pj.x;
      const dy = pi.y - pj.y;
      if (Math.sqrt(dx * dx + dy * dy) < CLUSTER_RADIUS_PX) {
        group.push(notices[j]);
        assigned.add(notices[j].id);
      }
    }

    if (group.length > 1) {
      clusters.push(group);
    }
  }

  const singles = notices.filter((n) => !assigned.has(n.id));
  return { clusters, singles };
}

// Determine the dominant severity in a cluster
function dominantSeverity(notices: MapNotice[]): string {
  const counts: Record<string, number> = {};
  for (const n of notices) {
    counts[n.severity] = (counts[n.severity] || 0) + 1;
  }
  const order = ['emergency', 'warning', 'advisory', 'info'];
  for (const s of order) {
    if (counts[s]) return s;
  }
  return 'info';
}

// Center of a cluster (average lat/lng)
function clusterCenter(notices: MapNotice[]): L.LatLngTuple {
  let lat = 0;
  let lng = 0;
  for (const n of notices) {
    lat += n.latitude;
    lng += n.longitude;
  }
  return [lat / notices.length, lng / notices.length];
}

// ---------------------------------------------------------------------------
// Popup styling helper (injects dark theme CSS into Leaflet popups)
// ---------------------------------------------------------------------------

function injectPopupStyles() {
  const id = 'maritime-popup-styles';
  if (document.getElementById(id)) return;
  const style = document.createElement('style');
  style.id = id;
  style.textContent = `
    .leaflet-popup-content-wrapper {
      background: rgba(10, 37, 64, 0.95) !important;
      color: #e0f2fe !important;
      border-radius: 10px !important;
      border: 1px solid rgba(56, 189, 248, 0.15) !important;
      box-shadow: 0 8px 32px rgba(0,0,0,0.6) !important;
      padding: 0 !important;
    }
    .leaflet-popup-content {
      margin: 12px 14px !important;
    }
    .leaflet-popup-tip {
      background: rgba(10, 37, 64, 0.95) !important;
      border: 1px solid rgba(56, 189, 248, 0.15) !important;
      box-shadow: 0 4px 12px rgba(0,0,0,0.4) !important;
    }
    .leaflet-popup-close-button {
      color: rgba(125, 211, 252, 0.6) !important;
      font-size: 18px !important;
      top: 6px !important;
      right: 8px !important;
    }
    .leaflet-popup-close-button:hover {
      color: #e0f2fe !important;
    }
    .leaflet-tooltip {
      background: rgba(10, 37, 64, 0.9) !important;
      color: #bae6fd !important;
      border: 1px solid rgba(56, 189, 248, 0.2) !important;
      border-radius: 6px !important;
      padding: 4px 8px !important;
      font-size: 12px !important;
      box-shadow: 0 4px 12px rgba(0,0,0,0.4) !important;
    }
    .leaflet-tooltip-top:before {
      border-top-color: rgba(10, 37, 64, 0.9) !important;
    }
    .leaflet-tooltip-bottom:before {
      border-bottom-color: rgba(10, 37, 64, 0.9) !important;
    }
    .leaflet-tooltip-left:before {
      border-left-color: rgba(10, 37, 64, 0.9) !important;
    }
    .leaflet-tooltip-right:before {
      border-right-color: rgba(10, 37, 64, 0.9) !important;
    }
    .maritime-marker,
    .maritime-cluster-marker {
      background: transparent !important;
      border: none !important;
    }
    @keyframes maritime-pulse-ring {
      0% { transform: translate(-50%, -50%) scale(0.8); opacity: 0.8; }
      70% { transform: translate(-50%, -50%) scale(1.6); opacity: 0; }
      100% { transform: translate(-50%, -50%) scale(1.6); opacity: 0; }
    }
    .maritime-marker-highlight {
      animation: maritime-marker-bounce 0.6s ease-out;
    }
    @keyframes maritime-marker-bounce {
      0% { transform: scale(0.3); opacity: 0; }
      50% { transform: scale(1.2); opacity: 1; }
      100% { transform: scale(1); opacity: 1; }
    }
  `;
  document.head.appendChild(style);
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
}: MaritimeMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  // UI state
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [coords, setCoords] = useState<string>('');
  const [visibleSeverities, setVisibleSeverities] = useState<Set<string>>(
    () => new Set(['emergency', 'warning', 'advisory', 'info']),
  );

  // Ref for parent element to enable fullscreen
  const fullscreenWrapperRef = useRef<HTMLDivElement>(null);

  // Zoom level state to trigger re-clustering
  const [zoomLevel, setZoomLevel] = useState(DEFAULT_ZOOM);

  // -----------------------------------------------------------------------
  // Toggle severity filter
  // -----------------------------------------------------------------------
  const handleToggleSeverity = useCallback((severity: string) => {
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

  // -----------------------------------------------------------------------
  // Map control methods (exposed to parent via onMapControls)
  // -----------------------------------------------------------------------
  const zoomIn = useCallback(() => {
    mapRef.current?.zoomIn();
  }, []);

  const zoomOut = useCallback(() => {
    mapRef.current?.zoomOut();
  }, []);

  const resetView = useCallback(() => {
    mapRef.current?.setView(DEFAULT_CENTER, DEFAULT_ZOOM, { animate: true });
  }, []);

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

  // Expose controls to parent
  useEffect(() => {
    onMapControls?.({
      zoomIn,
      zoomOut,
      resetView,
      toggleFullscreen,
      get isFullscreen() { return isFullscreen; },
    });
  }, [onMapControls, zoomIn, zoomOut, resetView, toggleFullscreen, isFullscreen]);

  // Listen for fullscreen change events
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

    injectPopupStyles();

    const map = L.map(containerRef.current, {
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      zoomControl: false,
      attributionControl: true,
    });

    // Nautical chart style: ESRI Ocean Basemap (primary blue ocean layer)
    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Ocean/World_Ocean_Base/MapServer/tile/{z}/{y}/{x}',
      {
        attribution:
          '&copy; <a href="https://www.esri.com/">Esri</a> &mdash; Ocean Basemap &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 18,
      },
    ).addTo(map);

    // Overlay: OpenSeaMap seamark annotations (nautical chart details)
    L.tileLayer(
      'https://tiles.openseamap.org/seamark/{z}/{x}/{y}.png',
      {
        attribution:
          '&copy; <a href="https://www.openseamap.org/">OpenSeaMap</a>',
        maxZoom: 18,
        opacity: 0.9,
      },
    ).addTo(map);

    // No built-in zoom control – we use the external MapToolbar instead

    // Scale control
    L.control.scale({
      position: 'bottomleft',
      imperial: true,
      metric: true,
      maxWidth: 150,
    }).addTo(map);

    // Markers layer
    const markersLayer = L.layerGroup().addTo(map);
    markersLayerRef.current = markersLayer;

    // Mouse move – show coordinates
    map.on('mousemove', (e: L.LeafletMouseEvent) => {
      setCoords(formatCoord(e.latlng.lat, e.latlng.lng));
    });

    mapRef.current = map;

    // Handle resize and initial layout
    const handleResize = () => {
      map.invalidateSize();
    };
    window.addEventListener('resize', handleResize);

    // ResizeObserver: automatically invalidate map when container size changes
    // (e.g., sidebar toggle, panel slide-in/out)
    let resizeObserver: ResizeObserver | null = null;
    if (containerRef.current && typeof ResizeObserver !== 'undefined') {
      let rafId: number | null = null;
      resizeObserver = new ResizeObserver(() => {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
          map.invalidateSize();
          rafId = null;
        });
      });
      resizeObserver.observe(containerRef.current);
    }

    // Invalidate size after a short delay to handle flex layout timing
    setTimeout(() => map.invalidateSize(), 100);
    setTimeout(() => map.invalidateSize(), 500);

    return () => {
      window.removeEventListener('resize', handleResize);
      resizeObserver?.disconnect();
      markersLayerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // -----------------------------------------------------------------------
  // Listen for zoom changes to update zoomLevel state
  // -----------------------------------------------------------------------
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const handleZoomEnd = () => {
      setZoomLevel(map.getZoom());
    };

    map.on('zoomend', handleZoomEnd);
    return () => {
      map.off('zoomend', handleZoomEnd);
    };
  }, []);

  // -----------------------------------------------------------------------
  // Update markers when notices, visible severities, or zoom level change
  // -----------------------------------------------------------------------
  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    // Clear existing markers
    layer.clearLayers();

    // Filter notices by visible severities
    const filtered = notices.filter((n) => visibleSeverities.has(n.severity));
    if (filtered.length === 0) return;

    const size = map.getSize();
    const { clusters, singles } = clusterMarkers(filtered, zoomLevel, size);

    // Add cluster markers
    for (const group of clusters) {
      const sev = dominantSeverity(group);
      const color = SEVERITY_COLORS[sev] ?? '#06b6d4';
      const center = clusterCenter(group);
      const icon = createClusterIcon(group.length, color);

      const marker = L.marker(center, { icon });
      marker.bindTooltip(`${group.length} notices clustered`);
      marker.on('click', () => {
        const bounds = L.latLngBounds(group.map((n) => [n.latitude, n.longitude] as L.LatLngTuple));
        map.fitBounds(bounds, { padding: [50, 50], maxZoom: Math.max(zoomLevel + 2, 8) });
      });
      layer.addLayer(marker);
    }

    // Add single markers
    for (const notice of singles) {
      const color = SEVERITY_COLORS[notice.severity] ?? '#06b6d4';
      const isHighlighted = highlightNoticeIds?.has(notice.id) ?? false;
      const icon = createMarkerIcon(color, notice.title, isHighlighted);

      const marker = L.marker([notice.latitude, notice.longitude], { icon });
      marker.bindTooltip(notice.title, {
        direction: 'top',
        offset: [0, -4],
      });
      marker.bindPopup(buildPopupContent(notice), {
        maxWidth: 300,
        minWidth: 220,
        closeButton: true,
      });

      marker.on('click', () => {
        onSelectNotice?.(notice.id);
      });

      layer.addLayer(marker);
    }

    // Fit bounds to all filtered notices (only on first load)
    if (filtered.length > 0 && zoomLevel === DEFAULT_ZOOM) {
      const bounds = L.latLngBounds(filtered.map((n) => [n.latitude, n.longitude] as L.LatLngTuple));
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 10 });
    }
  }, [notices, visibleSeverities, onSelectNotice, zoomLevel, highlightNoticeIds]);

  // -----------------------------------------------------------------------
  // Handle selected notice – open its popup
  // -----------------------------------------------------------------------
  useEffect(() => {
    if (!selectedNoticeId || !mapRef.current || !markersLayerRef.current) return;

    const layer = markersLayerRef.current;
    layer.eachLayer((l) => {
      if (l instanceof L.Marker) {
        l.closePopup();
      }
    });

    // Find the notice and open popup
    const notice = notices.find((n) => n.id === selectedNoticeId);
    if (notice) {
      mapRef.current.setView([notice.latitude, notice.longitude], Math.max(mapRef.current.getZoom(), 6), {
        animate: true,
      });
      // Open popup on the matching marker after a short delay for the view to settle
      setTimeout(() => {
        layer.eachLayer((l) => {
          if (l instanceof L.Marker) {
            const pos = l.getLatLng();
            if (
              Math.abs(pos.lat - notice.latitude) < 0.001 &&
              Math.abs(pos.lng - notice.longitude) < 0.001
            ) {
              l.openPopup();
            }
          }
        });
      }, 300);
    }
  }, [selectedNoticeId, notices]);

  // -----------------------------------------------------------------------
  // Auto-focus map on highlighted notices
  // -----------------------------------------------------------------------
  useEffect(() => {
    if (!highlightNoticeIds || highlightNoticeIds.size === 0 || !mapRef.current) return;

    const highlightedNotices = notices.filter((n) => highlightNoticeIds.has(n.id));
    if (highlightedNotices.length === 0) return;

    const bounds = L.latLngBounds(
      highlightedNotices.map((n) => [n.latitude, n.longitude] as L.LatLngTuple),
    );
    mapRef.current.fitBounds(bounds, { padding: [60, 60], maxZoom: 8, animate: true });
  }, [highlightNoticeIds, notices]);

  // -----------------------------------------------------------------------
  // Render
  // -----------------------------------------------------------------------

  const wrapperStyle: CSSProperties | undefined = isFullscreen
    ? { position: 'fixed', inset: 0, zIndex: 9999 }
    : undefined;

  return (
    <div
      ref={fullscreenWrapperRef}
      style={wrapperStyle ?? undefined}
      className={cn('absolute inset-0 overflow-hidden', className)}
    >
      {/* Map container */}
      <div ref={containerRef} className="h-full w-full" style={{ minHeight: 0 }} />

      {/* Legend (includes coordinates, zoom level, and severity legend) */}
      <MapLegend
        visibleSeverities={visibleSeverities}
        onToggleSeverity={handleToggleSeverity}
        coords={coords}
        zoomLevel={zoomLevel}
      />
    </div>
  );
}

export default MaritimeMap;
