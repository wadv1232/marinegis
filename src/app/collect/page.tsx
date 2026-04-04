'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Anchor, Compass, Loader2, MapPin, Activity, ArrowLeft,
  PanelLeftClose, PanelLeft, PanelRightClose, PanelRight,
  RefreshCw, Zap, Satellite,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { MaritimeNotice } from '@/components/maritime/types';
import type { MapControls } from '@/components/maritime/MaritimeMap';
import { PipelinePanel, type PipelineStageResult, type PipelineRunResult, type PipelineHistoryItem } from '@/components/maritime/PipelinePanel';
import { StageDetailPanel, type PipelineRunDetail, type NoticeProvenance } from '@/components/maritime/StageDetailPanel';
import { toast } from 'sonner';

// ─── Dynamic Import for MaritimeMap (avoid Leaflet SSR) ────────────

const MaritimeMap = dynamic(
  () => import('@/components/maritime/MaritimeMap').then((mod) => mod.MaritimeMap),
  { ssr: false, loading: () => <MapLoadingSkeleton /> },
);

function MapLoadingSkeleton() {
  return (
    <div className="flex-1 flex items-center justify-center bg-[#0a1929]">
      <div className="flex flex-col items-center gap-3">
        <div className="relative">
          <div className="h-10 w-10 rounded-full border-2 border-cyan-500/30 border-t-cyan-400 animate-spin" />
          <Satellite className="h-4 w-4 text-cyan-400/60 absolute inset-0 m-auto" />
        </div>
        <span className="text-xs text-slate-400">加载地图中...</span>
      </div>
    </div>
  );
}

// ─── Empty Pipeline Stages ─────────────────────────────────────────

const EMPTY_STAGES: PipelineStageResult[] = [
  { id: 'acquire', label: '采集数据', description: '从来源获取原始数据', status: 'pending' },
  { id: 'store_raw', label: '原始入库', description: '存储原始内容到数据库', status: 'pending' },
  { id: 'parse', label: '解析提取', description: '解析提取结构化数据', status: 'pending' },
  { id: 'normalize', label: '规范化', description: 'GeoJSON 规范化验证', status: 'pending' },
  { id: 'store', label: '入库', description: '保存为标准海事通告', status: 'pending' },
  { id: 'done', label: '完成', description: '数据就绪可呈现', status: 'pending' },
];

// ─── Collection Progress Indicator ─────────────────────────────────

