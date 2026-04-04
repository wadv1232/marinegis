'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import dynamic from 'next/dynamic';
import { Anchor, Compass, PanelLeftClose, PanelLeft, Layers, MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AppHeader } from '@/components/maritime/AppHeader';
import { LayerPanel } from '@/components/maritime/LayerPanel';
import { MapToolbar } from '@/components/maritime/MapToolbar';
import { NoticeListPanel } from '@/components/maritime/NoticeListPanel';
import { NoticeDetailPanel } from '@/components/maritime/NoticeDetailPanel';
import { MaritimeNotice } from '@/components/maritime/types';
import type { MapControls } from '@/components/maritime/MaritimeMap';
import {
  RestApiLayerProvider,
  LayerProviderRegistry,
} from '@marinegis/geo-map';
import { useLayerProviders } from '@marinegis/geo-map';
import type {
  MapItem,
  MapLayerConfig,
  LayerQuery,
  LayerQueryResult,
} from '@marinegis/geo-map';

// Dynamic import for MaritimeMap to avoid SSR issues with Leaflet
const MaritimeMap = dynamic(
  () => import('@/components/maritime/MaritimeMap').then((mod) => mod.MaritimeMap),
  { ssr: false, loading: () => <MapLoadingSkeleton /> },
);

// ---------------------------------------------------------------------------
// Overlay REST API provider (handles nested { success, data } response)
// ---------------------------------------------------------------------------

interface OverlayApiLayerConfig {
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

class MaritimeOverlayProvider extends RestApiLayerProvider {
  constructor(config: {
    id: string;
    name: string;
    category?: string;
    baseUrl: string;
  }) {
    super(config);
  }

  async query(filter?: LayerQuery): Promise<LayerQueryResult<MapItem>> {
    const params = new URLSearchParams();

    if (filter?.bounds) {
      const { south, west, north, east } = filter.bounds;
      params.set('bounds', `${south},${west},${north},${east}`);
    }
    if (filter?.search) params.set('search', filter.search);
    if (filter?.page) params.set('page', String(filter.page));
    if (filter?.pageSize) params.set('pageSize', String(filter.pageSize));

    const qs = params.toString();
    const url = `${this.id}${qs ? `?${qs}` : ''}`;

    try {
      const response = await fetch(url, {
        headers: { 'Content-Type': 'application/json' },
      });
      if (!response.ok) {
        return { items: [], total: 0, page: 1, pageSize: 50 };
      }

      const json = await response.json();
      // Unwrap the nested `data` field from the API response
      const body = json.data || json;
      const rawItems: Array<Record<string, unknown>> = body.items || [];

      // Filter out items with null coordinates and transform to MapItem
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
            id: item.id as string,
            title: (item.title as string) || '',
            latitude: item.latitude as number,
            longitude: item.longitude as number,
            category: (item.type as string) || 'overlay',
            priority: properties.severity as string | undefined,
            summary: item.summary as string | undefined,
            sourceName: properties.sourceName as string | undefined,
            country: properties.country as string | undefined,
            seaArea: properties.seaArea as string | undefined,
            publishedAt: properties.publishedAt as string | undefined,
          };
        });

