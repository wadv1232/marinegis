'use client';

import { useState, useCallback, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Play, Loader2, CheckCircle2, XCircle, Circle, AlertTriangle,
  Download, FileText, Globe, Database, RefreshCw, History,
  ChevronRight, Zap, Activity, Clock, ArrowDown, Layers,
  SkipForward, RotateCcw,
} from 'lucide-react';

// ─── Types ─────────────────────────────────────────────────────────

export interface PipelineStageResult {
  id: string;
  label: string;
  description?: string;
  status: 'pending' | 'running' | 'done' | 'error' | 'skipped';
  duration?: number;
  itemCount?: number;
  error?: string;
}

export interface PipelineHistoryItem {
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

export interface PipelineRunResult {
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

export interface PipelinePanelProps {
  stages: PipelineStageResult[];
  selectedStageId: string | null;
  onSelectStage: (stageId: string) => void;
  isRunning: boolean;
  pipelineResult: PipelineRunResult | null;
  history: PipelineHistoryItem[];
  onRunPipeline: (config: {
    sourceType: string;
    sourceUrl: string;
    sourceName: string;
    parserType: string;
    useSampleData: boolean;
  }) => void;
  onSelectHistoryRun: (runId: string) => void;
  selectedHistoryRunId: string | null;
  onRefresh: () => void;
}

// ─── Stage Definitions ─────────────────────────────────────────────

const STAGE_META: Record<string, { icon: typeof Globe; description: string; color: string }> = {
  acquire:    { icon: Download, description: '从来源获取原始数据', color: 'text-blue-400' },
  store_raw:  { icon: Database, description: '存储原始内容到数据库', color: 'text-violet-400' },
  parse:      { icon: FileText, description: '解析提取结构化数据', color: 'text-cyan-400' },
  normalize:  { icon: Layers, description: 'GeoJSON 规范化验证', color: 'text-purple-400' },
  store:      { icon: Database, description: '保存为标准海事通告', color: 'text-emerald-400' },
  done:       { icon: CheckCircle2, description: '数据就绪，可地图呈现', color: 'text-emerald-300' },
};

// ─── Status Badge Config ───────────────────────────────────────────

function StatusBadge({ status }: { status: PipelineStageResult['status'] }) {
  const config: Record<string, { label: string; className: string; icon: typeof Circle }> = {
    pending: {
      label: '等待中',
      className: 'bg-slate-800/80 text-slate-400 border-slate-700/60',
      icon: Circle,
    },
    running: {
      label: '运行中',
      className: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30 animate-pulse',
      icon: Loader2,
    },
    done: {
      label: '完成',
      className: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
      icon: CheckCircle2,
    },
    error: {
      label: '错误',
      className: 'bg-red-500/15 text-red-400 border-red-500/30',
      icon: XCircle,
    },
    skipped: {
      label: '跳过',
      className: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
      icon: SkipForward,
    },
  };
  const cfg = config[status] || config.pending;
  const Icon = cfg.icon;

  return (
    <Badge
      variant="outline"
      className={`text-[9px] h-4 px-1.5 gap-0.5 font-medium ${cfg.className}`}
    >
      <Icon className={`h-2.5 w-2.5 ${status === 'running' ? 'animate-spin' : ''}`} />
      {cfg.label}
    </Badge>
  );
}

// ─── Pipeline Progress Bar ─────────────────────────────────────────

function PipelineProgressBar({ stages }: { stages: PipelineStageResult[] }) {
  const completedCount = stages.filter(s => s.status === 'done' || s.status === 'skipped').length;
  const hasError = stages.some(s => s.status === 'error');
  const isRunning = stages.some(s => s.status === 'running');
  const progress = (completedCount / stages.length) * 100;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-[10px] text-gray-500 font-medium">总体进度</span>
        <span className="text-[10px] font-mono text-gray-400">
          {completedCount}/{stages.length}
        </span>
      </div>
      <div className="h-1.5 bg-gray-800 rounded-full overflow-hidden">
        <motion.div
          className={`h-full rounded-full ${
            hasError
              ? 'bg-red-500'
              : isRunning
                ? 'bg-gradient-to-r from-emerald-500 to-cyan-400'
                : progress === 100
                  ? 'bg-emerald-500'
                  : 'bg-gray-600'
          }`}
          initial={{ width: 0 }}
          animate={{ width: `${progress}%` }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
        />
      </div>
    </div>
  );
}

// ─── Pipeline Stepper Item ─────────────────────────────────────────

function StageStepperItem({
  stage,
  index,
  total,
  isSelected,
  onClick,
}: {
  stage: PipelineStageResult;
  index: number;
  total: number;
  isSelected: boolean;
  onClick: () => void;
}) {
  const meta = STAGE_META[stage.id] || { icon: Circle, description: '', color: 'text-gray-400' };
  const MetaIcon = meta.icon;
  const isRunning = stage.status === 'running';
  const isLast = index === total - 1;
  const isDone = stage.status === 'done';
  const isError = stage.status === 'error';

  const statusRing = useMemo(() => {
    switch (stage.status) {
      case 'running': return 'border-emerald-500/50 bg-emerald-500/15';
      case 'done':    return 'border-emerald-500/30 bg-emerald-500/10';
      case 'error':   return 'border-red-500/30 bg-red-500/10';
      case 'skipped': return 'border-amber-500/30 bg-amber-500/10';
      default:        return 'border-gray-700/50 bg-gray-800/50';
    }
  }, [stage.status]);

  const statusIcon = useMemo(() => {
    switch (stage.status) {
      case 'running': return <Loader2 className="h-4 w-4 text-emerald-400 animate-spin" />;
      case 'done':    return <CheckCircle2 className="h-4 w-4 text-emerald-400" />;
      case 'error':   return <XCircle className="h-4 w-4 text-red-400" />;
      case 'skipped': return <SkipForward className="h-3.5 w-3.5 text-amber-400" />;
      default:        return <Circle className="h-4 w-4 text-slate-600" />;
    }
  }, [stage.status]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onClick();
    }
  }, [onClick]);

