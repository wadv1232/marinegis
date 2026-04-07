'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import dynamic from 'next/dynamic';
import {
  FileText,
  AlertTriangle,
  MapPin,
  Clock,
  ExternalLink,
  Search,
  Download,
  ChevronLeft,
  ChevronRight,
  X,
  Crosshair,
  ShieldCheck,
  CalendarPlus,
  Info,
  Filter,
  ChevronDown,
  LayoutList,
  Columns2,
} from 'lucide-react';

const MaritimeMiniMap = dynamic(
  () => import('@/components/maritime/MaritimeMiniMap').then((m) => ({ default: m.default })),
  { ssr: false },
);
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import type { MaritimeNotice } from '@/components/maritime/types';
import {
  NOTICE_TYPES,
  SEVERITY_LEVELS,
  getSeverityColor,
  getSeverityLabel,
  getNoticeTypeLabel,
  formatRelativeTime,
} from '@/components/maritime/types';

// ── Types ──────────────────────────────────────────────────────

interface NoticesViewProps {
  onLocateOnMap?: (noticeId: string) => void;
}

const PAGE_SIZE = 20;
const VISIBLE_TYPE_COUNT = 6;

// ── Helper: severity dot color classes ─────────────────────────

function getSeverityDotClass(severity: string): string {
  switch (severity) {
    case 'emergency': return 'bg-red-500';
    case 'warning': return 'bg-orange-500';
    case 'advisory': return 'bg-yellow-500';
    case 'info': return 'bg-cyan-500';
    default: return 'bg-slate-500';
  }
}

function getSeverityBadgeClass(severity: string): string {
  switch (severity) {
    case 'emergency': return 'bg-red-500/20 text-red-400 border-red-500/30';
    case 'warning': return 'bg-orange-500/20 text-orange-400 border-orange-500/30';
    case 'advisory': return 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30';
    case 'info': return 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30';
    default: return 'bg-slate-500/20 text-slate-400 border-slate-500/30';
  }
}

// ── Component ──────────────────────────────────────────────────

