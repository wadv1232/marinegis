'use client';

import { useState, useEffect, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Play, RefreshCw, Loader2, CheckCircle2, XCircle, Clock,
  FileText, Zap, ChevronRight, History, Database, Layers, Globe,
  Download, Circle, ArrowLeft, ExternalLink, MapPin,
} from 'lucide-react';

// Dynamic import for map (requires browser APIs)
const MaritimeMiniMap = dynamic(
  () => import('@/components/maritime/MaritimeMiniMap').then((m) => ({ default: m.default })),
  { ssr: false },
);
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';
import type {
  PipelineStageResult,
  PipelineRunResult,
  PipelineHistoryItem,
} from '@/components/maritime/PipelinePanel';
import {
  StageDetailPanel,
  type PipelineRunDetail,
} from '@/components/maritime/StageDetailPanel';

// ─── Notice item type for map ────────────────────────────────────────

type NoticeMapItem = {
  id: string;
  title: string;
  latitude: number;
  longitude: number;
  severity: string;
  noticeType: string;
  sourceName: string;
  country?: string;
  seaArea?: string;
};

// ─── Constants ──────────────────────────────────────────────────────

const SOURCE_TYPES = [
  { value: 'web_search', label: '网络搜索', icon: Globe },
  { value: 'echart_cn', label: '电子海图 (echart.cn)', icon: Layers },
  { value: 'noaa', label: 'NOAA', icon: Globe },
  { value: 'pdf_list', label: 'PDF 列表', icon: FileText },
  { value: 'api', label: 'API 接口', icon: Database },
] as const;

const PARSER_TYPES = [
  { value: 'nga_chart_cor', label: 'NGA 海图改正' },
  { value: 'nmsa_notice', label: '海事通告通用' },
  { value: 'nav_warning', label: '航行警告' },
  { value: 'weather_warning', label: '气象警告' },
] as const;

const EMPTY_STAGES: PipelineStageResult[] = [
  { id: 'acquire', label: 'ACQUIRE', description: '采集数据', status: 'pending' },
  { id: 'store_raw', label: 'STORE', description: '原始入库', status: 'pending' },
  { id: 'parse', label: 'PARSE', description: '解析提取', status: 'pending' },
  { id: 'normalize', label: 'NORMALIZE', description: '规范化', status: 'pending' },
  { id: 'store', label: 'STORE', description: '入库', status: 'pending' },
  { id: 'done', label: 'DONE', description: '完成', status: 'pending' },
];

// ─── Stage Flow Icon Map ────────────────────────────────────────────

const STAGE_ICONS: Record<string, typeof Globe> = {
  acquire: Download,
  store_raw: Database,
  parse: FileText,
  normalize: Layers,
  store: Database,
  done: CheckCircle2,
};

// ─── Running Progress Indicator ─────────────────────────────────────

function RunningIndicator() {
  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      className="absolute top-4 left-1/2 -translate-x-1/2 z-10"
    >
      <div className="flex items-center gap-3 px-4 py-2.5 rounded-xl bg-[#132f4c]/95 border border-emerald-500/30 backdrop-blur-md shadow-lg shadow-emerald-500/10">
        <Loader2 className="h-4 w-4 text-emerald-400 animate-spin" />
        <span className="text-xs font-medium text-emerald-300">管道执行中...</span>
        <div className="flex gap-0.5">
          {[0, 1, 2].map((i) => (
            <motion.div
              key={i}
              className="w-1 h-3 bg-emerald-400 rounded-full"
              animate={{ scaleY: [1, 1.8, 1], opacity: [0.4, 1, 0.4] }}
              transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.15, ease: 'easeInOut' }}
            />
          ))}
        </div>
      </div>
    </motion.div>
  );
}

// ─── Horizontal Stage Flow ──────────────────────────────────────────

