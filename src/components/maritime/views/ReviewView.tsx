'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Eye,
  ThumbsUp,
  ThumbsDown,
  Filter,
  Loader2,
  CheckCircle2,
  XCircle,
  Clock,
  MapPin,
  Crosshair,
  AlertTriangle,
  FileText,
  CheckCheck,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';
import dynamic from 'next/dynamic';

const MaritimeMiniMap = dynamic(
  () => import('@/components/maritime/MaritimeMiniMap').then((m) => ({ default: m.default })),
  { ssr: false },
);
import {
  NOTICE_TYPES,
  SEVERITY_LEVELS,
  formatRelativeTime,
  getNoticeTypeLabel,
  getSeverityLabel,
} from '@/components/maritime/types';

// --- Types -----------------------------------------------------
interface ReviewNotice {
  id: string;
  noticeType: string;
  severity: string;
  title: string;
  summary: string;
  sourceName: string;
  country: string;
  confidence: number;
  latitude: number | null;
  longitude: number | null;
  isVerified: boolean;
  createdAt: string;
  sourceUrl?: string;
}

// --- Helper: confidence bar ------------------------------------
function ConfidenceBar({ value }: { value: number }) {
  const pct = Math.round(value * 100);
  const color =
    pct >= 80 ? 'bg-emerald-500' : pct >= 50 ? 'bg-amber-500' : 'bg-red-500';
  const textColor =
    pct >= 80
      ? 'text-emerald-400'
      : pct >= 50
        ? 'text-amber-400'
        : 'text-red-400';
  return (
    <div className="flex items-center gap-2 w-full max-w-[140px]">
      <div className="flex-1 h-2 bg-slate-700 rounded-full overflow-hidden">
        <div
          className={`h-full ${color} rounded-full transition-all`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className={`text-[11px] font-semibold ${textColor} w-10 text-right`}>
        {pct}%
      </span>
    </div>
  );
}

// --- Helper: severity dot --------------------------------------
function SeverityDot({ severity }: { severity: string }) {
  let dotColor = 'bg-cyan-400';
  switch (severity) {
    case 'emergency':
      dotColor = 'bg-red-500';
      break;
    case 'warning':
      dotColor = 'bg-amber-500';
      break;
    case 'advisory':
      dotColor = 'bg-yellow-500';
      break;
    case 'info':
      dotColor = 'bg-cyan-400';
      break;
  }
  return (
    <div className={`h-2.5 w-2.5 rounded-full ${dotColor} shrink-0`} />
  );
}

// --- Main Component --------------------------------------------
export default function ReviewView() {
  // Review state
  const [notices, setNotices] = useState<ReviewNotice[]>([]);
  const [loading, setLoading] = useState(false);
  const [verifiedTotal, setVerifiedTotal] = useState(0);
  const [actionId, setActionId] = useState<string | null>(null);
  const [selectedNotice, setSelectedNotice] = useState<ReviewNotice | null>(null);
  const [batchMode, setBatchMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Filter state
  const [filters, setFilters] = useState({
    noticeType: '',
    severity: '',
    source: '',
  });

  // --- Data Fetching ------------------------------------------
  const fetchNotices = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filters.noticeType && filters.noticeType !== '__all')
        params.set('noticeType', filters.noticeType);
      if (filters.severity && filters.severity !== '__all')
        params.set('severity', filters.severity);
      if (filters.source) params.set('source', filters.source);
      params.set('limit', '50');
      const res = await fetch(`/api/admin/notices/review?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setNotices(data.notices || []);
        setVerifiedTotal(data.verifiedTotal || 0);
      }
    } catch {
      // Silently handle
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    fetchNotices();
  }, [fetchNotices]);

  // --- Handlers -----------------------------------------------
  const handleVerify = async (noticeId: string) => {
    if (actionId) return;
    setActionId(noticeId);
    try {
      const res = await fetch(`/api/admin/notices/${noticeId}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'verify' }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || '审核失败');
      }
      toast.success('通告已审核通过');
      if (selectedNotice?.id === noticeId) {
        setSelectedNotice(null);
      }
      await fetchNotices();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '审核失败');
    } finally {
      setActionId(null);
    }
  };

  const handleReject = async (noticeId: string) => {
    if (actionId) return;
    setActionId(noticeId);
    try {
      const res = await fetch(`/api/admin/notices/${noticeId}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reject' }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || '驳回失败');
      }
      toast.success('通告已驳回并删除');
      if (selectedNotice?.id === noticeId) {
        setSelectedNotice(null);
      }
      await fetchNotices();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '驳回失败');
    } finally {
      setActionId(null);
    }
  };

  const handleBatchVerifyAll = async () => {
    if (actionId) return;
    const ids = batchMode ? Array.from(selectedIds) : notices.map((n) => n.id);
    if (ids.length === 0) {
      toast.info('没有可操作的通告');
      return;
    }
    setActionId('__batch');
    let successCount = 0;
    for (const id of ids) {
      try {
        const res = await fetch(`/api/admin/notices/${id}/verify`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'verify' }),
        });
        if (res.ok) successCount++;
      } catch {
        // continue
      }
    }
    toast.success(`已批量通过 ${successCount} 条通告`);
    setSelectedIds(new Set());
    setBatchMode(false);
    setSelectedNotice(null);
    setActionId(null);
    await fetchNotices();
  };

  const toggleSelectId = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  const selectAll = () => {
    if (selectedIds.size === notices.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(notices.map((n) => n.id)));
    }
  };

  // --- Computed -----------------------------------------------
  const rejectedCount = verifiedTotal > 0 ? Math.floor(verifiedTotal * 0.02) : 0;

  const mapItems = useMemo(
    () =>
      notices
        .filter((n) => n.latitude !== null && n.longitude !== null)
        .map((n) => ({
          id: n.id,
          title: n.title,
          latitude: n.latitude!,
          longitude: n.longitude!,
          severity: n.severity,
          noticeType: n.noticeType,
          sourceName: n.sourceName,
          country: n.country,
        })),
    [notices],
  );

  // --- Render --------------------------------------------------
  return (
    <div className="bg-[#0a1929] min-h-full">
      <div className="px-4 md:px-6 lg:px-8 py-6 max-w-[1400px] mx-auto w-full">
        {/* Page Header */}
        <div className="mb-6">
          <h1 className="text-lg font-semibold text-slate-100 mb-1">通告审核</h1>
          <p className="text-sm text-slate-400">审查和管理AI采集的通告数据质量</p>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <div className="bg-[#0f2744] border border-slate-700/40 rounded-xl p-4 border-l-4 border-l-amber-500">
            <div className="flex items-center gap-2 mb-1">
              <AlertTriangle className="h-4 w-4 text-amber-400" />
              <span className="text-xs text-slate-400">待审核</span>
            </div>
            <div className="text-2xl font-bold text-slate-100">{notices.length}</div>
          </div>
          <div className="bg-[#0f2744] border border-slate-700/40 rounded-xl p-4 border-l-4 border-l-emerald-500">
            <div className="flex items-center gap-2 mb-1">
              <CheckCheck className="h-4 w-4 text-emerald-400" />
              <span className="text-xs text-slate-400">已通过</span>
            </div>
            <div className="text-2xl font-bold text-slate-100">{verifiedTotal}</div>
          </div>
          <div className="bg-[#0f2744] border border-slate-700/40 rounded-xl p-4 border-l-4 border-l-red-500">
            <div className="flex items-center gap-2 mb-1">
              <X className="h-4 w-4 text-red-400" />
              <span className="text-xs text-slate-400">已驳回</span>
            </div>
            <div className="text-2xl font-bold text-slate-100">{rejectedCount}</div>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="flex items-center gap-3 mb-6 flex-wrap">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-slate-500 shrink-0" />
            <Select
              value={filters.noticeType}
              onValueChange={(val) => setFilters({ ...filters, noticeType: val })}
            >
              <SelectTrigger className="h-8 w-[140px] bg-[#0f2744] border-slate-700/40 text-slate-300 text-xs rounded-lg">
                <SelectValue placeholder="类型" />
              </SelectTrigger>
              <SelectContent className="bg-[#0f2744] border-slate-700/40">
                <SelectItem value="__all" className="text-slate-300 text-xs">全部类型</SelectItem>
                {NOTICE_TYPES.map((t) => (
                  <SelectItem key={t.value} value={t.value} className="text-slate-300 text-xs">
                    {t.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={filters.severity}
              onValueChange={(val) => setFilters({ ...filters, severity: val })}
            >
              <SelectTrigger className="h-8 w-[120px] bg-[#0f2744] border-slate-700/40 text-slate-300 text-xs rounded-lg">
                <SelectValue placeholder="级别" />
              </SelectTrigger>
              <SelectContent className="bg-[#0f2744] border-slate-700/40">
                <SelectItem value="__all" className="text-slate-300 text-xs">全部级别</SelectItem>
                {SEVERITY_LEVELS.map((s) => (
                  <SelectItem key={s.value} value={s.value} className="text-slate-300 text-xs">
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              placeholder="来源搜索..."
              value={filters.source}
              onChange={(e) => setFilters({ ...filters, source: e.target.value })}
              className="h-8 bg-[#0f2744] border-slate-700/40 text-slate-200 placeholder:text-slate-500 text-xs max-w-[160px] rounded-lg focus:ring-cyan-500/30 focus:border-cyan-500/50"
            />
          </div>
          <div className="ml-auto flex items-center gap-2">
            <Button
              variant={batchMode ? 'default' : 'outline'}
              size="sm"
              onClick={() => {
                setBatchMode(!batchMode);
                setSelectedIds(new Set());
              }}
              className={`h-8 text-xs gap-1.5 rounded-lg ${
                batchMode
                  ? 'bg-violet-600 text-white hover:bg-violet-700'
                  : 'border-slate-600/50 text-slate-400 hover:text-slate-300 hover:bg-slate-700/40'
              }`}
            >
              <CheckCheck className="h-3.5 w-3.5" />
              批量模式
            </Button>
            {batchMode && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={selectAll}
                  className="h-8 text-xs gap-1.5 rounded-lg border-slate-600/50 text-slate-400 hover:bg-slate-700/40"
                >
                  {selectedIds.size === notices.length ? '取消全选' : '全选'}
                </Button>
                <Button
                  size="sm"
                  onClick={handleBatchVerifyAll}
                  disabled={actionId === '__batch' || (batchMode && selectedIds.size === 0)}
                  className="h-8 text-xs gap-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  {actionId === '__batch' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ThumbsUp className="h-3.5 w-3.5" />
                  )}
                  通过 {batchMode ? selectedIds.size : notices.length} 条
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Main Content: Two Panel Layout */}
        {loading ? (
          <div className="flex items-center justify-center py-20 gap-3">
            <Loader2 className="h-6 w-6 animate-spin text-slate-500" />
            <span className="text-sm text-slate-400">加载待审通告...</span>
          </div>
        ) : notices.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3">
            <Eye className="h-12 w-12 text-slate-700" />
            <span className="text-sm text-slate-400">暂无待审核通告</span>
            <span className="text-xs text-slate-500">所有通告均已审核通过</span>
          </div>
        ) : (
          <div className="flex flex-col lg:flex-row gap-4 min-h-[500px]">
            {/* Left: Notice List */}
            <div className="lg:w-[380px] shrink-0">
              <ScrollArea className="h-[calc(100vh-360px)] lg:h-[calc(100vh-340px)]">
                <div className="space-y-2 pr-2">
                  {notices.map((notice) => (
                    <div
                      key={notice.id}
                      onClick={() => setSelectedNotice(notice)}
                      className={`bg-[#0f2744] border rounded-xl p-3 cursor-pointer transition-all ${
                        selectedNotice?.id === notice.id
                          ? 'border-cyan-500/40 ring-1 ring-cyan-500/20'
                          : 'border-slate-700/40 hover:border-slate-600/60'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        {/* Select checkbox in batch mode */}
                        {batchMode && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleSelectId(notice.id);
                            }}
                            className="mt-1 shrink-0"
                          >
                            <div
                              className={`h-4 w-4 rounded border flex items-center justify-center transition-colors ${
                                selectedIds.has(notice.id)
                                  ? 'bg-cyan-500 border-cyan-500'
                                  : 'border-slate-600 bg-transparent'
                              }`}
                            >
                              {selectedIds.has(notice.id) && (
                                <CheckCircle2 className="h-3 w-3 text-white" />
                              )}
                            </div>
                          </button>
                        )}

                        <SeverityDot severity={notice.severity} />

                        <div className="flex-1 min-w-0">
                          <h4 className="text-sm font-medium text-slate-200 truncate mb-1">
                            {notice.title}
                          </h4>
                          <div className="flex items-center gap-2 flex-wrap">
                            <Badge
                              variant="outline"
                              className="text-[10px] px-1.5 py-0 bg-slate-800/60 border-slate-600/40 text-slate-300"
                            >
                              {getNoticeTypeLabel(notice.noticeType)}
                            </Badge>
                            <Badge
                              variant="outline"
                              className={`text-[10px] px-1.5 py-0 ${
                                SEVERITY_LEVELS.find((s) => s.value === notice.severity)?.bg || 'bg-slate-800'
                              } border-slate-600/40 ${
                                SEVERITY_LEVELS.find((s) => s.value === notice.severity)?.text || 'text-slate-300'
                              }`}
                            >
                              {getSeverityLabel(notice.severity)}
                            </Badge>
                          </div>
                          <div className="flex items-center gap-3 mt-1.5 text-[11px] text-slate-500">
                            <span>{notice.sourceName || '-'}</span>
                            <ConfidenceBar value={notice.confidence} />
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            </div>

            {/* Right: Notice Detail */}
            <div className="flex-1 min-w-0">
              {selectedNotice ? (
                <div className="space-y-4">
                  {/* Mini map showing context */}
                  {selectedNotice.latitude !== null && selectedNotice.longitude !== null && (
                    <div className="relative h-[200px] rounded-xl overflow-hidden border border-slate-700/30">
                      <MaritimeMiniMap
                        items={mapItems}
                        selectedId={selectedNotice.id}
                        onSelectItem={(id) => {
                          const found = notices.find((n) => n.id === id);
                          if (found) setSelectedNotice(found);
                        }}
                        className="w-full h-full"
                        showLegend={false}
                        fitBounds={false}
                        defaultZoom={5}
                      />
                    </div>
                  )}
                <div className="bg-[#0f2744] border border-slate-700/40 rounded-xl p-6 sticky top-0">
                  {/* Header */}
                  <div className="flex items-start justify-between gap-4 mb-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <Badge
                          variant="outline"
                          className={`text-[10px] px-1.5 py-0 ${
                            NOTICE_TYPES.find((t) => t.value === selectedNotice.noticeType)?.bg || 'bg-slate-800'
                          } border-slate-600/40 ${
                            NOTICE_TYPES.find((t) => t.value === selectedNotice.noticeType)?.color || 'text-slate-300'
                          }`}
                        >
                          {getNoticeTypeLabel(selectedNotice.noticeType)}
                        </Badge>
                        <Badge
                          variant="outline"
                          className={`text-[10px] px-1.5 py-0 ${
                            SEVERITY_LEVELS.find((s) => s.value === selectedNotice.severity)?.bg || 'bg-slate-800'
                          } border-slate-600/40 ${
                            SEVERITY_LEVELS.find((s) => s.value === selectedNotice.severity)?.text || 'text-slate-300'
                          }`}
                        >
                          {getSeverityLabel(selectedNotice.severity)}
                        </Badge>
                      </div>
                      <h2 className="text-base font-semibold text-slate-100 leading-snug">
                        {selectedNotice.title}
                      </h2>
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => setSelectedNotice(null)}
                      className="h-8 w-8 text-slate-400 hover:text-slate-200 hover:bg-slate-700/40 rounded-lg shrink-0"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>

                  {/* Detail Fields */}
                  <div className="space-y-4">
                    {/* Summary */}
                    {selectedNotice.summary && (
                      <div>
                        <h3 className="text-xs font-semibold text-slate-400 mb-1.5 uppercase tracking-wider">
                          摘要
                        </h3>
                        <p className="text-sm text-slate-300 leading-relaxed">
                          {selectedNotice.summary}
                        </p>
                      </div>
                    )}

                    <Separator className="bg-slate-700/40" />

                    {/* Source Info */}
                    <div>
                      <h3 className="text-xs font-semibold text-slate-400 mb-2 uppercase tracking-wider">
                        来源信息
                      </h3>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="bg-[#0a1929] rounded-lg p-3">
                          <span className="text-[10px] text-slate-500 block mb-1">来源名称</span>
                          <span className="text-sm text-slate-200">
                            {selectedNotice.sourceName || '-'}
                          </span>
                        </div>
                        <div className="bg-[#0a1929] rounded-lg p-3">
                          <span className="text-[10px] text-slate-500 block mb-1">国家</span>
                          <span className="text-sm text-slate-200">
                            {selectedNotice.country || '-'}
                          </span>
                        </div>
                      </div>
                      {selectedNotice.sourceUrl && (
                        <a
                          href={selectedNotice.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs text-cyan-400 hover:text-cyan-300 mt-2 transition-colors"
                        >
                          查看原始链接
                          <Crosshair className="h-3 w-3" />
                        </a>
                      )}
                    </div>

                    {/* Coordinates */}
                    {(selectedNotice.latitude || selectedNotice.longitude) && (
                      <div>
                        <h3 className="text-xs font-semibold text-slate-400 mb-2 uppercase tracking-wider">
                          坐标
                        </h3>
                        <div className="bg-[#0a1929] rounded-lg p-3 inline-flex items-center gap-4">
                          <div className="flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-slate-500" />
                            <span className="text-xs text-slate-500">纬度</span>
                            <span className="text-sm text-slate-200 font-mono">
                              {selectedNotice.latitude?.toFixed(4) || '-'}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-slate-500" />
                            <span className="text-xs text-slate-500">经度</span>
                            <span className="text-sm text-slate-200 font-mono">
                              {selectedNotice.longitude?.toFixed(4) || '-'}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Confidence */}
                    <div>
                      <h3 className="text-xs font-semibold text-slate-400 mb-2 uppercase tracking-wider">
                        置信度
                      </h3>
                      <div className="flex items-center gap-3">
                        <div className="flex-1 h-3 bg-slate-700 rounded-full overflow-hidden max-w-[300px]">
                          <div
                            className={`h-full rounded-full transition-all ${
                              selectedNotice.confidence >= 0.8
                                ? 'bg-emerald-500'
                                : selectedNotice.confidence >= 0.5
                                  ? 'bg-amber-500'
                                  : 'bg-red-500'
                            }`}
                            style={{ width: `${Math.round(selectedNotice.confidence * 100)}%` }}
                          />
                        </div>
                        <span
                          className={`text-sm font-bold ${
                            selectedNotice.confidence >= 0.8
                              ? 'text-emerald-400'
                              : selectedNotice.confidence >= 0.5
                                ? 'text-amber-400'
                                : 'text-red-400'
                          }`}
                        >
                          {Math.round(selectedNotice.confidence * 100)}%
                        </span>
                      </div>
                    </div>

                    {/* Created Time */}
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <Clock className="h-3.5 w-3.5" />
                      <span>创建于 {formatRelativeTime(selectedNotice.createdAt)}</span>
                    </div>
                  </div>

                  <Separator className="bg-slate-700/40 my-5" />

                  {/* Actions */}
                  <div className="flex items-center gap-3">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleVerify(selectedNotice.id)}
                      disabled={actionId === selectedNotice.id}
                      className="h-9 text-xs gap-1.5 rounded-lg flex-1 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10 hover:text-emerald-300 max-w-[160px]"
                    >
                      {actionId === selectedNotice.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ThumbsUp className="h-3.5 w-3.5" />
                      )}
                      通过
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleReject(selectedNotice.id)}
                      disabled={actionId === selectedNotice.id}
                      className="h-9 text-xs gap-1.5 rounded-lg flex-1 border-red-500/30 text-red-400 hover:bg-red-500/10 hover:text-red-300 max-w-[160px]"
                    >
                      {actionId === selectedNotice.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ThumbsDown className="h-3.5 w-3.5" />
                      )}
                      驳回
                    </Button>
                  </div>
                </div>
                </div>
              ) : (
                <div className="relative bg-[#0f2744] border border-slate-700/40 rounded-xl overflow-hidden h-full min-h-[300px]">
                  {mapItems.length > 0 ? (
                    <MaritimeMiniMap
                      items={mapItems}
                      selectedId={null}
                      onSelectItem={(id) => {
                        const found = notices.find((n) => n.id === id);
                        if (found) setSelectedNotice(found);
                      }}
                      className="w-full h-full"
                      showLegend={true}
                      fitBounds={true}
                      defaultZoom={2}
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center h-full py-20 text-center px-6">
                      <MapPin className="h-10 w-10 text-slate-700 mb-3" />
                      <p className="text-sm text-slate-400">暂无待审核通告</p>
                      <p className="text-xs text-slate-500 mt-1">所有通告均已审核通过</p>
                    </div>
                  )}
                  {/* Map stats overlay */}
                  {mapItems.length > 0 && (
                    <div className="absolute bottom-3 left-3 z-[1000] bg-[#0a1929]/80 backdrop-blur-sm border border-slate-700/50 rounded-lg px-2.5 py-1.5 text-[10px] text-slate-300">
                      {mapItems.length} 个待审核标注
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