function CollectionProgressIndicator() {
  return (
    <motion.div
      initial={{ opacity: 0, y: -20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className="absolute top-3 left-1/2 -translate-x-1/2 z-[1001]"
    >
      <div className="flex items-center gap-3 px-4 py-2.5 rounded-xl bg-gray-900/95 border border-emerald-500/30 backdrop-blur-md shadow-lg shadow-emerald-500/10">
        <div className="relative">
          <Loader2 className="h-4 w-4 text-emerald-400 animate-spin" />
          <div className="absolute inset-0 rounded-full animate-ping opacity-20">
            <Activity className="h-4 w-4 text-emerald-400" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-emerald-300">管道执行中...</span>
          <div className="flex gap-0.5">
            {[0, 1, 2].map((i) => (
              <motion.div
                key={i}
                className="w-1 h-3 bg-emerald-400 rounded-full"
                animate={{
                  scaleY: [1, 1.8, 1],
                  opacity: [0.4, 1, 0.4],
                }}
                transition={{
                  duration: 0.8,
                  repeat: Infinity,
                  delay: i * 0.15,
                  ease: 'easeInOut',
                }}
              />
            ))}
          </div>
        </div>
        <div className="w-16 h-1.5 bg-gray-700 rounded-full overflow-hidden">
          <motion.div
            className="h-full bg-emerald-500 rounded-full"
            animate={{ x: ['-100%', '100%'] }}
            transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
            style={{ width: '40%' }}
          />
        </div>
      </div>
    </motion.div>
  );
}

// ─── Main Collect Page ─────────────────────────────────────────────

export default function CollectPage() {
  // ── Core State ──────────────────────────────────────────────
  const [notices, setNotices] = useState<MaritimeNotice[]>([]);
  const [selectedNoticeId, setSelectedNoticeId] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isLoading, setIsLoading] = useState(false);

  // Pipeline state
  const [isPipelineRunning, setIsPipelineRunning] = useState(false);
  const [pipelineStages, setPipelineStages] = useState<PipelineStageResult[]>(EMPTY_STAGES);
  const [pipelineResult, setPipelineResult] = useState<PipelineRunResult | null>(null);
  const [pipelineHistory, setPipelineHistory] = useState<PipelineHistoryItem[]>([]);
  const [selectedStageId, setSelectedStageId] = useState<string | null>(null);
  const [selectedHistoryRunId, setSelectedHistoryRunId] = useState<string | null>(null);
  const [pipelineRunDetail, setPipelineRunDetail] = useState<PipelineRunDetail | null>(null);
  const [noticeProvenance, setNoticeProvenance] = useState<NoticeProvenance | null>(null);

  // Highlight tracking
  const [highlightNoticeIds, setHighlightNoticeIds] = useState<Set<string>>(new Set());
  const [prevNoticeIds, setPrevNoticeIds] = useState<Set<string>>(new Set());
  const highlightTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Map controls
  const mapControlsRef = useRef<MapControls | null>(null);

  // Panel toggles (for responsive)
  const [leftPanelOpen, setLeftPanelOpen] = useState(true);
  const [rightPanelOpen, setRightPanelOpen] = useState(true);
  const [mobileLeftOpen, setMobileLeftOpen] = useState(false);
  const [mobileRightOpen, setMobileRightOpen] = useState(false);

  // ── Data Fetching ───────────────────────────────────────────
  const fetchNotices = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/maritime/notices?limit=500');
      if (res.ok) {
        const data = await res.json();
        const newNotices = data.notices || [];

        // Compare with previous to find new notices
        const currentIds = new Set(newNotices.map((n: MaritimeNotice) => n.id));
        const newIds = new Set<string>();
        for (const id of currentIds) {
          if (!prevNoticeIds.has(id)) {
            newIds.add(id);
          }
        }
        setPrevNoticeIds(currentIds);

        if (newIds.size > 0 && prevNoticeIds.size > 0) {
          setHighlightNoticeIds(newIds);
          if (highlightTimeoutRef.current) clearTimeout(highlightTimeoutRef.current);
          highlightTimeoutRef.current = setTimeout(() => setHighlightNoticeIds(new Set()), 5000);
        }

        setNotices(newNotices);
      }
    } catch { /* silent */ }
    finally { setIsLoading(false); }
  }, [prevNoticeIds]);

  const fetchPipelineHistory = useCallback(async () => {
    try {
      const res = await fetch('/api/maritime/pipeline?limit=15');
      if (res.ok) {
        const data = await res.json();
        setPipelineHistory(data.runs || []);
      }
    } catch { /* silent */ }
  }, []);

  useEffect(() => {
    fetchNotices();
    fetchPipelineHistory();
  }, [fetchNotices, fetchPipelineHistory, refreshKey]);

  // Cleanup
  useEffect(() => {
    return () => {
      if (highlightTimeoutRef.current) clearTimeout(highlightTimeoutRef.current);
    };
  }, []);

  // ── Map Notice Conversion ───────────────────────────────────
  const mapNotices = useMemo(() => {
    return notices
      .filter((n) => n.latitude !== null && n.longitude !== null && n.status === 'active')
      .map((n) => ({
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
  }, [notices]);

  // ── Stats ───────────────────────────────────────────────────
  const stats = useMemo(() => {
    const totalNotices = notices.length;
    const emergencyCount = notices.filter((n) => n.severity === 'emergency' && n.status === 'active').length;
    return { totalNotices, emergencyCount };
  }, [notices]);

  // ── Pipeline Execution ──────────────────────────────────────
  const handleRunPipeline = useCallback(async (config: {
    sourceType: string;
    sourceUrl: string;
    sourceName: string;
    parserType: string;
    useSampleData: boolean;
  }) => {
    if (isPipelineRunning) return;
    setIsPipelineRunning(true);
    setPipelineStages(EMPTY_STAGES.map((s) => ({ ...s, status: 'pending' })));
    setPipelineResult(null);
    setPipelineRunDetail(null);
    setNoticeProvenance(null);
    setSelectedStageId('acquire');

    try {
      const res = await fetch('/api/maritime/pipeline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceType: config.sourceType,
          sourceUrl: config.sourceUrl || undefined,
          sourceName: config.sourceName || 'Data Pipeline',
          parserType: config.parserType,
          useSampleData: config.useSampleData,
          autoSave: true,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Pipeline execution failed');

      setPipelineStages(data.stages || EMPTY_STAGES);
      setPipelineResult(data);
      setSelectedStageId('done');

      if (data.success) {
        const savedCount = data.summary?.savedCount ?? 0;
        toast.success(`管道执行完成: ${savedCount} 条数据已入库`, {
          action: {
            label: '在地图上查看',
            onClick: () => setRefreshKey((k) => k + 1),
          },
          duration: 6000,
        });
      } else {
        toast.error(`管道执行出错: ${data.errors?.[0] || '未知错误'}`);
      }

      fetchPipelineHistory();
      setRefreshKey((k) => k + 1);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '管道执行失败');
      setPipelineStages(EMPTY_STAGES);
    } finally {
      setIsPipelineRunning(false);
    }
  }, [isPipelineRunning, fetchPipelineHistory]);

  // ── History Run Selection ───────────────────────────────────
  const handleSelectHistoryRun = useCallback(async (runId: string) => {
    setSelectedHistoryRunId(runId);
    setNoticeProvenance(null);
    setSelectedStageId('done');

    try {
      const res = await fetch(`/api/maritime/pipeline/${runId}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.run) {
          setPipelineRunDetail(data.run as PipelineRunDetail);
        }
      }
    } catch { /* silent */ }
  }, []);

  // ── Notice Selection (Provenance) ───────────────────────────
  const handleSelectNotice = useCallback((id: string) => {
    setSelectedNoticeId(id);
    setNoticeProvenance(null);

    const notice = notices.find((n) => n.id === id);
    if (notice) {
      setNoticeProvenance({
        id: notice.id,
        title: notice.title,
        noticeType: notice.noticeType,
        severity: notice.severity,
        sourceUrl: notice.sourceUrl,
        sourceName: notice.sourceName,
        referenceId: notice.referenceId,
        confidence: notice.confidence,
        latitude: notice.latitude,
        longitude: notice.longitude,
        isVerified: notice.isVerified,
        createdAt: notice.createdAt,
      });
      setMobileRightOpen(true);
    }
  }, [notices]);

  // ── Handlers ────────────────────────────────────────────────
  const handleRefresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  const handleMapControls = useCallback((controls: MapControls) => {
    mapControlsRef.current = controls;
  }, []);

  // ── Render ──────────────────────────────────────────────────
  return (
    <div className="flex flex-col h-screen bg-[#0a1929] text-slate-100 overflow-hidden">
      {/* ── Header ─────────────────────────────────────────── */}
      <header
        className="h-12 shrink-0 flex items-center gap-3 px-4 border-b border-slate-700/60 relative z-50"
        style={{
          background: 'linear-gradient(135deg, #0c4a6e 0%, #0e7490 100%)',
        }}
      >
        {/* Left: Back + Brand */}
        <div className="flex items-center gap-2.5 shrink-0">
          <Tooltip>
            <TooltipTrigger asChild>
              <Link
                href="/"
                aria-label="返回首页"
                className="inline-flex items-center justify-center h-8 w-8 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-white/30"
              >
                <ArrowLeft className="h-4 w-4" />
              </Link>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="bg-gray-900 border-gray-700 text-gray-300 text-[10px]">
              返回首页
            </TooltipContent>
          </Tooltip>
          <div className="h-7 w-7 rounded-md bg-white/15 backdrop-blur-sm flex items-center justify-center border border-white/10">
            <Anchor className="h-4 w-4 text-white" />
          </div>
          <div className="flex flex-col leading-none">
            <span className="text-sm font-bold text-white tracking-wide">统一数据管道</span>
            <span className="text-[9px] text-cyan-200/60 font-medium">Unified Data Pipeline</span>
          </div>
        </div>

        {/* Center: Stats */}
        <div className="flex-1 flex items-center justify-center gap-3">
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/10 backdrop-blur-sm">
              <MapPin className="h-3 w-3 text-cyan-200/80" />
              <span className="text-[11px] font-semibold text-white">{stats.totalNotices}</span>
              <span className="text-[10px] text-cyan-200/60">通告</span>
            </div>
            <AnimatePresence>
              {highlightNoticeIds.size > 0 && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/20 border border-emerald-400/30 backdrop-blur-sm"
                >
                  <Activity className="h-3 w-3 text-emerald-300" />
                  <span className="text-[11px] font-semibold text-emerald-200">+{highlightNoticeIds.size} 新增</span>
                </motion.div>
              )}
            </AnimatePresence>
            {stats.emergencyCount > 0 && (
              <div className="hidden sm:flex items-center gap-1 px-2 py-1 rounded-md bg-red-500/20 backdrop-blur-sm border border-red-400/20">
                <Badge className="text-[10px] px-1.5 py-0 h-4 bg-red-500/25 text-red-200 border-red-400/30 border font-semibold">
                  {stats.emergencyCount} 紧急
                </Badge>
              </div>
            )}
          </div>
        </div>

        {/* Right: Panel toggles + Refresh */}
        <div className="flex items-center gap-1 shrink-0">
          {/* Desktop panel toggles */}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setLeftPanelOpen((v) => !v)}
                aria-label={leftPanelOpen ? '关闭左侧面板' : '打开左侧面板'}
                className={`hidden lg:flex h-8 w-8 rounded-lg transition-colors ${
                  leftPanelOpen
                    ? 'text-white/70 hover:text-white hover:bg-white/10'
                    : 'text-white/40 hover:text-white/70 hover:bg-white/5'
                }`}
              >
                {leftPanelOpen ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeft className="h-4 w-4" />}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="bg-gray-900 border-gray-700 text-gray-300 text-[10px]">
              {leftPanelOpen ? '关闭管道面板' : '打开管道面板'}
            </TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setRightPanelOpen((v) => !v)}
                aria-label={rightPanelOpen ? '关闭右侧面板' : '打开右侧面板'}
                className={`hidden lg:flex h-8 w-8 rounded-lg transition-colors ${
                  rightPanelOpen
                    ? 'text-white/70 hover:text-white hover:bg-white/10'
                    : 'text-white/40 hover:text-white/70 hover:bg-white/5'
                }`}
              >
                {rightPanelOpen ? <PanelRightClose className="h-4 w-4" /> : <PanelRight className="h-4 w-4" />}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="bg-gray-900 border-gray-700 text-gray-300 text-[10px]">
              {rightPanelOpen ? '关闭详情面板' : '打开详情面板'}
            </TooltipContent>
          </Tooltip>

          {/* Mobile panel toggles */}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => { setMobileLeftOpen((v) => !v); setMobileRightOpen(false); }}
            aria-label="打开管道面板"
            className="lg:hidden h-8 w-8 text-white/70 hover:text-white hover:bg-white/10 rounded-lg transition-colors"
          >
            <PanelLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => { setMobileRightOpen((v) => !v); setMobileLeftOpen(false); }}
            aria-label="打开详情面板"
            className="lg:hidden h-8 w-8 text-white/70 hover:text-white hover:bg-white/10 rounded-lg transition-colors"
          >
            <PanelRight className="h-4 w-4" />
          </Button>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                onClick={handleRefresh}
                disabled={isLoading}
                aria-label="刷新数据"
                className="h-8 w-8 text-white/70 hover:text-white hover:bg-white/10 rounded-lg transition-colors"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="bg-gray-900 border-gray-700 text-gray-300 text-[10px]">
              刷新数据
            </TooltipContent>
          </Tooltip>
        </div>
      </header>

      {/* ── Main Content Area ──────────────────────────────── */}
      <div className="flex-1 flex min-h-0 relative">
        {/* ── Left Panel (Pipeline Stages) ──────────────────── */}
        <AnimatePresence>
          {leftPanelOpen && (
            <motion.div
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 300, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ duration: 0.25, ease: 'easeInOut' }}
              className="hidden lg:block shrink-0 overflow-hidden border-r border-gray-700/60"
            >
              <div className="w-[300px] h-full">
                <PipelinePanel
                  stages={pipelineStages}
                  selectedStageId={selectedStageId}
                  onSelectStage={(id) => { setSelectedStageId(id); setNoticeProvenance(null); }}
                  isRunning={isPipelineRunning}
                  pipelineResult={pipelineResult}
                  history={pipelineHistory}
                  onRunPipeline={handleRunPipeline}
                  onSelectHistoryRun={handleSelectHistoryRun}
                  selectedHistoryRunId={selectedHistoryRunId}
                  onRefresh={() => { fetchPipelineHistory(); fetchNotices(); }}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Map Area ────────────────────────────────────── */}
        <div className="flex-1 relative min-w-0 h-full">
          <MaritimeMap
            notices={mapNotices}
            selectedNoticeId={selectedNoticeId}
            onSelectNotice={handleSelectNotice}
            onMapControls={handleMapControls}
            highlightNoticeIds={highlightNoticeIds}
          />

          {/* Collection Progress Indicator */}
          <AnimatePresence>
            {isPipelineRunning && <CollectionProgressIndicator />}
          </AnimatePresence>
        </div>

        {/* ── Right Panel (Stage Detail) ────────────────────── */}
        <AnimatePresence>
          {rightPanelOpen && (
            <motion.div
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 380, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ duration: 0.25, ease: 'easeInOut' }}
              className="hidden lg:block shrink-0 overflow-hidden border-l border-gray-700/60"
            >
              <div className="w-[380px] h-full">
                <StageDetailPanel
                  selectedStageId={selectedStageId}
                  stages={pipelineStages}
                  pipelineResult={pipelineResult}
                  pipelineRunDetail={pipelineRunDetail}
                  noticeProvenance={noticeProvenance}
                  onClose={() => { setSelectedStageId(null); setNoticeProvenance(null); }}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Mobile Left Panel (overlay) ──────────────────── */}
        <AnimatePresence>
          {mobileLeftOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-40 bg-black/50 lg:hidden"
                onClick={() => setMobileLeftOpen(false)}
              />
              <motion.div
                initial={{ x: -300 }}
                animate={{ x: 0 }}
                exit={{ x: -300 }}
                transition={{ duration: 0.25, ease: 'easeInOut' }}
                className="fixed left-0 top-12 bottom-0 z-50 w-[300px] lg:hidden shadow-2xl bg-gray-900 border-r border-gray-700/60"
              >
                <PipelinePanel
                  stages={pipelineStages}
                  selectedStageId={selectedStageId}
                  onSelectStage={(id) => { setSelectedStageId(id); setNoticeProvenance(null); setMobileLeftOpen(false); }}
                  isRunning={isPipelineRunning}
                  pipelineResult={pipelineResult}
                  history={pipelineHistory}
                  onRunPipeline={handleRunPipeline}
                  onSelectHistoryRun={handleSelectHistoryRun}
                  selectedHistoryRunId={selectedHistoryRunId}
                  onRefresh={() => { fetchPipelineHistory(); fetchNotices(); }}
                />
              </motion.div>
            </>
          )}
        </AnimatePresence>

        {/* ── Mobile Right Panel (overlay) ─────────────────── */}
        <AnimatePresence>
          {mobileRightOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-40 bg-black/50 lg:hidden"
                onClick={() => setMobileRightOpen(false)}
              />
              <motion.div
                initial={{ x: 380 }}
                animate={{ x: 0 }}
                exit={{ x: 380 }}
                transition={{ duration: 0.25, ease: 'easeInOut' }}
                className="fixed right-0 top-12 bottom-0 z-50 w-[340px] lg:hidden shadow-2xl bg-gray-900 border-l border-gray-700/60"
              >
                <StageDetailPanel
                  selectedStageId={selectedStageId}
                  stages={pipelineStages}
                  pipelineResult={pipelineResult}
                  pipelineRunDetail={pipelineRunDetail}
                  noticeProvenance={noticeProvenance}
                  onClose={() => { setSelectedStageId(null); setNoticeProvenance(null); setMobileRightOpen(false); }}
                />
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </div>

      {/* ── Footer ─────────────────────────────────────────── */}
      <footer
        className="h-7 shrink-0 flex items-center justify-between px-4 border-t border-slate-800/80 text-[10px] text-slate-500"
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
          <span className="text-cyan-200/40">统一数据管道</span>
          {isPipelineRunning && (
            <>
              <span className="text-cyan-200/20">·</span>
              <span className="text-emerald-400/60 flex items-center gap-1">
                <Loader2 className="h-2.5 w-2.5 animate-spin" />
                执行中
              </span>
            </>
          )}
        </div>
        <div className="flex items-center gap-1 text-cyan-200/40">
          <Compass className="h-3 w-3" />
          <span>ACQUIRE → STORE → PARSE → NORMALIZE → STORE → DONE</span>
        </div>
      </footer>
    </div>
  );
}
