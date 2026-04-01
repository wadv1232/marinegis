'use client';

import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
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
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
  Bot,
  Plus,
  Play,
  Trash2,
  RefreshCw,
  Globe,
  Shield,
  Clock,
  ChevronDown,
  ChevronRight,
  X,
  Loader2,
  MapPin,
  AlertTriangle,
  Database,
  FileText,
  Radio,
  Search,
} from 'lucide-react';
import { toast } from 'sonner';
import { AgentStatusBadge } from './AgentStatusBadge';
import { AddAgentDialog } from './AddAgentDialog';
import type { MaritimeAgent, MaritimeSource, PredefinedSource } from './types';
import { NOTICE_TYPES } from './types';

interface AgentPanelProps {
  isOpen: boolean;
  onClose: () => void;
  onNoticesUpdate: () => void;
}

// Source type badge config
const SOURCE_TYPE_BADGES: Record<string, { label: string; icon: typeof Database; colorClass: string; bgClass: string; borderClass: string }> = {
  echart_cn: {
    label: '电子海图',
    icon: FileText,
    colorClass: 'text-amber-400',
    bgClass: 'bg-amber-500/15',
    borderClass: 'border-amber-500/25',
  },
  noaa: {
    label: 'NOAA',
    icon: Radio,
    colorClass: 'text-cyan-400',
    bgClass: 'bg-cyan-500/15',
    borderClass: 'border-cyan-500/25',
  },
  pdf_list: {
    label: 'PDF',
    icon: FileText,
    colorClass: 'text-violet-400',
    bgClass: 'bg-violet-500/15',
    borderClass: 'border-violet-500/25',
  },
  web_search: {
    label: '网络搜索',
    icon: Search,
    colorClass: 'text-emerald-400',
    bgClass: 'bg-emerald-500/15',
    borderClass: 'border-emerald-500/25',
  },
};

function getSourceTypeBadge(sourceType: string) {
  const config = SOURCE_TYPE_BADGES[sourceType] || {
    label: sourceType,
    icon: Globe,
    colorClass: 'text-gray-400',
    bgClass: 'bg-gray-500/15',
    borderClass: 'border-gray-500/25',
  };
  const Icon = config.icon;
  return { ...config, Icon };
}

