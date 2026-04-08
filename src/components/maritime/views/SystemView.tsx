'use client';

import { useState, useEffect, useCallback } from 'react';
import dynamic from 'next/dynamic';

const MaritimeMiniMap = dynamic(
  () => import('@/components/maritime/MaritimeMiniMap').then((m) => ({ default: m.default })),
  { ssr: false },
);
import {
  Activity,
  Database,
  Users,
  FileText,
  Cpu,
  Shield,
  Clock,
  Server,
  Zap,
  Timer,
  RefreshCw,
  Trash2,
  Filter,
  Loader2,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ToggleLeft,
  Globe2,
  Search,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';
import {
  formatRelativeTime,
} from '@/components/maritime/types';
import type { CrawlLog } from '@/components/maritime/types';

// --- Types -----------------------------------------------------
interface SystemStats {
  totalNotices: number;
  byType: Record<string, number>;
  byCountry: Record<string, number>;
  bySeverity: Record<string, number>;
  recentNotices: number;
  sources: {
    total: number;
    enabled: number;
    recentCrawls: Array<{
      name: string;
      lastCrawlAt: string | null;
      sourceType: string;
      enabled: boolean;
    }>;
  };
  agents: {
    total: number;
    active: number;
    health: Array<{
      id: string;
      name: string;
      status: string;
      lastRunAt: string | null;
      lastRunStatus: string;
      lastRunError: string;
      noticeCount: number;
    }>;
  };
}

interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: string;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

interface SchedulerStatus {
  initialized: boolean;
  totalTimers: number;
  uptime: number;
  sources: Array<{
    sourceId: string;
    sourceName: string;
    sourceType: string;
    intervalDisplay: string;
    nextRunAt: string | null;
    lastRunAt: string | null;
    isActive: boolean;
  }>;
}

// --- Constants --------------------------------------------------
const ROLE_OPTIONS = [
  { value: 'navigator', label: '航海员' },
  { value: 'fleet_manager', label: '船舶管理员' },
  { value: 'data_admin', label: '数据管理员' },
  { value: 'sysadmin', label: '系统管理员' },
];

function getRoleLabel(role: string) {
  return ROLE_OPTIONS.find((o) => o.value === role)?.label || role;
}

function getRoleBadgeColor(role: string) {
  switch (role) {
    case 'sysadmin':
      return 'bg-red-500/10 border-red-500/20 text-red-400';
    case 'data_admin':
      return 'bg-violet-500/10 border-violet-500/20 text-violet-400';
    case 'fleet_manager':
      return 'bg-amber-500/10 border-amber-500/20 text-amber-400';
    default:
      return 'bg-cyan-500/10 border-cyan-500/20 text-cyan-400';
  }
}

// --- Helper: Crawl Log Status Badge -----------------------------
function CrawlStatusBadge({ status }: { status: CrawlLog['status'] }) {
  switch (status) {
    case 'running':
      return (
        <Badge className="bg-amber-500/15 border-amber-500/30 text-amber-400 text-[10px] px-1.5 py-0 gap-1">
          <Loader2 className="h-3 w-3 animate-spin" />
          运行中
        </Badge>
      );
    case 'success':
      return (
        <Badge className="bg-emerald-500/15 border-emerald-500/30 text-emerald-400 text-[10px] px-1.5 py-0">
          成功
        </Badge>
      );
    case 'failed':
      return (
        <Badge className="bg-red-500/15 border-red-500/30 text-red-400 text-[10px] px-1.5 py-0">
          失败
        </Badge>
      );
    case 'timeout':
      return (
        <Badge className="bg-orange-500/15 border-orange-500/30 text-orange-400 text-[10px] px-1.5 py-0">
          超时
        </Badge>
      );
    default:
      return <Badge className="text-[10px] px-1.5 py-0">{status}</Badge>;
  }
}

// --- Main Component --------------------------------------------
export default function SystemView() {
  // Stats state
  const [stats, setStats] = useState<SystemStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);

  // Users state
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [userTogglingId, setUserTogglingId] = useState<string | null>(null);
  const [userRoleChangingId, setUserRoleChangingId] = useState<string | null>(null);

  // Scheduler state
  const [schedulerStatus, setSchedulerStatus] = useState<SchedulerStatus | null>(null);
  const [schedulerLoading, setSchedulerLoading] = useState(false);

  // Crawl logs state
  const [crawlLogs, setCrawlLogs] = useState<CrawlLog[]>([]);
  const [crawlLogsLoading, setCrawlLogsLoading] = useState(false);
  const [logFilter, setLogFilter] = useState('');
  const [logSourceFilter, setLogSourceFilter] = useState('');

  // Map data state
  const [mapNoticeItems, setMapNoticeItems] = useState<Array<{
    id: string; title: string; latitude: number; longitude: number;
    severity: string; noticeType: string; sourceName: string;
    country?: string; seaArea?: string;
  }>>([]);

  // --- Data Fetching ------------------------------------------
  const fetchStats = useCallback(async () => {
    setStatsLoading(true);
    try {
      const res = await fetch('/api/admin/stats');
      if (res.ok) {
        const data = await res.json();
        setStats(data.stats || null);
      }
    } catch {
      // Silently handle
    } finally {
      setStatsLoading(false);
    }
  }, []);

  const fetchUsers = useCallback(async () => {
    setUsersLoading(true);
    try {
      const res = await fetch('/api/admin/users');
      if (res.ok) {
        const data = await res.json();
        setUsers(data.users || []);
      }
    } catch {
      // Silently handle
    } finally {
      setUsersLoading(false);
    }
  }, []);

  const fetchSchedulerStatus = useCallback(async () => {
    setSchedulerLoading(true);
    try {
      const res = await fetch('/api/admin/scheduler/status');
      if (res.ok) {
        const data = await res.json();
        setSchedulerStatus(data);
      }
    } catch {
      /* silent */
    } finally {
      setSchedulerLoading(false);
    }
  }, []);

  const fetchCrawlLogs = useCallback(async () => {
    setCrawlLogsLoading(true);
    try {
      const res = await fetch('/api/admin/crawl-logs?limit=50');
      if (res.ok) {
        const data = await res.json();
        setCrawlLogs(data.logs || []);
      }
    } catch {
      // Silently handle
    } finally {
      setCrawlLogsLoading(false);
    }
  }, []);

  const fetchMapNotices = useCallback(async () => {
    try {
      const res = await fetch('/api/maritime/notices?limit=500');
      if (res.ok) {
        const data = await res.json();
        setMapNoticeItems(
          (data.notices || [])
            .filter((n: any) => n.latitude !== null && n.longitude !== null && n.status === 'active')
            .map((n: any) => ({
              id: n.id, title: n.title, latitude: n.latitude, longitude: n.longitude,
              severity: n.severity, noticeType: n.noticeType, sourceName: n.sourceName,
              country: n.country, seaArea: n.seaArea,
            })),
        );
      }
    } catch { /* silent */ }
  }, []);

  useEffect(() => {
    fetchStats();
    fetchUsers();
    fetchSchedulerStatus();
    fetchCrawlLogs();
    fetchMapNotices();
  }, [fetchStats, fetchUsers, fetchSchedulerStatus, fetchCrawlLogs, fetchMapNotices]);

  // --- Handlers -----------------------------------------------
  const handleReloadScheduler = async () => {
    try {
      const res = await fetch('/api/admin/scheduler/reload', { method: 'POST' });
      if (res.ok) {
        toast.success('调度器已重新加载');
        await fetchSchedulerStatus();
      }
    } catch {
      toast.error('重新加载调度器失败');
    }
  };

  const handleClearLogs = async () => {
    try {
      const res = await fetch('/api/admin/crawl-logs', { method: 'DELETE' });
      if (res.ok) {
        toast.success('采集日志已清空');
        setCrawlLogs([]);
      }
    } catch {
      toast.error('清空日志失败');
    }
  };

  const handleUserRoleChange = async (userId: string, newRole: string) => {
    if (userRoleChangingId) return;
    setUserRoleChangingId(userId);
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: newRole }),
      });
      if (!res.ok) throw new Error('角色更新失败');
      toast.success(`角色已更新为 ${getRoleLabel(newRole)}`);
      await fetchUsers();
    } catch {
      toast.error('角色更新失败');
    } finally {
      setUserRoleChangingId(null);
    }
  };

  const handleUserToggle = async (user: AdminUser) => {
    if (userTogglingId) return;
    setUserTogglingId(user.id);
    try {
      const res = await fetch(`/api/admin/users/${user.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !user.isActive }),
      });
      if (!res.ok) throw new Error('切换失败');
      toast.success(user.isActive ? '用户已禁用' : '用户已启用');
      await fetchUsers();
    } catch {
      toast.error('切换状态失败');
    } finally {
      setUserTogglingId(null);
    }
  };

  // --- Filtered logs ------------------------------------------
  const filteredLogs = crawlLogs.filter((log) => {
    const matchesStatus = !logFilter || log.status === logFilter;
    const matchesSource =
      !logSourceFilter || log.sourceName.toLowerCase().includes(logSourceFilter.toLowerCase());
    return matchesStatus && matchesSource;
  });

  // --- Render --------------------------------------------------
  return (
    <div className="bg-[#0a1929] min-h-full">
      <div className="px-4 md:px-6 lg:px-8 py-6 max-w-[1400px] mx-auto w-full">
        {/* Page Header */}
        <div className="mb-6">
          <h1 className="text-lg font-semibold text-slate-100 mb-1">系统监控</h1>
          <p className="text-sm text-slate-400">系统健康状态、用户管理和采集日志</p>
        </div>

        {/* Data Coverage Map */}
        <div className="relative h-[280px] rounded-xl overflow-hidden border border-slate-700/40 mb-6">
          {mapNoticeItems.length > 0 ? (
            <MaritimeMiniMap
              items={mapNoticeItems}
              className="w-full h-full"
              showLegend={true}
              fitBounds={true}
              defaultZoom={2}
              defaultCenter={[20, 110]}
            />
          ) : (
            <div className="flex items-center justify-center h-full bg-[#0f2744]">
              <div className="flex flex-col items-center gap-2 text-slate-500">
                <Globe2 className="h-8 w-8 text-slate-600" />
                <span className="text-sm">暂无地理数据</span>
              </div>
            </div>
          )}
          {/* Overlay labels */}
          <div className="absolute top-3 left-3 z-[1000] flex items-center gap-1.5 bg-[#0a1929]/80 backdrop-blur-sm border border-slate-700/50 rounded-lg px-2.5 py-1.5">
            <Globe2 className="h-3.5 w-3.5 text-cyan-400" />
            <span className="text-[10px] font-medium text-slate-300">数据覆盖总览</span>
          </div>
          {mapNoticeItems.length > 0 && (
            <div className="absolute bottom-3 right-3 z-[1000] bg-[#0a1929]/80 backdrop-blur-sm border border-slate-700/50 rounded-lg px-2.5 py-1.5 text-[10px] text-slate-400">
              {mapNoticeItems.length} 个数据点
            </div>
          )}
        </div>

        {/* Overview Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          <div className="bg-[#0f2744] border border-slate-700/40 rounded-xl p-4 border-l-4 border-l-cyan-500">
            <div className="flex items-center gap-2 mb-1">
              <FileText className="h-4 w-4 text-cyan-400" />
              <span className="text-xs text-slate-400">总通告</span>
            </div>
            <div className="text-2xl font-bold text-slate-100">
              {stats?.totalNotices ?? '-'}
            </div>
          </div>
          <div className="bg-[#0f2744] border border-slate-700/40 rounded-xl p-4 border-l-4 border-l-emerald-500">
            <div className="flex items-center gap-2 mb-1">
              <Database className="h-4 w-4 text-emerald-400" />
              <span className="text-xs text-slate-400">数据源</span>
            </div>
            <div className="text-2xl font-bold text-slate-100">
              {stats?.sources.total ?? '-'}
              <span className="text-sm font-normal text-emerald-400 ml-1">
                ({stats?.sources.enabled ?? 0} 启用)
              </span>
            </div>
          </div>
          <div className="bg-[#0f2744] border border-slate-700/40 rounded-xl p-4 border-l-4 border-l-violet-500">
            <div className="flex items-center gap-2 mb-1">
              <Cpu className="h-4 w-4 text-violet-400" />
              <span className="text-xs text-slate-400">活跃代理</span>
            </div>
            <div className="text-2xl font-bold text-slate-100">
              {stats?.agents.active ?? '-'}
              <span className="text-sm font-normal text-slate-400 ml-1">
                / {stats?.agents.total ?? '-'}
              </span>
            </div>
          </div>
          <div className="bg-[#0f2744] border border-slate-700/40 rounded-xl p-4 border-l-4 border-l-amber-500">
            <div className="flex items-center gap-2 mb-1">
              <Users className="h-4 w-4 text-amber-400" />
              <span className="text-xs text-slate-400">总用户</span>
            </div>
            <div className="text-2xl font-bold text-slate-100">
              {users.length}
            </div>
          </div>
        </div>

        {/* Two Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left Column */}
          <div className="space-y-6">
            {/* Scheduler Status */}
            <div className="bg-[#0f2744] border border-slate-700/40 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-700/40 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Zap className="h-4 w-4 text-amber-400" />
                  <h2 className="text-sm font-semibold text-slate-200">调度器状态</h2>
                  {schedulerLoading && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-500 ml-1" />
                  )}
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleReloadScheduler}
                  disabled={schedulerLoading}
                  className="h-7 text-xs gap-1.5 rounded-lg border-amber-500/30 text-amber-400 hover:bg-amber-500/10"
                >
                  <RefreshCw className="h-3 w-3" />
                  重载调度
                </Button>
              </div>
              <div className="p-5">
                {schedulerStatus ? (
                  <div className="space-y-4">
                    {/* Status summary */}
                    <div className="flex flex-wrap items-center gap-6">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-slate-500">状态:</span>
                        {schedulerStatus.initialized ? (
                          <span className="flex items-center gap-1 text-xs text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            运行中
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-xs text-amber-400">
                            <XCircle className="h-3.5 w-3.5" />
                            未初始化
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-slate-500">已调度:</span>
                        <span className="text-sm font-semibold text-cyan-400">
                          {schedulerStatus.totalTimers}
                        </span>
                        <span className="text-xs text-slate-500">个</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-slate-500">运行:</span>
                        <span className="text-sm font-semibold text-slate-200">
                          {schedulerStatus.uptime >= 3600
                            ? `${Math.floor(schedulerStatus.uptime / 3600)}h ${Math.floor((schedulerStatus.uptime % 3600) / 60)}m`
                            : schedulerStatus.uptime >= 60
                              ? `${Math.floor(schedulerStatus.uptime / 60)}m ${Math.floor(schedulerStatus.uptime % 60)}s`
                              : `${Math.floor(schedulerStatus.uptime)}s`}
                        </span>
                      </div>
                    </div>

                    {/* Scheduled sources list */}
                    {schedulerStatus.sources.length > 0 && (
                      <div className="space-y-2">
                        <span className="text-xs text-slate-500 block">已调度数据源:</span>
                        <ScrollArea className="max-h-96">
                          <div className="space-y-2 pr-2">
                            {schedulerStatus.sources.map((src) => (
                              <div
                                key={src.sourceId}
                                className="bg-[#0a1929] border border-slate-700/30 rounded-lg p-3"
                              >
                                <div className="flex items-center gap-2 mb-1">
                                  {src.isActive ? (
                                    <div className="h-2 w-2 rounded-full bg-emerald-400 shrink-0" />
                                  ) : (
                                    <div className="h-2 w-2 rounded-full bg-slate-600 shrink-0" />
                                  )}
                                  <span className="text-xs font-medium text-slate-200 truncate">
                                    {src.sourceName}
                                  </span>
                                  <Badge
                                    variant="outline"
                                    className="ml-auto text-[9px] px-1 py-0 bg-slate-800/60 border-slate-600/40 text-slate-500 shrink-0"
                                  >
                                    {src.sourceType}
                                  </Badge>
                                </div>
                                <div className="flex items-center gap-3 text-[11px] text-slate-500 pl-4">
                                  <span className="flex items-center gap-1">
                                    <Clock className="h-3 w-3" />
                                    {src.intervalDisplay || '-'}
                                  </span>
                                  {src.nextRunAt && (
                                    <span>
                                      下次: {new Date(src.nextRunAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}
                                    </span>
                                  )}
                                  {src.lastRunAt && (
                                    <span>
                                      上次: {formatRelativeTime(src.lastRunAt)}
                                    </span>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </ScrollArea>
                      </div>
                    )}
                  </div>
                ) : (
                  !schedulerLoading && (
                    <div className="flex flex-col items-center justify-center py-8 gap-2 text-slate-500">
                      <Zap className="h-8 w-8 text-slate-700" />
                      <span className="text-xs">无法获取调度器状态</span>
                    </div>
                  )
                )}
              </div>
            </div>
          </div>

          {/* Right Column */}
          <div className="space-y-6">
            {/* User Management */}
            <div className="bg-[#0f2744] border border-slate-700/40 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-700/40">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-violet-400" />
                  <h2 className="text-sm font-semibold text-slate-200">用户管理</h2>
                  <Badge
                    variant="outline"
                    className="ml-auto text-[10px] px-1.5 py-0 bg-slate-800/60 border-slate-600/40 text-slate-400"
                  >
                    {users.length}
                  </Badge>
                </div>
              </div>
              <div className="max-h-96 overflow-y-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="border-slate-700/40 bg-[#0a1929]/50 hover:bg-[#0a1929]/50">
                      <TableHead className="text-slate-500 font-medium text-xs">用户</TableHead>
                      <TableHead className="text-slate-500 font-medium text-xs">角色</TableHead>
                      <TableHead className="text-slate-500 font-medium text-xs">状态</TableHead>
                      <TableHead className="text-slate-500 font-medium text-xs text-right">操作</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {usersLoading ? (
                      <TableRow className="border-slate-700/40">
                        <TableCell colSpan={4} className="h-24">
                          <div className="flex items-center justify-center gap-2 text-slate-400">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span className="text-xs">加载中...</span>
                          </div>
                        </TableCell>
                      </TableRow>
                    ) : users.length === 0 ? (
                      <TableRow className="border-slate-700/40">
                        <TableCell colSpan={4} className="h-24">
                          <div className="flex flex-col items-center justify-center gap-1 text-slate-500">
                            <Users className="h-6 w-6 text-slate-700" />
                            <span className="text-xs">暂无注册用户</span>
                          </div>
                        </TableCell>
                      </TableRow>
                    ) : (
                      users.map((user) => (
                        <TableRow
                          key={user.id}
                          className="border-slate-700/30 hover:bg-[#0a1929]/30"
                        >
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <div className="h-7 w-7 rounded-full bg-cyan-600/20 flex items-center justify-center shrink-0">
                                <span className="text-[11px] font-bold text-cyan-300">
                                  {user.name.charAt(0).toUpperCase()}
                                </span>
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-medium text-slate-200 truncate max-w-[100px]">
                                  {user.name}
                                </div>
                                <div className="text-[10px] text-slate-500 truncate max-w-[120px]">
                                  {user.email}
                                </div>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Select
                              value={user.role}
                              onValueChange={(val) => handleUserRoleChange(user.id, val)}
                              disabled={userRoleChangingId === user.id}
                            >
                              <SelectTrigger className="h-7 w-[100px] bg-[#0a1929] border-slate-700/40 text-slate-300 text-[11px] rounded-lg">
                                {userRoleChangingId === user.id ? (
                                  <span className="flex items-center gap-1">
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  </span>
                                ) : (
                                  <SelectValue />
                                )}
                              </SelectTrigger>
                              <SelectContent className="bg-[#0f2744] border-slate-700/40">
                                {ROLE_OPTIONS.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value} className="text-slate-200 text-xs">
                                    {opt.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell>
                            <button
                              onClick={() => handleUserToggle(user)}
                              disabled={userTogglingId === user.id}
                              className="flex items-center gap-1.5"
                            >
                              {userTogglingId === user.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-500" />
                              ) : user.isActive ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                              ) : (
                                <XCircle className="h-3.5 w-3.5 text-slate-500" />
                              )}
                              <span
                                className={`text-[11px] ${user.isActive ? 'text-emerald-400' : 'text-slate-500'}`}
                              >
                                {user.isActive ? '正常' : '禁用'}
                              </span>
                            </button>
                          </TableCell>
                          <TableCell className="text-right">
                            <Badge
                              variant="outline"
                              className={`text-[10px] px-1.5 py-0 border ${getRoleBadgeColor(user.role)}`}
                            >
                              {getRoleLabel(user.role)}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          </div>
        </div>

        {/* Crawl Logs Section - Full Width */}
        <div className="mt-6">
          <div className="bg-[#0f2744] border border-slate-700/40 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-700/40">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <div className="flex items-center gap-2">
                  <Timer className="h-4 w-4 text-cyan-400" />
                  <h2 className="text-sm font-semibold text-slate-200">采集日志</h2>
                  <Badge
                    variant="outline"
                    className="ml-1 text-[10px] px-1.5 py-0 bg-slate-800/60 border-slate-600/40 text-slate-400"
                  >
                    {filteredLogs.length}
                  </Badge>
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-slate-500" />
                    <Input
                      placeholder="来源筛选..."
                      value={logSourceFilter}
                      onChange={(e) => setLogSourceFilter(e.target.value)}
                      className="h-7 pl-7 pr-3 bg-[#0a1929] border-slate-700/40 text-slate-200 placeholder:text-slate-500 text-xs w-[140px] rounded-lg focus:ring-cyan-500/30 focus:border-cyan-500/50"
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    {[
                      { value: '', label: '全部' },
                      { value: 'success', label: '成功' },
                      { value: 'failed', label: '失败' },
                      { value: 'running', label: '运行中' },
                      { value: 'timeout', label: '超时' },
                    ].map((f) => (
                      <Button
                        key={f.value}
                        variant={logFilter === f.value ? 'default' : 'outline'}
                        onClick={() => setLogFilter(f.value)}
                        className={
                          logFilter === f.value
                            ? 'bg-slate-600 text-slate-100 hover:bg-slate-500 gap-1 h-7 text-[11px] px-2 rounded-lg'
                            : 'border-slate-700/40 text-slate-400 hover:text-slate-300 hover:bg-slate-700/40 gap-1 h-7 text-[11px] px-2 rounded-lg'
                        }
                      >
                        <Filter className="h-2.5 w-2.5" />
                        {f.label}
                      </Button>
                    ))}
                  </div>
                  <Separator orientation="vertical" className="h-6 bg-slate-700/40" />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={fetchCrawlLogs}
                    disabled={crawlLogsLoading}
                    className="h-7 text-xs gap-1.5 rounded-lg border-slate-600/50 text-slate-400 hover:bg-slate-700/40"
                  >
                    <RefreshCw className={`h-3 w-3 ${crawlLogsLoading ? 'animate-spin' : ''}`} />
                    刷新
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleClearLogs}
                    disabled={crawlLogs.length === 0}
                    className="h-7 text-xs gap-1.5 rounded-lg border-red-500/30 text-red-400 hover:bg-red-500/10"
                  >
                    <Trash2 className="h-3 w-3" />
                    清空
                  </Button>
                </div>
              </div>
            </div>

            <div className="max-h-96 overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-slate-700/40 bg-[#0a1929]/50 hover:bg-[#0a1929]/50">
                    <TableHead className="text-slate-500 font-medium text-xs">数据源</TableHead>
                    <TableHead className="text-slate-500 font-medium text-xs">状态</TableHead>
                    <TableHead className="text-slate-500 font-medium text-xs text-center">通告</TableHead>
                    <TableHead className="text-slate-500 font-medium text-xs">耗时</TableHead>
                    <TableHead className="text-slate-500 font-medium text-xs">触发</TableHead>
                    <TableHead className="text-slate-500 font-medium text-xs">时间</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {crawlLogsLoading ? (
                    <TableRow className="border-slate-700/40">
                      <TableCell colSpan={6} className="h-24">
                        <div className="flex items-center justify-center gap-2 text-slate-400">
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span className="text-xs">加载中...</span>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : filteredLogs.length === 0 ? (
                    <TableRow className="border-slate-700/40">
                      <TableCell colSpan={6} className="h-24">
                        <div className="flex flex-col items-center justify-center gap-1 text-slate-500">
                          <Timer className="h-6 w-6 text-slate-700" />
                          <span className="text-xs">
                            {logFilter || logSourceFilter ? '没有匹配的日志' : '暂无采集日志'}
                          </span>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredLogs.map((log) => (
                      <TableRow
                        key={log.id}
                        className="border-slate-700/30 hover:bg-[#0a1929]/30"
                      >
                        <TableCell className="text-xs font-medium text-slate-200">
                          <span className="truncate max-w-[140px] inline-block">
                            {log.sourceName}
                          </span>
                        </TableCell>
                        <TableCell>
                          <CrawlStatusBadge status={log.status} />
                        </TableCell>
                        <TableCell className="text-center text-xs text-slate-300">
                          {log.noticeCount}
                          {log.skippedCount > 0 && (
                            <span className="text-slate-500 ml-1">(+{log.skippedCount})</span>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-slate-400">
                          {log.elapsedMs > 60000
                            ? `${(log.elapsedMs / 60000).toFixed(1)}m`
                            : `${(log.elapsedMs / 1000).toFixed(1)}s`}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={`text-[10px] px-1.5 py-0 ${
                              log.triggeredBy === 'manual'
                                ? 'bg-violet-500/10 border-violet-500/20 text-violet-400'
                                : log.triggeredBy === 'scheduled'
                                  ? 'bg-cyan-500/10 border-cyan-500/20 text-cyan-400'
                                  : 'bg-slate-800/60 border-slate-600/40 text-slate-400'
                            }`}
                          >
                            {log.triggeredBy === 'manual'
                              ? '手动'
                              : log.triggeredBy === 'scheduled'
                                ? '定时'
                                : 'API'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-[11px] text-slate-500">
                          {formatRelativeTime(log.startedAt)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
