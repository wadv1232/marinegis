'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import dynamic from 'next/dynamic';
import { Anchor, Compass, PanelLeftClose, PanelLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AppHeader } from '@/components/maritime/AppHeader';
import { LayerPanel } from '@/components/maritime/LayerPanel';
import { MapToolbar } from '@/components/maritime/MapToolbar';
import { AgentPanel } from '@/components/maritime/AgentPanel';
import { AdminPanel } from '@/components/maritime/AdminPanel';
import { NoticeListPanel } from '@/components/maritime/NoticeListPanel';
import { NoticeDetailPanel } from '@/components/maritime/NoticeDetailPanel';
import { MaritimeNotice } from '@/components/maritime/types';
import type { MapControls } from '@/components/maritime/MaritimeMap';

// Dynamic import for MaritimeMap to avoid SSR issues with Leaflet
const MaritimeMap = dynamic(
  () => import('@/components/maritime/MaritimeMap').then((mod) => mod.MaritimeMap),
  { ssr: false, loading: () => <MapLoadingSkeleton /> },
);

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

export default function Home() {
  // ── Core State ──────────────────────────────────────────────
  const [notices, setNotices] = useState<MaritimeNotice[]>([]);
  const [selectedNoticeId, setSelectedNoticeId] = useState<string | null>(null);
  const [agentPanelOpen, setAgentPanelOpen] = useState(false);
  const [adminPanelOpen, setAdminPanelOpen] = useState(false);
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

  useEffect(() => {
    fetchNotices();
  }, [fetchNotices, refreshKey]);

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

  const handleNoticesUpdate = useCallback(() => {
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

  const handleOpenAdmin = useCallback(() => {
    setAdminPanelOpen(true);
  }, []);

  const handleAdminNoticesUpdate = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  const handleMapControls = useCallback((controls: MapControls) => {
    mapControlsRef.current = controls;
  }, []);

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
        onOpenAdmin={handleOpenAdmin}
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
            onOpenAgentPanel={() => setAgentPanelOpen(true)}
          />
        </div>

        {/* ── Map Area ────────────────────────────────────── */}
        <div className="flex-1 relative min-w-0">
          <MaritimeMap
            notices={mapNotices}
            selectedNoticeId={selectedNoticeId}
            onSelectNotice={handleSelectNotice}
            onMapControls={handleMapControls}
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

      {/* ── Agent Panel (overlay) ──────────────────────────── */}
      <AgentPanel
        isOpen={agentPanelOpen}
        onClose={() => setAgentPanelOpen(false)}
        onNoticesUpdate={handleNoticesUpdate}
      />

      {/* ── Admin Panel (dialog) ─────────────────────────────── */}
      <AdminPanel
        open={adminPanelOpen}
        onOpenChange={setAdminPanelOpen}
        onNoticesUpdate={handleAdminNoticesUpdate}
      />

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