interface RunResult {
  sourceId: string;
  noticeCount: number;
  success: boolean;
  timestamp: number;
}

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

  const fetchAgents = useCallback(async () => {
    try {
      const res = await fetch('/api/maritime/agents');
      if (res.ok) {
        const data = await res.json();
        setAgents(data.agents || []);
      }
    } catch {
      // Silently handle
    }
  }, []);

  const fetchSources = useCallback(async () => {
    try {
      const res = await fetch('/api/maritime/sources');
      if (res.ok) {
        const data = await res.json();
        const raw = data.sources;
        if (Array.isArray(raw)) {
          setSources(raw);
        } else if (raw && typeof raw === 'object') {
          setSources(Object.values(raw));
        } else {
          setSources([]);
        }
      }
    } catch {
      // Silently handle
    }
  }, []);

  const fetchPredefinedSources = useCallback(async () => {
    try {
      setPredefinedLoading(true);
      const res = await fetch('/api/maritime/sources');
      if (res.ok) {
        const data = await res.json();
        const raw = data.sources;
        if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
          // Convert Record<string, AgentConfig> to PredefinedSource[]
          const parsed: PredefinedSource[] = Object.entries(raw).map(([id, src]) => ({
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
          setPredefinedSources(parsed);
        } else if (Array.isArray(raw)) {
          const parsed: PredefinedSource[] = raw.map((src) => ({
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
          setPredefinedSources(parsed);
        }
      }
    } catch {
      // Silently handle
    } finally {
      setPredefinedLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      setLoading(true);
      Promise.all([fetchAgents(), fetchSources(), fetchPredefinedSources()]).finally(() => {
        setLoading(false);
      });
    }
  }, [isOpen, fetchAgents, fetchSources, fetchPredefinedSources]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchAgents(), fetchPredefinedSources()]);
    setRefreshing(false);
    toast.success('代理列表已刷新');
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

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error((data as Record<string, unknown>).error as string || '运行失败');
      }

      const data = await res.json();
      const noticeCount = data.notices?.length || 0;
      const success = data.success !== false;

      // Save run result
      setRunResults((prev) => {
        const filtered = prev.filter((r) => r.sourceId !== source.id);
        return [...filtered, {
          sourceId: source.id,
          noticeCount,
          success,
          timestamp: Date.now(),
        }];
      });

      if (success) {
        toast.success(
          noticeCount > 0
            ? `"${source.name}" 运行完成，获取 ${noticeCount} 条通告`
            : `"${source.name}" 运行完成，暂无新通告`
        );
      } else {
        toast.error(`"${source.name}" 运行失败: ${data.error || '未知错误'}`);
      }

      onNoticesUpdate();
      await fetchAgents();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '数据源运行失败');
    } finally {
      setRunningPredefined(null);
    }
  };

  const handleRun = async (agent: MaritimeAgent) => {
    if (runningId) return;
    setRunningId(agent.id);
    try {
      const res = await fetch(`/api/maritime/agents/${agent.id}/run`, {
        method: 'POST',
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || '运行失败');
      }

      const data = await res.json();
      const noticeCount = data.newNotices || 0;

      toast.success(
        noticeCount > 0
          ? `"${agent.name}" 运行完成，获取 ${noticeCount} 条新通告`
          : `"${agent.name}" 运行完成，暂无新通告`
      );

      onNoticesUpdate();
      await fetchAgents();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '代理运行失败');
    } finally {
      setRunningId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/maritime/agents/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || '删除失败');
      }
      toast.success(`代理 "${deleteTarget.name}" 已删除`);
      if (expandedId === deleteTarget.id) setExpandedId(null);
      await fetchAgents();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除代理失败');
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  const toggleExpand = (id: string) => {
    setExpandedId(expandedId === id ? null : id);
  };

  const getSourceName = (sourceId?: string) => {
    if (!sourceId) return '-';
    const source = sources.find((s) => s.id === sourceId);
    return source?.name || sourceId;
  };

  const formatTime = (dateStr: string | null) => {
    if (!dateStr) return '从未运行';
    try {
      const date = new Date(dateStr);
      const now = new Date();
      const diff = now.getTime() - date.getTime();
      const minutes = Math.floor(diff / 60000);
      const hours = Math.floor(diff / 3600000);
      const days = Math.floor(diff / 86400000);

      if (minutes < 1) return '刚刚';
      if (minutes < 60) return `${minutes} 分钟前`;
      if (hours < 24) return `${hours} 小时前`;
      if (days < 7) return `${days} 天前`;
      return date.toLocaleDateString('zh-CN');
    } catch {
      return '-';
    }
  };

  const getRunResultForSource = (sourceId: string): RunResult | undefined => {
    return runResults.find((r) => r.sourceId === sourceId);
  };

  const parseSearchConfig = (config: string) => {
    try {
      return JSON.parse(config);
    } catch {
      return {};
    }
  };

  const getNoticeTypeLabel = (type: string) => {
    return NOTICE_TYPES.find((nt) => nt.value === type)?.label || type;
  };

  // Group predefined sources by sourceType
  const groupedSources = predefinedSources.reduce<Record<string, PredefinedSource[]>>((acc, src) => {
    const type = src.sourceType;
    if (!acc[type]) acc[type] = [];
    acc[type].push(src);
    return acc;
  }, {});

  if (!isOpen) return null;

  return (
    <>
      <div className="fixed inset-0 bg-black/40 z-40" onClick={onClose} />
      <div
        className="fixed left-0 top-0 bottom-0 w-[420px] bg-gray-900 border-r border-gray-700 z-50 flex flex-col shadow-2xl animate-in slide-in-from-left duration-300"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-700">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-emerald-500/15 flex items-center justify-center">
              <Bot className="h-4.5 w-4.5 text-emerald-400" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-gray-100">数据采集代理</h2>
              <p className="text-[11px] text-gray-500">
                {agents.length} 个代理 · {predefinedSources.length} 个预定义来源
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
            <Button
              variant="ghost"
              size="icon"
              onClick={onClose}
              className="text-gray-400 hover:text-gray-200 hover:bg-gray-800 h-8 w-8"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <ScrollArea className="flex-1">
          <div className="p-3 space-y-3">
            {/* ═══ Section A: Predefined Sources ═══ */}
            <Collapsible open={predefinedOpen} onOpenChange={setPredefinedOpen}>
              <CollapsibleTrigger className="w-full flex items-center gap-2.5 px-2 py-2 rounded-md hover:bg-gray-800/60 transition-colors group">
                <div className="h-6 w-6 rounded bg-blue-500/15 flex items-center justify-center shrink-0">
                  <Database className="h-3.5 w-3.5 text-blue-400" />
                </div>
                <div className="flex-1 text-left">
                  <span className="text-xs font-semibold text-gray-200">预定义数据源</span>
                  <span className="text-[10px] text-gray-500 ml-1.5">
                    ({predefinedSources.length} 个来源，可直接运行)
                  </span>
                </div>
                <ChevronDown className="h-3.5 w-3.5 text-gray-500 group-data-[state=closed]:hidden" />
                <ChevronRight className="h-3.5 w-3.5 text-gray-500 group-data-[state=open]:hidden" />
              </CollapsibleTrigger>

              <CollapsibleContent>
                <div className="mt-1 ml-1 pl-3 border-l border-gray-700/50 space-y-1.5 py-1">
                  {predefinedLoading ? (
                    <div className="flex items-center justify-center py-6 gap-2">
                      <Loader2 className="h-4 w-4 text-blue-400 animate-spin" />
                      <span className="text-xs text-gray-400">加载预定义来源...</span>
                    </div>
                  ) : predefinedSources.length === 0 ? (
                    <div className="text-center py-6">
                      <Database className="h-5 w-5 text-gray-600 mx-auto mb-2" />
                      <span className="text-xs text-gray-500">暂无预定义数据源</span>
                    </div>
                  ) : (
                    Object.entries(groupedSources).map(([type, srcs]) => {
                      const badge = getSourceTypeBadge(type);
                      return (
                        <div key={type}>
                          {/* Type group header */}
                          <div className="flex items-center gap-2 px-2 py-1.5">
                            <Badge
                              variant="outline"
                              className={`text-[10px] px-1.5 py-0 gap-1 ${badge.bgClass} ${badge.colorClass} ${badge.borderClass} border`}
                            >
                              <badge.Icon className="h-2.5 w-2.5" />
                              {badge.label}
                            </Badge>
                            <span className="text-[10px] text-gray-600">{srcs.length} 个来源</span>
                          </div>

                          {/* Source items */}
                          {srcs.map((src) => {
                            const isRunning = runningPredefined === src.id;
                            const runResult = getRunResultForSource(src.id);
                            const srcBadge = getSourceTypeBadge(src.sourceType);

                            return (
                              <div
                                key={src.id}
                                className="rounded-lg border border-gray-700/40 bg-gray-800/30 overflow-hidden transition-colors hover:border-gray-600/60"
                              >
                                <div className="px-3 py-2.5 flex items-start gap-2.5">
                                  <div className="flex-1 min-w-0">
                                    {/* Source name + type badge */}
                                    <div className="flex items-center gap-2 mb-1">
                                      <span className="text-xs font-medium text-gray-100 truncate">
                                        {src.name}
                                      </span>
                                      <Badge
                                        variant="outline"
                                        className={`text-[9px] px-1 py-0 gap-0.5 shrink-0 ${srcBadge.bgClass} ${srcBadge.colorClass} ${srcBadge.borderClass} border`}
                                      >
                                        <srcBadge.Icon className="h-2 w-2" />
                                        {srcBadge.label}
                                      </Badge>
                                    </div>

                                    {/* Country & organization */}
                                    <div className="flex items-center gap-2 text-[10px] text-gray-500 mb-1">
                                      <span className="flex items-center gap-0.5 truncate">
                                        <Globe className="h-2.5 w-2.5 flex-shrink-0" />
                                        {src.country}
                                      </span>
                                      {src.organization && (
                                        <>
                                          <span className="text-gray-700">·</span>
                                          <span className="truncate">{src.organization}</span>
                                        </>
                                      )}
                                    </div>

                                    {/* Description (truncated) */}
                                    {src.description && (
                                      <p className="text-[10px] text-gray-500 line-clamp-1 leading-relaxed">
                                        {src.description}
                                      </p>
                                    )}

                                    {/* Keywords (show max 4) */}
                                    {src.keywords.length > 0 && (
                                      <div className="flex flex-wrap gap-0.5 mt-1">
                                        {src.keywords.slice(0, 4).map((kw) => (
                                          <span
                                            key={kw}
                                            className="text-[9px] px-1 py-0 rounded bg-gray-900/50 text-gray-500"
                                          >
                                            {kw}
                                          </span>
                                        ))}
                                        {src.keywords.length > 4 && (
                                          <span className="text-[9px] px-1 py-0 text-gray-600">
                                            +{src.keywords.length - 4}
                                          </span>
                                        )}
                                      </div>
                                    )}

                                    {/* Run result indicator */}
                                    {runResult && (
                                      <div className="mt-1.5 flex items-center gap-1.5">
                                        {runResult.success ? (
                                          <span className="text-[10px] text-emerald-400 flex items-center gap-0.5">
                                            <Shield className="h-2.5 w-2.5" />
                                            上次运行: {runResult.noticeCount} 条通告
                                          </span>
                                        ) : (
                                          <span className="text-[10px] text-red-400 flex items-center gap-0.5">
                                            <AlertTriangle className="h-2.5 w-2.5" />
                                            上次运行失败
                                          </span>
                                        )}
                                      </div>
                                    )}
                                  </div>

                                  {/* Run button */}
                                  <Button
                                    size="sm"
                                    onClick={() => handleRunPredefined(src)}
                                    disabled={isRunning}
                                    className={`shrink-0 gap-1 h-7 text-xs px-2.5 ${
                                      isRunning
                                        ? 'bg-blue-600/50 text-blue-300'
                                        : 'bg-blue-600 hover:bg-blue-700 text-white'
                                    }`}
                                  >
                                    {isRunning ? (
                                      <>
                                        <Loader2 className="h-3 w-3 animate-spin" />
                                        <span className="hidden sm:inline">运行中</span>
                                      </>
                                    ) : (
                                      <>
                                        <Play className="h-3 w-3" />
                                        <span className="hidden sm:inline">运行</span>
                                      </>
                                    )}
                                  </Button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })
                  )}
                </div>
              </CollapsibleContent>
            </Collapsible>

            <Separator className="bg-gray-700/40" />

            {/* ═══ Section B: Custom Agents ═══ */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-2 py-1.5">
                <div className="flex items-center gap-2.5">
                  <div className="h-6 w-6 rounded bg-emerald-500/15 flex items-center justify-center shrink-0">
                    <Bot className="h-3.5 w-3.5 text-emerald-400" />
                  </div>
                  <span className="text-xs font-semibold text-gray-200">自定义代理</span>
                  <span className="text-[10px] text-gray-500">({agents.length})</span>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowAddDialog(true)}
                  className="h-6 text-[10px] text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10 gap-1 px-2"
                >
                  <Plus className="h-3 w-3" />
                  添加
                </Button>
              </div>

              {loading ? (
                <div className="flex flex-col items-center justify-center py-8 gap-3">
                  <Loader2 className="h-5 w-5 text-emerald-400 animate-spin" />
                  <span className="text-xs text-gray-400">加载代理列表...</span>
                </div>
              ) : agents.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 gap-3 text-center px-4">
                  <div className="h-10 w-10 rounded-full bg-gray-800 flex items-center justify-center">
                    <Bot className="h-5 w-5 text-gray-500" />
                  </div>
                  <div>
                    <p className="text-xs text-gray-400">暂无自定义代理</p>
                    <p className="text-[10px] text-gray-500 mt-1">
                      点击「添加」创建自定义采集代理
                    </p>
                  </div>
                </div>
              ) : (
                agents.map((agent) => {
                  const isExpanded = expandedId === agent.id;
                  const isRunning = runningId === agent.id;
                  const config = parseSearchConfig(agent.searchConfig);

                  return (
                    <div
                      key={agent.id}
                      className="rounded-lg border border-gray-700/60 bg-gray-800/50 overflow-hidden transition-colors hover:border-gray-600"
                    >
                      {/* Agent Card Header */}
                      <button
                        className="w-full text-left px-3.5 py-3 flex items-start gap-3"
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
                            <span className="text-sm font-medium text-gray-100 truncate">
                              {agent.name}
                            </span>
                            <AgentStatusBadge status={isRunning ? 'running' : agent.status} />
                          </div>
                          <div className="flex items-center gap-3 text-[11px] text-gray-500">
                            {(agent.country || agent.organization) && (
                              <span className="flex items-center gap-1 truncate">
                                <Globe className="h-3 w-3 flex-shrink-0" />
                                {[agent.country, agent.organization].filter(Boolean).join(' · ') || '-'}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-3 text-[11px] text-gray-500 mt-0.5">
                            <span className="flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {formatTime(agent.lastRunAt)}
                            </span>
                            <span className="flex items-center gap-1">
                              <Shield className="h-3 w-3" />
                              {agent.noticeCount} 条通告
                            </span>
                          </div>
                        </div>
                      </button>

                      {/* Expanded Details */}
                      {isExpanded && (
                        <div className="border-t border-gray-700/50">
                          <div className="px-3.5 py-3 space-y-3">
                            {/* Description */}
                            {agent.description && (
                              <p className="text-xs text-gray-400 leading-relaxed">
                                {agent.description}
                              </p>
                            )}

                            {/* Info Grid */}
                            <div className="grid grid-cols-2 gap-2 text-xs">
                              <div className="bg-gray-900/50 rounded px-2.5 py-1.5">
                                <div className="text-gray-500 mb-0.5">来源类型</div>
                                <div className="text-gray-300">
                                  {agent.sourceType === 'predefined' ? '预定义来源' : '自定义'}
                                </div>
                              </div>
                              <div className="bg-gray-900/50 rounded px-2.5 py-1.5">
                                <div className="text-gray-500 mb-0.5">预定义来源</div>
                                <div className="text-gray-300 truncate">
                                  {getSourceName(agent.sourceId)}
                                </div>
                              </div>
                            </div>

                            {/* Custom Config Details */}
                            {agent.sourceType === 'custom' && config && (
                              <div className="space-y-2">
                                {config.keywords && config.keywords.length > 0 && (
                                  <div className="flex flex-wrap gap-1">
                                    {config.keywords.map((kw: string, i: number) => (
                                      <Badge
                                        key={i}
                                        variant="outline"
                                        className="text-[10px] px-1.5 py-0 bg-gray-900/50 border-gray-600 text-gray-300"
                                      >
                                        {kw}
                                      </Badge>
                                    ))}
                                  </div>
                                )}
                                {config.regions && config.regions.length > 0 && (
                                  <div className="flex flex-wrap gap-1">
                                    {config.regions.map((r: string, i: number) => (
                                      <span
                                        key={i}
                                        className="flex items-center gap-0.5 text-[10px] text-teal-400 bg-teal-500/10 px-1.5 py-0.5 rounded"
                                      >
                                        <MapPin className="h-2.5 w-2.5" />
                                        {r}
                                      </span>
                                    ))}
                                  </div>
                                )}
                                {config.noticeTypes && config.noticeTypes.length > 0 && (
                                  <div className="flex flex-wrap gap-1">
                                    {config.noticeTypes.map((t: string, i: number) => (
                                      <span
                                        key={i}
                                        className="text-[10px] px-1.5 py-0.5 rounded bg-gray-900/50 border border-gray-700 text-gray-400"
                                      >
                                        {getNoticeTypeLabel(t)}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Last Run Error */}
                            {agent.lastRunStatus === 'error' && (
                              <div className="flex items-start gap-2 bg-red-500/10 border border-red-500/20 rounded px-2.5 py-2">
                                <AlertTriangle className="h-3.5 w-3.5 text-red-400 flex-shrink-0 mt-0.5" />
                                <span className="text-xs text-red-400">上次运行出错，请检查代理配置后重试。</span>
                              </div>
                            )}

                            {/* Actions */}
                            <div className="flex items-center gap-2 pt-1">
                              <Button
                                size="sm"
                                onClick={() => handleRun(agent)}
                                disabled={isRunning}
                                className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 h-7 text-xs"
                              >
                                {isRunning ? (
                                  <>
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                    运行中...
                                  </>
                                ) : (
                                  <>
                                    <Play className="h-3 w-3" />
                                    运行
                                  </>
                                )}
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setDeleteTarget(agent)}
                                disabled={isRunning}
                                className="border-gray-600 text-gray-400 hover:bg-red-500/10 hover:text-red-400 hover:border-red-500/30 gap-1.5 h-7 text-xs"
                              >
                                <Trash2 className="h-3 w-3" />
                                删除
                              </Button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </ScrollArea>

        {/* Footer Stats */}
        <div className="border-t border-gray-700 px-4 py-2.5">
          <div className="flex items-center justify-between text-[11px] text-gray-500">
            <span>
              预定义: {predefinedSources.length} · 
              代理: {agents.length} (活跃 {agents.filter((a) => a.status === 'active').length})
            </span>
            <span>{new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}</span>
          </div>
        </div>
      </div>

      {/* Add Agent Dialog */}
      <AddAgentDialog
        open={showAddDialog}
        onOpenChange={setShowAddDialog}
        onAgentCreated={fetchAgents}
      />

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent className="bg-gray-900 border-gray-700">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-gray-100">确认删除代理</AlertDialogTitle>
            <AlertDialogDescription className="text-gray-400">
              确定要删除代理 <span className="text-gray-200 font-medium">&quot;{deleteTarget?.name}&quot;</span> 吗？
              该代理关联的所有通告数据也将被删除。此操作不可撤销。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              className="border-gray-600 text-gray-300 hover:bg-gray-800"
              disabled={deleting}
            >
              取消
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={deleting}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {deleting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-1" />
                  删除中...
                </>
              ) : (
                '确认删除'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
