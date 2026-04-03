'use client';

import { useMemo } from 'react';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Download, Database, FileText, Layers, CheckCircle2,
  Globe, Clock, MapPin, AlertTriangle, ExternalLink,
  Shield, Hash, Activity, FileCode, ChevronRight,
  BarChart3, Eye, X, XCircle, SkipForward, ArrowRight,
  Info,
} from 'lucide-react';
import type { PipelineStageResult } from './PipelinePanel';

// ─── Types ─────────────────────────────────────────────────────────

export interface PipelineRunDetail {
  id: string;
  sourceName: string;
  parserType: string;
  status: string;
  stage: string;
  progress: number;
  rawCount: number;
  parsedCount: number;
  normalizedCount: number;
  savedCount: number;
  skippedCount: number;
  errorCount: number;
  elapsedMs: number;
  triggeredBy: string;
  createdAt: string;
  finishedAt: string | null;
  config: Record<string, unknown>;
  errors: string[];
  rawSources: Array<{
    id: string;
    sourceUrl: string;
    sourceName: string;
    format: string;
    status: string;
    parserType: string;
    fileSize: number;
    itemCount: number;
    noticeCount: number;
    error: string | null;
    createdAt: string;
  }>;
}

export interface NoticeProvenance {
  id: string;
  title: string;
  noticeType: string;
  severity: string;
  sourceUrl: string;
  sourceName: string;
  referenceId: string;
  confidence: number;
  latitude: number | null;
  longitude: number | null;
  isVerified: boolean;
  createdAt: string;
  pipelineRunId?: string;
  parserUsed?: string;
}

interface StageDetailPanelProps {
  selectedStageId: string | null;
  stages: PipelineStageResult[];
  pipelineResult: {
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
  } | null;
  pipelineRunDetail: PipelineRunDetail | null;
  noticeProvenance: NoticeProvenance | null;
  onClose: () => void;
}

// ─── Loading Skeleton for Stage Details ────────────────────────────

function StageDetailSkeleton() {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Skeleton className="h-5 w-5 rounded-md" />
        <Skeleton className="h-4 w-24 rounded" />
      </div>
      <div className="space-y-2">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-8 w-full rounded-md" />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {[0, 1].map((i) => (
          <Skeleton key={i} className="h-20 w-full rounded-lg" />
        ))}
      </div>
    </div>
  );
}

// ─── Stage Content Renderers ───────────────────────────────────────