function StageFlow({
  stages,
  selectedStageId,
  onSelectStage,
}: {
  stages: PipelineStageResult[];
  selectedStageId: string | null;
  onSelectStage: (id: string) => void;
}) {
  const completedCount = stages.filter(
    (s) => s.status === 'done' || s.status === 'skipped'
  ).length;
  const progress = stages.length > 0 ? (completedCount / stages.length) * 100 : 0;
  const hasError = stages.some((s) => s.status === 'error');
  const isRunning = stages.some((s) => s.status === 'running');

  return (
    <div className="space-y-4">
      {/* Progress bar */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-xs text-slate-400 font-medium">管道进度</span>
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            {completedCount}/{stages.length}
          </span>
        </div>
        <div className="h-2 bg-[#132f4c] rounded-full overflow-hidden border border-slate-700/30">
          <motion.div
            className={`h-full rounded-full ${
              hasError
                ? 'bg-red-500'
                : isRunning
                  ? 'bg-gradient-to-r from-emerald-500 to-cyan-400'
                  : progress === 100
                    ? 'bg-emerald-500'
                    : 'bg-slate-600'
            }`}
            initial={{ width: 0 }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.6, ease: 'easeOut' }}
          />
        </div>
      </div>

      {/* Horizontal stages */}
      <div className="flex items-stretch gap-0 overflow-x-auto pb-2">
        {stages.map((stage, index) => {
          const Icon = STAGE_ICONS[stage.id] || Circle;
          const isLast = index === stages.length - 1;
          const isSelected = selectedStageId === stage.id;

          const statusColor = (() => {
            switch (stage.status) {
              case 'running': return 'text-amber-400 animate-pulse';
              case 'done': return 'text-emerald-400';
              case 'error': return 'text-red-400';
              case 'skipped': return 'text-amber-400';
              default: return 'text-slate-500';
            }
          })();

          const ringClass = (() => {
            switch (stage.status) {
              case 'running': return 'border-amber-500/50 bg-amber-500/10';
              case 'done': return 'border-emerald-500/30 bg-emerald-500/10';
              case 'error': return 'border-red-500/30 bg-red-500/10';
              case 'skipped': return 'border-amber-500/30 bg-amber-500/10';
              default: return 'border-slate-600/50 bg-[#0a1929]/60';
            }
          })();

          return (
            <div key={stage.id} className="flex items-stretch flex-shrink-0">
              {/* Stage node */}
              <motion.div
                onClick={() => onSelectStage(stage.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectStage(stage.id);
                  }
                }}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                role="button"
                tabIndex={0}
                className={`
                  flex flex-col items-center gap-2 px-4 py-3 rounded-xl transition-all duration-200 outline-none cursor-pointer
                  focus-visible:ring-2 focus-visible:ring-emerald-500/50 min-w-[80px]
                  ${isSelected
                    ? 'bg-[#132f4c] border border-emerald-500/30 shadow-lg shadow-emerald-500/5'
                    : 'bg-[#0f2744]/60 border border-transparent hover:border-slate-700/40'
                  }
                `}
                aria-label={`${stage.label}: ${stage.description}`}
              >
                {/* Icon circle */}
                <div className={`
                  w-10 h-10 rounded-full flex items-center justify-center border-2 transition-all duration-300
                  ${ringClass}
                `}>
                  {stage.status === 'running' ? (
                    <Loader2 className={`h-5 w-5 ${statusColor} animate-spin`} />
                  ) : stage.status === 'done' ? (
                    <CheckCircle2 className={`h-5 w-5 ${statusColor}`} />
                  ) : stage.status === 'error' ? (
                    <XCircle className={`h-5 w-5 ${statusColor}`} />
                  ) : (
                    <Icon className={`h-5 w-5 ${statusColor}`} />
                  )}
                </div>

                {/* Label */}
                <span className={`text-[10px] font-semibold tracking-wide ${
                  isSelected ? 'text-slate-200' : 'text-slate-500'
                }`}>
                  {stage.label}
                </span>

                {/* Description */}
                <span className={`text-[9px] ${
                  isSelected ? 'text-slate-400' : 'text-slate-600'
                }`}>
                  {stage.description}
                </span>

                {/* Item count */}
                {stage.itemCount !== undefined && stage.itemCount > 0 && (
                  <span className="text-[9px] text-emerald-400/80 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">
                    {stage.itemCount} 项
                  </span>
                )}
              </motion.div>

              {/* Connector arrow */}
              {!isLast && (
                <div className="flex items-center px-1 self-center">
                  <ChevronRight className={`h-4 w-4 ${
                    stages[index + 1]?.status === 'done' || stages[index + 1]?.status === 'running'
                      ? 'text-emerald-500/60'
                      : 'text-slate-700/40'
                  }`} />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Pipeline Config Form (Left Panel) ──────────────────────────────

function PipelineConfigForm({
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
  const [sourceType, setSourceType] = useState('web_search');
  const [sourceName, setSourceName] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [parserType, setParserType] = useState('nga_chart_cor');
  const [useSampleData, setUseSampleData] = useState(true);

  const handleRun = () => {
    if (isRunning) return;
    onRun({
      sourceType,
      sourceUrl: sourceUrl.trim(),
      sourceName: sourceName.trim() || 'Data Pipeline',
      parserType,
      useSampleData,
    });
  };

  const selectedSource = SOURCE_TYPES.find((s) => s.value === sourceType);
  const SourceIcon = selectedSource?.icon || Globe;

  return (
    <div className="space-y-4">
      {/* Source Type */}
      <div className="space-y-2">
        <Label className="text-xs text-slate-400 font-medium">数据源类型</Label>
        <Select value={sourceType} onValueChange={setSourceType} disabled={isRunning}>
          <SelectTrigger className="w-full h-9 bg-[#132f4c] border-slate-700/40 text-slate-200 text-xs focus:border-emerald-500/40 focus:ring-emerald-500/20">
            <div className="flex items-center gap-2">
              <SourceIcon className="h-3.5 w-3.5 text-slate-400" />
              <SelectValue placeholder="选择数据源" />
            </div>
          </SelectTrigger>
          <SelectContent className="bg-[#132f4c] border-slate-700/40">
            {SOURCE_TYPES.map((type) => (
              <SelectItem
                key={type.value}
                value={type.value}
                className="text-xs text-slate-300 focus:bg-emerald-500/10 focus:text-emerald-300"
              >
                <div className="flex items-center gap-2">
                  <type.icon className="h-3.5 w-3.5 text-slate-400" />
                  {type.label}
                </div>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Source Name */}
      <div className="space-y-2">
        <Label htmlFor="pipeline-source-name" className="text-xs text-slate-400 font-medium">来源名称</Label>
        <Input
          id="pipeline-source-name"
          value={sourceName}
          onChange={(e) => setSourceName(e.target.value)}
          placeholder="输入来源名称"
          disabled={isRunning}
          className="h-9 bg-[#132f4c] border-slate-700/40 text-slate-200 text-xs placeholder:text-slate-600 focus:border-emerald-500/40 focus:ring-emerald-500/20"
        />
      </div>

      {/* Source URL */}
      <div className="space-y-2">
        <Label htmlFor="pipeline-source-url" className="text-xs text-slate-400 font-medium">
          来源地址 <span className="text-slate-600">(可选)</span>
        </Label>
        <Input
          id="pipeline-source-url"
          value={sourceUrl}
          onChange={(e) => setSourceUrl(e.target.value)}
          placeholder="https://example.com/data"
          disabled={isRunning || useSampleData}
          className="h-9 bg-[#132f4c] border-slate-700/40 text-slate-200 text-xs placeholder:text-slate-600 focus:border-emerald-500/40 focus:ring-emerald-500/20 disabled:opacity-50"
        />
      </div>

      {/* Parser Type */}
      <div className="space-y-2">
        <Label className="text-xs text-slate-400 font-medium">解析器类型</Label>
        <Select value={parserType} onValueChange={setParserType} disabled={isRunning}>
          <SelectTrigger className="w-full h-9 bg-[#132f4c] border-slate-700/40 text-slate-200 text-xs focus:border-emerald-500/40 focus:ring-emerald-500/20">
            <FileText className="h-3.5 w-3.5 text-slate-400 mr-2" />
            <SelectValue placeholder="选择解析器" />
          </SelectTrigger>
          <SelectContent className="bg-[#132f4c] border-slate-700/40">
            {PARSER_TYPES.map((type) => (
              <SelectItem
                key={type.value}
                value={type.value}
                className="text-xs text-slate-300 focus:bg-emerald-500/10 focus:text-emerald-300"
              >
                {type.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Use Sample Data */}
      <div className="flex items-center justify-between py-1">
        <div className="flex items-center gap-2">
          <Zap className="h-3.5 w-3.5 text-slate-400" />
          <Label htmlFor="sample-data-switch" className="text-xs text-slate-300 font-medium cursor-pointer">
            使用示例数据
          </Label>
        </div>
        <Switch
          id="sample-data-switch"
          checked={useSampleData}
          onCheckedChange={setUseSampleData}
          disabled={isRunning}
          className="data-[state=checked]:bg-emerald-600"
        />
      </div>

      {/* Run Button */}
      <Button
        onClick={handleRun}
        disabled={isRunning}
        className={`
          w-full h-10 gap-2 text-sm font-semibold rounded-lg transition-all duration-200
          ${isRunning
            ? 'bg-emerald-600/40 text-emerald-300/70 cursor-not-allowed'
            : 'bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white shadow-lg shadow-emerald-500/20'
          }
        `}
      >
        {isRunning ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            管道执行中...
          </>
        ) : (
          <>
            <Play className="h-4 w-4 fill-current" />
            运行管道
          </>
        )}
      </Button>

      {useSampleData && !sourceUrl.trim() && !isRunning && (
        <p className="text-[10px] text-slate-600 text-center flex items-center justify-center gap-1">
          <Zap className="h-2.5 w-2.5" />
          将使用内置示例数据快速体验管道
        </p>
      )}
    </div>
  );
}

// ─── History List (Left Panel) ──────────────────────────────────────

function HistoryList({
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
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <History className="h-3.5 w-3.5 text-slate-400" />
          <span className="text-xs font-semibold text-slate-300">执行历史</span>
        </div>
        <Badge variant="outline" className="text-[10px] h-5 px-2 bg-[#132f4c] text-slate-400 border-slate-700/40">
          {history.length} 次
        </Badge>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="p-3 rounded-lg border border-slate-700/30 bg-[#132f4c]/50 space-y-2">
              <div className="flex items-center justify-between">
                <Skeleton className="h-3.5 w-28 rounded" />
                <Skeleton className="h-5 w-10 rounded-md" />
              </div>
              <Skeleton className="h-2.5 w-full rounded" />
            </div>
          ))}
        </div>
      ) : history.length === 0 ? (
        <div className="text-center py-8">
          <div className="h-10 w-10 rounded-full bg-[#132f4c] flex items-center justify-center mx-auto mb-2.5 border border-slate-700/30">
            <History className="h-5 w-5 text-slate-600" />
          </div>
          <p className="text-xs text-slate-500 mb-1">暂无执行记录</p>
          <p className="text-[10px] text-slate-600">点击「运行管道」开始数据采集</p>
        </div>
      ) : (
        <ScrollArea className="max-h-72">
          <div className="space-y-1.5 pr-1">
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
                className={`
                  w-full text-left px-3 py-2.5 rounded-lg border transition-all duration-200 outline-none cursor-pointer
                  focus-visible:ring-2 focus-visible:ring-emerald-500/50
                  ${selectedRunId === run.id
                    ? 'bg-emerald-500/10 border-emerald-500/25 shadow-sm shadow-emerald-500/5'
                    : 'bg-[#0f2744]/60 border-slate-700/30 hover:border-slate-600/60 hover:bg-[#0f2744]'
                  }
                `}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-medium text-slate-300 truncate max-w-[160px]">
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
                <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
                  <span className="flex items-center gap-0.5">
                    <Clock className="h-2.5 w-2.5" />{formatTime(run.createdAt)}
                  </span>
                  <span className="text-slate-700">·</span>
                  <span>{run.savedCount} 入库</span>
                  <span className="text-slate-700">·</span>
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

// ─── Execution Summary ──────────────────────────────────────────────

function ExecutionSummary({ result }: { result: PipelineRunResult }) {
  const success = result.success;
  const summary = result.summary;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.2 }}
      className="p-4 rounded-xl border border-slate-700/30 bg-[#0f2744]"
    >
      <div className="flex items-center gap-2 mb-3">
        <CheckCircle2 className={`h-4 w-4 ${success ? 'text-emerald-400' : 'text-red-400'}`} />
        <span className={`text-xs font-semibold ${success ? 'text-emerald-400' : 'text-red-400'}`}>
          执行摘要
        </span>
        {!success && result.errors.length > 0 && (
          <Badge variant="outline" className="text-[9px] h-4 px-1.5 bg-red-500/10 border-red-500/25 text-red-400 ml-auto">
            {result.errors.length} 错误
          </Badge>
        )}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {[
          { label: '原始', value: summary.rawCount, color: 'text-blue-400', bg: 'bg-blue-500/5' },
          { label: '解析', value: summary.parsedCount, color: 'text-cyan-400', bg: 'bg-cyan-500/5' },
          { label: '规范化', value: summary.normalizedCount, color: 'text-violet-400', bg: 'bg-violet-500/5' },
          { label: '入库', value: summary.savedCount, color: 'text-emerald-400', bg: 'bg-emerald-500/5' },
          { label: '跳过', value: summary.skippedCount, color: 'text-amber-400', bg: 'bg-amber-500/5' },
          { label: '错误', value: summary.errorCount, color: 'text-red-400', bg: 'bg-red-500/5' },
        ].map((item) => (
          <div key={item.label} className={`text-center p-2.5 rounded-lg ${item.bg}`}>
            <div className={`text-sm font-bold tabular-nums ${item.color}`}>{item.value}</div>
            <div className="text-[10px] text-slate-500">{item.label}</div>
          </div>
        ))}
      </div>
      <div className="mt-2 flex items-center justify-center gap-1.5 text-[10px] text-slate-500">
        <Clock className="h-2.5 w-2.5" />
        总耗时 {(result.pipelineRun.elapsedMs / 1000).toFixed(1)}s
      </div>
    </motion.div>
  );
}

// ─── Empty State for Right Panel ────────────────────────────────────

function EmptyRightPanel() {
  return (
    <div className="flex-1 flex flex-col items-center justify-center text-center px-6">
      <div className="relative mb-5">
        <div className="h-16 w-16 rounded-2xl bg-[#132f4c] flex items-center justify-center border border-slate-700/30">
          <Zap className="h-8 w-8 text-slate-600" />
        </div>
        <div className="absolute -bottom-1 -right-1 h-6 w-6 rounded-full bg-[#0f2744] border border-slate-700/50 flex items-center justify-center">
          <ChevronRight className="h-3 w-3 text-slate-600" />
        </div>
      </div>
      <h3 className="text-sm font-semibold text-slate-300 mb-1">配置并运行管道</h3>
      <p className="text-xs text-slate-500 leading-relaxed max-w-[280px]">
        在左侧面板配置数据源和解析器，然后点击「运行管道」按钮开始 ETL 数据采集流程。
      </p>
      <div className="flex items-center gap-3 mt-6 text-[10px] text-slate-600">
        {['采集', '存储', '解析', '规范化', '入库', '完成'].map((label, i, arr) => (
          <div key={label} className="flex items-center gap-3">
            <span className="text-slate-500">{label}</span>
            {i < arr.length - 1 && <ArrowLeft className="h-3 w-3 rotate-180 text-slate-700" />}
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Main PipelineView ──────────────────────────────────────────────

export default function PipelineView() {
  // Pipeline state
  const [isPipelineRunning, setIsPipelineRunning] = useState(false);
  const [pipelineStages, setPipelineStages] = useState<PipelineStageResult[]>(EMPTY_STAGES);
  const [pipelineResult, setPipelineResult] = useState<PipelineRunResult | null>(null);
  const [pipelineHistory, setPipelineHistory] = useState<PipelineHistoryItem[]>([]);
  const [selectedStageId, setSelectedStageId] = useState<string | null>(null);
  const [selectedHistoryRunId, setSelectedHistoryRunId] = useState<string | null>(null);
  const [pipelineRunDetail, setPipelineRunDetail] = useState<PipelineRunDetail | null>(null);
  const [isHistoryLoading, setIsHistoryLoading] = useState(true);

  // Map data state
  const [pipelineNoticeItems, setPipelineNoticeItems] = useState<NoticeMapItem[]>([]);
  const [isMapLoading, setIsMapLoading] = useState(false);

  // ── Data Fetching ──────────────────────────────────────────
  const fetchPipelineHistory = useCallback(async () => {
    setIsHistoryLoading(true);
    try {
      const res = await fetch('/api/maritime/pipeline?limit=15');
      if (res.ok) {
        const data = await res.json();
        setPipelineHistory(data.runs || []);
      }
    } catch {
      // silent
    } finally {
      setIsHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPipelineHistory();
  }, [fetchPipelineHistory]);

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
    setSelectedStageId('acquire');
    setSelectedHistoryRunId(null);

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
          duration: 5000,
        });
      } else {
        toast.error(`管道执行出错: ${data.errors?.[0] || '未知错误'}`);
      }

      fetchPipelineHistory();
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
    setSelectedStageId('done');
    setPipelineResult(null);
    setPipelineNoticeItems([]);

    try {
      const res = await fetch(`/api/maritime/pipeline/${runId}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.run) {
          setPipelineRunDetail(data.run as PipelineRunDetail);
          // Fetch notices for this history run to display on the map
          fetchNoticesForMap(runId);
        }
      }
    } catch {
      // silent
    }
  }, [fetchNoticesForMap]);

  // ── Fetch notices for map after successful pipeline run ────
  const fetchNoticesForMap = useCallback((runId?: string) => {
    setIsMapLoading(true);
    const url = runId
      ? `/api/maritime/notices?limit=200&runId=${runId}`
      : '/api/maritime/notices?limit=200';
    fetch(url)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.notices) {
          setPipelineNoticeItems(
            data.notices
              .filter(
                (n: any) =>
                  n.latitude !== null &&
                  n.longitude !== null &&
                  n.status === 'active',
              )
              .map((n: any) => ({
                id: n.id,
                title: n.title,
                latitude: n.latitude,
                longitude: n.longitude,
                severity: n.severity,
                noticeType: n.noticeType,
                sourceName: n.sourceName,
                country: n.country,
                seaArea: n.seaArea,
              })),
          );
        } else {
          setPipelineNoticeItems([]);
        }
      })
      .catch(() => {
        setPipelineNoticeItems([]);
      })
      .finally(() => {
        setIsMapLoading(false);
      });
  }, []);

  // Fetch notices when pipeline result is successful
  useEffect(() => {
    if (pipelineResult?.success) {
      fetchNoticesForMap();
    }
  }, [pipelineResult, fetchNoticesForMap]);

  // ── Stage selection ─────────────────────────────────────────
  const handleSelectStage = useCallback((stageId: string) => {
    setSelectedStageId(stageId);
    // Clear history run detail when selecting a live stage
    setPipelineRunDetail(null);
    setSelectedHistoryRunId(null);
  }, []);

  // ── Refresh history ─────────────────────────────────────────
  const handleRefresh = useCallback(() => {
    fetchPipelineHistory();
  }, [fetchPipelineHistory]);

  // Determine right panel content
  const hasResult = pipelineResult !== null || pipelineRunDetail !== null;

  return (
    <div className="flex-1 flex h-full bg-[#0a1929] overflow-hidden">
      {/* ── Left Panel: Config + History ────────────────── */}
      <div className="w-[320px] shrink-0 flex flex-col border-r border-slate-700/40 bg-[#0f2744] hidden md:flex">
        {/* Left panel header */}
        <div className="shrink-0 px-4 py-3 border-b border-slate-700/40">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-emerald-500/20 to-cyan-500/20 flex items-center justify-center border border-emerald-500/20">
                <Zap className="h-4 w-4 text-emerald-400" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-100">管道配置</h2>
                <p className="text-[10px] text-slate-500">配置数据源并运行</p>
              </div>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={handleRefresh}
              disabled={isHistoryLoading}
              className="text-slate-500 hover:text-slate-300 hover:bg-[#132f4c] h-7 w-7 rounded-lg"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isHistoryLoading ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        </div>

        <ScrollArea className="flex-1">
          <div className="p-4 space-y-5">
            {/* Config Form */}
            <PipelineConfigForm isRunning={isPipelineRunning} onRun={handleRunPipeline} />

            <Separator className="bg-slate-700/30" />

            {/* History */}
            <HistoryList
              history={pipelineHistory}
              selectedRunId={selectedHistoryRunId}
              onSelectRun={handleSelectHistoryRun}
              isLoading={isHistoryLoading}
            />
          </div>
        </ScrollArea>
      </div>

      {/* ── Right Panel: Stage Viz + Details ─────────────── */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#0a1929]">
        {/* Running indicator overlay */}
        <AnimatePresence>
          {isPipelineRunning && <RunningIndicator />}
        </AnimatePresence>

        {/* Stage Flow (always visible) */}
        <div className="shrink-0 px-6 pt-5 pb-4 border-b border-slate-700/30">
          <StageFlow
            stages={pipelineStages}
            selectedStageId={selectedStageId}
            onSelectStage={handleSelectStage}
          />
        </div>

        {/* Stage Detail / Summary / Empty */}
        <div className="flex-1 overflow-hidden">
          <AnimatePresence mode="wait">
            {!hasResult && !selectedStageId ? (
              <motion.div
                key="empty"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="h-full"
              >
                <EmptyRightPanel />
              </motion.div>
            ) : (
              <motion.div
                key={selectedStageId || 'result'}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.25 }}
                className="h-full"
              >
                {/* Execution Summary (when result exists and done is selected) */}
                {pipelineResult && selectedStageId === 'done' && !isPipelineRunning && (
                  <div className="p-6 space-y-4">
                    <ExecutionSummary result={pipelineResult} />

                    {/* Result Map */}
                    {isMapLoading ? (
                      <div className="relative h-[250px] rounded-xl overflow-hidden border border-slate-700/30 bg-[#0f2744]">
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
                          <Loader2 className="h-5 w-5 text-slate-500 animate-spin" />
                          <span className="text-xs text-slate-500">加载地图数据...</span>
                        </div>
                      </div>
                    ) : pipelineNoticeItems.length > 0 ? (
                      <div>
                        <div className="relative h-[250px] rounded-xl overflow-hidden border border-slate-700/30">
                          <MaritimeMiniMap
                            items={pipelineNoticeItems}
                            className="w-full h-full"
                            showLegend={true}
                            fitBounds={true}
                          />
                          <div className="absolute top-3 left-3 z-[1000] bg-[#0a1929]/80 backdrop-blur-sm border border-slate-700/50 rounded-lg px-2.5 py-1.5 text-[10px] text-slate-300">
                            {pipelineNoticeItems.length} 个采集结果
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          className="mt-2 w-full h-8 text-xs text-slate-400 hover:text-emerald-400 hover:bg-emerald-500/10 gap-1.5 rounded-lg"
                          onClick={() => {
                            // Dispatch custom event to switch to map view
                            window.dispatchEvent(new CustomEvent('maritime:navigate', { detail: 'map' }));
                          }}
                        >
                          <MapPin className="h-3 w-3" />
                          查看完整地图
                          <ExternalLink className="h-2.5 w-2.5" />
                        </Button>
                      </div>
                    ) : (
                      <div className="relative h-[250px] rounded-xl overflow-hidden border border-slate-700/30 bg-[#0f2744]">
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
                          <MapPin className="h-6 w-6 text-slate-600" />
                          <span className="text-xs text-slate-500">暂无地图数据</span>
                          <span className="text-[10px] text-slate-600">采集的通告无有效坐标信息</span>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Result Map for history runs */}
                {pipelineRunDetail && selectedStageId === 'done' && !pipelineResult && (
                  <div className="p-6 space-y-4">
                    {isMapLoading ? (
                      <div className="relative h-[250px] rounded-xl overflow-hidden border border-slate-700/30 bg-[#0f2744]">
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
                          <Loader2 className="h-5 w-5 text-slate-500 animate-spin" />
                          <span className="text-xs text-slate-500">加载地图数据...</span>
                        </div>
                      </div>
                    ) : pipelineNoticeItems.length > 0 ? (
                      <div>
                        <div className="relative h-[250px] rounded-xl overflow-hidden border border-slate-700/30">
                          <MaritimeMiniMap
                            items={pipelineNoticeItems}
                            className="w-full h-full"
                            showLegend={true}
                            fitBounds={true}
                          />
                          <div className="absolute top-3 left-3 z-[1000] bg-[#0a1929]/80 backdrop-blur-sm border border-slate-700/50 rounded-lg px-2.5 py-1.5 text-[10px] text-slate-300">
                            {pipelineNoticeItems.length} 个采集结果
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          className="mt-2 w-full h-8 text-xs text-slate-400 hover:text-emerald-400 hover:bg-emerald-500/10 gap-1.5 rounded-lg"
                          onClick={() => {
                            window.dispatchEvent(new CustomEvent('maritime:navigate', { detail: 'map' }));
                          }}
                        >
                          <MapPin className="h-3 w-3" />
                          查看完整地图
                          <ExternalLink className="h-2.5 w-2.5" />
                        </Button>
                      </div>
                    ) : (
                      <div className="relative h-[250px] rounded-xl overflow-hidden border border-slate-700/30 bg-[#0f2744]">
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
                          <MapPin className="h-6 w-6 text-slate-600" />
                          <span className="text-xs text-slate-500">暂无地图数据</span>
                          <span className="text-[10px] text-slate-600">采集的通告无有效坐标信息</span>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Stage Detail Panel */}
                <StageDetailPanel
                  selectedStageId={pipelineResult && selectedStageId === 'done' && !isPipelineRunning ? null : selectedStageId}
                  stages={pipelineStages}
                  pipelineResult={pipelineResult}
                  pipelineRunDetail={pipelineRunDetail}
                  noticeProvenance={null}
                  onClose={() => setSelectedStageId(null)}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* ── Mobile Config Sheet (shown below on small screens) ── */}
      <div className="md:hidden flex-1 flex flex-col">
        <MobilePipelineView
          isPipelineRunning={isPipelineRunning}
          stages={pipelineStages}
          selectedStageId={selectedStageId}
          onSelectStage={handleSelectStage}
          pipelineResult={pipelineResult}
          pipelineRunDetail={pipelineRunDetail}
          onRunPipeline={handleRunPipeline}
          history={pipelineHistory}
          selectedHistoryRunId={selectedHistoryRunId}
          onSelectHistoryRun={handleSelectHistoryRun}
          isHistoryLoading={isHistoryLoading}
          onRefresh={handleRefresh}
          pipelineNoticeItems={pipelineNoticeItems}
          isMapLoading={isMapLoading}
        />
      </div>
    </div>
  );
}

// ─── Mobile Pipeline View (simplified for small screens) ────────────

function MobilePipelineView({
  isPipelineRunning,
  stages,
  selectedStageId,
  onSelectStage,
  pipelineResult,
  pipelineRunDetail,
  onRunPipeline,
  history,
  selectedHistoryRunId,
  onSelectHistoryRun,
  isHistoryLoading,
  onRefresh,
  pipelineNoticeItems,
  isMapLoading,
}: {
  isPipelineRunning: boolean;
  stages: PipelineStageResult[];
  selectedStageId: string | null;
  onSelectStage: (id: string) => void;
  pipelineResult: PipelineRunResult | null;
  pipelineRunDetail: PipelineRunDetail | null;
  onRunPipeline: (config: {
    sourceType: string;
    sourceUrl: string;
    sourceName: string;
    parserType: string;
    useSampleData: boolean;
  }) => void;
  history: PipelineHistoryItem[];
  selectedHistoryRunId: string | null;
  onSelectHistoryRun: (runId: string) => void;
  isHistoryLoading: boolean;
  onRefresh: () => void;
  pipelineNoticeItems: NoticeMapItem[];
  isMapLoading: boolean;
}) {
  const [showConfig, setShowConfig] = useState(false);
  const hasResult = pipelineResult !== null || pipelineRunDetail !== null;

  return (
    <div className="flex flex-col h-full">
      {/* Running indicator */}
      <AnimatePresence>
        {isPipelineRunning && <RunningIndicator />}
      </AnimatePresence>

      {/* Stage flow - horizontal scroll */}
      <div className="shrink-0 px-4 pt-4 pb-3 border-b border-slate-700/30">
        <StageFlow stages={stages} selectedStageId={selectedStageId} onSelectStage={onSelectStage} />
      </div>

      {/* Config toggle + refresh */}
      <div className="shrink-0 px-4 py-2 flex items-center justify-between border-b border-slate-700/20">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setShowConfig(!showConfig)}
          className="text-xs text-slate-400 hover:text-slate-200 hover:bg-[#132f4c] gap-1.5 h-8 rounded-lg"
        >
          <Zap className="h-3.5 w-3.5" />
          {showConfig ? '隐藏配置' : '管道配置'}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={onRefresh}
          disabled={isHistoryLoading}
          className="text-slate-500 hover:text-slate-300 hover:bg-[#132f4c] h-7 w-7 rounded-lg"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isHistoryLoading ? 'animate-spin' : ''}`} />
        </Button>
      </div>

      <ScrollArea className="flex-1">
        {/* Config panel (collapsible) */}
        <AnimatePresence>
          {showConfig && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div className="p-4 border-b border-slate-700/30 bg-[#0f2744]/50">
                <PipelineConfigForm isRunning={isPipelineRunning} onRun={onRunPipeline} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Summary + Map */}
        {pipelineResult && selectedStageId === 'done' && !isPipelineRunning && (
          <div className="p-4 space-y-4">
            <ExecutionSummary result={pipelineResult} />

            {/* Result Map (mobile) */}
            {isMapLoading ? (
              <div className="relative h-[250px] rounded-xl overflow-hidden border border-slate-700/30 bg-[#0f2744]">
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
                  <Loader2 className="h-5 w-5 text-slate-500 animate-spin" />
                  <span className="text-xs text-slate-500">加载地图数据...</span>
                </div>
              </div>
            ) : pipelineNoticeItems.length > 0 ? (
              <div>
                <div className="relative h-[250px] rounded-xl overflow-hidden border border-slate-700/30">
                  <MaritimeMiniMap
                    items={pipelineNoticeItems}
                    className="w-full h-full"
                    showLegend={true}
                    fitBounds={true}
                  />
                  <div className="absolute top-3 left-3 z-[1000] bg-[#0a1929]/80 backdrop-blur-sm border border-slate-700/50 rounded-lg px-2.5 py-1.5 text-[10px] text-slate-300">
                    {pipelineNoticeItems.length} 个采集结果
                  </div>
                </div>
                <Button
                  variant="ghost"
                  className="mt-2 w-full h-8 text-xs text-slate-400 hover:text-emerald-400 hover:bg-emerald-500/10 gap-1.5 rounded-lg"
                  onClick={() => {
                    window.dispatchEvent(new CustomEvent('maritime:navigate', { detail: 'map' }));
                  }}
                >
                  <MapPin className="h-3 w-3" />
                  查看完整地图
                  <ExternalLink className="h-2.5 w-2.5" />
                </Button>
              </div>
            ) : (
              <div className="relative h-[250px] rounded-xl overflow-hidden border border-slate-700/30 bg-[#0f2744]">
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
                  <MapPin className="h-6 w-6 text-slate-600" />
                  <span className="text-xs text-slate-500">暂无地图数据</span>
                  <span className="text-[10px] text-slate-600">采集的通告无有效坐标信息</span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Map for history runs (mobile) */}
        {pipelineRunDetail && selectedStageId === 'done' && !pipelineResult && (
          <div className="p-4 space-y-4">
            {isMapLoading ? (
              <div className="relative h-[250px] rounded-xl overflow-hidden border border-slate-700/30 bg-[#0f2744]">
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
                  <Loader2 className="h-5 w-5 text-slate-500 animate-spin" />
                  <span className="text-xs text-slate-500">加载地图数据...</span>
                </div>
              </div>
            ) : pipelineNoticeItems.length > 0 ? (
              <div>
                <div className="relative h-[250px] rounded-xl overflow-hidden border border-slate-700/30">
                  <MaritimeMiniMap
                    items={pipelineNoticeItems}
                    className="w-full h-full"
                    showLegend={true}
                    fitBounds={true}
                  />
                  <div className="absolute top-3 left-3 z-[1000] bg-[#0a1929]/80 backdrop-blur-sm border border-slate-700/50 rounded-lg px-2.5 py-1.5 text-[10px] text-slate-300">
                    {pipelineNoticeItems.length} 个采集结果
                  </div>
                </div>
                <Button
                  variant="ghost"
                  className="mt-2 w-full h-8 text-xs text-slate-400 hover:text-emerald-400 hover:bg-emerald-500/10 gap-1.5 rounded-lg"
                  onClick={() => {
                    window.dispatchEvent(new CustomEvent('maritime:navigate', { detail: 'map' }));
                  }}
                >
                  <MapPin className="h-3 w-3" />
                  查看完整地图
                  <ExternalLink className="h-2.5 w-2.5" />
                </Button>
              </div>
            ) : (
              <div className="relative h-[250px] rounded-xl overflow-hidden border border-slate-700/30 bg-[#0f2744]">
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
                  <MapPin className="h-6 w-6 text-slate-600" />
                  <span className="text-xs text-slate-500">暂无地图数据</span>
                  <span className="text-[10px] text-slate-600">采集的通告无有效坐标信息</span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Stage detail */}
        {selectedStageId && !(pipelineResult && selectedStageId === 'done' && !isPipelineRunning) && (
          <StageDetailPanel
            selectedStageId={selectedStageId}
            stages={stages}
            pipelineResult={pipelineResult}
            pipelineRunDetail={pipelineRunDetail}
            noticeProvenance={null}
            onClose={() => onSelectStage('done')}
          />
        )}

        {/* History */}
        <div className="p-4">
          <HistoryList
            history={history}
            selectedRunId={selectedHistoryRunId}
            onSelectRun={onSelectHistoryRun}
            isLoading={isHistoryLoading}
          />
        </div>

        {/* Empty state */}
        {!hasResult && !selectedStageId && !showConfig && (
          <div className="py-10">
            <EmptyRightPanel />
          </div>
        )}
      </ScrollArea>
    </div>
  );
}