      return {
        items,
        total: (body.total as number) ?? items.length,
        page: (body.page as number) ?? filter?.page ?? 1,
        pageSize: (body.pageSize as number) ?? filter?.pageSize ?? 50,
      };
    } catch {
      return { items: [], total: 0, page: 1, pageSize: 50 };
    }
  }

  // Minimal CRUD implementations for overlay providers
  async getById(_id: string): Promise<MapItem | null> {
    return null;
  }
  async create(_item: Omit<MapItem, 'id'>): Promise<MapItem> {
    throw new Error('Create not supported for overlay providers');
  }
  async update(_id: string, _data: Partial<MapItem>): Promise<MapItem | null> {
    return null;
  }
  async delete(_id: string): Promise<boolean> {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Loading skeleton
// ---------------------------------------------------------------------------

function MapLoadingSkeleton() {
  return (
    <div className="flex-1 flex items-center justify-center bg-[#0a1929]">
      <div className="flex flex-col items-center gap-3">
        <div className="h-10 w-10 rounded-full border-2 border-cyan-500/30 border-t-cyan-400 animate-spin" />
        <span className="text-sm text-slate-400">加载地图...</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Map config types (from API response)
// ---------------------------------------------------------------------------

interface ApiBaseLayer {
  id: string;
  name: string;
  layerType: string;
  url: string;
  attribution: string;
  maxZoom: number;
  minZoom: number;
  opacity: number;
  isDefault: boolean;
}

// ---------------------------------------------------------------------------
// Home page component
// ---------------------------------------------------------------------------

export default function Home() {
  // ── Core State ──────────────────────────────────────────────
  const [notices, setNotices] = useState<MaritimeNotice[]>([]);
  const [selectedNoticeId, setSelectedNoticeId] = useState<string | null>(null);
  const [showNoticePanel, setShowNoticePanel] = useState(false);
  const [showLayerPanel, setShowLayerPanel] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleLayers, setVisibleLayers] = useState<Set<string>>(() => {
    // Default: no layers hidden (empty set = show all)
    return new Set<string>();
  });

  // Map controls ref
  const mapControlsRef = useRef<MapControls | null>(null);

  // ── Map Config State ────────────────────────────────────────
  const [baseLayers, setBaseLayers] = useState<ApiBaseLayer[]>([]);
  const [activeBaseLayerIndex, setActiveBaseLayerIndex] = useState(0);
  const [mapConfigLoaded, setMapConfigLoaded] = useState(false);

  // ── Overlay Provider State ──────────────────────────────────
  const overlayRegistryRef = useRef<LayerProviderRegistry>(new LayerProviderRegistry());
  const [overlayProvidersRegistered, setOverlayProvidersRegistered] = useState(false);

  // ── Data Fetching ───────────────────────────────────────────
  const fetchNotices = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/maritime/notices?limit=200');
      if (res.ok) {
        const data = await res.json();
        setNotices(data.notices || []);
      }
    } catch {
      // Silently handle
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Fetch map config (base layers + overlay providers) on mount
  useEffect(() => {
    fetch('/api/map/config')
      .then((r) => r.json())
      .then((res) => {
        if (res.success && res.data) {
          // Store base layers for the layer switcher
          const bases = res.data.baseLayers || [];
          setBaseLayers(bases);

          // Find the default base layer
          const defaultIdx = bases.findIndex((l: ApiBaseLayer) => l.isDefault);
          if (defaultIdx >= 0) {
            setActiveBaseLayerIndex(defaultIdx);
          }

          // Register overlay providers from config
          const providers: OverlayApiLayerConfig[] = res.data.overlayProviders || [];
          const registry = overlayRegistryRef.current;

          for (const provConfig of providers) {
            if (provConfig.providerType === 'rest_api') {
              const provider = new MaritimeOverlayProvider({
                id: `/api/map/overlay/${provConfig.id}`,
                name: provConfig.name,
                category: provConfig.category,
                baseUrl: `/api/map/overlay/${provConfig.id}`,
              });
              provider.isActive = provConfig.visibleByDefault;
              registry.register(provider);
            }
          }

          setOverlayProvidersRegistered(true);
          setMapConfigLoaded(true);
        }
      })
      .catch(() => {
        // Silently handle — map will use its own fallback
        setMapConfigLoaded(true);
      });
  }, []);

  // Fetch notices on mount and refresh
  useEffect(() => {
    fetchNotices();
  }, [fetchNotices, refreshKey]);

  // ── Overlay Data via useLayerProviders ──────────────────────
  const { items: overlayItems } = useLayerProviders(
    overlayRegistryRef.current,
    undefined, // no filter — fetch all
  );

  // ── Search Filtered Notices (for panels) ──────────────────
  const searchFilteredNotices = useMemo(() => {
    if (!searchQuery.trim()) return notices;
    const q = searchQuery.toLowerCase();
    return notices.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.summary.toLowerCase().includes(q) ||
        n.seaArea.toLowerCase().includes(q) ||
        n.country.toLowerCase().includes(q) ||
        n.sourceName.toLowerCase().includes(q),
    );
  }, [notices, searchQuery]);

  // ── Map Notice Conversion ───────────────────────────────────
  const mapNotices = useMemo(() => {
    let filtered = searchFilteredNotices.filter(
      (n) =>
        n.latitude !== null &&
        n.longitude !== null &&
        n.status === 'active',
    );

    // Apply layer filters
    if (visibleLayers.size > 0) {
      const typeFilters = new Set<string>();
      const sevFilters = new Set<string>();
      const sourceFilters = new Set<string>();

      for (const key of visibleLayers) {
        if (key.startsWith('type:')) typeFilters.add(key.replace('type:', ''));
        if (key.startsWith('sev:')) sevFilters.add(key.replace('sev:', ''));
        if (key.startsWith('source:')) sourceFilters.add(key.replace('source:', ''));
      }

      if (typeFilters.size > 0) {
        filtered = filtered.filter((n) => !typeFilters.has(n.noticeType));
      }
      if (sevFilters.size > 0) {
        filtered = filtered.filter((n) => !sevFilters.has(n.severity));
      }
      if (sourceFilters.size > 0) {
        filtered = filtered.filter((n) => !sourceFilters.has(n.sourceName));
      }
    }

    return filtered.map((n) => ({
      id: n.id,
      title: n.title,
      noticeType: n.noticeType,
      severity: n.severity as 'emergency' | 'warning' | 'advisory' | 'info',
      latitude: n.latitude as number,
      longitude: n.longitude as number,
      sourceName: n.sourceName || '',
      country: n.country || undefined,
      seaArea: n.seaArea || undefined,
      publishedAt: n.publishedAt || undefined,
    }));
  }, [searchFilteredNotices, visibleLayers]);

  // ── Merge overlay items with main map items ─────────────────
  const mergedMapNotices = useMemo(() => {
    if (overlayItems.length === 0) return mapNotices;

    // Convert overlay MapItems to the MaritimeMap format
    const overlayConverted = overlayItems.map((item) => ({
      id: `overlay-${item.id}`,
      title: item.title,
      noticeType: (item.category as string) || 'overlay',
      severity: (item.priority as 'emergency' | 'warning' | 'advisory' | 'info') || 'info',
      latitude: item.latitude,
      longitude: item.longitude,
      sourceName: (item.sourceName as string) || 'Overlay',
      country: (item.country as string) || undefined,
      seaArea: (item.seaArea as string) || undefined,
      publishedAt: (item.publishedAt as string) || undefined,
    }));

    return [...mapNotices, ...overlayConverted];
  }, [mapNotices, overlayItems]);

  // ── Stats ───────────────────────────────────────────────────
  const stats = useMemo(() => {
    const totalNotices = searchFilteredNotices.length;
    const emergencyCount = searchFilteredNotices.filter(
      (n) => n.severity === 'emergency' && n.status === 'active',
    ).length;
    return { totalNotices, emergencyCount };
  }, [searchFilteredNotices]);

  // ── Handlers ────────────────────────────────────────────────
  const handleRefresh = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  const handleSelectNotice = useCallback((id: string) => {
    setSelectedNoticeId(id);
  }, []);

  const handleLocateOnMap = useCallback((_notice: MaritimeNotice) => {
    setSelectedNoticeId(_notice.id);
    if (window.innerWidth < 768) {
      setShowNoticePanel(false);
    }
  }, []);

  const handleCloseDetail = useCallback(() => {
    setSelectedNoticeId(null);
  }, []);

  const toggleLayerPanel = useCallback(() => {
    setShowLayerPanel((prev) => !prev);
  }, []);

  const toggleNoticePanel = useCallback(() => {
    setShowNoticePanel((prev) => !prev);
  }, []);

  const handleToggleLayer = useCallback((key: string) => {
    setVisibleLayers((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }, []);

  // Map toolbar handlers
  const handleZoomIn = useCallback(() => {
    mapControlsRef.current?.zoomIn();
  }, []);

  const handleZoomOut = useCallback(() => {
    mapControlsRef.current?.zoomOut();
  }, []);

  const handleResetView = useCallback(() => {
    mapControlsRef.current?.resetView();
  }, []);

  const handleFullscreen = useCallback(() => {
    mapControlsRef.current?.toggleFullscreen();
  }, []);

  const handleMapControls = useCallback((controls: MapControls) => {
    mapControlsRef.current = controls;
  }, []);

  // ── Layer group labels ──────────────────────────────────────
  const baseLayerGroupLabel = useMemo(() => {
    if (baseLayers.length === 0) return null;
    const activeLayer = baseLayers[activeBaseLayerIndex];
    return activeLayer?.name || null;
  }, [baseLayers, activeBaseLayerIndex]);

  // ── Render ──────────────────────────────────────────────────
  return (
    <div className="flex flex-col h-screen bg-[#0a1929] text-slate-100 overflow-hidden">
      {/* ── Header ─────────────────────────────────────────── */}
      <AppHeader
        totalNotices={stats.totalNotices}
        emergencyCount={stats.emergencyCount}
        isLoading={isLoading}
        onSearch={setSearchQuery}
        onRefresh={handleRefresh}
      />

      {/* ── Main Content Area ──────────────────────────────── */}
      <div className="flex-1 flex min-h-0">
        {/* ── Left Layer Panel ────────────────────────────── */}
        <div
          className={`transition-all duration-300 ease-in-out overflow-hidden ${
            showLayerPanel ? 'w-[300px]' : 'w-0'
          }`}
        >
          <LayerPanel
            visibleLayers={visibleLayers}
            onToggleLayer={handleToggleLayer}
            notices={notices}
          />
        </div>

        {/* ── Map Area ────────────────────────────────────── */}
        <div className="flex-1 relative min-w-0 h-full">
          <MaritimeMap
            notices={mergedMapNotices}
            selectedNoticeId={selectedNoticeId}
            onSelectNotice={handleSelectNotice}
            onMapControls={handleMapControls}
            activeLayerIndex={activeBaseLayerIndex}
          />

          {/* ── Layer Panel Toggle (floating, left edge) ──── */}
          <div className="absolute top-3 left-3 z-[1000]">
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleLayerPanel}
              className={`h-9 w-9 rounded-lg shadow-md backdrop-blur-sm transition-all ${
                showLayerPanel
                  ? 'bg-slate-900/90 border border-slate-700/50 text-cyan-400 hover:bg-slate-800'
                  : 'bg-slate-900/90 border border-slate-700/50 text-slate-400 hover:text-slate-200 hover:bg-slate-800'
              }`}
            >
              {showLayerPanel ? (
                <PanelLeftClose className="h-4 w-4" />
              ) : (
                <PanelLeft className="h-4 w-4" />
              )}
            </Button>
          </div>

          {/* ── Base Layer Switcher (floating, bottom-left, above legend) ──── */}
          {baseLayers.length > 1 && (
            <div className="absolute bottom-12 left-3 z-[1000]">
              <div className="bg-slate-900/90 backdrop-blur-sm border border-slate-700/50 rounded-lg shadow-md p-1.5">
                <div className="flex items-center gap-1.5 mb-1 px-1">
                  <Layers className="h-3 w-3 text-cyan-400/70" />
                  <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">
                    Base Map
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  {baseLayers.map((layer, idx) => (
                    <button
                      key={layer.id}
                      onClick={() => setActiveBaseLayerIndex(idx)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-all whitespace-nowrap text-left ${
                        idx === activeBaseLayerIndex
                          ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                          : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-300 border border-transparent'
                      }`}
                    >
                      {layer.name}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ── Active Base Layer Indicator (top bar, below header) ──── */}
          {baseLayerGroupLabel && baseLayers.length > 1 && (
            <div className="absolute top-3 left-14 z-[1000]">
              <div className="bg-slate-900/80 backdrop-blur-sm border border-slate-700/40 rounded-md px-2.5 py-1 flex items-center gap-1.5">
                <MapPin className="h-3 w-3 text-cyan-400/60" />
                <span className="text-[11px] text-slate-300 font-medium">
                  {baseLayerGroupLabel}
                </span>
              </div>
            </div>
          )}

          {/* ── Right Toolbar ──────────────────────────────── */}
          <div className="absolute top-3 right-3 z-[1000]">
            <MapToolbar
              layersVisible={showLayerPanel}
              noticesVisible={showNoticePanel}
              isFullscreen={false}
              onToggleLayers={toggleLayerPanel}
              onToggleNotices={toggleNoticePanel}
              onZoomIn={handleZoomIn}
              onZoomOut={handleZoomOut}
              onResetView={handleResetView}
              onFullscreen={handleFullscreen}
            />
          </div>
        </div>

        {/* ── Notice List Panel (slide-out from right) ─────── */}
        {showNoticePanel && (
          <div className="w-[380px] shrink-0 relative hidden md:block">
            <NoticeListPanel
              notices={searchFilteredNotices}
              selectedNoticeId={selectedNoticeId}
              onSelectNotice={handleSelectNotice}
              isLoading={isLoading}
            />
            <NoticeDetailPanel
              noticeId={selectedNoticeId}
              onClose={handleCloseDetail}
              onLocateOnMap={handleLocateOnMap}
            />
          </div>
        )}

        {/* ── Mobile Notice Panel (overlay) ───────────────── */}
        {showNoticePanel && (
          <div className="fixed inset-0 z-30 md:hidden bg-black/50" onClick={() => setShowNoticePanel(false)}>
            <div
              className="absolute right-0 top-0 bottom-0 w-[90vw] max-w-[380px]"
              onClick={(e) => e.stopPropagation()}
            >
              <NoticeListPanel
                notices={searchFilteredNotices}
                selectedNoticeId={selectedNoticeId}
                onSelectNotice={handleSelectNotice}
                isLoading={isLoading}
              />
              <NoticeDetailPanel
                noticeId={selectedNoticeId}
                onClose={handleCloseDetail}
                onLocateOnMap={handleLocateOnMap}
              />
            </div>
          </div>
        )}
      </div>

      {/* ── Footer ─────────────────────────────────────────── */}
      <footer
        className="h-8 shrink-0 flex items-center justify-between px-4 border-t border-slate-800/80 text-[10px] text-slate-500"
        style={{
          background: 'linear-gradient(135deg, #0c4a6e 0%, #0e7490 100%)',
          borderTopColor: 'rgba(14, 116, 144, 0.3)',
        }}
      >
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1 text-cyan-200/40">
            <Anchor className="h-3 w-3" />
            Maritime GIS
          </span>
          <span className="text-cyan-200/20">|</span>
          <span className="text-cyan-200/40">WebGIS 海事地图系统</span>
        </div>
        <div className="flex items-center gap-1 text-cyan-200/40">
          <Compass className="h-3 w-3" />
          <span>数据来源可溯源</span>
          <span className="ml-2 text-cyan-200/25">v1.0</span>
        </div>
      </footer>
    </div>
  );
}