  return (
    <div className="relative" role="listitem">
      <motion.div
        onClick={onClick}
        onKeyDown={handleKeyDown}
        role="button"
        tabIndex={0}
        aria-label={`阶段 ${index + 1}: ${stage.label} - ${stage.status === 'done' ? '已完成' : stage.status === 'running' ? '运行中' : stage.status === 'error' ? '出错' : '等待中'}`}
        className={`
          relative w-full flex items-start gap-3 py-2.5 px-2.5 rounded-lg transition-all duration-200 outline-none cursor-pointer
          focus-visible:ring-2 focus-visible:ring-emerald-500/50 focus-visible:ring-offset-1 focus-visible:ring-offset-gray-900
          ${isSelected
            ? 'bg-emerald-500/10 border border-emerald-500/20 shadow-sm shadow-emerald-500/5'
            : 'hover:bg-gray-800/60 border border-transparent'
          }
        `}
        whileHover={{ x: 2 }}
        whileTap={{ scale: 0.99 }}
      >
        {/* Status Icon Column */}
        <div className="flex flex-col items-center pt-0.5" aria-hidden="true">
          <div className={`
            w-8 h-8 rounded-full flex items-center justify-center shrink-0
            border-2 ${statusRing}
            transition-all duration-300
          `}>
            {statusIcon}
          </div>
          {/* Connecting line */}
          {!isLast && (
            <div className="relative w-0.5 flex-1 min-h-[16px] mt-1">
              <div className={`
                absolute inset-0 rounded-full
                ${isDone ? 'bg-emerald-500/40' : isError ? 'bg-red-500/30' : 'bg-gray-700/40'}
              `} />
              {isRunning && (
                <motion.div
                  className="absolute inset-0 rounded-full bg-emerald-500/60"
                  initial={{ height: '0%' }}
                  animate={{ height: '100%' }}
                  transition={{ duration: 1.5, ease: 'easeInOut' }}
                  style={{ originY: 0 }}
                />
              )}
            </div>
          )}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0 pb-2">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-mono text-gray-600 tabular-nums">0{index + 1}</span>
            <MetaIcon className={`h-3 w-3 ${meta.color} opacity-70`} />
            <span className={`text-xs font-semibold truncate ${
              isDone ? 'text-emerald-300'
              : isError ? 'text-red-300'
              : isRunning ? 'text-emerald-200'
              : isSelected ? 'text-gray-200'
              : 'text-gray-400'
            }`}>
              {stage.label}
            </span>
            <div className="ml-auto">
              <StatusBadge status={stage.status} />
            </div>
          </div>
          <p className={`text-[10px] mt-0.5 line-clamp-1 ${
            isSelected ? 'text-gray-400' : 'text-gray-600'
          }`}>
            {meta.description}
          </p>

          {/* Stats */}
          {(stage.itemCount !== undefined && stage.itemCount > 0) || (stage.duration !== undefined && stage.duration > 0) ? (
            <div className="flex items-center gap-2 mt-1.5">
              {stage.itemCount !== undefined && stage.itemCount > 0 && (
                <span className="inline-flex items-center gap-0.5 text-[9px] text-emerald-400/80 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">
                  {stage.itemCount} 项
                </span>
              )}
              {stage.duration !== undefined && stage.duration > 0 && (
                <span className="text-[9px] text-gray-500 flex items-center gap-0.5">
                  <Clock className="h-2.5 w-2.5" />
                  {(stage.duration / 1000).toFixed(1)}s
                </span>
              )}
            </div>
          ) : null}

          {/* Error with retry hint */}
          {stage.error && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="flex items-start gap-1.5 mt-2 p-2 rounded-md bg-red-500/5 border border-red-500/15"
            >
              <AlertTriangle className="h-3 w-3 text-red-400 shrink-0 mt-0.5" />
              <span className="text-[9px] text-red-400/80 line-clamp-2">{stage.error}</span>
            </motion.div>
          )}
        </div>

