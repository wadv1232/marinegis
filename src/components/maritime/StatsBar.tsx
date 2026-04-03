'use client';

import { useState, useEffect, useCallback } from 'react';
import { RefreshCw, FileText, Cpu, Settings } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { SEVERITY_LEVELS } from './types';

interface StatsData {
  totalNotices: number;
  byType: Record<string, number>;
  bySeverity: Record<string, number>;
  byCountry: Record<string, number>;
  recentCount: number;
  activeAgents: number;
  topSources: string[];
}

interface StatsBarProps {
  onRefresh: () => void;
  isLoading: boolean;
  refreshKey?: number;
  onOpenAdmin?: () => void;
}

export function StatsBar({ onRefresh, isLoading, refreshKey, onOpenAdmin }: StatsBarProps) {
  const [stats, setStats] = useState<StatsData | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const fetchStats = useCallback(async () => {
    try {
      const res = await fetch('/api/maritime/stats');
      const json = await res.json();
      if (json.success) {
        setStats(json);
        setLastUpdated(new Date());
      }
    } catch (err) {
      console.error('Failed to fetch stats:', err);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(fetchStats, 0);
    return () => clearTimeout(timer);
  }, [fetchStats, refreshKey]);

  const formatTime = (d: Date | null) => {
    if (!d) return '-';
    return d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="flex items-center gap-3 px-4 py-2 bg-gray-800 border-b border-gray-700 shrink-0">
      {/* Total */}
      <div className="flex items-center gap-1.5">
        <FileText className="h-3.5 w-3.5 text-gray-400" />
        <span className="text-xs text-gray-400">总通告</span>
        <span className="text-sm font-semibold text-gray-100">{stats?.totalNotices ?? '-'}</span>
      </div>

      <div className="w-px h-4 bg-gray-700" />

      {/* Severity breakdown */}
      <div className="flex items-center gap-2">
        {SEVERITY_LEVELS.map((level) => {
          const count = stats?.bySeverity?.[level.value] || 0;
          if (count === 0 && !stats) return null;
          return (
            <Badge
              key={level.value}
              variant="outline"
              className={`text-[10px] px-1.5 py-0 h-5 ${level.text} ${level.bg} border-current/20`}
            >
              {level.label}
              <span className="ml-0.5 font-semibold">{count}</span>
            </Badge>
          );
        })}
      </div>

      <div className="w-px h-4 bg-gray-700" />

      {/* Active agents */}
      <div className="flex items-center gap-1.5">
        <Cpu className="h-3.5 w-3.5 text-green-400" />
        <span className="text-xs text-gray-400">活跃代理</span>
        <span className="text-sm font-semibold text-green-400">{stats?.activeAgents ?? '-'}</span>
      </div>

      <div className="w-px h-4 bg-gray-700" />

      {/* Recent count */}
      {stats && stats.recentCount > 0 && (
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-gray-400">近24h新增</span>
          <span className="text-sm font-semibold text-cyan-400">{stats.recentCount}</span>
        </div>
      )}

      {/* Spacer */}
      <div className="flex-1" />

      {/* Admin button */}
      {onOpenAdmin && (
        <>
          <div className="w-px h-4 bg-gray-700" />
          <Button
            variant="ghost"
            size="sm"
            onClick={onOpenAdmin}
            className="h-6 w-6 p-0 text-gray-400 hover:text-violet-400 hover:bg-gray-700"
            title="管理后台"
          >
            <Settings className="h-3 w-3" />
          </Button>
        </>
      )}

      {/* Last updated */}
      <span className="text-[10px] text-gray-500">
        更新于 {formatTime(lastUpdated)}
      </span>

      {/* Refresh button */}
      <Button
        variant="ghost"
        size="sm"
        onClick={() => {
          onRefresh();
          fetchStats();
        }}
        disabled={isLoading}
        className="h-6 w-6 p-0 text-gray-400 hover:text-gray-200 hover:bg-gray-700"
      >
        <RefreshCw className={`h-3 w-3 ${isLoading ? 'animate-spin' : ''}`} />
      </Button>
    </div>
  );
}
