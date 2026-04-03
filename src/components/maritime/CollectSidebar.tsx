'use client';

import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Progress } from '@/components/ui/progress';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bot, Plus, Play, Trash2, RefreshCw, Globe, Shield, Clock,
  ChevronDown, ChevronRight, X, Loader2, MapPin, AlertTriangle,
  Database, FileText, Radio, Search, Anchor, CheckCircle2,
  Circle, XCircle, ArrowDown, Zap, BarChart3, Eye,
  LayoutList, Layers, History, Activity,
} from 'lucide-react';
import { toast } from 'sonner';
import { AddAgentDialog } from './AddAgentDialog';
import type { MaritimeAgent, PredefinedSource } from './types';
import { NOTICE_TYPES } from './types';

// ─── Types ─────────────────────────────────────────────────────────

interface PipelineStageResult {
  id: string;
  label: string;
  status: 'pending' | 'running' | 'done' | 'error' | 'skipped';
  duration?: number;
  itemCount?: number;
  error?: string;
}

interface PipelineRunResult {
  success: boolean;
  pipelineRun: { id: string; elapsedMs: number };
  stages: PipelineStageResult[];
  summary: {
    rawCount: number;
    parsedCount: number;
    normalizedCount: number;
    savedCount: number;
    skippedCount: number;
    errorCount: number;
  };
  errors: string[];
}

interface PipelineHistoryItem {
  id: string;
  sourceName: string;
  parserType: string;
  status: string;
  stage: string;
  progress: number;
  savedCount: number;
  errorCount: number;
  elapsedMs: number;
  createdAt: string;
}

interface RunResult {
  sourceId: string;
  noticeCount: number;
  success: boolean;
  timestamp: number;
}

export interface CollectSidebarProps {
  isCollecting: boolean;
  onCollectingChange: (collecting: boolean) => void;
  onCollectionComplete: (savedCount: number) => void;
}

// ─── Pipeline Stage Visual Component ────────────────────────────────