        {/* Selection indicator */}
        {isSelected && (
          <ChevronRight className="h-4 w-4 text-emerald-400 shrink-0 mt-2" aria-hidden="true" />
        )}
      </motion.div>
    </div>
  );
}

// ─── Run Controls ──────────────────────────────────────────────────

function RunControls({
  isRunning,
  onRun,
}: {
  isRunning: boolean;
  onRun: (config: {
    sourceType: string;
    sourceUrl: string;
    sourceName: string;
    parserType: string;
    useSampleData: boolean;
  }) => void;
}) {
  const [sourceType, setSourceType] = useState<'pdf' | 'url' | 'text'>('url');
  const [sourceUrl, setSourceUrl] = useState('');
  const [sourceName, setSourceName] = useState('NGA Chart Corrections');

  const handleRun = () => {
    if (isRunning) return;
    onRun({
      sourceType: sourceType === 'url' ? 'webpage' : sourceType,
      sourceUrl: sourceUrl.trim(),
      sourceName: sourceName.trim() || 'Data Pipeline',
      parserType: 'nga_chart_cor',
      useSampleData: !sourceUrl.trim(),
    });
  };

  const handleSampleData = () => {
    if (isRunning) return;
    onRun({
      sourceType: 'pdf',
      sourceUrl: '',
      sourceName: 'Sample NGA Data',
      parserType: 'nga_chart_cor',
      useSampleData: true,
    });
  };

  return (
    <div className="px-3 py-3 space-y-2.5">
      <div className="flex items-center gap-2 mb-1">
        <div className="h-5 w-5 rounded-md bg-emerald-500/15 flex items-center justify-center">
          <Zap className="h-3 w-3 text-emerald-400" />
        </div>
        <span className="text-[11px] font-semibold text-gray-300">执行管道</span>
      </div>

      {/* Source Name */}
      <div className="space-y-1">
        <label htmlFor="source-name" className="text-[10px] text-gray-500 block">来源名称</label>
        <Input
          id="source-name"
          value={sourceName}
          onChange={(e) => setSourceName(e.target.value)}
          placeholder="数据来源名称"
          className="h-7 text-xs bg-gray-800/60 border-gray-700/60 text-gray-200 placeholder:text-gray-600 focus:border-emerald-500/40 focus:ring-emerald-500/20 transition-colors"
          disabled={isRunning}
        />
      </div>

      {/* Source Type Selector */}
      <div className="space-y-1">
        <span className="text-[10px] text-gray-500 block">来源类型</span>
        <div className="flex gap-1.5">
          {[
            { value: 'url' as const, label: 'URL', icon: Globe },
            { value: 'pdf' as const, label: 'PDF', icon: FileText },
            { value: 'text' as const, label: '文本', icon: FileText },
          ].map((opt) => (
            <button
              key={opt.value}
              onClick={() => setSourceType(opt.value)}
              disabled={isRunning}
              aria-pressed={sourceType === opt.value}
              className={`
                flex-1 flex items-center justify-center gap-1 py-1.5 rounded-md text-[10px] font-medium
                border transition-all duration-200 outline-none
                focus-visible:ring-2 focus-visible:ring-emerald-500/50
                ${sourceType === opt.value
                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300 shadow-sm shadow-emerald-500/5'
                  : 'bg-gray-800/40 border-gray-700/50 text-gray-500 hover:text-gray-400 hover:border-gray-600'
                }
                ${isRunning ? 'opacity-50 cursor-not-allowed' : ''}
              `}
            >
              <opt.icon className="h-3 w-3" />
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Source URL */}
      {sourceType !== 'text' && (
        <div className="space-y-1">
          <label htmlFor="source-url" className="text-[10px] text-gray-500 block">
            {sourceType === 'url' ? '网页地址' : 'PDF 地址'}
          </label>
          <Input
            id="source-url"
            value={sourceUrl}
            onChange={(e) => setSourceUrl(e.target.value)}
            placeholder={sourceType === 'url' ? 'https://example.com/data' : 'https://example.com/data.pdf'}
            className="h-7 text-xs bg-gray-800/60 border-gray-700/60 text-gray-200 placeholder:text-gray-600 focus:border-emerald-500/40 focus:ring-emerald-500/20 transition-colors"
            disabled={isRunning}
          />
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex gap-2 pt-0.5">
        <Button
          onClick={handleRun}
          disabled={isRunning}
          aria-label={isRunning ? '管道正在执行中' : '执行数据管道'}
          className={`
            flex-1 h-8 text-xs gap-1.5 font-medium rounded-lg transition-all duration-200
            ${isRunning
              ? 'bg-emerald-600/40 text-emerald-300/70 cursor-not-allowed'
              : 'bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white shadow-sm shadow-emerald-500/20'
            }
          `}
        >
          {isRunning ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              执行中...
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5 fill-current" />
              执行管道
            </>
          )}
        </Button>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="outline"
              onClick={handleSampleData}
              disabled={isRunning}
              aria-label="使用示例数据执行管道"
              className="h-8 text-xs gap-1.5 rounded-lg border-gray-700/60 text-gray-400 hover:bg-emerald-500/10 hover:text-emerald-300 hover:border-emerald-500/30 transition-all duration-200"
            >
              <Activity className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">示例数据</span>
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom" className="bg-gray-900 border-gray-700 text-gray-300 text-[10px]">
            使用内置示例数据快速体验管道
          </TooltipContent>
        </Tooltip>
      </div>

      {!sourceUrl.trim() && !isRunning && (
        <p className="text-[9px] text-gray-600 text-center flex items-center justify-center gap-1">
          <Zap className="h-2.5 w-2.5" />
          未输入地址时将自动使用示例数据
        </p>
      )}
    </div>
  );
}

// ─── History Skeleton ──────────────────────────────────────────────

function HistorySkeleton() {
  return (
    <div className="space-y-2 px-1">
      {[0, 1, 2].map((i) => (
        <div key={i} className="p-2.5 rounded-lg border border-gray-700/30 bg-gray-800/20 space-y-2">
          <div className="flex items-center justify-between">
            <Skeleton className="h-3.5 w-28 rounded" />
            <Skeleton className="h-4 w-10 rounded-md" />
          </div>
          <Skeleton className="h-2.5 w-full rounded" />
        </div>
      ))}
    </div>
  );
}

// ─── History List ──────────────────────────────────────────────────

function PipelineHistory({
  history,
  selectedRunId,
  onSelectRun,
  isLoading,
}: {
  history: PipelineHistoryItem[];
  selectedRunId: string | null;
  onSelectRun: (runId: string) => void;
  isLoading?: boolean;
}) {
  const formatTime = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      const diff = Date.now() - d.getTime();
      const min = Math.floor(diff / 60000);
      const hr = Math.floor(diff / 3600000);
      const day = Math.floor(diff / 86400000);
      if (min < 1) return '刚刚';
      if (min < 60) return `${min}分钟前`;
      if (hr < 24) return `${hr}小时前`;
      if (day < 7) return `${day}天前`;
      return d.toLocaleDateString('zh-CN');
    } catch {
      return '-';
    }
  };

  return (
    <div className="px-3 py-2.5 space-y-2">
      <div className="flex items-center justify-between px-1">
        <span className="text-[10px] text-gray-500 font-medium uppercase tracking-wider">执行历史</span>
        <Badge variant="outline" className="text-[9px] h-4 px-1.5 bg-gray-800/50 text-gray-500 border-gray-700/60">
          {history.length} 次
        </Badge>
      </div>

      {isLoading ? (
        <HistorySkeleton />
      ) : history.length === 0 ? (
        <div className="text-center py-8">
          <div className="h-10 w-10 rounded-full bg-gray-800/60 flex items-center justify-center mx-auto mb-2.5">
            <History className="h-5 w-5 text-gray-600" />
          </div>
          <p className="text-[11px] text-gray-500 mb-1">暂无执行记录</p>
          <p className="text-[9px] text-gray-600">点击上方「执行管道」开始第一次数据采集</p>
        </div>
      ) : (
        <ScrollArea className="max-h-52">
          <div className="space-y-1.5 pr-1" role="list">
            {history.map((run, index) => (
              <motion.div
                key={run.id}
                initial={index === 0 ? { opacity: 0, x: -8 } : false}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.2, delay: index * 0.03 }}
                onClick={() => onSelectRun(run.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectRun(run.id);
                  }
                }}
                role="button"
                tabIndex={0}
                aria-label={`${run.sourceName} - ${run.status === 'done' ? '成功' : '失败'}, ${run.savedCount} 条入库`}
                className={`
                  w-full text-left px-2.5 py-2 rounded-lg border transition-all duration-200 outline-none cursor-pointer
                  focus-visible:ring-2 focus-visible:ring-emerald-500/50
                  ${selectedRunId === run.id
                    ? 'bg-emerald-500/10 border-emerald-500/25 shadow-sm shadow-emerald-500/5'
                    : index === 0
                      ? 'bg-gray-800/30 border-gray-700/40 hover:border-gray-600/60'
                      : 'border-transparent hover:bg-gray-800/30 hover:border-gray-700/30'
                  }
                `}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-medium text-gray-300 truncate max-w-[150px]">
                    {run.sourceName || '未知来源'}
                  </span>
                  <Badge
                    variant="outline"
                    className={`text-[9px] h-4 px-1.5 shrink-0 gap-0.5 ${
                      run.status === 'done'
                        ? 'bg-emerald-500/12 border-emerald-500/25 text-emerald-400'
                        : 'bg-red-500/12 border-red-500/25 text-red-400'
                    }`}
                  >
                    {run.status === 'done'
                      ? <CheckCircle2 className="h-2.5 w-2.5" />
                      : <XCircle className="h-2.5 w-2.5" />
                    }
                    {run.status === 'done' ? '成功' : '失败'}
                  </Badge>
                </div>
                <div className="flex items-center gap-1.5 text-[9px] text-gray-500">
                  <span className="flex items-center gap-0.5">
                    <Clock className="h-2.5 w-2.5" />{formatTime(run.createdAt)}
                  </span>
                  <span className="text-gray-700">·</span>
                  <span>{run.savedCount} 入库</span>
                  <span className="text-gray-700">·</span>
                  <span className="tabular-nums">{(run.elapsedMs / 1000).toFixed(1)}s</span>
                </div>
              </motion.div>
            ))}
          </div>
        </ScrollArea>
      )}
    </div>
  );
}