function AcquireDetail({
  runDetail,
  result,
}: {
  runDetail: PipelineRunDetail | null;
  result: { success: boolean; summary: { rawCount: number } } | null;
}) {
  const config = runDetail?.config || {};
  const rawSource = runDetail?.rawSources?.[0];
  const hasData = runDetail || result;

  if (!hasData) return <NoDataPlaceholder />;

  return (
    <div className="space-y-4">
      <SectionHeader icon={Download} title="采集数据" subtitle="数据获取详情" />

      {/* Source Info */}
      <div className="space-y-1.5">
        <InfoRow label="来源名称" value={runDetail?.sourceName || '-'} />
        <InfoRow
          label="来源地址"
          value={(config.sourceUrl as string) || (rawSource?.sourceUrl) || '示例数据'}
          isLink
        />
        <InfoRow label="解析器" value={(config.parserType as string) || 'nga_chart_cor'} />
        <InfoRow label="触发方式" value={runDetail?.triggeredBy === 'manual' ? '手动触发' : runDetail?.triggeredBy || '手动'} />
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-2">
        <StatCard label="获取数据量" value={result?.summary?.rawCount ?? 0} icon={FileText} color="text-blue-400" bg="bg-blue-500/5" />
        <StatCard label="文件大小" value={rawSource?.fileSize ? `${(rawSource.fileSize / 1024).toFixed(1)} KB` : '-'} icon={Database} color="text-violet-400" bg="bg-violet-500/5" />
      </div>

      {/* Raw Content Preview */}
      {rawSource && (
        <div>
          <div className="flex items-center gap-1.5 mb-1.5">
            <FileCode className="h-3 w-3 text-gray-500" />
            <span className="text-[10px] text-gray-500 font-medium">原始数据状态</span>
          </div>
          <div className="p-2.5 rounded-lg bg-gray-800/50 border border-gray-700/40">
            <div className="flex items-center gap-2 flex-wrap">
              <StatusBadge status={rawSource.status} />
              <span className="text-[9px] text-gray-500">格式: {rawSource.format}</span>
              <span className="text-[9px] text-gray-500">解析项: {rawSource.itemCount}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StoreRawDetail({
  runDetail,
}: {
  runDetail: PipelineRunDetail | null;
}) {
  const rawSource = runDetail?.rawSources?.[0];

  if (!runDetail) return <NoDataPlaceholder />;

  return (
    <div className="space-y-4">
      <SectionHeader icon={Database} title="原始入库" subtitle="原始数据存储详情" />

      <div className="space-y-1.5">
        <InfoRow label="存储记录 ID" value={rawSource?.id || '-'} mono />
        <InfoRow label="来源名称" value={rawSource?.sourceName || '-'} />
        <InfoRow label="数据格式" value={rawSource?.format || '-'} />
        <InfoRow label="解析器类型" value={rawSource?.parserType || '-'} />
        <InfoRow label="数据大小" value={rawSource?.fileSize ? `${rawSource.fileSize.toLocaleString()} 字节` : '-'} />
        <InfoRow label="存储时间" value={rawSource?.createdAt ? new Date(rawSource.createdAt).toLocaleString('zh-CN') : '-'} />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <StatCard label="解析项数" value={rawSource?.itemCount ?? 0} icon={Layers} color="text-cyan-400" bg="bg-cyan-500/5" />
        <StatCard label="通告数" value={rawSource?.noticeCount ?? 0} icon={FileText} color="text-emerald-400" bg="bg-emerald-500/5" />
      </div>
    </div>
  );
}

function ParseDetail({
  result,
}: {
  result: { summary: { parsedCount: number }; errors: string[] } | null;
}) {
  if (!result) return <NoDataPlaceholder />;

  return (
    <div className="space-y-4">
      <SectionHeader icon={FileText} title="解析提取" subtitle="结构化数据解析结果" />

      <div className="grid grid-cols-1 gap-2">
        <StatCard label="解析数据量" value={result?.summary?.parsedCount ?? 0} icon={FileText} color="text-cyan-400" bg="bg-cyan-500/5" />
      </div>

      <div>
        <div className="text-[10px] text-gray-500 mb-2 font-medium">解析说明</div>
        <div className="p-3 rounded-lg bg-gray-800/50 border border-gray-700/40 text-xs text-gray-400 leading-relaxed space-y-2">
          <p>使用 LLM + 正则表达式从原始文本中提取结构化海事通告数据。</p>
          <p>提取内容包括：标题、类型、坐标、海域、严重程度、置信度等。</p>
        </div>
      </div>

      {/* Parse Warnings */}
      {result.errors && result.errors.length > 0 && (
        <div>
          <div className="flex items-center gap-1.5 mb-1.5">
            <AlertTriangle className="h-3 w-3 text-amber-400" />
            <span className="text-[10px] text-amber-400/80 font-medium">解析警告 ({result.errors.length})</span>
          </div>
          <ScrollArea className="max-h-32">
            <div className="space-y-1">
              {result.errors.slice(0, 10).map((err, i) => (
                <div key={i} className="flex items-start gap-1.5 p-2 rounded-md bg-amber-500/5 border border-amber-500/10">
                  <AlertTriangle className="h-3 w-3 text-amber-400 shrink-0 mt-0.5" />
                  <span className="text-[10px] text-amber-300/80">{err}</span>
                </div>
              ))}
            </div>
          </ScrollArea>
        </div>
      )}
    </div>
  );
}

function NormalizeDetail({
  result,
}: {
  result: { summary: { normalizedCount: number; parsedCount: number }; errors: string[] } | null;
}) {
  if (!result) return <NoDataPlaceholder />;

  const normalizedCount = result?.summary?.normalizedCount ?? 0;
  const parsedCount = result?.summary?.parsedCount ?? 0;
  const rejected = parsedCount - normalizedCount;

  return (
    <div className="space-y-4">
      <SectionHeader icon={Layers} title="规范化" subtitle="GeoJSON Schema 验证与规范化" />

      <div className="grid grid-cols-2 gap-2">
        <StatCard label="规范化数据" value={normalizedCount} icon={CheckCircle2} color="text-emerald-400" bg="bg-emerald-500/5" />
        <StatCard label="未通过验证" value={rejected} icon={AlertTriangle} color="text-amber-400" bg="bg-amber-500/5" />
      </div>

      <div>
        <div className="text-[10px] text-gray-500 mb-2 font-medium">验证流程</div>
        <div className="space-y-1.5">
          {[
            { label: '坐标格式验证', desc: '纬度 [-90, 90], 经度 [-180, 180]', done: normalizedCount > 0 },
            { label: 'GeoJSON Feature 构建', desc: '标准化 Point 几何体', done: normalizedCount > 0 },
            { label: '属性 Schema 验证', desc: 'noticeType, severity 等枚举校验', done: normalizedCount > 0 },
            { label: '置信度评估', desc: '基于数据完整度综合评分', done: normalizedCount > 0 },
          ].map((step, i) => (
            <div key={i} className="flex items-center gap-2.5 px-2.5 py-2 rounded-md bg-gray-800/40 border border-gray-700/30">
              <CheckCircle2 className={`h-3 w-3 shrink-0 ${step.done ? 'text-emerald-500' : 'text-gray-600'}`} />
              <div className="min-w-0">
                <div className={`text-[10px] font-medium ${step.done ? 'text-gray-300' : 'text-gray-500'}`}>{step.label}</div>
                <div className="text-[9px] text-gray-600">{step.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Validation Warnings */}
      {result?.errors && result.errors.length > 0 && (
        <div>
          <div className="flex items-center gap-1.5 mb-1.5">
            <AlertTriangle className="h-3 w-3 text-amber-400" />
            <span className="text-[10px] text-amber-400/80 font-medium">验证警告</span>
          </div>
          <ScrollArea className="max-h-32">
            <div className="space-y-1">
              {result.errors.filter(e => e.includes('ormalization')).slice(0, 8).map((err, i) => (
                <div key={i} className="flex items-start gap-1.5 p-2 rounded-md bg-amber-500/5 border border-amber-500/10">
                  <AlertTriangle className="h-3 w-3 text-amber-400 shrink-0 mt-0.5" />
                  <span className="text-[10px] text-amber-300/80 line-clamp-2">{err}</span>
                </div>
              ))}
            </div>
          </ScrollArea>
        </div>
      )}
    </div>
  );
}

function StoreDetail({
  result,
  runDetail,
}: {
  result: { summary: { savedCount: number; skippedCount: number; errorCount: number } } | null;
  runDetail: PipelineRunDetail | null;
}) {
  if (!result) return <NoDataPlaceholder />;

  return (
    <div className="space-y-4">
      <SectionHeader icon={Database} title="入库" subtitle="标准海事通告保存结果" />

      <div className="grid grid-cols-3 gap-1.5">
        <StatCard label="成功入库" value={result?.summary?.savedCount ?? 0} icon={CheckCircle2} color="text-emerald-400" bg="bg-emerald-500/5" />
        <StatCard label="重复跳过" value={result?.summary?.skippedCount ?? 0} icon={Clock} color="text-amber-400" bg="bg-amber-500/5" />
        <StatCard label="错误" value={result?.summary?.errorCount ?? 0} icon={AlertTriangle} color="text-red-400" bg="bg-red-500/5" />
      </div>

      <div>
        <div className="text-[10px] text-gray-500 mb-2 font-medium">入库流程</div>
        <div className="space-y-1.5">
          {[
            { label: '重复检查', desc: 'referenceId + title 去重 (30天窗口)' },
            { label: '坐标验证', desc: '有效坐标 → geoType=point' },
            { label: '代理关联', desc: '自动关联或创建数据代理' },
            { label: '置信度评分', desc: '基于数据质量的综合评估' },
          ].map((step, i) => (
            <div key={i} className="flex items-center gap-2.5 px-2.5 py-2 rounded-md bg-gray-800/40 border border-gray-700/30">
              <CheckCircle2 className="h-3 w-3 text-emerald-500 shrink-0" />
              <div className="min-w-0">
                <div className="text-[10px] text-gray-300 font-medium">{step.label}</div>
                <div className="text-[9px] text-gray-600">{step.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <InfoRow label="Run ID" value={runDetail?.id || '-'} mono />
        <InfoRow
          label="总耗时"
          value={runDetail?.elapsedMs ? `${(runDetail.elapsedMs / 1000).toFixed(1)}s` : '-'}
        />
      </div>
    </div>
  );
}

function DoneDetail({
  result,
  runDetail,
}: {
  result: { success: boolean; pipelineRun: { id: string; elapsedMs: number }; summary: { rawCount: number; parsedCount: number; normalizedCount: number; savedCount: number; skippedCount: number; errorCount: number }; errors: string[] } | null;
  runDetail: PipelineRunDetail | null;
}) {
  if (!result) return <NoDataPlaceholder />;

  const success = result?.success ?? false;
  const elapsedSeconds = (result?.pipelineRun?.elapsedMs ?? runDetail?.elapsedMs ?? 0) / 1000;

  return (
    <div className="space-y-4">
      <SectionHeader
        icon={CheckCircle2}
        title="完成"
        subtitle="管道执行完成"
        success={success}
      />

      {/* Final Status */}
      <div className={`p-4 rounded-xl border text-center ${
        success
          ? 'bg-emerald-500/8 border-emerald-500/20'
          : 'bg-red-500/8 border-red-500/20'
      }`}>
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: 'spring', stiffness: 200, damping: 15 }}
        >
          <div className={`h-12 w-12 rounded-full mx-auto mb-2.5 flex items-center justify-center ${
            success
              ? 'bg-emerald-500/15 border border-emerald-500/25'
              : 'bg-red-500/15 border border-red-500/25'
          }`}>
            {success
              ? <CheckCircle2 className="h-7 w-7 text-emerald-400" />
              : <XCircle className="h-7 w-7 text-red-400" />
            }
          </div>
        </motion.div>
        <div className={`text-sm font-bold ${success ? 'text-emerald-300' : 'text-red-300'}`}>
          {success ? '管道执行成功' : '管道执行出错'}
        </div>
        <div className="text-[10px] text-gray-500 mt-1 flex items-center justify-center gap-1">
          <Clock className="h-2.5 w-2.5" />
          耗时 {elapsedSeconds.toFixed(1)}s
        </div>
      </div>

      {/* Full Summary Grid */}
      <div className="grid grid-cols-3 gap-1.5">
        <StatCard label="原始数据" value={result?.summary?.rawCount ?? 0} icon={FileText} color="text-blue-400" bg="bg-blue-500/5" />
        <StatCard label="解析数据" value={result?.summary?.parsedCount ?? 0} icon={FileText} color="text-cyan-400" bg="bg-cyan-500/5" />
        <StatCard label="规范化" value={result?.summary?.normalizedCount ?? 0} icon={Layers} color="text-violet-400" bg="bg-violet-500/5" />
        <StatCard label="成功入库" value={result?.summary?.savedCount ?? 0} icon={CheckCircle2} color="text-emerald-400" bg="bg-emerald-500/5" />
        <StatCard label="跳过" value={result?.summary?.skippedCount ?? 0} icon={SkipForward} color="text-amber-400" bg="bg-amber-500/5" />
        <StatCard label="错误" value={result?.summary?.errorCount ?? 0} icon={XCircle} color="text-red-400" bg="bg-red-500/5" />
      </div>

      {/* Error Details */}
      {result?.errors && result.errors.length > 0 && (
        <Alert variant="destructive" className="bg-red-500/8 border-red-500/20 py-2.5 px-3">
          <XCircle className="h-4 w-4 text-red-400" />
          <AlertTitle className="text-red-300 text-xs">执行错误 ({result.errors.length})</AlertTitle>
          <AlertDescription className="mt-1">
            <ScrollArea className="max-h-28">
              <div className="space-y-1">
                {result.errors.map((err, i) => (
                  <div key={i} className="flex items-start gap-1.5">
                    <span className="text-[10px] text-red-300 font-mono shrink-0">{i + 1}.</span>
                    <span className="text-[10px] text-red-400/80">{err}</span>
                  </div>
                ))}
              </div>
            </ScrollArea>
          </AlertDescription>
        </Alert>
      )}

      {/* Provenance Info */}
      <div>
        <div className="text-[10px] text-gray-500 mb-1.5 font-medium">数据溯源</div>
        <div className="space-y-1">
          <InfoRow label="Run ID" value={runDetail?.id || result?.pipelineRun?.id || '-'} mono />
          <InfoRow label="完成时间" value={runDetail?.finishedAt ? new Date(runDetail.finishedAt).toLocaleString('zh-CN') : '-'} />
          <InfoRow label="来源名称" value={runDetail?.sourceName || '-'} />
          <InfoRow label="解析器" value={runDetail?.parserType || '-'} />
        </div>
      </div>
    </div>
  );
}

// ─── Status Badge ──────────────────────────────────────────────────

function StatusBadge({ status }: { status: string }) {
  const cfg: Record<string, { label: string; className: string }> = {
    stored:     { label: '已存储', className: 'bg-emerald-500/15 border-emerald-500/25 text-emerald-400' },
    normalized: { label: '已规范化', className: 'bg-emerald-500/15 border-emerald-500/25 text-emerald-400' },
    pending:    { label: '待处理', className: 'bg-blue-500/15 border-blue-500/25 text-blue-400' },
    processing: { label: '处理中', className: 'bg-cyan-500/15 border-cyan-500/25 text-cyan-400' },
    error:      { label: '错误', className: 'bg-red-500/15 border-red-500/25 text-red-400' },
  };
  const c = cfg[status] || { label: status, className: 'bg-gray-500/15 border-gray-500/25 text-gray-400' };

  return (
    <Badge variant="outline" className={`text-[9px] px-1.5 py-0 border font-medium ${c.className}`}>
      {c.label}
    </Badge>
  );
}

// ─── No Data Placeholder ──────────────────────────────────────────

function NoDataPlaceholder() {
  return (
    <div className="flex flex-col items-center justify-center py-10 text-center">
      <div className="h-10 w-10 rounded-full bg-gray-800/60 flex items-center justify-center mb-3">
        <Info className="h-5 w-5 text-gray-600" />
      </div>
      <p className="text-xs text-gray-500 mb-1">暂无数据</p>
      <p className="text-[10px] text-gray-600">请先执行管道，查看此阶段的处理结果</p>
    </div>
  );
}

// ─── Notice Provenance Detail ──────────────────────────────────────

function NoticeProvenanceDetail({
  notice,
}: {
  notice: NoticeProvenance;
}) {
  const severityConfig: Record<string, { label: string; className: string }> = {
    emergency: { label: '紧急', className: 'text-red-400 bg-red-500/15 border-red-500/25' },
    warning:   { label: '警告', className: 'text-orange-400 bg-orange-500/15 border-orange-500/25' },
    advisory:  { label: '建议', className: 'text-amber-400 bg-amber-500/15 border-amber-500/25' },
    info:      { label: '信息', className: 'text-cyan-400 bg-cyan-500/15 border-cyan-500/25' },
  };
  const sevCfg = severityConfig[notice.severity] || { label: notice.severity, className: 'text-gray-400 bg-gray-500/15 border-gray-500/25' };

  return (
    <div className="space-y-4">
      <SectionHeader icon={MapPin} title="数据溯源" subtitle="通告完整溯源信息" />

      {/* Notice Title */}
      <div className="p-3 rounded-lg bg-gray-800/50 border border-gray-700/40">
        <h3 className="text-sm font-semibold text-gray-100 mb-2.5 line-clamp-2 leading-snug">{notice.title}</h3>
        <div className="flex flex-wrap gap-1.5">
          <Badge variant="outline" className={`text-[9px] px-1.5 py-0 border font-medium ${sevCfg.className}`}>
            {sevCfg.label}
          </Badge>
          <Badge variant="outline" className="text-[9px] px-1.5 py-0 bg-gray-700/50 border-gray-600 text-gray-300 font-medium">
            {notice.noticeType}
          </Badge>
          <Badge variant="outline" className={`text-[9px] px-1.5 py-0 border font-medium ${
            notice.isVerified
              ? 'bg-emerald-500/15 border-emerald-500/25 text-emerald-400'
              : 'bg-gray-700/50 border-gray-600 text-gray-400'
          }`}>
            <CheckCircle2 className={`h-2.5 w-2.5 mr-0.5 ${notice.isVerified ? 'text-emerald-400' : 'text-gray-500'}`} />
            {notice.isVerified ? '已验证' : '未验证'}
          </Badge>
        </div>
      </div>

      {/* Provenance Chain */}
      <div>
        <div className="text-[10px] text-gray-500 mb-2 font-medium">溯源链路</div>
        <div className="space-y-1.5">
          {[
            { icon: Globe, label: '来源地址', value: notice.sourceUrl || '-', isLink: !!notice.sourceUrl },
            { icon: Shield, label: '来源名称', value: notice.sourceName || '-' },
            { icon: Hash, label: '参考编号', value: notice.referenceId || '-' },
            { icon: BarChart3, label: '置信度', value: `${(notice.confidence * 100).toFixed(0)}%`, badge: true },
            { icon: MapPin, label: '坐标', value: notice.latitude && notice.longitude ? `${notice.latitude.toFixed(4)}, ${notice.longitude.toFixed(4)}` : '无坐标' },
            { icon: Clock, label: '入库时间', value: new Date(notice.createdAt).toLocaleString('zh-CN') },
          ].map((item, i) => (
            <div key={i} className="flex items-center gap-2.5 px-2.5 py-2 rounded-md bg-gray-800/30 border border-gray-700/20">
              <item.icon className="h-3.5 w-3.5 text-gray-500 shrink-0" />
              <span className="text-[10px] text-gray-500 shrink-0 w-16">{item.label}</span>
              {item.badge ? (
                <Badge variant="outline" className={`text-[9px] px-1.5 py-0 border font-medium ${
                  notice.confidence >= 0.7
                    ? 'bg-emerald-500/15 border-emerald-500/25 text-emerald-400'
                    : notice.confidence >= 0.4
                      ? 'bg-amber-500/15 border-amber-500/25 text-amber-400'
                      : 'bg-red-500/15 border-red-500/25 text-red-400'
                }`}>
                  {item.value}
                </Badge>
              ) : item.isLink && item.value !== '-' ? (
                <a
                  href={item.value as string}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[10px] text-cyan-400 hover:text-cyan-300 truncate flex items-center gap-0.5 flex-1 transition-colors"
                >
                  <span className="truncate">{item.value}</span>
                  <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                </a>
              ) : (
                <span className={`text-[10px] ${item.value === '-' ? 'text-gray-600' : 'text-gray-300'} truncate`}>
                  {item.value}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── Shared UI Components ──────────────────────────────────────────

function SectionHeader({
  icon: Icon,
  title,
  subtitle,
  success,
}: {
  icon: typeof Globe;
  title: string;
  subtitle: string;
  success?: boolean;
}) {
  return (
    <div className="flex items-start gap-2.5">
      <div className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 border ${
        success !== undefined
          ? success
            ? 'bg-emerald-500/10 border-emerald-500/20'
            : 'bg-red-500/10 border-red-500/20'
          : 'bg-violet-500/10 border-violet-500/20'
      }`}>
        <Icon className={`h-4 w-4 ${
          success !== undefined
            ? success ? 'text-emerald-400' : 'text-red-400'
            : 'text-violet-400'
        }`} />
      </div>
      <div>
        <h3 className="text-sm font-bold text-gray-100">{title}</h3>
        <p className="text-[10px] text-gray-500">{subtitle}</p>
      </div>
    </div>
  );
}

function InfoRow({
  label,
  value,
  mono,
  isLink,
}: {
  label: string;
  value: string;
  mono?: boolean;
  isLink?: boolean;
}) {
  return (
    <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-md bg-gray-800/30 border border-gray-700/15">
      <span className="text-[10px] text-gray-500 shrink-0 w-16">{label}</span>
      {isLink && value !== '-' ? (
        <a
          href={value}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[10px] text-cyan-400 hover:text-cyan-300 truncate flex items-center gap-0.5 flex-1 transition-colors"
        >
          <span className="truncate">{value}</span>
          <ExternalLink className="h-2.5 w-2.5 shrink-0" />
        </a>
      ) : (
        <span className={`text-[10px] ${mono ? 'font-mono tabular-nums' : ''} ${value === '-' ? 'text-gray-600' : 'text-gray-300'} truncate`}>
          {value}
        </span>
      )}
    </div>
  );
}

function StatCard({
  label,
  value,
  icon: Icon,
  color,
  bg,
}: {
  label: string;
  value: number | string;
  icon: typeof Globe;
  color: string;
  bg: string;
}) {
  return (
    <div className={`p-3 rounded-lg border border-gray-700/30 text-center transition-colors hover:border-gray-700/60 ${bg}`}>
      <Icon className={`h-4 w-4 ${color} mx-auto mb-1.5 opacity-80`} />
      <div className={`text-lg font-bold tabular-nums ${color}`}>{value}</div>
      <div className="text-[9px] text-gray-500 mt-0.5">{label}</div>
    </div>
  );
}

// ─── Empty State ───────────────────────────────────────────────────

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="relative mb-4">
        <div className="h-14 w-14 rounded-full bg-gradient-to-br from-violet-500/10 to-cyan-500/10 flex items-center justify-center border border-gray-700/30">
          <ArrowRight className="h-6 w-6 text-gray-500" />
        </div>
        <div className="absolute -bottom-1 -right-1 h-6 w-6 rounded-full bg-gray-800 border border-gray-700/50 flex items-center justify-center">
          <ChevronRight className="h-3 w-3 text-gray-600" />
        </div>
      </div>
      <p className="text-sm font-medium text-gray-400 mb-1">选择一个阶段</p>
      <p className="text-[10px] text-gray-600 leading-relaxed max-w-[200px]">
        点击左侧管道阶段查看该步骤的详细数据，
        或在地图上点击通告查看数据溯源
      </p>
    </div>
  );
}

// ─── Main StageDetailPanel ─────────────────────────────────────────

export function StageDetailPanel({
  selectedStageId,
  stages,
  pipelineResult,
  pipelineRunDetail,
  noticeProvenance,
  onClose,
}: StageDetailPanelProps) {
  // Determine what content to show
  const content = useMemo(() => {
    if (noticeProvenance) {
      return { type: 'provenance' as const };
    }
    if (!selectedStageId) {
      return { type: 'empty' as const };
    }
    return { type: 'stage' as const, stageId: selectedStageId };
  }, [selectedStageId, noticeProvenance]);

  // Get current stage for subtitle
  const currentStage = content.type === 'stage'
    ? stages.find(s => s.id === content.stageId)
    : null;

  return (
    <div className="h-full flex flex-col bg-gray-900/80" role="region" aria-label="阶段详情面板">
      {/* Header */}
      <div className="shrink-0 px-4 py-3 border-b border-gray-700/60 flex items-center justify-between bg-gray-900/60">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-violet-500/20 to-cyan-500/20 flex items-center justify-center border border-violet-500/20">
            <Eye className="h-4 w-4 text-violet-400" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-gray-100">阶段详情</h2>
            <p className="text-[10px] text-gray-500">
              {content.type === 'provenance'
                ? '通告数据溯源'
                : content.type === 'empty'
                  ? '点击左侧阶段查看详情'
                  : `${currentStage?.label || '阶段'}详情`
              }
            </p>
          </div>
          {currentStage && (
            <Badge
              variant="outline"
              className={`text-[9px] h-4 px-1.5 gap-0.5 ml-1 ${
                currentStage.status === 'done'
                  ? 'bg-emerald-500/12 border-emerald-500/25 text-emerald-400'
                  : currentStage.status === 'running'
                    ? 'bg-emerald-500/12 border-emerald-500/25 text-emerald-400 animate-pulse'
                    : currentStage.status === 'error'
                      ? 'bg-red-500/12 border-red-500/25 text-red-400'
                      : 'bg-gray-700/50 border-gray-600 text-gray-500'
              }`}
            >
              {currentStage.status === 'done' && <CheckCircle2 className="h-2.5 w-2.5" />}
              {currentStage.status === 'running' && <Activity className="h-2.5 w-2.5 animate-spin" />}
              {currentStage.status === 'error' && <XCircle className="h-2.5 w-2.5" />}
              {currentStage.status === 'pending' && <Clock className="h-2.5 w-2.5" />}
              {currentStage.status === 'done' ? '已完成' : currentStage.status === 'running' ? '运行中' : currentStage.status === 'error' ? '出错' : '等待中'}
            </Badge>
          )}
        </div>
        {selectedStageId && (
          <button
            onClick={onClose}
            aria-label="关闭阶段详情"
            className="text-gray-500 hover:text-gray-300 transition-colors p-1.5 rounded-lg hover:bg-gray-800 outline-none focus-visible:ring-2 focus-visible:ring-violet-500/50"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Content */}
      <ScrollArea className="flex-1">
        <div className="p-4">
          <AnimatePresence mode="wait">
            <motion.div
              key={content.type === 'provenance' ? 'provenance' : content.type === 'empty' ? 'empty' : content.stageId}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
            >
              {content.type === 'empty' && (
                <EmptyState />
              )}

              {content.type === 'provenance' && noticeProvenance && (
                <NoticeProvenanceDetail notice={noticeProvenance} />
              )}

              {content.type === 'stage' && (
                <>
                  {content.stageId === 'acquire' && (
                    <AcquireDetail runDetail={pipelineRunDetail} result={pipelineResult} />
                  )}
                  {content.stageId === 'store_raw' && (
                    <StoreRawDetail runDetail={pipelineRunDetail} />
                  )}
                  {content.stageId === 'parse' && (
                    <ParseDetail result={pipelineResult} />
                  )}
                  {content.stageId === 'normalize' && (
                    <NormalizeDetail result={pipelineResult} />
                  )}
                  {content.stageId === 'store' && (
                    <StoreDetail result={pipelineResult} runDetail={pipelineRunDetail} />
                  )}
                  {content.stageId === 'done' && (
                    <DoneDetail result={pipelineResult} runDetail={pipelineRunDetail} />
                  )}
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </ScrollArea>
    </div>
  );
}
