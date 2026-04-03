'use client';

import { useState, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Play, Loader2, CheckCircle2, XCircle, Circle, AlertTriangle,
  Download, FileText, Globe, Database, RefreshCw, History,
  ChevronRight, Zap, Activity, Clock, ArrowDown, Layers,
} from 'lucide-react';
import { toast } from 'sonner';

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

const STAGE_META: Record<string, { icon: typeof Globe; description: string }> = {
  acquire: { icon: Download, description: '从来源获取原始数据' },
  store_raw: { icon: Database, description: '存储原始内容到数据库' },
  parse: { icon: FileText, description: '解析提取结构化数据' },
  normalize: { icon: Layers, description: 'GeoJSON 规范化验证' },
  store: { icon: Database, description: '保存为标准海事通告' },
  done: { icon: CheckCircle2, description: '数据就绪，可地图呈现' },
};

// ─── Status Config ─────────────────────────────────────────────────

const STATUS_CONFIG = {
  pending: { icon: Circle, color: 'text-slate-600', ring: 'border-slate-700/50', bg: 'bg-slate-800/30' },
  running: { icon: Loader2, color: 'text-emerald-400', ring: 'border-emerald-500/50', bg: 'bg-emerald-500/10' },
  done: { icon: CheckCircle2, color: 'text-emerald-400', ring: 'border-emerald-500/30', bg: 'bg-emerald-500/10' },
  error: { icon: XCircle, color: 'text-red-400', ring: 'border-red-500/30', bg: 'bg-red-500/10' },
  skipped: { icon: Circle, color: 'text-slate-600', ring: 'border-slate-700/50', bg: 'bg-slate-800/30' },
};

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
  const meta = STAGE_META[stage.id] || { icon: Circle, description: '' };
  const statusCfg = STATUS_CONFIG[stage.status];
  const StatusIcon = statusCfg.icon;
  const MetaIcon = meta.icon;
  const isRunning = stage.status === 'running';
  const isLast = index === total - 1;
  const isDone = stage.status === 'done';
  const isError = stage.status === 'error';

  return (
    <div className="relative">
      <motion.button
        onClick={onClick}
        className={`
          relative w-full flex items-start gap-3 py-2.5 px-2 rounded-lg transition-all duration-200
          ${isSelected
            ? 'bg-emerald-500/10 border border-emerald-500/20'
            : 'hover:bg-gray-800/50 border border-transparent'
          }
        `}
        whileHover={{ x: 2 }}
        whileTap={{ scale: 0.99 }}
      >
        {/* Status Icon Column */}
        <div className="flex flex-col items-center pt-0.5">
          <div className={`
            w-8 h-8 rounded-full flex items-center justify-center shrink-0
            border-2 ${statusCfg.ring} ${statusCfg.bg}
            transition-all duration-300
          `}>
            <StatusIcon className={`h-4 w-4 ${statusCfg.color} ${isRunning ? 'animate-spin' : ''}`} />
          </div>
          {/* Connecting line */}
          {!isLast && (
            <div className={`
              w-0.5 flex-1 min-h-[16px] mt-1
              ${isDone ? 'bg-emerald-500/40' : isError ? 'bg-red-500/30' : 'bg-gray-700/40'}
            `} />
          )}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0 pb-3">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-mono text-gray-600">0{index + 1}</span>
            <MetaIcon className="h-3 w-3 text-gray-500" />
            <span className={`text-xs font-semibold truncate ${
              isDone ? 'text-emerald-300'
              : isError ? 'text-red-300'
              : isRunning ? 'text-emerald-200'
              : isSelected ? 'text-gray-200'
              : 'text-gray-400'
            }`}>
              {stage.label}
            </span>
          </div>
          <p className={`text-[10px] mt-0.5 ${
            isSelected ? 'text-gray-400' : 'text-gray-600'
          } line-clamp-1`}>
            {meta.description}
          </p>

          {/* Stats */}
          <div className="flex items-center gap-2 mt-1.5">
            {stage.itemCount !== undefined && stage.itemCount > 0 && (
              <Badge variant="secondary" className="text-[9px] h-4 px-1.5 bg-emerald-500/15 text-emerald-400 border-emerald-500/25">
                {stage.itemCount} 项
              </Badge>
            )}
            {stage.duration !== undefined && stage.duration > 0 && (
              <span className="text-[9px] text-gray-500 flex items-center gap-0.5">
                <Clock className="h-2.5 w-2.5" />
                {(stage.duration / 1000).toFixed(1)}s
              </span>
            )}
          </div>

          {/* Error */}
          {stage.error && (
            <div className="flex items-start gap-1 mt-1.5">
              <AlertTriangle className="h-2.5 w-2.5 text-red-400 shrink-0 mt-0.5" />
              <span className="text-[9px] text-red-400/80 line-clamp-2">{stage.error}</span>
            </div>
          )}
        </div>

        {/* Arrow */}
        {isSelected && (
          <ChevronRight className="h-4 w-4 text-emerald-400 shrink-0 mt-2" />
        )}
      </motion.button>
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
        <Zap className="h-3.5 w-3.5 text-emerald-400" />
        <span className="text-[11px] font-semibold text-gray-300">执行管道</span>
      </div>

      {/* Source Name */}
      <div>
        <label className="text-[10px] text-gray-500 mb-1 block">来源名称</label>
        <Input
          value={sourceName}
          onChange={(e) => setSourceName(e.target.value)}
          placeholder="数据来源名称"
          className="h-7 text-xs bg-gray-800/50 border-gray-700/60 text-gray-200 placeholder:text-gray-600"
          disabled={isRunning}
        />
      </div>

      {/* Source Type Selector */}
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
            className={`
              flex-1 flex items-center justify-center gap-1 py-1.5 rounded-md text-[10px] font-medium
              border transition-all duration-200
              ${sourceType === opt.value
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                : 'bg-gray-800/30 border-gray-700/50 text-gray-500 hover:text-gray-400 hover:border-gray-600'
              }
            `}
          >
            <opt.icon className="h-3 w-3" />
            {opt.label}
          </button>
        ))}
      </div>

      {/* Source URL */}
      {sourceType !== 'text' && (
        <div>
          <label className="text-[10px] text-gray-500 mb-1 block">
            {sourceType === 'url' ? '网页地址' : 'PDF 地址'}
          </label>
          <Input
            value={sourceUrl}
            onChange={(e) => setSourceUrl(e.target.value)}
            placeholder={sourceType === 'url' ? 'https://example.com/data' : 'https://example.com/data.pdf'}
            className="h-7 text-xs bg-gray-800/50 border-gray-700/60 text-gray-200 placeholder:text-gray-600"
            disabled={isRunning}
          />
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex gap-2 pt-0.5">
        <Button
          onClick={handleRun}
          disabled={isRunning}
          className={`
            flex-1 h-8 text-xs gap-1.5 font-medium
            ${isRunning
              ? 'bg-emerald-600/50 text-emerald-300'
              : 'bg-emerald-600 hover:bg-emerald-700 text-white'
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
              <Play className="h-3.5 w-3.5" />
              执行管道
            </>
          )}
        </Button>
        <Button
          variant="outline"
          onClick={handleSampleData}
          disabled={isRunning}
          className="h-8 text-xs gap-1.5 border-gray-600 text-gray-400 hover:bg-emerald-500/10 hover:text-emerald-300 hover:border-emerald-500/30"
        >
          <Activity className="h-3.5 w-3.5" />
          示例数据
        </Button>
      </div>

      {!sourceUrl.trim() && !isRunning && (
        <p className="text-[9px] text-gray-600 text-center">
          未输入地址时将自动使用示例数据
        </p>
      )}
    </div>
  );
}

// ─── History List ──────────────────────────────────────────────────

function PipelineHistory({
  history,
  selectedRunId,
  onSelectRun,
}: {
  history: PipelineHistoryItem[];
  selectedRunId: string | null;
  onSelectRun: (runId: string) => void;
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
    <div className="px-3 py-2 space-y-1.5">
      <div className="flex items-center justify-between px-1">
        <span className="text-[10px] text-gray-500 font-medium uppercase tracking-wider">执行历史</span>
        <Badge variant="secondary" className="text-[9px] h-4 px-1.5 bg-gray-800 text-gray-500 border-gray-700">
          {history.length}
        </Badge>
      </div>

      {history.length === 0 ? (
        <div className="text-center py-6">
          <History className="h-6 w-6 text-gray-700 mx-auto mb-1.5" />
          <span className="text-[10px] text-gray-600">暂无执行记录</span>
        </div>
      ) : (
        <ScrollArea className="max-h-48">
          <div className="space-y-1 pr-1">
            {history.map((run, index) => (
              <motion.button
                key={run.id}
                initial={index === 0 ? { opacity: 0, x: -8 } : false}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.2, delay: index * 0.03 }}
                onClick={() => onSelectRun(run.id)}
                className={`
                  w-full text-left px-2.5 py-2 rounded-lg border transition-all duration-200
                  ${selectedRunId === run.id
                    ? 'bg-emerald-500/10 border-emerald-500/25'
                    : index === 0
                      ? 'bg-gray-800/30 border-gray-700/40 hover:border-gray-600/60'
                      : 'border-transparent hover:bg-gray-800/20'
                  }
                `}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-medium text-gray-300 truncate max-w-[150px]">
                    {run.sourceName || '未知来源'}
                  </span>
                  <Badge
                    variant="secondary"
                    className={`text-[9px] h-4 px-1.5 shrink-0 ${
                      run.status === 'done'
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-red-500/15 text-red-400'
                    }`}
                  >
                    {run.status === 'done' ? '成功' : '失败'}
                  </Badge>
                </div>
                <div className="flex items-center gap-2 text-[9px] text-gray-500">
                  <span className="flex items-center gap-0.5">
                    <Clock className="h-2.5 w-2.5" />{formatTime(run.createdAt)}
                  </span>
                  <span>·</span>
                  <span>{run.savedCount} 入库</span>
                  <span>·</span>
                  <span>{(run.elapsedMs / 1000).toFixed(1)}s</span>
                </div>
              </motion.button>
            ))}
          </div>
        </ScrollArea>
      )}
    </div>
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
    <div className="h-full flex flex-col bg-gray-900/80 border-r border-gray-700/60">
      {/* Header */}
      <div className="shrink-0 px-4 py-3 border-b border-gray-700/60">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-emerald-500/15 flex items-center justify-center">
              <Zap className="h-4 w-4 text-emerald-400" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-gray-100">数据管道</h2>
              <p className="text-[10px] text-gray-500">统一数据处理流水线</p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={onRefresh}
            className="text-gray-500 hover:text-gray-300 hover:bg-gray-800 h-7 w-7"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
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
          <div className="flex items-center gap-2 mb-3">
            <ArrowDown className="h-3 w-3 text-emerald-500/60" />
            <span className="text-[10px] text-gray-500 font-medium uppercase tracking-wider">处理阶段</span>
            {isRunning && (
              <Badge className="bg-emerald-500/15 border-emerald-500/25 text-emerald-400 text-[9px] px-1.5 py-0 animate-pulse">
                运行中
              </Badge>
            )}
          </div>

          <div className="space-y-0.5">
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
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.2 }}
              className="mt-3 p-3 rounded-lg border border-emerald-500/20 bg-emerald-500/5"
            >
              <div className="text-[10px] text-emerald-400 font-semibold mb-2">
                执行摘要
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: '原始', value: pipelineResult.summary.rawCount, color: 'text-blue-400' },
                  { label: '解析', value: pipelineResult.summary.parsedCount, color: 'text-cyan-400' },
                  { label: '规范化', value: pipelineResult.summary.normalizedCount, color: 'text-violet-400' },
                  { label: '入库', value: pipelineResult.summary.savedCount, color: 'text-emerald-400' },
                  { label: '跳过', value: pipelineResult.summary.skippedCount, color: 'text-yellow-400' },
                  { label: '错误', value: pipelineResult.summary.errorCount, color: 'text-red-400' },
                ].map((item) => (
                  <div key={item.label} className="text-center">
                    <div className={`text-sm font-bold ${item.color}`}>{item.value}</div>
                    <div className="text-[9px] text-gray-500">{item.label}</div>
                  </div>
                ))}
              </div>
              <div className="mt-2 text-[9px] text-gray-500 text-center">
                总耗时 {(pipelineResult.pipelineRun.elapsedMs / 1000).toFixed(1)}s
              </div>
            </motion.div>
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