// ─── Execution Summary ─────────────────────────────────────────────

function ExecutionSummary({ result }: { result: PipelineRunResult }) {
  const success = result.success;
  const summary = result.summary;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.2 }}
      className="mt-3 p-3 rounded-lg border border-emerald-500/20 bg-emerald-500/5"
    >
      <div className="flex items-center gap-1.5 mb-2.5">
        <CheckCircle2 className={`h-3.5 w-3.5 ${success ? 'text-emerald-400' : 'text-red-400'}`} />
        <span className={`text-[10px] font-semibold ${success ? 'text-emerald-400' : 'text-red-400'}`}>
          执行摘要
        </span>
        {!success && result.errors.length > 0 && (
          <Badge variant="outline" className="text-[9px] h-4 px-1.5 bg-red-500/10 border-red-500/25 text-red-400 ml-auto">
            {result.errors.length} 错误
          </Badge>
        )}
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {[
          { label: '原始', value: summary.rawCount, color: 'text-blue-400', bg: 'bg-blue-500/5' },
          { label: '解析', value: summary.parsedCount, color: 'text-cyan-400', bg: 'bg-cyan-500/5' },
          { label: '规范化', value: summary.normalizedCount, color: 'text-violet-400', bg: 'bg-violet-500/5' },
          { label: '入库', value: summary.savedCount, color: 'text-emerald-400', bg: 'bg-emerald-500/5' },
          { label: '跳过', value: summary.skippedCount, color: 'text-amber-400', bg: 'bg-amber-500/5' },
          { label: '错误', value: summary.errorCount, color: 'text-red-400', bg: 'bg-red-500/5' },
        ].map((item) => (
          <div key={item.label} className={`text-center p-1.5 rounded-md ${item.bg}`}>
            <div className={`text-sm font-bold tabular-nums ${item.color}`}>{item.value}</div>
            <div className="text-[9px] text-gray-500">{item.label}</div>
          </div>
        ))}
      </div>
      <div className="mt-2 flex items-center justify-center gap-1.5 text-[9px] text-gray-500">
        <Clock className="h-2.5 w-2.5" />
        总耗时 {(result.pipelineRun.elapsedMs / 1000).toFixed(1)}s
      </div>
    </motion.div>
  );
}

