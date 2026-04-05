'use client';

import { useState, useEffect, useMemo } from 'react';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Search,
  MapPin,
  Clock,
  ExternalLink,
  Loader2,
  AlertTriangle,
  ChevronDown,
  Filter,
} from 'lucide-react';
import {
  MaritimeNotice,
  NOTICE_TYPES,
  SEVERITY_LEVELS,
  getSeverityColor,
  getSeverityLabel,
  getNoticeTypeLabel,
  formatRelativeTime,
} from './types';

interface NoticeListPanelProps {
  notices: MaritimeNotice[];
  selectedNoticeId: string | null;
  onSelectNotice: (id: string) => void;
  isLoading: boolean;
  className?: string;
}

export function NoticeListPanel({
  notices,
  selectedNoticeId,
  onSelectNotice,
  isLoading,
  className,
}: NoticeListPanelProps) {
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterSeverity, setFilterSeverity] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  // Filter notices
  const filteredNotices = useMemo(() => {
    let result = [...notices];

    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(
        (n) =>
          n.title.toLowerCase().includes(q) ||
          n.summary.toLowerCase().includes(q) ||
          n.seaArea.toLowerCase().includes(q) ||
          n.country.toLowerCase().includes(q),
      );
    }

    if (filterType) {
      result = result.filter((n) => n.noticeType === filterType);
    }

    if (filterSeverity) {
      result = result.filter((n) => n.severity === filterSeverity);
    }

    // Sort: emergency first, then by publishedAt desc
    result.sort((a, b) => {
      const sevOrder = { emergency: 0, warning: 1, advisory: 2, info: 3 };
      const diff = (sevOrder[a.severity] ?? 3) - (sevOrder[b.severity] ?? 3);
      if (diff !== 0) return diff;
      const dateA = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
      const dateB = b.publishedAt ? new Date(b.publishedAt).getTime() : 0;
      return dateB - dateA;
    });

    return result;
  }, [notices, search, filterType, filterSeverity]);

  const activeFilterCount = [filterType, filterSeverity].filter(Boolean).length;

  const clearFilters = () => {
    setFilterType('');
    setFilterSeverity('');
    setSearch('');
  };

  return (
    <div
      className={`flex flex-col bg-gray-900 border-l border-gray-700/60 ${className || ''}`}
    >
      {/* Header */}
      <div className="px-3 py-2.5 border-b border-gray-700/60">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-sm font-semibold text-gray-100">
            通告列表
            <span className="ml-1.5 text-xs font-normal text-gray-500">
              ({filteredNotices.length})
            </span>
          </h2>
          <button
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            className={`flex items-center gap-1 text-xs px-2 py-1 rounded-md transition-colors ${
              activeFilterCount > 0
                ? 'bg-cyan-500/15 text-cyan-400 hover:bg-cyan-500/25'
                : 'text-gray-400 hover:text-gray-300 hover:bg-gray-800'
            }`}
          >
            <Filter className="h-3 w-3" />
            筛选
            {activeFilterCount > 0 && (
              <span className="ml-0.5 h-4 w-4 rounded-full bg-cyan-500/20 text-cyan-300 text-[10px] flex items-center justify-center">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-500" />
          <Input
            placeholder="搜索通告..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-8 pl-8 pr-3 text-xs bg-gray-800 border-gray-700 text-gray-200 placeholder:text-gray-500 focus-visible:ring-cyan-500/30"
          />
        </div>
      </div>

      {/* Filters */}
      {showFilters && (
        <div className="px-3 py-2.5 border-b border-gray-700/40 space-y-2">
          <div className="flex gap-1.5 flex-wrap">
            {SEVERITY_LEVELS.map((sev) => (
              <button
                key={sev.value}
                type="button"
                onClick={() =>
                  setFilterSeverity(filterSeverity === sev.value ? '' : sev.value)
                }
                className={`text-[10px] px-2 py-0.5 rounded-full border transition-colors ${
                  filterSeverity === sev.value
                    ? 'border-current bg-current/15'
                    : 'border-gray-700 text-gray-400 hover:border-gray-500'
                }`}
                style={
                  filterSeverity === sev.value
                    ? { color: sev.color, borderColor: sev.color }
                    : undefined
                }
              >
                {sev.label}
              </button>
            ))}
          </div>
          <div className="flex gap-1.5 flex-wrap">
            {NOTICE_TYPES.slice(0, 6).map((nt) => (
              <button
                key={nt.value}
                type="button"
                onClick={() =>
                  setFilterType(filterType === nt.value ? '' : nt.value)
                }
                className={`text-[10px] px-2 py-0.5 rounded-full border transition-colors ${
                  filterType === nt.value
                    ? `${nt.bg} ${nt.color} border-current`
                    : 'border-gray-700 text-gray-400 hover:border-gray-500'
                }`}
              >
                {nt.label}
              </button>
            ))}
          </div>
          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-[10px] text-gray-500 hover:text-gray-300 transition-colors"
            >
              清除筛选
            </button>
          )}
        </div>
      )}

      {/* Notice List */}
      <ScrollArea className="flex-1">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <Loader2 className="h-6 w-6 text-cyan-400 animate-spin" />
            <span className="text-xs text-gray-400">加载通告数据...</span>
          </div>
        ) : filteredNotices.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3 text-center px-4">
            <MapPin className="h-8 w-8 text-gray-600" />
            <div>
              <p className="text-sm text-gray-400">
                {search || filterType || filterSeverity
                  ? '没有匹配的通告'
                  : '暂无通告数据'}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                {search || filterType || filterSeverity
                  ? '尝试调整搜索条件或筛选项'
                  : '添加并运行数据采集代理来获取海事通告'}
              </p>
            </div>
          </div>
        ) : (
          <div className="p-2 space-y-1">
            {filteredNotices.map((notice) => {
              const isSelected = selectedNoticeId === notice.id;
              const severityColor = getSeverityColor(notice.severity);
              const hasCoords = notice.latitude !== null && notice.longitude !== null;

              return (
                <button
                  key={notice.id}
                  type="button"
                  onClick={() => onSelectNotice(notice.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-lg border transition-all duration-150 group ${
                    isSelected
                      ? 'bg-cyan-500/10 border-cyan-500/30 shadow-sm shadow-cyan-500/5'
                      : 'bg-gray-800/40 border-transparent hover:bg-gray-800/70 hover:border-gray-700'
                  }`}
                >
                  {/* Severity indicator */}
                  <div className="flex items-start gap-2">
                    <div
                      className="mt-1 w-2 h-2 rounded-full shrink-0 ring-1 ring-white/10"
                      style={{ backgroundColor: severityColor }}
                    />
                    <div className="flex-1 min-w-0">
                      {/* Title */}
                      <p
                        className={`text-xs font-medium leading-snug mb-1 line-clamp-2 ${
                          isSelected ? 'text-cyan-100' : 'text-gray-200'
                        }`}
                      >
                        {notice.title}
                      </p>

                      {/* Tags */}
                      <div className="flex items-center gap-1.5 flex-wrap mb-1.5">
                        <Badge
                          variant="outline"
                          className="text-[10px] px-1.5 py-0 h-4 border-gray-700 text-gray-400 bg-gray-800/50"
                        >
                          {getNoticeTypeLabel(notice.noticeType)}
                        </Badge>
                        {notice.severity === 'emergency' && (
                          <Badge className="text-[10px] px-1.5 py-0 h-4 bg-red-500/15 text-red-400 border-red-500/20">
                            <AlertTriangle className="h-2.5 w-2.5 mr-0.5" />
                            紧急
                          </Badge>
                        )}
                        {hasCoords && (
                          <span className="text-[10px] text-gray-500 flex items-center gap-0.5">
                            <MapPin className="h-2.5 w-2.5" />
                            有坐标
                          </span>
                        )}
                      </div>

                      {/* Meta */}
                      <div className="flex items-center gap-3 text-[10px] text-gray-500">
                        {notice.sourceName && (
                          <span className="truncate max-w-[120px]">
                            {notice.sourceName}
                          </span>
                        )}
                        {notice.seaArea && (
                          <span className="truncate max-w-[80px]">
                            {notice.seaArea}
                          </span>
                        )}
                        <span className="flex items-center gap-0.5 shrink-0">
                          <Clock className="h-2.5 w-2.5" />
                          {formatRelativeTime(notice.publishedAt)}
                        </span>
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </ScrollArea>
    </div>
  );
}