export default function NoticesView({ onLocateOnMap }: NoticesViewProps) {
  // ── Data State ──────────────────────────────────────────────
  const [notices, setNotices] = useState<MaritimeNotice[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // ── Filter State ────────────────────────────────────────────
  const [severityFilter, setSeverityFilter] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');

  // ── UI State ────────────────────────────────────────────────
  const [selectedNoticeId, setSelectedNoticeId] = useState<string | null>(null);
  const [showMoreTypes, setShowMoreTypes] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [viewMode, setViewMode] = useState<'list' | 'split'>('split');

  // ── Computed: selected notice ───────────────────────────────
  const selectedNotice = useMemo(
    () => notices.find((n) => n.id === selectedNoticeId) ?? null,
    [notices, selectedNoticeId],
  );

  // ── Fetch ───────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    async function fetchNotices() {
      setIsLoading(true);
      try {
        const res = await fetch('/api/maritime/notices?limit=200');
        if (res.ok) {
          const data = await res.json();
          if (!cancelled) setNotices(data.notices || []);
        }
      } catch {
        // silently handle
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    fetchNotices();
    return () => { cancelled = true; };
  }, []);

  // ── Computed: stats ─────────────────────────────────────────
  const stats = useMemo(() => {
    const total = notices.length;
    const emergency = notices.filter((n) => n.severity === 'emergency' && n.status === 'active').length;
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const thisMonth = notices.filter((n) => {
      const d = new Date(n.createdAt);
      return d >= monthStart;
    }).length;
    const verified = notices.filter((n) => n.isVerified).length;
    return { total, emergency, thisMonth, verified };
  }, [notices]);

  // ── Computed: filtered notices ──────────────────────────────
  const filteredNotices = useMemo(() => {
    let result = notices;

    if (severityFilter) {
      result = result.filter((n) => n.severity === severityFilter);
    }

    if (typeFilter) {
      result = result.filter((n) => n.noticeType === typeFilter);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (n) =>
          n.title.toLowerCase().includes(q) ||
          n.summary.toLowerCase().includes(q) ||
          n.seaArea.toLowerCase().includes(q) ||
          n.country.toLowerCase().includes(q) ||
          n.sourceName.toLowerCase().includes(q),
      );
    }

    return result;
  }, [notices, severityFilter, typeFilter, searchQuery]);

  // ── Computed: map items ──────────────────────────────────
  const mapItems = useMemo(() =>
    filteredNotices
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
        seaArea: n.seaArea,
      })),
    [filteredNotices]
  );

  // ── Pagination ──────────────────────────────────────────────
  const totalPages = Math.max(1, Math.ceil(filteredNotices.length / PAGE_SIZE));
  const paginatedNotices = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredNotices.slice(start, start + PAGE_SIZE);
  }, [filteredNotices, currentPage]);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [severityFilter, typeFilter, searchQuery]);

  // ── Handlers ────────────────────────────────────────────────
  const hasActiveFilters = severityFilter !== '' || typeFilter !== '' || searchQuery.trim() !== '';

  const clearFilters = useCallback(() => {
    setSeverityFilter('');
    setTypeFilter('');
    setSearchQuery('');
  }, []);

  const handleSelectNotice = useCallback((id: string) => {
    setSelectedNoticeId((prev) => (prev === id ? null : id));
  }, []);

  const handleCloseDetail = useCallback(() => {
    setSelectedNoticeId(null);
  }, []);

  const handleLocateOnMap = useCallback(() => {
    if (selectedNoticeId && onLocateOnMap) {
      onLocateOnMap(selectedNoticeId);
    }
  }, [selectedNoticeId, onLocateOnMap]);

  const handleExportGeoJSON = useCallback(() => {
    const features = filteredNotices
      .filter((n) => n.latitude !== null && n.longitude !== null)
      .map((n) => ({
        type: 'Feature' as const,
        properties: {
          id: n.id,
          title: n.title,
          noticeType: n.noticeType,
          severity: n.severity,
          sourceName: n.sourceName,
          seaArea: n.seaArea,
          country: n.country,
          publishedAt: n.publishedAt,
          confidence: n.confidence,
        },
        geometry: {
          type: 'Point' as const,
          coordinates: [n.longitude!, n.latitude!],
        },
      }));
    const geojson = { type: 'FeatureCollection' as const, features };
    const blob = new Blob([JSON.stringify(geojson, null, 2)], { type: 'application/geo+json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `maritime_notices_${new Date().toISOString().slice(0, 10)}.geojson`;
    a.click();
    URL.revokeObjectURL(url);
  }, [filteredNotices]);

  const handleExportCSV = useCallback(() => {
    const header = 'ID,Title,Type,Severity,Source,Sea Area,Country,Latitude,Longitude,Confidence,Published At\n';
    const rows = filteredNotices
      .map(
        (n) =>
          `"${n.id}","${n.title.replace(/"/g, '""')}","${n.noticeType}","${n.severity}","${n.sourceName}","${n.seaArea}","${n.country}",${n.latitude ?? ''},${n.longitude ?? ''},${n.confidence},"${n.publishedAt ?? ''}"`,
      )
      .join('\n');
    const csv = '\uFEFF' + header + rows; // BOM for Chinese chars
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `maritime_notices_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [filteredNotices]);

  // ── Render: Stats Cards ─────────────────────────────────────
  const statsCards = (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {[
        {
          icon: FileText,
          value: stats.total,
          label: '总通告',
          borderColor: 'border-l-cyan-500',
          iconColor: 'text-cyan-400',
          valueColor: 'text-cyan-300',
        },
        {
          icon: AlertTriangle,
          value: stats.emergency,
          label: '紧急通告',
          borderColor: 'border-l-red-500',
          iconColor: 'text-red-400',
          valueColor: 'text-red-300',
        },
        {
          icon: CalendarPlus,
          value: stats.thisMonth,
          label: '本月新增',
          borderColor: 'border-l-emerald-500',
          iconColor: 'text-emerald-400',
          valueColor: 'text-emerald-300',
        },
        {
          icon: ShieldCheck,
          value: stats.verified,
          label: '已验证',
          borderColor: 'border-l-violet-500',
          iconColor: 'text-violet-400',
          valueColor: 'text-violet-300',
        },
      ].map((card) => (
        <div
          key={card.label}
          className={`bg-[#0f2744] border border-slate-700/40 rounded-xl p-4 border-l-[3px] ${card.borderColor}`}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className={`text-2xl font-bold ${card.valueColor}`}>{card.value}</p>
              <p className="text-xs text-slate-400 mt-1">{card.label}</p>
            </div>
            <card.icon className={`h-5 w-5 ${card.iconColor} opacity-60`} />
          </div>
        </div>
      ))}
    </div>
  );

  // ── Render: Filter Bar ──────────────────────────────────────
  const filterBar = (
    <div className="flex flex-col gap-3">
      {/* Severity pills */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-[10px] font-medium text-slate-500 uppercase tracking-wider shrink-0">
          严重级别
        </span>
        <div className="flex items-center gap-1.5 flex-wrap">
          {SEVERITY_LEVELS.map((sev) => (
            <button
              key={sev.value}
              onClick={() => setSeverityFilter((prev) => (prev === sev.value ? '' : sev.value))}
              className={`
                text-[10px] px-2.5 py-1 rounded-full border transition-all duration-150
                ${
                  severityFilter === sev.value
                    ? `${sev.bg} ${sev.text} border-current`
                    : 'border-slate-700/60 text-slate-400 hover:border-slate-600 hover:text-slate-300'
                }
              `}
            >
              {sev.label}
            </button>
          ))}
        </div>
      </div>

      {/* Notice type pills */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-[10px] font-medium text-slate-500 uppercase tracking-wider shrink-0">
          通告类型
        </span>
        <div className="flex items-center gap-1.5 flex-wrap">
          {NOTICE_TYPES.slice(0, VISIBLE_TYPE_COUNT).map((t) => (
            <button
              key={t.value}
              onClick={() => setTypeFilter((prev) => (prev === t.value ? '' : t.value))}
              className={`
                text-[10px] px-2.5 py-1 rounded-full border transition-all duration-150
                ${
                  typeFilter === t.value
                    ? `${t.bg} ${t.color} border-current`
                    : 'border-slate-700/60 text-slate-400 hover:border-slate-600 hover:text-slate-300'
                }
              `}
            >
              {t.label}
            </button>
          ))}
          {NOTICE_TYPES.length > VISIBLE_TYPE_COUNT && (
            <DropdownMenu open={showMoreTypes} onOpenChange={setShowMoreTypes}>
              <DropdownMenuTrigger asChild>
                <button className="text-[10px] px-2.5 py-1 rounded-full border border-slate-700/60 text-slate-400 hover:border-slate-600 hover:text-slate-300 transition-all duration-150 flex items-center gap-1">
                  更多
                  <ChevronDown className="h-3 w-3" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                side="bottom"
                align="start"
                className="bg-[#0f2744] border-slate-700/60 rounded-lg"
              >
                {NOTICE_TYPES.slice(VISIBLE_TYPE_COUNT).map((t) => (
                  <DropdownMenuItem
                    key={t.value}
                    onClick={() => {
                      setTypeFilter((prev) => (prev === t.value ? '' : t.value));
                      setShowMoreTypes(false);
                    }}
                    className={`text-xs focus:bg-slate-700/40 ${
                      typeFilter === t.value ? `${t.color}` : 'text-slate-300'
                    }`}
                  >
                    {t.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      {/* Search + actions row */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative flex-1 min-w-[200px] max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
          <Input
            placeholder="搜索通告标题、海域、来源..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-8 bg-[#0f2744] border-slate-700/60 text-sm text-slate-200 placeholder:text-slate-500 pl-9 rounded-lg focus-visible:ring-cyan-500/30 focus-visible:border-cyan-500/50"
          />
        </div>

        {hasActiveFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={clearFilters}
            className="h-8 text-xs text-slate-400 hover:text-slate-200 hover:bg-slate-800"
          >
            <X className="h-3 w-3 mr-1" />
            清除筛选
          </Button>
        )}

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="h-8 text-xs text-slate-400 hover:text-slate-200 hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5 mr-1.5" />
              导出
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side="bottom"
            align="end"
            className="bg-[#0f2744] border-slate-700/60 rounded-lg"
          >
            <DropdownMenuItem
              onClick={handleExportGeoJSON}
              className="text-xs text-slate-300 focus:bg-slate-700/40"
            >
              <Download className="h-3.5 w-3.5 mr-2" />
              导出 GeoJSON
            </DropdownMenuItem>
            <DropdownMenuSeparator className="bg-slate-700/40" />
            <DropdownMenuItem
              onClick={handleExportCSV}
              className="text-xs text-slate-300 focus:bg-slate-700/40"
            >
              <Download className="h-3.5 w-3.5 mr-2" />
              导出 CSV
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* View mode toggle */}
        <div className="flex items-center border border-slate-700/60 rounded-lg overflow-hidden">
          <button
            type="button"
            onClick={() => setViewMode('split')}
            className={`h-8 px-2.5 text-xs transition-colors ${
              viewMode === 'split'
                ? 'bg-cyan-500/20 text-cyan-300'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
          >
            <Columns2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`h-8 px-2.5 text-xs transition-colors ${
              viewMode === 'list'
                ? 'bg-cyan-500/20 text-cyan-300'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
          >
            <LayoutList className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  // ── Render: Notice Card ─────────────────────────────────────
  function renderNoticeCard(notice: MaritimeNotice) {
    const isSelected = notice.id === selectedNoticeId;
    const typeInfo = NOTICE_TYPES.find((t) => t.value === notice.noticeType);

    return (
      <button
        key={notice.id}
        onClick={() => handleSelectNotice(notice.id)}
        className={`
          text-left bg-[#0f2744] border rounded-xl p-4 transition-all duration-200 w-full
          ${
            isSelected
              ? 'border-cyan-500/30 bg-cyan-500/5'
              : 'border-slate-700/40 hover:border-slate-600/60'
          }
        `}
      >
        {/* Top row: severity dot + badges */}
        <div className="flex items-start gap-2 mb-2">
          <span
            className={`shrink-0 mt-1.5 h-2 w-2 rounded-full ${getSeverityDotClass(notice.severity)}`}
          />
          <div className="flex-1 min-w-0">
            <h3 className="text-sm font-medium text-slate-100 line-clamp-2 leading-snug mb-2">
              {notice.title}
            </h3>
            <div className="flex items-center gap-1.5 flex-wrap">
              {typeInfo && (
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded ${typeInfo.bg} ${typeInfo.color} font-medium`}
                >
                  {typeInfo.label}
                </span>
              )}
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded border ${getSeverityBadgeClass(notice.severity)}`}
              >
                {getSeverityLabel(notice.severity)}
              </span>
            </div>
          </div>
        </div>

        {/* Meta row */}
        <div className="flex items-center gap-3 mt-2 text-[11px] text-slate-400">
          <span className="flex items-center gap-1 truncate">
            <Info className="h-3 w-3 shrink-0" />
            <span className="truncate max-w-[120px]">{notice.sourceName}</span>
          </span>
          {notice.seaArea && (
            <span className="flex items-center gap-1 truncate">
              <MapPin className="h-3 w-3 shrink-0" />
              <span className="truncate max-w-[100px]">{notice.seaArea}</span>
            </span>
          )}
        </div>

        {/* Bottom row: time + confidence + coords */}
        <div className="flex items-center gap-3 mt-2 text-[11px] text-slate-500">
          <span className="flex items-center gap-1">
            <Clock className="h-3 w-3" />
            {formatRelativeTime(notice.publishedAt)}
          </span>
          {notice.latitude !== null && notice.longitude !== null && (
            <span className="flex items-center gap-1">
              <MapPin className="h-3 w-3" />
              {notice.latitude.toFixed(2)}°, {notice.longitude.toFixed(2)}°
            </span>
          )}
        </div>

        {/* Confidence bar (if < 100%) */}
        {notice.confidence < 1 && (
          <div className="mt-2">
            <div className="flex items-center justify-between mb-0.5">
              <span className="text-[10px] text-slate-500">置信度</span>
              <span className="text-[10px] text-slate-400">
                {Math.round(notice.confidence * 100)}%
              </span>
            </div>
            <div className="h-1 bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  notice.confidence >= 0.8
                    ? 'bg-emerald-500'
                    : notice.confidence >= 0.6
                      ? 'bg-yellow-500'
                      : 'bg-red-500'
                }`}
                style={{ width: `${Math.round(notice.confidence * 100)}%` }}
              />
            </div>
          </div>
        )}
      </button>
    );
  }

  // ── Render: Detail Panel (desktop sidebar) ──────────────────
  const detailPanel = selectedNotice && (
    <div className="w-[380px] shrink-0 bg-[#0f2744] border-l border-slate-700/40 hidden lg:flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-slate-700/40">
        <h2 className="text-sm font-semibold text-slate-100">通告详情</h2>
        <Button
          variant="ghost"
          size="icon"
          onClick={handleCloseDetail}
          className="h-7 w-7 text-slate-400 hover:text-slate-200 hover:bg-slate-800"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-4 space-y-4">
          {/* Severity + type badges */}
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 text-[10px] px-2 py-0.5 rounded-full border ${getSeverityBadgeClass(selectedNotice.severity)}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${getSeverityDotClass(selectedNotice.severity)}`} />
              {getSeverityLabel(selectedNotice.severity)}
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700/60">
              {getNoticeTypeLabel(selectedNotice.noticeType)}
            </span>
            {selectedNotice.isVerified && (
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                已验证
              </span>
            )}
          </div>

          {/* Title */}
          <h3 className="text-base font-semibold text-slate-100 leading-snug">
            {selectedNotice.title}
          </h3>

          {/* Summary */}
          {selectedNotice.summary && (
            <div>
              <h4 className="text-[10px] font-medium text-slate-500 uppercase tracking-wider mb-1">
                摘要
              </h4>
              <p className="text-sm text-slate-300 leading-relaxed">
                {selectedNotice.summary}
              </p>
            </div>
          )}

          {/* Metadata grid */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <h4 className="text-[10px] font-medium text-slate-500 uppercase tracking-wider mb-1">
                来源
              </h4>
              <p className="text-xs text-slate-300">{selectedNotice.sourceName}</p>
            </div>
            <div>
              <h4 className="text-[10px] font-medium text-slate-500 uppercase tracking-wider mb-1">
                海域
              </h4>
              <p className="text-xs text-slate-300">{selectedNotice.seaArea || '—'}</p>
            </div>
            <div>
              <h4 className="text-[10px] font-medium text-slate-500 uppercase tracking-wider mb-1">
                国家/地区
              </h4>
              <p className="text-xs text-slate-300">{selectedNotice.country || '—'}</p>
            </div>
            <div>
              <h4 className="text-[10px] font-medium text-slate-500 uppercase tracking-wider mb-1">
                区域
              </h4>
              <p className="text-xs text-slate-300">{selectedNotice.region || '—'}</p>
            </div>
          </div>

          {/* Coordinates */}
          {selectedNotice.latitude !== null && selectedNotice.longitude !== null && (
            <div>
              <h4 className="text-[10px] font-medium text-slate-500 uppercase tracking-wider mb-1">
                坐标
              </h4>
              <p className="text-xs text-slate-300 font-mono">
                {selectedNotice.latitude.toFixed(4)}°, {selectedNotice.longitude.toFixed(4)}°
              </p>
            </div>
          )}

          {/* Confidence */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <h4 className="text-[10px] font-medium text-slate-500 uppercase tracking-wider">
                置信度
              </h4>
              <span className="text-xs text-slate-300 font-medium">
                {Math.round(selectedNotice.confidence * 100)}%
              </span>
            </div>
            <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  selectedNotice.confidence >= 0.8
                    ? 'bg-emerald-500'
                    : selectedNotice.confidence >= 0.6
                      ? 'bg-yellow-500'
                      : 'bg-red-500'
                }`}
                style={{ width: `${Math.round(selectedNotice.confidence * 100)}%` }}
              />
            </div>
          </div>

          {/* Validity */}
          {(selectedNotice.validFrom || selectedNotice.validTo) && (
            <div>
              <h4 className="text-[10px] font-medium text-slate-500 uppercase tracking-wider mb-1">
                有效期
              </h4>
              <p className="text-xs text-slate-300">
                {selectedNotice.validFrom
                  ? new Date(selectedNotice.validFrom).toLocaleDateString('zh-CN')
                  : '—'}{' '}
                至{' '}
                {selectedNotice.validTo
                  ? new Date(selectedNotice.validTo).toLocaleDateString('zh-CN')
                  : '—'}
              </p>
            </div>
          )}

          {/* Published time */}
          <div>
            <h4 className="text-[10px] font-medium text-slate-500 uppercase tracking-wider mb-1">
              发布时间
            </h4>
            <p className="text-xs text-slate-300">
              {selectedNotice.publishedAt
                ? `${new Date(selectedNotice.publishedAt).toLocaleString('zh-CN')} (${formatRelativeTime(selectedNotice.publishedAt)})`
                : '—'}
            </p>
          </div>

          {/* Reference ID */}
          {selectedNotice.referenceId && (
            <div>
              <h4 className="text-[10px] font-medium text-slate-500 uppercase tracking-wider mb-1">
                参考编号
              </h4>
              <p className="text-xs text-slate-300 font-mono">{selectedNotice.referenceId}</p>
            </div>
          )}

          {/* Source URL */}
          {selectedNotice.sourceUrl && (
            <div>
              <h4 className="text-[10px] font-medium text-slate-500 uppercase tracking-wider mb-1">
                来源链接
              </h4>
              <a
                href={selectedNotice.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1 break-all"
              >
                <ExternalLink className="h-3 w-3 shrink-0" />
                {selectedNotice.sourceUrl}
              </a>
            </div>
          )}
        </div>
      </ScrollArea>

      {/* Footer actions */}
      <div className="p-4 border-t border-slate-700/40">
        <Button
          onClick={handleLocateOnMap}
          className="w-full h-9 bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-medium rounded-lg"
        >
          <Crosshair className="h-3.5 w-3.5 mr-1.5" />
          在地图上定位
        </Button>
      </div>
    </div>
  );

  // ── Render: Pagination ──────────────────────────────────────
  const pagination = filteredNotices.length > PAGE_SIZE && (
    <div className="flex items-center justify-between py-3">
      <span className="text-xs text-slate-500">
        显示 {((currentPage - 1) * PAGE_SIZE) + 1}-{Math.min(currentPage * PAGE_SIZE, filteredNotices.length)} 条，共 {filteredNotices.length} 条通告
      </span>
      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="sm"
          disabled={currentPage <= 1}
          onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
          className="h-7 px-2 text-xs text-slate-400 hover:text-slate-200 hover:bg-slate-800 disabled:opacity-30"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </Button>
        {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
          let pageNum: number;
          if (totalPages <= 5) {
            pageNum = i + 1;
          } else if (currentPage <= 3) {
            pageNum = i + 1;
          } else if (currentPage >= totalPages - 2) {
            pageNum = totalPages - 4 + i;
          } else {
            pageNum = currentPage - 2 + i;
          }
          return (
            <Button
              key={pageNum}
              variant="ghost"
              size="sm"
              onClick={() => setCurrentPage(pageNum)}
              className={`
                h-7 w-7 p-0 text-xs rounded-md
                ${currentPage === pageNum
                  ? 'bg-cyan-500/20 text-cyan-300 hover:bg-cyan-500/30'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                }
              `}
            >
              {pageNum}
            </Button>
          );
        })}
        <Button
          variant="ghost"
          size="sm"
          disabled={currentPage >= totalPages}
          onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
          className="h-7 px-2 text-xs text-slate-400 hover:text-slate-200 hover:bg-slate-800 disabled:opacity-30"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );

  // ── Render: Loading skeleton ────────────────────────────────
  if (isLoading) {
    return (
      <div className="flex-1 bg-[#0a1929] overflow-auto">
        <div className="p-4 md:p-6 lg:p-8 space-y-6">
          {/* Stats skeleton */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="bg-[#0f2744] border border-slate-700/40 rounded-xl p-4 animate-pulse"
              >
                <div className="h-6 w-16 bg-slate-700/50 rounded mb-2" />
                <div className="h-3 w-12 bg-slate-700/30 rounded" />
              </div>
            ))}
          </div>
          {/* Filter skeleton */}
          <div className="space-y-3 animate-pulse">
            <div className="flex gap-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-6 w-14 bg-slate-700/50 rounded-full" />
              ))}
            </div>
            <div className="h-8 w-full max-w-md bg-slate-700/50 rounded-lg" />
          </div>
          {/* Cards skeleton */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {Array.from({ length: 9 }).map((_, i) => (
              <div
                key={i}
                className="bg-[#0f2744] border border-slate-700/40 rounded-xl p-4 animate-pulse"
              >
                <div className="h-4 w-3/4 bg-slate-700/50 rounded mb-2" />
                <div className="h-3 w-1/2 bg-slate-700/30 rounded mb-3" />
                <div className="flex gap-2">
                  <div className="h-4 w-16 bg-slate-700/30 rounded-full" />
                  <div className="h-4 w-12 bg-slate-700/30 rounded-full" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ── Main Render ─────────────────────────────────────────────
  return (
    <div className="flex-1 bg-[#0a1929] overflow-hidden flex">
      {/* Main content area */}
      <div className={`overflow-auto ${viewMode === 'split' ? 'w-[480px] shrink-0 lg:w-[520px] border-r border-slate-700/40' : 'flex-1'}`}>
        <div className="p-4 md:p-6 lg:p-8 space-y-6">
          {/* Stats */}
          {statsCards}

          {/* Filters */}
          {filterBar}

          {/* Results count */}
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500">
              {filteredNotices.length > 0
                ? `找到 ${filteredNotices.length} 条通告`
                : '未找到匹配的通告'}
            </span>
          </div>

          {/* Card grid */}
          {filteredNotices.length > 0 ? (
            <div className={`grid gap-4 ${viewMode === 'split' ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'}`}>
              {paginatedNotices.map(renderNoticeCard)}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-16">
              <Filter className="h-10 w-10 text-slate-600 mb-3" />
              <p className="text-sm text-slate-400">没有找到匹配的通告</p>
              <p className="text-xs text-slate-500 mt-1">尝试调整筛选条件或搜索关键词</p>
              {hasActiveFilters && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearFilters}
                  className="mt-3 text-xs text-cyan-400 hover:text-cyan-300"
                >
                  清除所有筛选
                </Button>
              )}
            </div>
          )}

          {/* Pagination */}
          {pagination}
        </div>
      </div>

      {/* Map panel (split mode, desktop only) */}
      {viewMode === 'split' && (
        <div className="hidden lg:flex flex-1 min-w-0 relative">
          <MaritimeMiniMap
            items={mapItems}
            selectedId={selectedNoticeId}
            onSelectItem={handleSelectNotice}
            className="w-full h-full"
            showLegend={true}
            fitBounds={mapItems.length > 0}
          />
          {/* Overlay: item count */}
          <div className="absolute top-3 left-3 z-[1000] bg-[#0a1929]/80 backdrop-blur-sm border border-slate-700/50 rounded-lg px-2.5 py-1.5 text-[10px] text-slate-300">
            {mapItems.length} 个标注点
          </div>
        </div>
      )}

      {/* Desktop detail panel */}
      {detailPanel}

      {/* Mobile detail sheet */}
      {selectedNotice && (
        <Sheet open={!!selectedNotice} onOpenChange={(open) => !open && handleCloseDetail()}>
          <SheetContent
            side="bottom"
            className="bg-[#0f2744] border-t border-slate-700/40 rounded-t-2xl max-h-[85vh]"
          >
            <SheetHeader>
              <SheetTitle className="text-sm font-semibold text-slate-100 sr-only">
                通告详情
              </SheetTitle>
              <SheetDescription className="sr-only">查看通告详细信息</SheetDescription>
            </SheetHeader>
            <ScrollArea className="max-h-[70vh] pr-2">
              <div className="space-y-4 pb-4">
                {/* Badges */}
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`inline-flex items-center gap-1.5 text-[10px] px-2 py-0.5 rounded-full border ${getSeverityBadgeClass(selectedNotice.severity)}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${getSeverityDotClass(selectedNotice.severity)}`} />
                    {getSeverityLabel(selectedNotice.severity)}
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700/60">
                    {getNoticeTypeLabel(selectedNotice.noticeType)}
                  </span>
                  {selectedNotice.isVerified && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                      已验证
                    </span>
                  )}
                </div>

                {/* Title */}
                <h3 className="text-base font-semibold text-slate-100 leading-snug">
                  {selectedNotice.title}
                </h3>

                {/* Summary */}
                {selectedNotice.summary && (
                  <div>
                    <h4 className="text-[10px] font-medium text-slate-500 uppercase tracking-wider mb-1">
                      摘要
                    </h4>
                    <p className="text-sm text-slate-300 leading-relaxed">
                      {selectedNotice.summary}
                    </p>
                  </div>
                )}

                {/* Metadata */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <h4 className="text-[10px] font-medium text-slate-500 uppercase tracking-wider mb-1">
                      来源
                    </h4>
                    <p className="text-xs text-slate-300">{selectedNotice.sourceName}</p>
                  </div>
                  <div>
                    <h4 className="text-[10px] font-medium text-slate-500 uppercase tracking-wider mb-1">
                      海域
                    </h4>
                    <p className="text-xs text-slate-300">{selectedNotice.seaArea || '—'}</p>
                  </div>
                  <div>
                    <h4 className="text-[10px] font-medium text-slate-500 uppercase tracking-wider mb-1">
                      国家/地区
                    </h4>
                    <p className="text-xs text-slate-300">{selectedNotice.country || '—'}</p>
                  </div>
                  <div>
                    <h4 className="text-[10px] font-medium text-slate-500 uppercase tracking-wider mb-1">
                      区域
                    </h4>
                    <p className="text-xs text-slate-300">{selectedNotice.region || '—'}</p>
                  </div>
                </div>

                {/* Coordinates */}
                {selectedNotice.latitude !== null && selectedNotice.longitude !== null && (
                  <div>
                    <h4 className="text-[10px] font-medium text-slate-500 uppercase tracking-wider mb-1">
                      坐标
                    </h4>
                    <p className="text-xs text-slate-300 font-mono">
                      {selectedNotice.latitude.toFixed(4)}°, {selectedNotice.longitude.toFixed(4)}°
                    </p>
                  </div>
                )}

                {/* Confidence */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <h4 className="text-[10px] font-medium text-slate-500 uppercase tracking-wider">
                      置信度
                    </h4>
                    <span className="text-xs text-slate-300 font-medium">
                      {Math.round(selectedNotice.confidence * 100)}%
                    </span>
                  </div>
                  <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        selectedNotice.confidence >= 0.8
                          ? 'bg-emerald-500'
                          : selectedNotice.confidence >= 0.6
                            ? 'bg-yellow-500'
                            : 'bg-red-500'
                      }`}
                      style={{ width: `${Math.round(selectedNotice.confidence * 100)}%` }}
                    />
                  </div>
                </div>

                {/* Validity */}
                {(selectedNotice.validFrom || selectedNotice.validTo) && (
                  <div>
                    <h4 className="text-[10px] font-medium text-slate-500 uppercase tracking-wider mb-1">
                      有效期
                    </h4>
                    <p className="text-xs text-slate-300">
                      {selectedNotice.validFrom
                        ? new Date(selectedNotice.validFrom).toLocaleDateString('zh-CN')
                        : '—'}{' '}
                      至{' '}
                      {selectedNotice.validTo
                        ? new Date(selectedNotice.validTo).toLocaleDateString('zh-CN')
                        : '—'}
                    </p>
                  </div>
                )}

                {/* Published time */}
                <div>
                  <h4 className="text-[10px] font-medium text-slate-500 uppercase tracking-wider mb-1">
                    发布时间
                  </h4>
                  <p className="text-xs text-slate-300">
                    {selectedNotice.publishedAt
                      ? `${new Date(selectedNotice.publishedAt).toLocaleString('zh-CN')} (${formatRelativeTime(selectedNotice.publishedAt)})`
                      : '—'}
                  </p>
                </div>

                {/* Reference ID */}
                {selectedNotice.referenceId && (
                  <div>
                    <h4 className="text-[10px] font-medium text-slate-500 uppercase tracking-wider mb-1">
                      参考编号
                    </h4>
                    <p className="text-xs text-slate-300 font-mono">{selectedNotice.referenceId}</p>
                  </div>
                )}

                {/* Source URL */}
                {selectedNotice.sourceUrl && (
                  <div>
                    <h4 className="text-[10px] font-medium text-slate-500 uppercase tracking-wider mb-1">
                      来源链接
                    </h4>
                    <a
                      href={selectedNotice.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1 break-all"
                    >
                      <ExternalLink className="h-3 w-3 shrink-0" />
                      {selectedNotice.sourceUrl}
                    </a>
                  </div>
                )}

                {/* Locate on map button */}
                <Button
                  onClick={handleLocateOnMap}
                  className="w-full h-9 bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-medium rounded-lg"
                >
                  <Crosshair className="h-3.5 w-3.5 mr-1.5" />
                  在地图上定位
                </Button>
              </div>
            </ScrollArea>
          </SheetContent>
        </Sheet>
      )}
    </div>
  );
}