// ─── Main PipelinePanel ────────────────────────────────────────────

export function PipelinePanel({
  stages,
  selectedStageId,
  onSelectStage,
  isRunning,
  pipelineResult,
  history,
  onRunPipeline,
  onSelectHistoryRun,
  selectedHistoryRunId,
  onRefresh,
}: PipelinePanelProps) {
  return (
    <div className="h-full flex flex-col bg-gray-900/80" role="region" aria-label="数据管道面板">
      {/* Header */}
      <div className="shrink-0 px-4 py-3 border-b border-gray-700/60 bg-gray-900/60">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-emerald-500/20 to-cyan-500/20 flex items-center justify-center border border-emerald-500/20">
              <Zap className="h-4 w-4 text-emerald-400" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-gray-100">数据管道</h2>
              <p className="text-[10px] text-gray-500">统一数据处理流水线</p>
            </div>
          </div>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                onClick={onRefresh}
                aria-label="刷新管道状态和历史记录"
                className="text-gray-500 hover:text-gray-300 hover:bg-gray-800 h-7 w-7 rounded-lg transition-colors"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="bg-gray-900 border-gray-700 text-gray-300 text-[10px]">
              刷新
            </TooltipContent>
          </Tooltip>
        </div>
      </div>

      {/* Scrollable Content */}
      <ScrollArea className="flex-1">
        {/* Run Controls */}
        <div className="border-b border-gray-700/40">
          <RunControls isRunning={isRunning} onRun={onRunPipeline} />
        </div>

        {/* Pipeline Stages Stepper */}
        <div className="px-3 py-3">
          <div className="flex items-center gap-2 mb-2">
            <ArrowDown className="h-3 w-3 text-emerald-500/60" />
            <span className="text-[10px] text-gray-500 font-medium uppercase tracking-wider">处理阶段</span>
            {isRunning && (
              <Badge className="bg-emerald-500/15 border-emerald-500/25 text-emerald-400 text-[9px] px-1.5 py-0 gap-0.5 animate-pulse">
                <Loader2 className="h-2.5 w-2.5 animate-spin" />
                运行中
              </Badge>
            )}
          </div>

          {/* Progress Bar */}
          <PipelineProgressBar stages={stages} />

          {/* Stage List */}
          <div className="mt-2.5 space-y-0.5" role="list" aria-label="管道处理阶段">
            {stages.map((stage, index) => (
              <StageStepperItem
                key={stage.id}
                stage={stage}
                index={index}
                total={stages.length}
                isSelected={selectedStageId === stage.id}
                onClick={() => onSelectStage(stage.id)}
              />
            ))}
          </div>

          {/* Summary after completion */}
          {pipelineResult && !isRunning && (
            <ExecutionSummary result={pipelineResult} />
          )}
        </div>

        <Separator className="bg-gray-700/40" />

        {/* History */}
        <PipelineHistory
          history={history}
          selectedRunId={selectedHistoryRunId}
          onSelectRun={onSelectHistoryRun}
        />
      </ScrollArea>
    </div>
  );
}
