'use client';

import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Progress } from '@/components/ui/progress';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Bot, Plus, Play, Trash2, RefreshCw, Globe, Shield, Clock,
  ChevronDown, ChevronRight, X, Loader2, MapPin, AlertTriangle,
  Database, FileText, Radio, Search, FileUp, Anchor, CheckCircle2,
  Circle, XCircle, ArrowDown, Download, Zap, BarChart3,
} from 'lucide-react';
import { toast } from 'sonner';
import { AgentStatusBadge } from './AgentStatusBadge';
import { AddAgentDialog } from './AddAgentDialog';
import type { MaritimeAgent, MaritimeSource, PredefinedSource } from './types';
import { NOTICE_TYPES } from './types';

// ─── Pipeline Stage Types ──────────────────────────────────────────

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

// ─── Pipeline Stage Visual Component ──────────────────────────────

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
      {/* Connector line */}
      <div className="flex flex-col items-center">
        <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${cfg.bg} border ${cfg.border} ${isRunning ? 'animate-pulse' : ''}`}>
          <Icon className={`h-3.5 w-3.5 ${cfg.color} ${isRunning ? 'animate-spin' : ''}`} />
        </div>
        {!isLast && (
          <div className={`w-0.5 h-6 mt-1 ${stage.status === 'done' ? 'bg-emerald-500/40' : 'bg-slate-700/40'}`} />
        )}
      </div>

      {/* Stage Content */}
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

// ─── Pipeline Flow Diagram ────────────────────────────────────────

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

// ─── Main AgentPanel Component ────────────────────────────────────

interface AgentPanelProps {
  isOpen: boolean;
  onClose: () => void;
  onNoticesUpdate: () => void;
}

// Source type badge config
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

interface RunResult {
  sourceId: string;
  noticeCount: number;
  success: boolean;
  timestamp: number;
}

const EMPTY_PIPELINE_STAGES: PipelineStageResult[] = [
  { id: 'acquire', label: '采集数据', status: 'pending' },
  { id: 'store_raw', label: '原始入库', status: 'pending' },
  { id: 'parse', label: '解析提取', status: 'pending' },
  { id: 'normalize', label: '规范化', status: 'pending' },
  { id: 'store', label: '入库', status: 'pending' },
  { id: 'done', label: '完成', status: 'pending' },
];

export function AgentPanel({ isOpen, onClose, onNoticesUpdate }: AgentPanelProps) {
  const [agents, setAgents] = useState<MaritimeAgent[]>([]);
  const [sources, setSources] = useState<MaritimeSource[]>([]);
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
  const [predefinedOpen, setPredefinedOpen] = useState(true);
  const [runResults, setRunResults] = useState<RunResult[]>([]);

  // Pipeline state
  const [pipelineDialogOpen, setPipelineDialogOpen] = useState(false);
  const [pipelineUrl, setPipelineUrl] = useState('');
  const [pipelineName, setPipelineName] = useState('NGA Chart Corrections');
  const [pipelineRunning, setPipelineRunning] = useState(false);
  const [pipelineStages, setPipelineStages] = useState<PipelineStageResult[]>(EMPTY_PIPELINE_STAGES);
  const [pipelineResult, setPipelineResult] = useState<PipelineRunResult | null>(null);
  const [pipelineHistory, setPipelineHistory] = useState<PipelineHistoryItem[]>([]);

  // ── Pipeline execution ──────────────────────────────────────────
  const fetchPipelineHistory = useCallback(async () => {
    try {
      const res = await fetch('/api/maritime/pipeline?limit=5');
      if (res.ok) {
        const data = await res.json();
        setPipelineHistory(data.runs || []);
      }
    } catch { /* silent */ }
  }, []);

  const handleRunPipeline = async () => {
    if (pipelineRunning) return;
    setPipelineRunning(true);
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
        toast.success(`管道执行完成: ${data.summary.savedCount} 条数据已入库`);
        onNoticesUpdate();
        fetchPipelineHistory();
      } else {
        toast.error(`管道执行出错: ${data.errors?.[0] || '未知错误'}`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '管道执行失败');
      setPipelineStages(EMPTY_PIPELINE_STAGES);
    } finally {
      setPipelineRunning(false);
    }
  };

  // ── Chart Corrections (legacy, redirected to pipeline) ──────────
  const handleParseChartCorrections = async () => {
    setPipelineDialogOpen(true);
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

  const fetchSources = useCallback(async () => {
    try {
      const res = await fetch('/api/maritime/sources');
      if (res.ok) {
        const data = await res.json();
        const raw = data.sources;
        if (Array.isArray(raw)) setSources(raw);
        else if (raw && typeof raw === 'object') setSources(Object.values(raw));
        else setSources([]);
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
    if (isOpen) {
      setLoading(true);
      Promise.all([fetchAgents(), fetchSources(), fetchPredefinedSources(), fetchPipelineHistory()]).finally(() => setLoading(false));
    }
  }, [isOpen, fetchAgents, fetchSources, fetchPredefinedSources, fetchPipelineHistory]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchAgents(), fetchPredefinedSources(), fetchPipelineHistory()]);
    setRefreshing(false);
    toast.success('数据已刷新');
  };

  const handleRunPredefined = async (source: PredefinedSource) => {
    if (runningPredefined) return;
    setRunningPredefined(source.id);
    try {
      const res = await fetch('/api/maritime/run-predefined', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceId: source.id }),
      });
      if (!res.ok) { const data = await res.json().catch(() => ({})); throw new Error((data as Record<string, unknown>).error as string || '运行失败'); }
      const data = await res.json();
      const noticeCount = data.notices?.length || 0;
      const success = data.success !== false;
      setRunResults((prev) => [...prev.filter((r) => r.sourceId !== source.id), { sourceId: source.id, noticeCount, success, timestamp: Date.now() }]);
      if (success) toast.success(noticeCount > 0 ? `"${source.name}" 完成，${noticeCount} 条通告` : `"${source.name}" 完成，暂无新通告`);
      else toast.error(`"${source.name}" 失败: ${data.error || '未知错误'}`);
      onNoticesUpdate();
      await fetchAgents();
    } catch (err) { toast.error(err instanceof Error ? err.message : '运行失败'); }
    finally { setRunningPredefined(null); }
  };

  const handleRun = async (agent: MaritimeAgent) => {
    if (runningId) return;
    setRunningId(agent.id);
    try {
      const res = await fetch(`/api/maritime/agents/${agent.id}/run`, { method: 'POST' });
      if (!res.ok) { const data = await res.json().catch(() => ({})); throw new Error(data.error || '运行失败'); }
      const data = await res.json();
      const noticeCount = data.newNotices || 0;
      toast.success(noticeCount > 0 ? `"${agent.name}" 完成，${noticeCount} 条通告` : `"${agent.name}" 完成，暂无新通告`);
      onNoticesUpdate();
      await fetchAgents();
    } catch (err) { toast.error(err instanceof Error ? err.message : '代理运行失败'); }
    finally { setRunningId(null); }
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
    } catch (err) { toast.error(err instanceof Error ? err.message : '删除失败'); }
    finally { setDeleting(false); setDeleteTarget(null); }
  };

  const toggleExpand = (id: string) => setExpandedId(expandedId === id ? null : id);
  const getSourceName = (sourceId?: string) => { if (!sourceId) return '-'; return sources.find((s) => s.id === sourceId)?.name || sourceId; };
  const formatTime = (dateStr: string | null) => {
    if (!dateStr) return '从未运行';
    try { const d = new Date(dateStr); const n = Date.now(); const diff = n - d.getTime();
      const min = Math.floor(diff / 60000); const hr = Math.floor(diff / 3600000); const day = Math.floor(diff / 86400000);
      if (min < 1) return '刚刚'; if (min < 60) return `${min}分钟前`; if (hr < 24) return `${hr}小时前`; if (day < 7) return `${day}天前`;
      return d.toLocaleDateString('zh-CN');
    } catch { return '-'; }
  };
  const getRunResultForSource = (sourceId: string) => runResults.find((r) => r.sourceId === sourceId);
  const parseSearchConfig = (config: string) => { try { return JSON.parse(config); } catch { return {}; } };
  const getNoticeTypeLabel = (type: string) => NOTICE_TYPES.find((nt) => nt.value === type)?.label || type;
  const groupedSources = predefinedSources.reduce<Record<string, PredefinedSource[]>>((acc, src) => { const t = src.sourceType; if (!acc[t]) acc[t] = []; acc[t].push(src); return acc; }, {});

  if (!isOpen) return null;

  return (
    <>
      <div className="fixed inset-0 bg-black/40 z-40" onClick={onClose} />
      <div className="fixed left-0 top-0 bottom-0 w-[420px] bg-gray-900 border-r border-gray-700 z-50 flex flex-col shadow-2xl animate-in slide-in-from-left duration-300">

        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-700">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-emerald-500/15 flex items-center justify-center">
              <Bot className="h-4.5 w-4.5 text-emerald-400" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-gray-100">数据采集代理</h2>
              <p className="text-[11px] text-gray-500">{agents.length} 个代理 · {predefinedSources.length} 个预定义来源</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" onClick={handleRefresh} disabled={refreshing} className="text-gray-400 hover:text-gray-200 hover:bg-gray-800 h-8 w-8">
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            </Button>
            <Button variant="ghost" size="icon" onClick={onClose} className="text-gray-400 hover:text-gray-200 hover:bg-gray-800 h-8 w-8">
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <ScrollArea className="flex-1">
          <div className="p-3 space-y-3">

            {/* ═══ Pipeline: Data Flow Section ═══ */}
            <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 overflow-hidden">
              <button
                className="w-full flex items-center gap-3 px-3 py-3 hover:bg-emerald-500/10 transition-colors"
                onClick={handleParseChartCorrections}
              >
                <div className="h-8 w-8 rounded-lg bg-emerald-500/15 flex items-center justify-center shrink-0">
                  <Zap className="h-4 w-4 text-emerald-400" />
                </div>
                <div className="flex-1 text-left">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-emerald-200">统一数据管道</span>
                    <Badge className="bg-emerald-500/15 border-emerald-500/25 text-emerald-400 text-[9px] px-1.5 py-0">Pipeline</Badge>
                  </div>
                  <p className="text-[10px] text-gray-500 mt-0.5">采集 → 原始入库 → 解析 → 规范化GeoJSON → 入库 → 地图呈现</p>
                </div>
                <Play className="h-4 w-4 text-emerald-400" />
              </button>
            </div>

            {/* ═══ Predefined Sources ═══ */}
            <Collapsible open={predefinedOpen} onOpenChange={setPredefinedOpen}>
              <CollapsibleTrigger className="w-full flex items-center gap-2.5 px-2 py-2 rounded-md hover:bg-gray-800/60 transition-colors group">
                <div className="h-6 w-6 rounded bg-blue-500/15 flex items-center justify-center shrink-0">
                  <Database className="h-3.5 w-3.5 text-blue-400" />
                </div>
                <div className="flex-1 text-left">
                  <span className="text-xs font-semibold text-gray-200">预定义数据源</span>
                  <span className="text-[10px] text-gray-500 ml-1.5">({predefinedSources.length} 个)</span>
                </div>
                <ChevronDown className="h-3.5 w-3.5 text-gray-500 group-data-[state=closed]:hidden" />
                <ChevronRight className="h-3.5 w-3.5 text-gray-500 group-data-[state=open]:hidden" />
              </CollapsibleTrigger>
              <CollapsibleContent>
                <div className="mt-1 ml-1 pl-3 border-l border-gray-700/50 space-y-1.5 py-1">
                  {predefinedLoading ? (
                    <div className="flex items-center justify-center py-6 gap-2">
                      <Loader2 className="h-4 w-4 text-blue-400 animate-spin" />
                      <span className="text-xs text-gray-400">加载中...</span>
                    </div>
                  ) : predefinedSources.length === 0 ? (
                    <div className="text-center py-6">
                      <Database className="h-5 w-5 text-gray-600 mx-auto mb-2" />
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
                        {srcs.map((src) => {
                          const isRunning = runningPredefined === src.id;
                          const runResult = getRunResultForSource(src.id);
                          const srcBadge = getSourceTypeBadge(src.sourceType);
                          return (
                            <div key={src.id} className="rounded-lg border border-gray-700/40 bg-gray-800/30 overflow-hidden transition-colors hover:border-gray-600/60">
                              <div className="px-3 py-2.5 flex items-start gap-2.5">
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2 mb-1">
                                    <span className="text-xs font-medium text-gray-100 truncate">{src.name}</span>
                                    <Badge variant="outline" className={`text-[9px] px-1 py-0 gap-0.5 shrink-0 ${srcBadge.bgClass} ${srcBadge.colorClass} ${srcBadge.borderClass} border`}>
                                      <srcBadge.Icon className="h-2 w-2" />{srcBadge.label}
                                    </Badge>
                                  </div>
                                  <div className="flex items-center gap-2 text-[10px] text-gray-500 mb-1">
                                    <span className="flex items-center gap-0.5 truncate"><Globe className="h-2.5 w-2.5 flex-shrink-0" />{src.country}</span>
                                    {src.organization && <><span className="text-gray-700">·</span><span className="truncate">{src.organization}</span></>}
                                  </div>
                                  {runResult && (
                                    <div className="mt-1 flex items-center gap-1.5">
                                      {runResult.success ? (
                                        <span className="text-[10px] text-emerald-400 flex items-center gap-0.5"><Shield className="h-2.5 w-2.5" />上次: {runResult.noticeCount} 条</span>
                                      ) : (
                                        <span className="text-[10px] text-red-400 flex items-center gap-0.5"><AlertTriangle className="h-2.5 w-2.5" />上次失败</span>
                                      )}
                                    </div>
                                  )}
                                </div>
                                <Button size="sm" onClick={() => handleRunPredefined(src)} disabled={isRunning}
                                  className={`shrink-0 gap-1 h-7 text-xs px-2.5 ${isRunning ? 'bg-blue-600/50 text-blue-300' : 'bg-blue-600 hover:bg-blue-700 text-white'}`}>
                                  {isRunning ? <><Loader2 className="h-3 w-3 animate-spin" /><span className="hidden sm:inline">运行中</span></> : <><Play className="h-3 w-3" /><span className="hidden sm:inline">运行</span></>}
                                </Button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </CollapsibleContent>
            </Collapsible>

            {/* ═══ Pipeline History ═══ */}
            {pipelineHistory.length > 0 && (
              <div className="rounded-lg border border-slate-700/40 bg-slate-800/20 overflow-hidden">
                <div className="px-3 py-2 flex items-center gap-2 border-b border-slate-700/30">
                  <BarChart3 className="h-3.5 w-3.5 text-slate-500" />
                  <span className="text-xs font-semibold text-slate-300">管道历史</span>
                  <span className="text-[10px] text-slate-600">{pipelineHistory.length} 条记录</span>
                </div>
                <div className="max-h-40 overflow-y-auto">
                  {pipelineHistory.map((run) => (
                    <div key={run.id} className="px-3 py-2 border-b border-slate-700/20 last:border-b-0">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] text-slate-300 truncate">{run.sourceName}</span>
                        <Badge variant="secondary" className={`text-[9px] h-4 px-1.5 ${run.status === 'done' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'}`}>
                          {run.status === 'done' ? '成功' : '失败'}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-3 text-[10px] text-slate-500 mt-0.5">
                        <span>保存 {run.savedCount} 条</span>
                        <span>{(run.elapsedMs / 1000).toFixed(1)}s</span>
                        <span>{new Date(run.createdAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <Separator className="bg-gray-700/40" />

            {/* ═══ Custom Agents ═══ */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-2 py-1.5">
                <div className="flex items-center gap-2.5">
                  <div className="h-6 w-6 rounded bg-emerald-500/15 flex items-center justify-center shrink-0"><Bot className="h-3.5 w-3.5 text-emerald-400" /></div>
                  <span className="text-xs font-semibold text-gray-200">自定义代理</span>
                  <span className="text-[10px] text-gray-500">({agents.length})</span>
                </div>
                <Button size="sm" variant="ghost" onClick={() => setShowAddDialog(true)} className="h-6 text-[10px] text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10 gap-1 px-2">
                  <Plus className="h-3 w-3" />添加
                </Button>
              </div>

              {loading ? (
                <div className="flex flex-col items-center justify-center py-8 gap-3">
                  <Loader2 className="h-5 w-5 text-emerald-400 animate-spin" /><span className="text-xs text-gray-400">加载中...</span>
                </div>
              ) : agents.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 gap-3 text-center px-4">
                  <div className="h-10 w-10 rounded-full bg-gray-800 flex items-center justify-center"><Bot className="h-5 w-5 text-gray-500" /></div>
                  <div><p className="text-xs text-gray-400">暂无自定义代理</p><p className="text-[10px] text-gray-500 mt-1">点击「添加」创建自定义采集代理</p></div>
                </div>
              ) : agents.map((agent) => {
                const isExpanded = expandedId === agent.id;
                const isRunning = runningId === agent.id;
                const config = parseSearchConfig(agent.searchConfig);
                return (
                  <div key={agent.id} className="rounded-lg border border-gray-700/60 bg-gray-800/50 overflow-hidden transition-colors hover:border-gray-600">
                    <button className="w-full text-left px-3.5 py-3 flex items-start gap-3" onClick={() => toggleExpand(agent.id)}>
                      <div className="mt-0.5 flex-shrink-0">
                        {isExpanded ? <ChevronDown className="h-4 w-4 text-gray-500" /> : <ChevronRight className="h-4 w-4 text-gray-500" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-sm font-medium text-gray-100 truncate">{agent.name}</span>
                          <AgentStatusBadge status={isRunning ? 'running' : agent.status} />
                        </div>
                        <div className="flex items-center gap-3 text-[11px] text-gray-500">
                          {(agent.country || agent.organization) && <span className="flex items-center gap-1 truncate"><Globe className="h-3 w-3 flex-shrink-0" />{[agent.country, agent.organization].filter(Boolean).join(' · ') || '-'}</span>}
                        </div>
                        <div className="flex items-center gap-3 text-[11px] text-gray-500 mt-0.5">
                          <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{formatTime(agent.lastRunAt)}</span>
                          <span className="flex items-center gap-1"><Shield className="h-3 w-3" />{agent.noticeCount} 条</span>
                        </div>
                      </div>
                    </button>
                    {isExpanded && (
                      <div className="border-t border-gray-700/50">
                        <div className="px-3.5 py-3 space-y-3">
                          {agent.description && <p className="text-xs text-gray-400 leading-relaxed">{agent.description}</p>}
                          <div className="grid grid-cols-2 gap-2 text-xs">
                            <div className="bg-gray-900/50 rounded px-2.5 py-1.5"><div className="text-gray-500 mb-0.5">来源类型</div><div className="text-gray-300">{agent.sourceType === 'predefined' ? '预定义来源' : '自定义'}</div></div>
                            <div className="bg-gray-900/50 rounded px-2.5 py-1.5"><div className="text-gray-500 mb-0.5">预定义来源</div><div className="text-gray-300 truncate">{getSourceName(agent.sourceId)}</div></div>
                          </div>
                          {agent.sourceType === 'custom' && config && (
                            <div className="space-y-2">
                              {config.keywords && config.keywords.length > 0 && <div className="flex flex-wrap gap-1">{config.keywords.map((kw: string, i: number) => <Badge key={i} variant="outline" className="text-[10px] px-1.5 py-0 bg-gray-900/50 border-gray-600 text-gray-300">{kw}</Badge>)}</div>}
                              {config.regions && config.regions.length > 0 && <div className="flex flex-wrap gap-1">{config.regions.map((r: string, i: number) => <span key={i} className="flex items-center gap-0.5 text-[10px] text-teal-400 bg-teal-500/10 px-1.5 py-0.5 rounded"><MapPin className="h-2.5 w-2.5" />{r}</span>)}</div>}
                            </div>
                          )}
                          {agent.lastRunStatus === 'error' && (
                            <div className="flex items-start gap-2 bg-red-500/10 border border-red-500/20 rounded px-2.5 py-2"><AlertTriangle className="h-3.5 w-3.5 text-red-400 flex-shrink-0 mt-0.5" /><span className="text-xs text-red-400">上次运行出错，请检查配置后重试。</span></div>
                          )}
                          <div className="flex items-center gap-2 pt-1">
                            <Button size="sm" onClick={() => handleRun(agent)} disabled={isRunning} className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 h-7 text-xs">
                              {isRunning ? <><Loader2 className="h-3 w-3 animate-spin" />运行中...</> : <><Play className="h-3 w-3" />运行</>}
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => setDeleteTarget(agent)} disabled={isRunning} className="border-gray-600 text-gray-400 hover:bg-red-500/10 hover:text-red-400 hover:border-red-500/30 gap-1.5 h-7 text-xs">
                              <Trash2 className="h-3 w-3" />删除
                            </Button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </ScrollArea>

        {/* Footer */}
        <div className="border-t border-gray-700 px-4 py-2.5">
          <div className="flex items-center justify-between text-[11px] text-gray-500">
            <span>预定义: {predefinedSources.length} · 代理: {agents.length} (活跃 {agents.filter((a) => a.status === 'active').length})</span>
            <span>{new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}</span>
          </div>
        </div>
      </div>

      {/* ═══ Pipeline Dialog ═══ */}
      <Dialog open={pipelineDialogOpen} onOpenChange={(open) => { if (!open) setPipelineDialogOpen(false); else setPipelineDialogOpen(true); }}>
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
                  <Input placeholder="NGA Chart Corrections" value={pipelineName} onChange={(e) => setPipelineName(e.target.value)}
                    className="bg-gray-800 border-gray-700 text-gray-200 placeholder:text-gray-500 text-sm h-8" />
                </div>
                <div>
                  <label className="text-[11px] text-gray-400 mb-1 block">PDF / 数据源 URL</label>
                  <Input placeholder="https://msi.nga.mil/api/publications/download?key=.../Chart_Cor.pdf"
                    value={pipelineUrl} onChange={(e) => setPipelineUrl(e.target.value)}
                    className="bg-gray-800 border-gray-700 text-gray-200 placeholder:text-gray-500 text-sm h-8" />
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
                      <p className="text-[10px] text-amber-400 mt-2 text-center">跳过 {pipelineResult.summary.skippedCount} 条重复数据</p>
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
                <div className="px-3 py-3">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[10px] text-slate-500 font-medium">数据处理管道</span>
                    <div className="flex items-center gap-1">
                      <span className="text-[9px] text-slate-600">数据流 →</span>
                      <ArrowDown className="h-3 w-3 text-slate-600" />
                    </div>
                  </div>
                  <div className="space-y-0">
                    {EMPTY_PIPELINE_STAGES.map((stage, i) => (
                      <PipelineStageVisual key={stage.id} stage={stage} index={i} total={EMPTY_PIPELINE_STAGES.length} />
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Flow Description */}
            <div className="rounded-lg border border-gray-700/30 p-3 bg-gray-800/10">
              <h4 className="text-xs font-medium text-gray-400 mb-2">管道说明</h4>
              <ol className="text-[11px] text-gray-500 space-y-1.5 list-decimal list-inside pl-2">
                <li><span className="text-gray-300">采集数据</span> — 从网页/PDF获取原始数据内容</li>
                <li><span className="text-gray-300">原始入库</span> — 存储原始内容到数据库（可溯源）</li>
                <li><span className="text-gray-300">解析提取</span> — LVM + 正则表达式解析结构化信息</li>
                <li><span className="text-gray-300">规范化</span> — GeoJSON Schema 约束验证，坐标标准化</li>
                <li><span className="text-gray-300">入库</span> — 保存为标准海事通告记录</li>
                <li><span className="text-gray-300">完成</span> — 数据就绪，地图自动刷新呈现</li>
              </ol>
            </div>
          </div>

          <DialogFooter className="flex-shrink-0">
            <Button variant="outline" onClick={() => setPipelineDialogOpen(false)} disabled={pipelineRunning} className="border-gray-600 text-gray-300 hover:bg-gray-800">
              关闭
            </Button>
            <Button onClick={handleRunPipeline} disabled={pipelineRunning}
              className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2">
              {pipelineRunning ? <><Loader2 className="h-4 w-4 animate-spin" />执行中...</> : <><Zap className="h-4 w-4" />执行管道</>}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent className="bg-gray-900 border-gray-700 text-gray-100">
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除</AlertDialogTitle>
            <AlertDialogDescription className="text-gray-400">确定要删除代理「{deleteTarget?.name}」吗？此操作不可撤销。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setDeleteTarget(null)} className="border-gray-600 text-gray-300 hover:bg-gray-800">取消</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} disabled={deleting} className="bg-red-600 hover:bg-red-700 text-white">
              {deleting ? <><Loader2 className="h-4 w-4 animate-spin mr-2" />删除中...</> : '删除'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AddAgentDialog open={showAddDialog} onOpenChange={setShowAddDialog} onCreated={() => { fetchAgents(); onNoticesUpdate(); }} />
    </>
  );
}