function PipelineStageVisual({ stage, index, total }: { stage: PipelineStageResult; index: number; total: number }) {
  const statusConfig = {
    pending: { icon: Circle, color: 'text-slate-600', bg: 'bg-slate-800/50', border: 'border-slate-700/50' },
    running: { icon: Loader2, color: 'text-blue-400', bg: 'bg-blue-500/10', border: 'border-blue-500/30' },
    done: { icon: CheckCircle2, color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/30' },
    error: { icon: XCircle, color: 'text-red-400', bg: 'bg-red-500/10', border: 'border-red-500/30' },
    skipped: { icon: Circle, color: 'text-slate-600', bg: 'bg-slate-800/50', border: 'border-slate-700/50' },
  };

  const cfg = statusConfig[stage.status];
  const Icon = cfg.icon;
  const isRunning = stage.status === 'running';
  const isLast = index === total - 1;

  return (
    <div className="relative flex gap-3">
      <div className="flex flex-col items-center">
        <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${cfg.bg} border ${cfg.border} ${isRunning ? 'animate-pulse' : ''}`}>
          <Icon className={`h-3.5 w-3.5 ${cfg.color} ${isRunning ? 'animate-spin' : ''}`} />
        </div>
        {!isLast && (
          <div className={`w-0.5 h-6 mt-1 ${stage.status === 'done' ? 'bg-emerald-500/40' : 'bg-slate-700/40'}`} />
        )}
      </div>
      <div className={`flex-1 pb-4 ${isLast ? 'pb-0' : ''}`}>
        <div className="flex items-center gap-2">
          <span className={`text-xs font-semibold ${stage.status === 'done' ? 'text-emerald-300' : stage.status === 'error' ? 'text-red-300' : stage.status === 'running' ? 'text-blue-300' : 'text-slate-500'}`}>
            {stage.label}
          </span>
          {stage.duration !== undefined && stage.duration > 0 && (
            <span className="text-[10px] text-slate-600">{(stage.duration / 1000).toFixed(1)}s</span>
          )}
          {stage.itemCount !== undefined && stage.itemCount > 0 && (
            <Badge variant="secondary" className="text-[9px] h-4 px-1.5 bg-slate-800 text-slate-400 border-slate-700">
              {stage.itemCount}
            </Badge>
          )}
        </div>
        {stage.error && (
          <p className="text-[10px] text-red-400 mt-0.5 line-clamp-2">{stage.error}</p>
        )}
      </div>
    </div>
  );
}

// ─── Pipeline Flow Diagram ─────────────────────────────────────────

function PipelineFlowDiagram({ stages }: { stages: PipelineStageResult[] }) {
  return (
    <div className="px-3 py-3">
      <div className="flex items-center justify-between mb-3">
        <span className="text-[10px] text-slate-500 font-medium">数据处理管道</span>
        <div className="flex items-center gap-1">
          <span className="text-[9px] text-slate-600">数据流 →</span>
          <ArrowDown className="h-3 w-3 text-slate-600" />
        </div>
      </div>
      <div className="space-y-0">
        {stages.map((stage, i) => (
          <PipelineStageVisual key={stage.id} stage={stage} index={i} total={stages.length} />
        ))}
      </div>
    </div>
  );
}

// ─── Source Type Badge Config ───────────────────────────────────────

const SOURCE_TYPE_BADGES: Record<string, { label: string; icon: typeof Database; colorClass: string; bgClass: string; borderClass: string }> = {
  echart_cn: { label: '电子海图', icon: FileText, colorClass: 'text-amber-400', bgClass: 'bg-amber-500/15', borderClass: 'border-amber-500/25' },
  noaa: { label: 'NOAA', icon: Radio, colorClass: 'text-cyan-400', bgClass: 'bg-cyan-500/15', borderClass: 'border-cyan-500/25' },
  pdf_list: { label: 'PDF', icon: FileText, colorClass: 'text-violet-400', bgClass: 'bg-violet-500/15', borderClass: 'border-violet-500/25' },
  web_search: { label: '网络搜索', icon: Search, colorClass: 'text-emerald-400', bgClass: 'bg-emerald-500/15', borderClass: 'border-emerald-500/25' },
  nga_chart_cor: { label: 'NGA Chart Cor', icon: Anchor, colorClass: 'text-orange-400', bgClass: 'bg-orange-500/15', borderClass: 'border-orange-500/25' },
};

function getSourceTypeBadge(sourceType: string) {
  const config = SOURCE_TYPE_BADGES[sourceType] || {
    label: sourceType, icon: Globe, colorClass: 'text-gray-400', bgClass: 'bg-gray-500/15', borderClass: 'border-gray-500/25',
  };
  return { ...config, Icon: config.icon };
}

// ─── Empty Pipeline Stages ─────────────────────────────────────────

const EMPTY_PIPELINE_STAGES: PipelineStageResult[] = [
  { id: 'acquire', label: '采集数据', status: 'pending' },
  { id: 'store_raw', label: '原始入库', status: 'pending' },
  { id: 'parse', label: '解析提取', status: 'pending' },
  { id: 'normalize', label: '规范化', status: 'pending' },
  { id: 'store', label: '入库', status: 'pending' },
  { id: 'done', label: '完成', status: 'pending' },
];

// ─── Main CollectSidebar Component ─────────────────────────────────

export function CollectSidebar({
  isCollecting,
  onCollectingChange,
  onCollectionComplete,
}: CollectSidebarProps) {
  const [agents, setAgents] = useState<MaritimeAgent[]>([]);
  const [predefinedSources, setPredefinedSources] = useState<PredefinedSource[]>([]);
  const [loading, setLoading] = useState(true);
  const [predefinedLoading, setPredefinedLoading] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [runningPredefined, setRunningPredefined] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MaritimeAgent | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [runResults, setRunResults] = useState<RunResult[]>([]);

  // Pipeline state
  const [pipelineDialogOpen, setPipelineDialogOpen] = useState(false);
  const [pipelineUrl, setPipelineUrl] = useState('');
  const [pipelineName, setPipelineName] = useState('NGA Chart Corrections');
  const [pipelineRunning, setPipelineRunning] = useState(false);
  const [pipelineStages, setPipelineStages] = useState<PipelineStageResult[]>(EMPTY_PIPELINE_STAGES);
  const [pipelineResult, setPipelineResult] = useState<PipelineRunResult | null>(null);
  const [pipelineHistory, setPipelineHistory] = useState<PipelineHistoryItem[]>([]);

  // Tab state – start on 'sources'
  const [activeTab, setActiveTab] = useState('sources');

  // ── Pipeline execution ──────────────────────────────────────────
  const fetchPipelineHistory = useCallback(async () => {
    try {
      const res = await fetch('/api/maritime/pipeline?limit=10');
      if (res.ok) {
        const data = await res.json();
        setPipelineHistory(data.runs || []);
      }
    } catch { /* silent */ }
  }, []);

  const handleRunPipeline = async () => {
    if (pipelineRunning) return;
    setPipelineRunning(true);
    onCollectingChange(true);
    setPipelineStages(EMPTY_PIPELINE_STAGES.map((s) => ({ ...s, status: 'running' })));
    setPipelineResult(null);

    try {
      const res = await fetch('/api/maritime/pipeline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceType: 'pdf',
          sourceUrl: pipelineUrl || undefined,
          sourceName: pipelineName || 'Data Pipeline',
          parserType: 'nga_chart_cor',
          useSampleData: !pipelineUrl.trim(),
          autoSave: true,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Pipeline execution failed');

      setPipelineStages(data.stages || EMPTY_PIPELINE_STAGES);
      setPipelineResult(data);

      if (data.success) {
        const savedCount = data.summary?.savedCount ?? 0;
        // Show toast with "在地图上查看" action button
        toast.success(`管道执行完成: ${savedCount} 条数据已入库`, {
          action: {
            label: '在地图上查看',
            onClick: () => {
              onCollectionComplete(savedCount);
            },
          },
          duration: 6000,
        });
        setActiveTab('results');
        fetchPipelineHistory();
      } else {
        toast.error(`管道执行出错: ${data.errors?.[0] || '未知错误'}`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '管道执行失败');
      setPipelineStages(EMPTY_PIPELINE_STAGES);
    } finally {
      setPipelineRunning(false);
      onCollectingChange(false);
    }
  };

  // ── Data fetching ───────────────────────────────────────────────
  const fetchAgents = useCallback(async () => {
    try {
      const res = await fetch('/api/maritime/agents');
      if (res.ok) {
        const data = await res.json();
        setAgents(data.agents || []);
      }
    } catch { /* silent */ }
  }, []);

  const fetchPredefinedSources = useCallback(async () => {
    try {
      setPredefinedLoading(true);
      const res = await fetch('/api/maritime/sources');
      if (res.ok) {
        const data = await res.json();
        const raw = data.sources;
        let parsed: PredefinedSource[] = [];
        if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
          parsed = Object.entries(raw).map(([id, src]) => ({
            id,
            name: (src as Record<string, unknown>).name as string || id,
            sourceType: (src as Record<string, unknown>).sourceType as string || 'web_search',
            country: (src as Record<string, unknown>).country as string || '',
            organization: (src as Record<string, unknown>).organization as string || '',
            description: (src as Record<string, unknown>).description as string || '',
            keywords: ((src as Record<string, unknown>).searchConfig as Record<string, string[]>)?.keywords || [],
            regions: ((src as Record<string, unknown>).searchConfig as Record<string, string[]>)?.regions || [],
            _baseUrl: (src as Record<string, unknown>)._baseUrl as string | undefined,
          }));
        } else if (Array.isArray(raw)) {
          parsed = raw.map((src) => ({
            id: (src as Record<string, unknown>).id as string || '',
            name: (src as Record<string, unknown>).name as string || '',
            sourceType: (src as Record<string, unknown>).sourceType as string || 'web_search',
            country: (src as Record<string, unknown>).country as string || '',
            organization: (src as Record<string, unknown>).organization as string || '',
            description: (src as Record<string, unknown>).description as string || '',
            keywords: ((src as Record<string, unknown>).searchConfig as Record<string, string[]>)?.keywords || [],
            regions: ((src as Record<string, unknown>).searchConfig as Record<string, string[]>)?.regions || [],
            _baseUrl: (src as Record<string, unknown>)._baseUrl as string | undefined,
          }));
        }
        setPredefinedSources(parsed);
      }
    } catch { /* silent */ }
    finally { setPredefinedLoading(false); }
  }, []);

  useEffect(() => {
    setLoading(true);
    Promise.all([fetchAgents(), fetchPredefinedSources(), fetchPipelineHistory()]).finally(() => setLoading(false));
  }, [fetchAgents, fetchPredefinedSources, fetchPipelineHistory]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchAgents(), fetchPredefinedSources(), fetchPipelineHistory()]);
    setRefreshing(false);
    toast.success('数据已刷新');
  };

  const handleRunPredefined = async (source: PredefinedSource) => {
    if (runningPredefined) return;
    setRunningPredefined(source.id);
    onCollectingChange(true);
    try {
      const res = await fetch('/api/maritime/run-predefined', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceId: source.id }),
      });
      if (!res.ok) { const data = await res.json().catch(() => ({})); throw new Error((data as Record<string, unknown>).error as string || '运行失败'); }
      const data = await res.json();
      const noticeCount = data.saveResult?.saved ?? data.notices?.length ?? 0;
      const success = data.success !== false;
      setRunResults((prev) => [...prev.filter((r) => r.sourceId !== source.id), { sourceId: source.id, noticeCount, success, timestamp: Date.now() }]);
      if (success && noticeCount > 0) {
        toast.success(`"${source.name}" 完成，${noticeCount} 条通告已入库`, {
          action: {
            label: '在地图上查看',
            onClick: () => onCollectionComplete(noticeCount),
          },
          duration: 6000,
        });
        setActiveTab('results');
      } else if (success) {
        toast(`"${source.name}" 完成，暂无新通告`);
      } else {
        toast.error(`"${source.name}" 失败: ${data.error || '未知错误'}`);
      }
      fetchPipelineHistory();
      await fetchAgents();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '运行失败');
    } finally {
      setRunningPredefined(null);
      onCollectingChange(false);
    }
  };

  const handleRun = async (agent: MaritimeAgent) => {
    if (runningId) return;
    setRunningId(agent.id);
    onCollectingChange(true);
    try {
      const res = await fetch(`/api/maritime/agents/${agent.id}/run`, { method: 'POST' });
      if (!res.ok) { const data = await res.json().catch(() => ({})); throw new Error(data.error || '运行失败'); }
      const data = await res.json();
      const noticeCount = data.newNotices || 0;
      if (noticeCount > 0) {
        toast.success(`"${agent.name}" 完成，${noticeCount} 条通告已入库`, {
          action: {
            label: '在地图上查看',
            onClick: () => onCollectionComplete(noticeCount),
          },
          duration: 6000,
        });
        setActiveTab('results');
      } else {
        toast(`"${agent.name}" 完成，暂无新通告`);
      }
      fetchPipelineHistory();
      await fetchAgents();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '代理运行失败');
    } finally {
      setRunningId(null);
      onCollectingChange(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/maritime/agents/${deleteTarget.id}`, { method: 'DELETE' });
      if (!res.ok) { const data = await res.json().catch(() => ({})); throw new Error(data.error || '删除失败'); }
      toast.success(`代理 "${deleteTarget.name}" 已删除`);
      if (expandedId === deleteTarget.id) setExpandedId(null);
      await fetchAgents();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除失败');
    }
    finally { setDeleting(false); setDeleteTarget(null); }
  };

  const toggleExpand = (id: string) => setExpandedId(expandedId === id ? null : id);
  const getRunResultForSource = (sourceId: string) => runResults.find((r) => r.sourceId === sourceId);
  const parseSearchConfig = (config: string) => { try { return JSON.parse(config); } catch { return {}; } };
  const getNoticeTypeLabel = (type: string) => NOTICE_TYPES.find((nt) => nt.value === type)?.label || type;
  const groupedSources = predefinedSources.reduce<Record<string, PredefinedSource[]>>((acc, src) => {
    const t = src.sourceType;
    if (!acc[t]) acc[t] = [];
    acc[t].push(src);
    return acc;
  }, {});

  const formatTime = (dateStr: string | null) => {
    if (!dateStr) return '从未运行';
    try {
      const d = new Date(dateStr);
      const n = Date.now();
      const diff = n - d.getTime();
      const min = Math.floor(diff / 60000);
      const hr = Math.floor(diff / 3600000);
      const day = Math.floor(diff / 86400000);
      if (min < 1) return '刚刚';
      if (min < 60) return `${min}分钟前`;
      if (hr < 24) return `${hr}小时前`;
      if (day < 7) return `${day}天前`;
      return d.toLocaleDateString('zh-CN');
    } catch { return '-'; }
  };

  // ── Render ──────────────────────────────────────────────────────
  return (
    <div className="h-full flex flex-col bg-gray-900 border-l border-gray-700/60">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-700/60 shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-emerald-500/15 flex items-center justify-center">
            <Bot className="h-4.5 w-4.5 text-emerald-400" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-gray-100">数据采集</h2>
            <p className="text-[11px] text-gray-500">
              {agents.length} 个代理 · {predefinedSources.length} 个来源
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={handleRefresh}
            disabled={refreshing}
            className="text-gray-400 hover:text-gray-200 hover:bg-gray-800 h-8 w-8"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {/* Pipeline Quick Action */}
      <div className="px-3 py-2.5 border-b border-gray-700/40 shrink-0">
        <button
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg border border-emerald-500/20 bg-emerald-500/5 hover:bg-emerald-500/10 transition-colors"
          onClick={() => setPipelineDialogOpen(true)}
        >
          <div className="h-8 w-8 rounded-lg bg-emerald-500/15 flex items-center justify-center shrink-0">
            <Zap className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="flex-1 text-left">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-emerald-200">统一数据管道</span>
              <Badge className="bg-emerald-500/15 border-emerald-500/25 text-emerald-400 text-[9px] px-1.5 py-0">
                Pipeline
              </Badge>
            </div>
            <p className="text-[10px] text-gray-500 mt-0.5">采集 → 解析 → 规范化 → 入库 → 地图呈现</p>
          </div>
          <Play className="h-4 w-4 text-emerald-400" />
        </button>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col min-h-0">
        <TabsList className="w-full rounded-none border-b border-gray-700/40 bg-transparent h-10 p-0 shrink-0">
          <TabsTrigger
            value="sources"
            className="flex-1 gap-1.5 rounded-none border-b-2 border-transparent data-[state=active]:border-emerald-500 data-[state=active]:bg-transparent data-[state=active]:text-emerald-400 data-[state=active]:shadow-none text-gray-400 text-xs font-medium h-10"
          >
            <Layers className="h-3.5 w-3.5" />
            数据源
            <Badge variant="secondary" className="text-[9px] h-4 px-1 bg-gray-800 text-gray-400 border-gray-700">
              {predefinedSources.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="agents"
            className="flex-1 gap-1.5 rounded-none border-b-2 border-transparent data-[state=active]:border-emerald-500 data-[state=active]:bg-transparent data-[state=active]:text-emerald-400 data-[state=active]:shadow-none text-gray-400 text-xs font-medium h-10"
          >
            <Bot className="h-3.5 w-3.5" />
            代理
            <Badge variant="secondary" className="text-[9px] h-4 px-1 bg-gray-800 text-gray-400 border-gray-700">
              {agents.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="results"
            className="flex-1 gap-1.5 rounded-none border-b-2 border-transparent data-[state=active]:border-emerald-500 data-[state=active]:bg-transparent data-[state=active]:text-emerald-400 data-[state=active]:shadow-none text-gray-400 text-xs font-medium h-10"
          >
            <History className="h-3.5 w-3.5" />
            结果
            <Badge variant="secondary" className="text-[9px] h-4 px-1 bg-gray-800 text-gray-400 border-gray-700">
              {pipelineHistory.length}
            </Badge>
          </TabsTrigger>
        </TabsList>

        {/* Sources Tab */}
        <TabsContent value="sources" className="flex-1 min-h-0 mt-0">
          <ScrollArea className="h-full">
            <div className="p-3 space-y-2">
              {predefinedLoading ? (
                <div className="flex items-center justify-center py-12 gap-2">
                  <Loader2 className="h-4 w-4 text-blue-400 animate-spin" />
                  <span className="text-xs text-gray-400">加载中...</span>
                </div>
              ) : predefinedSources.length === 0 ? (
                <div className="text-center py-12">
                  <Database className="h-8 w-8 text-gray-600 mx-auto mb-2" />
                  <span className="text-xs text-gray-500">暂无预定义数据源</span>
                </div>
              ) : Object.entries(groupedSources).map(([type, srcs]) => {
                const badge = getSourceTypeBadge(type);
                return (
                  <div key={type}>
                    <div className="flex items-center gap-2 px-2 py-1.5">
                      <Badge variant="outline" className={`text-[10px] px-1.5 py-0 gap-1 ${badge.bgClass} ${badge.colorClass} ${badge.borderClass} border`}>
                        <badge.Icon className="h-2.5 w-2.5" />{badge.label}
                      </Badge>
                      <span className="text-[10px] text-gray-600">{srcs.length} 个</span>
                    </div>
                    <div className="space-y-1.5 ml-1 pl-2 border-l border-gray-700/40 py-0.5">
                      {srcs.map((src) => {
                        const isRunning = runningPredefined === src.id;
                        const runResult = getRunResultForSource(src.id);
                        const srcBadge = getSourceTypeBadge(src.sourceType);
                        return (
                          <motion.div
                            key={src.id}
                            initial={{ opacity: 0, y: 4 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.2 }}
                            className="rounded-lg border border-gray-700/40 bg-gray-800/30 overflow-hidden transition-colors hover:border-gray-600/60"
                          >
                            <div className="px-3 py-2.5 flex items-start gap-2.5">
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 mb-1">
                                  <span className="text-xs font-medium text-gray-100 truncate">{src.name}</span>
                                  <Badge variant="outline" className={`text-[9px] px-1 py-0 gap-0.5 shrink-0 ${srcBadge.bgClass} ${srcBadge.colorClass} ${srcBadge.borderClass} border`}>
                                    <srcBadge.Icon className="h-2 w-2" />{srcBadge.label}
                                  </Badge>
                                </div>
                                <div className="flex items-center gap-2 text-[10px] text-gray-500 mb-1">
                                  <span className="flex items-center gap-0.5 truncate">
                                    <Globe className="h-2.5 w-2.5 flex-shrink-0" />{src.country}
                                  </span>
                                  {src.organization && (
                                    <>
                                      <span className="text-gray-700">·</span>
                                      <span className="truncate">{src.organization}</span>
                                    </>
                                  )}
                                </div>
                                {runResult && (
                                  <div className="mt-1 flex items-center gap-1.5">
                                    {runResult.success ? (
                                      <span className="text-[10px] text-emerald-400 flex items-center gap-0.5">
                                        <Shield className="h-2.5 w-2.5" />上次: {runResult.noticeCount} 条
                                      </span>
                                    ) : (
                                      <span className="text-[10px] text-red-400 flex items-center gap-0.5">
                                        <AlertTriangle className="h-2.5 w-2.5" />上次失败
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                              <Button
                                size="sm"
                                onClick={() => handleRunPredefined(src)}
                                disabled={isRunning}
                                className={`shrink-0 gap-1 h-7 text-xs px-2.5 ${isRunning ? 'bg-blue-600/50 text-blue-300' : 'bg-blue-600 hover:bg-blue-700 text-white'}`}
                              >
                                {isRunning ? (
                                  <><Loader2 className="h-3 w-3 animate-spin" /><span className="hidden sm:inline">运行中</span></>
                                ) : (
                                  <><Play className="h-3 w-3" /><span className="hidden sm:inline">运行</span></>
                                )}
                              </Button>
                            </div>
                          </motion.div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </ScrollArea>
        </TabsContent>

        {/* Agents Tab */}
        <TabsContent value="agents" className="flex-1 min-h-0 mt-0">
          <ScrollArea className="h-full">
            <div className="p-3 space-y-1.5">
              <div className="flex items-center justify-between px-1 mb-2">
                <span className="text-[10px] text-gray-500 font-medium uppercase tracking-wider">自定义代理</span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowAddDialog(true)}
                  className="h-6 text-[10px] text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10 gap-1 px-2"
                >
                  <Plus className="h-3 w-3" />添加
                </Button>
              </div>

              {loading ? (
                <div className="flex flex-col items-center justify-center py-12 gap-3">
                  <Loader2 className="h-5 w-5 text-emerald-400 animate-spin" />
                  <span className="text-xs text-gray-400">加载中...</span>
                </div>
              ) : agents.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 gap-3 text-center px-4">
                  <div className="h-10 w-10 rounded-full bg-gray-800 flex items-center justify-center">
                    <Bot className="h-5 w-5 text-gray-500" />
                  </div>
                  <div>
                    <p className="text-xs text-gray-400">暂无自定义代理</p>
                    <p className="text-[10px] text-gray-500 mt-1">点击「添加」创建自定义采集代理</p>
                  </div>
                </div>
              ) : agents.map((agent) => {
                const isExpanded = expandedId === agent.id;
                const isRunning = runningId === agent.id;
                const config = parseSearchConfig(agent.searchConfig);
                return (
                  <AnimatePresence key={agent.id}>
                    <motion.div
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.15 }}
                      className="rounded-lg border border-gray-700/60 bg-gray-800/50 overflow-hidden transition-colors hover:border-gray-600"
                    >
                      <button
                        className="w-full text-left px-3 py-2.5 flex items-start gap-2.5"
                        onClick={() => toggleExpand(agent.id)}
                      >
                        <div className="mt-0.5 flex-shrink-0">
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4 text-gray-500" />
                          ) : (
                            <ChevronRight className="h-4 w-4 text-gray-500" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-xs font-medium text-gray-100 truncate">{agent.name}</span>
                            <Badge
                              variant="outline"
                              className={`text-[9px] px-1.5 py-0 border ${
                                isRunning
                                  ? 'bg-blue-500/15 border-blue-500/30 text-blue-400'
                                  : agent.status === 'active'
                                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                                    : 'bg-gray-500/15 border-gray-600 text-gray-400'
                              }`}
                            >
                              {isRunning ? '运行中' : agent.status === 'active' ? '活跃' : agent.status}
                            </Badge>
                          </div>
                          <div className="flex items-center gap-3 text-[11px] text-gray-500">
                            <span className="flex items-center gap-1 truncate">
                              <Clock className="h-3 w-3 flex-shrink-0" />{formatTime(agent.lastRunAt)}
                            </span>
                            <span className="flex items-center gap-1">
                              <Shield className="h-3 w-3" />{agent.noticeCount} 条
                            </span>
                          </div>
                        </div>
                      </button>
                      {isExpanded && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2 }}
                          className="overflow-hidden"
                        >
                          <div className="border-t border-gray-700/50">
                            <div className="px-3 py-3 space-y-3">
                              {agent.description && (
                                <p className="text-xs text-gray-400 leading-relaxed">{agent.description}</p>
                              )}
                              <div className="grid grid-cols-2 gap-2 text-xs">
                                <div className="bg-gray-900/50 rounded px-2.5 py-1.5">
                                  <div className="text-gray-500 mb-0.5 text-[10px]">来源类型</div>
                                  <div className="text-gray-300">{agent.sourceType}</div>
                                </div>
                                <div className="bg-gray-900/50 rounded px-2.5 py-1.5">
                                  <div className="text-gray-500 mb-0.5 text-[10px]">总通告数</div>
                                  <div className="text-gray-300">{agent.noticeCount}</div>
                                </div>
                              </div>
                              {config && config.keywords && config.keywords.length > 0 && (
                                <div className="flex flex-wrap gap-1">
                                  {config.keywords.map((kw: string, i: number) => (
                                    <Badge key={i} variant="outline" className="text-[10px] px-1.5 py-0 bg-gray-900/50 border-gray-600 text-gray-300">
                                      {kw}
                                    </Badge>
                                  ))}
                                </div>
                              )}
                              {agent.lastRunStatus === 'error' && (
                                <div className="flex items-start gap-2 bg-red-500/10 border border-red-500/20 rounded px-2.5 py-2">
                                  <AlertTriangle className="h-3.5 w-3.5 text-red-400 flex-shrink-0 mt-0.5" />
                                  <span className="text-xs text-red-400">上次运行出错，请检查配置后重试。</span>
                                </div>
                              )}
                              <div className="flex items-center gap-2 pt-1">
                                <Button
                                  size="sm"
                                  onClick={() => handleRun(agent)}
                                  disabled={isRunning}
                                  className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 h-7 text-xs"
                                >
                                  {isRunning ? (
                                    <><Loader2 className="h-3 w-3 animate-spin" />运行中...</>
                                  ) : (
                                    <><Play className="h-3 w-3" />运行</>
                                  )}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setDeleteTarget(agent)}
                                  disabled={isRunning}
                                  className="border-gray-600 text-gray-400 hover:bg-red-500/10 hover:text-red-400 hover:border-red-500/30 gap-1.5 h-7 text-xs"
                                >
                                  <Trash2 className="h-3 w-3" />删除
                                </Button>
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </motion.div>
                  </AnimatePresence>
                );
              })}
            </div>
          </ScrollArea>
        </TabsContent>

        {/* Results Tab */}
        <TabsContent value="results" className="flex-1 min-h-0 mt-0">
          <ScrollArea className="h-full">
            <div className="p-3 space-y-2">
              {pipelineHistory.length === 0 ? (
                <div className="text-center py-12">
                  <History className="h-8 w-8 text-gray-600 mx-auto mb-2" />
                  <span className="text-xs text-gray-500">暂无采集记录</span>
                  <p className="text-[10px] text-gray-600 mt-1">运行数据源或管道后，结果将显示在这里</p>
                </div>
              ) : (
                pipelineHistory.map((run, index) => (
                  <motion.div
                    key={run.id}
                    initial={index === 0 ? { opacity: 0, y: -10, scale: 0.98 } : false}
                    animate={index === 0 ? { opacity: 1, y: 0, scale: 1 } : false}
                    transition={{ duration: 0.3, ease: 'easeOut' }}
                    className={`rounded-lg border overflow-hidden ${
                      index === 0
                        ? 'border-emerald-500/30 bg-emerald-500/5'
                        : 'border-gray-700/40 bg-gray-800/20'
                    }`}
                  >
                    <div className="px-3 py-2.5">
                      <div className="flex items-center justify-between mb-1.5">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-medium text-gray-200 truncate max-w-[200px]">
                            {run.sourceName || '未知来源'}
                          </span>
                          {index === 0 && (
                            <Badge className="bg-emerald-500/15 border-emerald-500/25 text-emerald-400 text-[9px] px-1.5 py-0">
                              最新
                            </Badge>
                          )}
                        </div>
                        <Badge
                          variant="secondary"
                          className={`text-[9px] h-4 px-1.5 ${
                            run.status === 'done'
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : 'bg-red-500/15 text-red-400'
                          }`}
                        >
                          {run.status === 'done' ? '成功' : '失败'}
                        </Badge>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-center mb-2">
                        <div className="bg-gray-900/40 rounded px-1.5 py-1">
                          <div className="text-sm font-bold text-emerald-400">{run.savedCount}</div>
                          <div className="text-[9px] text-gray-500">入库</div>
                        </div>
                        <div className="bg-gray-900/40 rounded px-1.5 py-1">
                          <div className="text-sm font-bold text-blue-400">{run.parsedCount}</div>
                          <div className="text-[9px] text-gray-500">解析</div>
                        </div>
                        <div className="bg-gray-900/40 rounded px-1.5 py-1">
                          <div className="text-sm font-bold text-cyan-400">{(run.elapsedMs / 1000).toFixed(1)}s</div>
                          <div className="text-[9px] text-gray-500">耗时</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 text-[10px] text-gray-500">
                        <span>{run.parserType || 'pipeline'}</span>
                        <span className="text-gray-700">·</span>
                        <span>{new Date(run.createdAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
                        {run.triggeredBy && (
                          <>
                            <span className="text-gray-700">·</span>
                            <span>{run.triggeredBy === 'manual' ? '手动' : run.triggeredBy}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </motion.div>
                ))
              )}
            </div>
          </ScrollArea>
        </TabsContent>
      </Tabs>

      {/* Footer */}
      <div className="border-t border-gray-700/60 px-4 py-2 shrink-0">
        <div className="flex items-center justify-between text-[11px] text-gray-500">
          <span>
            来源: {predefinedSources.length} · 代理: {agents.length}
          </span>
          <span>
            {new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}
          </span>
        </div>
      </div>

      {/* ═══ Pipeline Dialog ═══ */}
      <Dialog
        open={pipelineDialogOpen}
        onOpenChange={(open) => {
          if (!open) {
            setPipelineDialogOpen(false);
            if (pipelineResult) {
              setPipelineResult(null);
              setPipelineStages(EMPTY_PIPELINE_STAGES);
            }
          } else {
            setPipelineDialogOpen(true);
          }
        }}
      >
        <DialogContent className="bg-gray-900 border-gray-700 text-gray-100 max-w-xl max-h-[90vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Zap className="h-5 w-5 text-emerald-400" />
              统一数据管道
            </DialogTitle>
            <DialogDescription>
              从数据源采集原始数据，经 LVM + 正则解析、GeoJSON Schema 规范化，最终入库并呈现到地图
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto space-y-4 py-2">
            {/* Config Section */}
            <div className="space-y-3 rounded-lg border border-gray-700 p-3 bg-gray-800/30">
              <h4 className="text-xs font-medium text-gray-300">数据源配置</h4>
              <div className="space-y-2">
                <div>
                  <label className="text-[11px] text-gray-400 mb-1 block">数据源名称</label>
                  <Input
                    placeholder="NGA Chart Corrections"
                    value={pipelineName}
                    onChange={(e) => setPipelineName(e.target.value)}
                    className="bg-gray-800 border-gray-700 text-gray-200 placeholder:text-gray-500 text-sm h-8"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-gray-400 mb-1 block">PDF / 数据源 URL</label>
                  <Input
                    placeholder="https://msi.nga.mil/api/publications/download?key=.../Chart_Cor.pdf"
                    value={pipelineUrl}
                    onChange={(e) => setPipelineUrl(e.target.value)}
                    className="bg-gray-800 border-gray-700 text-gray-200 placeholder:text-gray-500 text-sm h-8"
                  />
                  <p className="text-[10px] text-gray-600 mt-1">留空将使用内置示例数据</p>
                </div>
              </div>
            </div>

            {/* Pipeline Stages Visualization */}
            <div className="rounded-lg border border-gray-700 p-0 bg-gray-800/20 overflow-hidden">
              {pipelineRunning ? (
                <PipelineFlowDiagram stages={pipelineStages} />
              ) : pipelineResult ? (
                <>
                  <PipelineFlowDiagram stages={pipelineResult.stages} />
                  {/* Result Summary */}
                  <div className="border-t border-gray-700/50 px-4 py-3">
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="bg-emerald-500/10 rounded-lg px-2 py-2">
                        <div className="text-lg font-bold text-emerald-400">{pipelineResult.summary.savedCount}</div>
                        <div className="text-[10px] text-gray-500">入库</div>
                      </div>
                      <div className="bg-blue-500/10 rounded-lg px-2 py-2">
                        <div className="text-lg font-bold text-blue-400">{pipelineResult.summary.parsedCount}</div>
                        <div className="text-[10px] text-gray-500">解析</div>
                      </div>
                      <div className="bg-cyan-500/10 rounded-lg px-2 py-2">
                        <div className="text-lg font-bold text-cyan-400">{pipelineResult.summary.normalizedCount}</div>
                        <div className="text-[10px] text-gray-500">规范化</div>
                      </div>
                    </div>
                    {pipelineResult.summary.skippedCount > 0 && (
                      <p className="text-[10px] text-amber-400 mt-2 text-center">
                        跳过 {pipelineResult.summary.skippedCount} 条重复数据
                      </p>
                    )}
                    {pipelineResult.errors.length > 0 && (
                      <div className="mt-2 max-h-24 overflow-y-auto">
                        {pipelineResult.errors.slice(0, 5).map((err, i) => (
                          <p key={i} className="text-[10px] text-amber-500/70 truncate">{err}</p>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <PipelineFlowDiagram stages={EMPTY_PIPELINE_STAGES} />
              )}
            </div>
          </div>

          <DialogFooter className="border-t border-gray-700 pt-3">
            <Button
              variant="outline"
              onClick={() => {
                setPipelineDialogOpen(false);
                setPipelineResult(null);
                setPipelineStages(EMPTY_PIPELINE_STAGES);
              }}
              className="border-gray-600 text-gray-300 hover:bg-gray-800"
            >
              关闭
            </Button>
            <Button
              onClick={handleRunPipeline}
              disabled={pipelineRunning}
              className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2"
            >
              {pipelineRunning ? (
                <><Loader2 className="h-4 w-4 animate-spin" />执行中...</>
              ) : (
                <><Zap className="h-4 w-4" />执行管道</>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ═══ Delete Agent Confirm ═══ */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}>
        <DialogContent className="bg-gray-900 border-gray-700 text-gray-100 max-w-sm">
          <DialogHeader>
            <DialogTitle>确认删除</DialogTitle>
            <DialogDescription className="text-gray-400">
              确定要删除代理 <strong className="text-gray-200">{deleteTarget?.name}</strong> 吗？此操作不可撤销。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)} className="border-gray-600 text-gray-300 hover:bg-gray-800">
              取消
            </Button>
            <Button onClick={handleDelete} disabled={deleting} className="bg-red-600 hover:bg-red-700 text-white gap-1.5">
              {deleting ? <><Loader2 className="h-3.5 w-3.5 animate-spin" />删除中...</> : '确认删除'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Agent Dialog */}
      <AddAgentDialog open={showAddDialog} onOpenChange={setShowAddDialog} onAgentCreated={fetchAgents} />
    </div>
  );
}
