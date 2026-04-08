'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import {
  Settings,
  Database,
  Globe2,
  Activity,
  Plus,
  Pencil,
  Trash2,
  Play,
  RefreshCw,
  Search,
  X,
  Loader2,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  FileText,
  Cpu,
  Server,
  Shield,
  MapPin,
  ToggleLeft,
  ExternalLink,
  Users,
  Timer,
  ThumbsUp,
  ThumbsDown,
  Crosshair,
  Eye,
  Filter,
  Zap,
  Anchor,
  ChevronLeft,
  Map,
  Maximize2,
  Minimize2,
  Layers,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs';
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
import { toast } from 'sonner';
import {
  MARITIME_COUNTRIES,
  MARITIME_REGIONS,
  NOTICE_TYPES,
  SEVERITY_LEVELS,
  formatRelativeTime,
  getNoticeTypeLabel,
  getSeverityLabel,
} from './types';
import type { CrawlLog } from './types';

// Dynamic import for MaritimeMiniMap (requires browser APIs)
const MaritimeMiniMap = dynamic(
  () => import('@/components/maritime/MaritimeMiniMap').then((m) => ({ default: m.default })),
  { ssr: false, loading: () => <div className="flex items-center justify-center h-full bg-[#0a1929] text-slate-400 text-sm">加载地图...</div> },
);

// --- Types -----------------------------------------------------
interface DataSource {
  id: string;
  name: string;
  country: string;
  region: string;
  organization: string;
  sourceType: string;
  baseUrl: string;
  crawlConfig: string;
  enabled: boolean;
  lastCrawlAt: string | null;
  noticeCount: number;
  createdAt: string;
  updatedAt: string;
  // Schedule config
  schedule: string;
  crawlInterval: string;
  timeoutMs: number;
  maxItems: number;
  retryCount: number;
  retryDelayMs: number;
}

interface CountryInfo {
  name: string;
  noticeCount: number;
}

interface RegionInfo {
  name: string;
  noticeCount: number;
}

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
  recentLogs: Array<{
    id: string;
    action: string;
    level: string;
    details: string;
    createdAt: string;
  }>;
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
}

const ROLE_OPTIONS = [
  { value: 'navigator', label: '航海员' },
  { value: 'fleet_manager', label: '船舶管理员' },
  { value: 'data_admin', label: '数据管理员' },
  { value: 'sysadmin', label: '系统管理员' },
];

const getRoleLabel = (role: string) => {
  return ROLE_OPTIONS.find((o) => o.value === role)?.label || role;
};

const getRoleBadgeColor = (role: string) => {
  switch (role) {
    case 'sysadmin': return 'bg-red-500/10 border-red-500/20 text-red-400';
    case 'data_admin': return 'bg-violet-500/10 border-violet-500/20 text-violet-400';
    case 'fleet_manager': return 'bg-amber-500/10 border-amber-500/20 text-amber-400';
    default: return 'bg-cyan-500/10 border-cyan-500/20 text-cyan-400';
  }
};

interface AdminPanelProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onNoticesUpdate?: () => void;
  /** When true, renders as a full-page layout (no Dialog). Default: false */
  embedded?: boolean;
}

const SOURCE_TYPE_OPTIONS = [
  { value: 'web_search', label: '网络搜索' },
  { value: 'echart_cn', label: '电子海图(echart.cn)' },
  { value: 'noaa', label: 'NOAA' },
  { value: 'pdf_list', label: 'PDF列表' },
  { value: 'api', label: 'API接口' },
  { value: 'rss', label: 'RSS订阅' },
];

const CRAWL_INTERVAL_OPTIONS = [
  { value: 'none', label: '不自动采集' },
  { value: '30m', label: '每30分钟' },
  { value: '1h', label: '每1小时' },
  { value: '6h', label: '每6小时' },
  { value: '12h', label: '每12小时' },
  { value: '1d', label: '每天' },
  { value: '1w', label: '每周' },
  { value: 'custom', label: '自定义cron表达式' },
];

const DEFAULT_CRAWL_CONFIG = JSON.stringify(
  {
    keywords: ['改正通告', '航行警告'],
    regions: ['南海', '东海'],
    pdfPattern: '',
    listSelector: '',
    noticeTypes: ['correction_notice'],
  },
  null,
  2,
);

const DEFAULT_SCHEDULE_CONFIG = {
  crawlInterval: '',
  schedule: '',
  timeoutMs: 120000,
  maxItems: 50,
  retryCount: 2,
  retryDelayMs: 30000,
};

// --- Helper: crawl log status badge -------------------------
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

// --- Helper: confidence progress bar ------------------------
function ConfidenceBar({ value }: { value: number }) {
  const pct = Math.round(value * 100);
  const color = pct >= 80 ? 'bg-emerald-500' : pct >= 50 ? 'bg-amber-500' : 'bg-red-500';
  const textColor = pct >= 80 ? 'text-emerald-400' : pct >= 50 ? 'text-amber-400' : 'text-red-400';
  return (
    <div className="flex items-center gap-2 w-full max-w-[120px]">
      <div className="flex-1 h-1.5 bg-gray-700 rounded-full overflow-hidden">
        <div className={`h-full ${color} rounded-full transition-all`} style={{ width: `${pct}%` }} />
      </div>
      <span className={`text-[10px] font-medium ${textColor} w-8 text-right`}>{pct}%</span>
    </div>
  );
}

// --- Main Component --------------------------------------------
export function AdminPanel({ open, onOpenChange, onNoticesUpdate, embedded = false }: AdminPanelProps) {
  const [activeTab, setActiveTab] = useState('sources');

  // Sources state
  const [sources, setSources] = useState<DataSource[]>([]);
  const [sourcesLoading, setSourcesLoading] = useState(false);
  const [sourcesSearch, setSourcesSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<DataSource | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [runningId, setRunningId] = useState<string | null>(null);

  // Source form state
  const [formOpen, setFormOpen] = useState(false);
  const [editingSource, setEditingSource] = useState<DataSource | null>(null);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    country: '',
    region: '',
    organization: '',
    sourceType: 'web_search',
    baseUrl: '',
    crawlConfig: DEFAULT_CRAWL_CONFIG,
    enabled: true,
    crawlInterval: 'none',
    schedule: '',
    timeoutMs: 120,
    maxItems: 50,
    retryCount: 2,
    retryDelayMs: 30,
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  // Countries & Regions state
  const [countries, setCountries] = useState<CountryInfo[]>([]);
  const [regions, setRegions] = useState<RegionInfo[]>([]);
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoSearch, setGeoSearch] = useState('');

  // Stats state
  const [stats, setStats] = useState<SystemStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);

  // Users state
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [userTogglingId, setUserTogglingId] = useState<string | null>(null);
  const [userRoleChangingId, setUserRoleChangingId] = useState<string | null>(null);

  // Crawl logs state
  const [crawlLogs, setCrawlLogs] = useState<CrawlLog[]>([]);
  const [crawlLogsLoading, setCrawlLogsLoading] = useState(false);

  // Scheduler state
  const [schedulerStatus, setSchedulerStatus] = useState<{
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
  } | null>(null);
  const [schedulerLoading, setSchedulerLoading] = useState(false);
  const [logFilter, setLogFilter] = useState('');

  // Map overview state
  interface MapNotice {
    id: string;
    title: string;
    latitude: number;
    longitude: number;
    severity?: string;
    noticeType?: string;
    sourceName?: string;
    country?: string;
    seaArea?: string;
  }
  const [mapNotices, setMapNotices] = useState<MapNotice[]>([]);
  const [mapLoading, setMapLoading] = useState(false);
  const [mapSelectedId, setMapSelectedId] = useState<string | null>(null);
  const [mapSeverityFilter, setMapSeverityFilter] = useState('');
  const [mapNoticeTypeFilter, setMapNoticeTypeFilter] = useState('');
  const [mapFullscreen, setMapFullscreen] = useState(false);
  const [mapHighlightSourceId, setMapHighlightSourceId] = useState<string | null>(null);
  const [mapHighlightCountry, setMapHighlightCountry] = useState<string | null>(null);

  // Notice review state
  const [reviewNotices, setReviewNotices] = useState<ReviewNotice[]>([]);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewVerifiedTotal, setReviewVerifiedTotal] = useState(0);
  const [reviewActionId, setReviewActionId] = useState<string | null>(null);
  const [reviewFilters, setReviewFilters] = useState({
    noticeType: '',
    severity: '',
    source: '',
  });

  // --- Data Fetching ----------------------------------------
  const fetchSources = useCallback(async () => {
    setSourcesLoading(true);
    try {
      const params = new URLSearchParams();
      if (sourcesSearch) params.set('search', sourcesSearch);
      const res = await fetch(`/api/admin/sources?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setSources(data.sources || []);
      }
    } catch {
      // Silently handle
    } finally {
      setSourcesLoading(false);
    }
  }, [sourcesSearch]);

  const fetchCountries = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/countries');
      if (res.ok) {
        const data = await res.json();
        setCountries(data.countries || []);
      }
    } catch {
      // Silently handle
    }
  }, []);

  const fetchRegions = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/regions');
      if (res.ok) {
        const data = await res.json();
        setRegions(data.regions || []);
      }
    } catch {
      // Silently handle
    }
  }, []);

  const fetchGeo = useCallback(async () => {
    setGeoLoading(true);
    await Promise.all([fetchCountries(), fetchRegions()]);
    setGeoLoading(false);
  }, [fetchCountries, fetchRegions]);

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

  const fetchMapNotices = useCallback(async () => {
    setMapLoading(true);
    try {
      const res = await fetch('/api/maritime/notices?limit=500');
      if (res.ok) {
        const data = await res.json();
        const notices = (data.notices || []).filter(
          (n: Record<string, unknown>) => n.latitude != null && n.longitude != null,
        );
        setMapNotices(notices);
      }
    } catch {
      // Silently handle
    } finally {
      setMapLoading(false);
    }
  }, []);

  const fetchReviewNotices = useCallback(async () => {
    setReviewLoading(true);
    try {
      const params = new URLSearchParams();
      if (reviewFilters.noticeType && reviewFilters.noticeType !== '__all') params.set('noticeType', reviewFilters.noticeType);
      if (reviewFilters.severity && reviewFilters.severity !== '__all') params.set('severity', reviewFilters.severity);
      if (reviewFilters.source) params.set('source', reviewFilters.source);
      params.set('limit', '50');
      const res = await fetch(`/api/admin/notices/review?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setReviewNotices(data.notices || []);
        setReviewVerifiedTotal(data.verifiedTotal || 0);
      }
    } catch {
      // Silently handle
    } finally {
      setReviewLoading(false);
    }
  }, [reviewFilters]);

  useEffect(() => {
    // In embedded mode, always fetch. In dialog mode, only when open.
    const shouldFetch = embedded ? true : open;
    if (!shouldFetch) return;
    // Always fetch map notices in embedded mode for the persistent map
    if (embedded) fetchMapNotices();
    if (activeTab === 'map') fetchMapNotices();
    else if (activeTab === 'sources') fetchSources();
    else if (activeTab === 'geo') fetchGeo();
    else if (activeTab === 'status') fetchStats();
    else if (activeTab === 'users') fetchUsers();
    else if (activeTab === 'crawl') {
      fetchSchedulerStatus();
      fetchCrawlLogs();
    }
    else if (activeTab === 'review') fetchReviewNotices();
    // Reset map highlights when switching tabs
    setMapHighlightSourceId(null);
    setMapHighlightCountry(null);
  }, [embedded, open, activeTab]);

  // --- Source CRUD Handlers ---------------------------------
  const openAddForm = () => {
    setEditingSource(null);
    setFormData({
      name: '',
      country: '',
      region: '',
      organization: '',
      sourceType: 'web_search',
      baseUrl: '',
      crawlConfig: DEFAULT_CRAWL_CONFIG,
      enabled: true,
      crawlInterval: 'none',
      schedule: '',
      timeoutMs: 120,
      maxItems: 50,
      retryCount: 2,
      retryDelayMs: 30,
    });
    setFormErrors({});
    setFormOpen(true);
  };

  const openEditForm = (source: DataSource) => {
    setEditingSource(source);
    setFormData({
      name: source.name,
      country: source.country,
      region: source.region,
      organization: source.organization,
      sourceType: source.sourceType,
      baseUrl: source.baseUrl,
      crawlConfig: source.crawlConfig || '{}',
      enabled: source.enabled,
      crawlInterval: source.crawlInterval || 'none',
      schedule: source.schedule || '',
      timeoutMs: source.timeoutMs ? Math.round(source.timeoutMs / 1000) : 120,
      maxItems: source.maxItems || 50,
      retryCount: source.retryCount || 2,
      retryDelayMs: source.retryDelayMs ? Math.round(source.retryDelayMs / 1000) : 30,
    });
    setFormErrors({});
    setFormOpen(true);
  };

  const validateForm = () => {
    const errors: Record<string, string> = {};
    if (!formData.name.trim()) errors.name = '名称不能为空';
    if (formData.crawlConfig) {
      try {
        JSON.parse(formData.crawlConfig);
      } catch {
        errors.crawlConfig = '必须是有效的JSON格式';
      }
    }
    if (formData.crawlInterval === 'custom' && !formData.schedule.trim()) {
      errors.schedule = '自定义cron表达式不能为空';
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmitForm = async () => {
    if (!validateForm() || formSubmitting) return;
    setFormSubmitting(true);
    try {
      const url = editingSource
        ? `/api/admin/sources/${editingSource.id}`
        : '/api/admin/sources';
      const method = editingSource ? 'PUT' : 'POST';

      const payload = {
        ...formData,
        crawlInterval: formData.crawlInterval === 'none' ? '' : formData.crawlInterval,
        timeoutMs: (formData.timeoutMs || 120) * 1000,
        retryDelayMs: (formData.retryDelayMs || 30) * 1000,
      };

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || '操作失败');
      }

      toast.success(editingSource ? '数据源已更新' : '数据源已创建');
      setFormOpen(false);
      await fetchSources();
      onNoticesUpdate?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '操作失败');
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/sources/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || '删除失败');
      }
      toast.success(`数据源 "${deleteTarget.name}" 已删除`);
      setDeleteTarget(null);
      await fetchSources();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除失败');
    } finally {
      setDeleting(false);
    }
  };

  const handleToggle = async (source: DataSource) => {
    if (togglingId) return;
    setTogglingId(source.id);
    try {
      const res = await fetch(`/api/admin/sources/${source.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: !source.enabled }),
      });
      if (!res.ok) throw new Error('切换失败');
      toast.success(source.enabled ? '数据源已禁用' : '数据源已启用');
      await fetchSources();
    } catch {
      toast.error('切换状态失败');
    } finally {
      setTogglingId(null);
    }
  };

  const handleRun = async (source: DataSource) => {
    if (runningId) return;
    setRunningId(source.id);
    try {
      const res = await fetch(`/api/admin/run/${source.id}`, {
        method: 'POST',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || '运行失败');
      }
      const data = await res.json();
      toast.success(data.message || '抓取任务已触发');
      await fetchSources();
      onNoticesUpdate?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '触发抓取失败');
    } finally {
      setRunningId(null);
    }
  };

  const getSourceTypeLabel = (type: string) => {
    return SOURCE_TYPE_OPTIONS.find((o) => o.value === type)?.label || type;
  };

  const formatCrawlTime = (dateStr: string | null) => {
    if (!dateStr) return '从未';
    return formatRelativeTime(dateStr);
  };

  // --- User Management Handlers ---------------------------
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
      toast.success(`角色已更新为-${getRoleLabel(newRole)}-`);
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

  // --- Notice Review Handlers ------------------------------
  const handleVerifyNotice = async (noticeId: string) => {
    if (reviewActionId) return;
    setReviewActionId(noticeId);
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
      await fetchReviewNotices();
      onNoticesUpdate?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '审核失败');
    } finally {
      setReviewActionId(null);
    }
  };

  const handleRejectNotice = async (noticeId: string) => {
    if (reviewActionId) return;
    setReviewActionId(noticeId);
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
      await fetchReviewNotices();
      onNoticesUpdate?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '驳回失败');
    } finally {
      setReviewActionId(null);
    }
  };

  // --- Filtered geo data -----------------------------------
  const filteredCountries = countries.filter((c) =>
    geoSearch ? c.name.toLowerCase().includes(geoSearch.toLowerCase()) : true,
  );
  const filteredRegions = regions.filter((r) =>
    geoSearch ? r.name.toLowerCase().includes(geoSearch.toLowerCase()) : true,
  );

  // --- Filtered crawl logs --------------------------------
  const filteredCrawlLogs = crawlLogs.filter((log) =>
    logFilter ? log.sourceName.toLowerCase().includes(logFilter.toLowerCase()) : true,
  );

  // --- Computed admin map items based on active tab ----------
  const adminMapItems = useMemo(() => {
    let items = mapNotices;
    // In review tab, show only unverified review notices with coordinates
    if (activeTab === 'review') {
      items = reviewNotices
        .filter((n) => n.latitude != null && n.longitude != null)
        .map((n) => ({ ...n, latitude: n.latitude!, longitude: n.longitude! }));
    }
    // Highlight notices for a specific source
    if (mapHighlightSourceId) {
      const srcName = sources.find((s) => s.id === mapHighlightSourceId)?.name;
      if (srcName) items = items.filter((n) => n.sourceName === srcName);
    }
    // Highlight notices for a specific country
    if (mapHighlightCountry) {
      items = items.filter((n) => n.country === mapHighlightCountry);
    }
    return items;
  }, [activeTab, mapNotices, reviewNotices, mapHighlightSourceId, mapHighlightCountry, sources]);

  // --- Filtered map notices for display (severity + type filters) ----
  const filteredAdminMapItems = useMemo(() => {
    let items = adminMapItems;
    if (mapSeverityFilter) items = items.filter((n) => n.severity === mapSeverityFilter);
    if (mapNoticeTypeFilter) items = items.filter((n) => n.noticeType === mapNoticeTypeFilter);
    return items;
  }, [adminMapItems, mapSeverityFilter, mapNoticeTypeFilter]);

  // --- Legacy filteredMapNotices (for backward compat with EmbeddedTabContent) ----
  const filteredMapNotices = filteredAdminMapItems;

  // --- Sidebar Navigation Items -------------------------
  const NAV_ITEMS = [
    { key: 'map', label: '地图概览', icon: Map, description: '全局查看所有海事通告的地理分布' },
    { key: 'sources', label: '数据源管理', icon: Database, description: '配置和管理海事数据采集源' },
    { key: 'geo', label: '国家/地区', icon: Globe2, description: '查看数据覆盖的国家和海域' },
    { key: 'status', label: '系统状态', icon: Activity, description: '系统健康监控和统计' },
    { key: 'users', label: '用户管理', icon: Users, description: '管理用户账号和权限' },
    { key: 'crawl', label: '采集任务', icon: Timer, description: '查看和管理定时采集任务' },
    { key: 'review', label: '通告审核', icon: Eye, description: '审查和管理通告数据质量' },
  ];

  // --- Render: Embedded (Full Page) ---
  if (embedded) {
    return (
      <div className="flex h-screen bg-gray-950 text-gray-100 overflow-hidden">
        <aside className="w-64 shrink-0 border-r border-gray-800 flex flex-col bg-gray-900/50">
          <div className="px-5 py-4 border-b border-gray-800 shrink-0">
            <Link href="/" className="flex items-center gap-2.5 group">
              <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-cyan-500 to-teal-600 flex items-center justify-center shadow-lg shadow-cyan-500/20">
                <Anchor className="h-4 w-4 text-white" />
              </div>
              <div className="flex flex-col leading-none">
                <span className="text-sm font-bold text-gray-100 group-hover:text-cyan-300 transition-colors">Maritime GIS</span>
                <span className="text-[10px] text-gray-500 font-medium">海事地图管理系统</span>
              </div>
            </Link>
          </div>
          <nav className="flex-1 py-3 px-3 space-y-1 overflow-y-auto">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => setActiveTab(item.key)}
                  className={
                    "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-all group " +
                    (isActive ? "bg-violet-500/15 text-violet-300 shadow-sm" : "text-gray-400 hover:bg-gray-800 hover:text-gray-200")
                  }
                >
                  <div className={
                    "h-8 w-8 rounded-lg flex items-center justify-center shrink-0 transition-colors " +
                    (isActive ? "bg-violet-500/20" : "bg-gray-800 group-hover:bg-gray-700")
                  }>
                    <Icon className={"h-4 w-4 " + (isActive ? "text-violet-400" : "text-gray-500 group-hover:text-gray-400")} />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className={"text-sm font-medium truncate " + (isActive ? "text-violet-200" : "")}>{item.label}</span>
                    <span className="text-[10px] text-gray-600 truncate hidden lg:block">{item.description}</span>
                  </div>
                </button>
              );
            })}
          </nav>
          <div className="px-3 py-3 border-t border-gray-800 shrink-0">
            <Link href="/" className="flex items-center gap-2 px-3 py-2 rounded-lg text-gray-500 hover:bg-gray-800 hover:text-gray-300 transition-colors text-sm">
              <ChevronLeft className="h-4 w-4" />返回地图
            </Link>
          </div>
        </aside>
        <main className="flex-1 flex flex-col min-w-0">
          {/* Header */}
          <div className="h-14 shrink-0 flex items-center justify-between px-6 border-b border-gray-800 bg-gray-900/30">
            <div className="flex items-center gap-3">
              <div className="h-8 w-8 rounded-lg bg-violet-500/15 flex items-center justify-center">
                <Settings className="h-4 w-4 text-violet-400" />
              </div>
              <div>
                <h1 className="text-base font-semibold text-gray-100">管理后台</h1>
                <p className="text-[11px] text-gray-500">{NAV_ITEMS.find((n) => n.key === activeTab)?.description}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {/* Map context indicator */}
              <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0f2744]/60 border border-slate-700/30">
                <Layers className="h-3.5 w-3.5 text-cyan-500/60" />
                <span className="text-[10px] text-slate-500">
                  {activeTab === 'review' ? '待审核通告' : activeTab === 'sources' ? (mapHighlightSourceId ? '数据源通告' : '全部通告') : activeTab === 'geo' ? (mapHighlightCountry ? mapHighlightCountry : '全部通告') : '全部通告'}
                </span>
                <span className="text-[10px] font-semibold text-cyan-400">{filteredAdminMapItems.length}</span>
              </div>
              <Link
                href="/"
                className="inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-md border border-gray-700 bg-background text-xs font-medium text-gray-400 shadow-xs hover:bg-gray-800 hover:text-gray-200 transition-colors dark:bg-input/30 dark:border-input dark:hover:bg-input/50"
              >
                <ChevronLeft className="h-3.5 w-3.5" />返回地图
              </Link>
            </div>
          </div>

          {/* Persistent Map Section */}
          <div className={`shrink-0 relative bg-[#0a1929] ${mapFullscreen ? 'h-[calc(100vh-3.5rem)]' : 'h-[45vh]'} border-b border-gray-800 transition-all duration-300`}>
            {/* Map Loading Overlay */}
            {mapLoading && (
              <div className="absolute inset-0 z-20 bg-[#0a1929]/80 flex items-center justify-center gap-3">
                <Loader2 className="h-6 w-6 animate-spin text-cyan-400" />
                <span className="text-sm text-slate-400">加载地图数据...</span>
              </div>
            )}

            {/* Map Toolbar - floating top bar */}
            <div className="absolute top-3 left-3 right-3 z-10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {/* Severity Filter */}
                <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0a1929]/90 backdrop-blur-sm border border-slate-700/50 shadow-lg">
                  <MapPin className="h-3 w-3 text-slate-500" />
                  <Select value={mapSeverityFilter || '__all'} onValueChange={(v) => setMapSeverityFilter(v === '__all' ? '' : v)}>
                    <SelectTrigger className="h-6 w-[90px] bg-transparent border-0 text-slate-300 text-[11px] px-1 py-0 focus:ring-0">
                      <SelectValue placeholder="级别" />
                    </SelectTrigger>
                    <SelectContent className="bg-gray-800 border-gray-700">
                      <SelectItem value="__all" className="text-gray-300 text-xs">全部级别</SelectItem>
                      {SEVERITY_LEVELS.map((s) => (
                        <SelectItem key={s.value} value={s.value} className="text-gray-300 text-xs">{s.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {/* Notice Type Filter */}
                <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0a1929]/90 backdrop-blur-sm border border-slate-700/50 shadow-lg">
                  <FileText className="h-3 w-3 text-slate-500" />
                  <Select value={mapNoticeTypeFilter || '__all'} onValueChange={(v) => setMapNoticeTypeFilter(v === '__all' ? '' : v)}>
                    <SelectTrigger className="h-6 w-[100px] bg-transparent border-0 text-slate-300 text-[11px] px-1 py-0 focus:ring-0">
                      <SelectValue placeholder="类型" />
                    </SelectTrigger>
                    <SelectContent className="bg-gray-800 border-gray-700 max-h-[200px]">
                      <SelectItem value="__all" className="text-gray-300 text-xs">全部类型</SelectItem>
                      {NOTICE_TYPES.map((t) => (
                        <SelectItem key={t.value} value={t.value} className="text-gray-300 text-xs">{t.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {/* Stats */}
                <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0a1929]/90 backdrop-blur-sm border border-slate-700/50 shadow-lg">
                  <span className="text-[11px] text-slate-500">通告:</span>
                  <span className="text-[11px] font-semibold text-cyan-400">{filteredAdminMapItems.length}</span>
                  {adminMapItems.length !== filteredAdminMapItems.length && (
                    <span className="text-[10px] text-slate-600">/ {adminMapItems.length}</span>
                  )}
                </div>
                {/* Clear highlights */}
                {(mapHighlightSourceId || mapHighlightCountry) && (
                  <button
                    onClick={() => { setMapHighlightSourceId(null); setMapHighlightCountry(null); }}
                    className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-amber-500/10 backdrop-blur-sm border border-amber-500/30 shadow-lg text-[11px] text-amber-400 hover:bg-amber-500/20 transition-colors"
                  >
                    <X className="h-3 w-3" />
                    清除筛选
                  </button>
                )}
                {/* Refresh */}
                <button
                  onClick={fetchMapNotices}
                  disabled={mapLoading}
                  className="flex items-center justify-center h-7 w-7 rounded-lg bg-[#0a1929]/90 backdrop-blur-sm border border-slate-700/50 shadow-lg text-slate-400 hover:text-cyan-400 hover:border-cyan-500/30 transition-colors"
                >
                  <RefreshCw className={`h-3 w-3 ${mapLoading ? 'animate-spin' : ''}`} />
                </button>
                {/* Fullscreen toggle */}
                <button
                  onClick={() => setMapFullscreen(!mapFullscreen)}
                  className="flex items-center justify-center h-7 w-7 rounded-lg bg-[#0a1929]/90 backdrop-blur-sm border border-slate-700/50 shadow-lg text-slate-400 hover:text-cyan-400 hover:border-cyan-500/30 transition-colors"
                  title={mapFullscreen ? '退出全屏' : '全屏地图'}
                >
                  {mapFullscreen ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
                </button>
              </div>
            </div>

            {/* Map Container */}
            {filteredAdminMapItems.length === 0 && !mapLoading ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-slate-500">
                <Map className="h-12 w-12 text-slate-700" />
                <span className="text-sm">{adminMapItems.length === 0 ? '暂无通告数据' : '当前筛选条件下无匹配通告'}</span>
              </div>
            ) : (
              <div className="absolute inset-0">
                <MaritimeMiniMap
                  items={filteredAdminMapItems}
                  selectedId={mapSelectedId}
                  onSelectItem={(id) => {
                    setMapSelectedId(id);
                    // In review tab, if a map marker is clicked, highlight it in the review list
                    if (activeTab === 'review') {
                      setMapSelectedId(id);
                    }
                  }}
                  className="w-full h-full absolute inset-0"
                  showLegend={true}
                  fitBounds={filteredAdminMapItems.length > 0}
                  defaultZoom={2}
                  defaultCenter={[20, 110]}
                />
              </div>
            )}
          </div>

          {/* Tab Content Section */}
          {!mapFullscreen && (
            <div className="flex-1 overflow-auto min-h-0">
              <EmbeddedTabContent
                activeTab={activeTab}
                mapNotices={mapNotices} mapLoading={mapLoading}
                mapSelectedId={mapSelectedId} setMapSelectedId={setMapSelectedId}
                mapSeverityFilter={mapSeverityFilter} setMapSeverityFilter={setMapSeverityFilter}
                filteredMapNotices={filteredMapNotices}
                fetchMapNotices={fetchMapNotices}
                sources={sources} sourcesLoading={sourcesLoading} sourcesSearch={sourcesSearch}
                setSourcesSearch={setSourcesSearch} openAddForm={openAddForm}
                getSourceTypeLabel={getSourceTypeLabel} formatCrawlTime={formatCrawlTime}
                handleToggle={handleToggle} handleRun={handleRun}
                openEditForm={openEditForm} setDeleteTarget={setDeleteTarget}
                togglingId={togglingId} runningId={runningId}
                geoLoading={geoLoading} geoSearch={geoSearch} setGeoSearch={setGeoSearch}
                filteredCountries={filteredCountries} filteredRegions={filteredRegions}
                stats={stats} statsLoading={statsLoading} fetchStats={fetchStats}
                users={users} usersLoading={usersLoading}
                getRoleLabel={getRoleLabel} getRoleBadgeColor={getRoleBadgeColor}
                handleUserRoleChange={handleUserRoleChange} handleUserToggle={handleUserToggle}
                userRoleChangingId={userRoleChangingId} userTogglingId={userTogglingId}
                crawlLogs={crawlLogs} crawlLogsLoading={crawlLogsLoading}
                logFilter={logFilter} setLogFilter={setLogFilter}
                filteredCrawlLogs={filteredCrawlLogs}
                handleReloadScheduler={handleReloadScheduler} handleClearLogs={handleClearLogs}
                schedulerStatus={schedulerStatus} schedulerLoading={schedulerLoading}
                reviewNotices={reviewNotices} reviewLoading={reviewLoading}
                reviewVerifiedTotal={reviewVerifiedTotal}
                reviewFilters={reviewFilters} setReviewFilters={setReviewFilters}
                handleVerifyNotice={handleVerifyNotice} handleRejectNotice={handleRejectNotice}
                reviewActionId={reviewActionId}
                mapHighlightSourceId={mapHighlightSourceId} setMapHighlightSourceId={setMapHighlightSourceId}
                mapHighlightCountry={mapHighlightCountry} setMapHighlightCountry={setMapHighlightCountry}
              />
            </div>
          )}
        </main>
      </div>
    );
  }

  // --- Render: Dialog Mode --------------------------------
  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          className="bg-gray-900 border-gray-700 text-gray-100 max-w-[95vw] h-[90vh] flex flex-col p-0 gap-0 [&>button]:hidden"
          showCloseButton={false}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-gray-700 shrink-0">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-lg bg-violet-500/15 flex items-center justify-center">
                <Settings className="h-5 w-5 text-violet-400" />
              </div>
              <div>
                <DialogTitle className="text-lg font-semibold text-gray-100">
                  管理后台
                </DialogTitle>
                <DialogDescription className="text-xs text-gray-500">
                  地图概览 - 数据源配置 - 国家/地区 - 系统监控 - 用户管理 - 采集任务 - 通告审核
                </DialogDescription>
              </div>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onOpenChange(false)}
              className="text-gray-400 hover:text-gray-200 hover:bg-gray-800 h-8 w-8"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>

          {/* Tabs */}
          <Tabs
            value={activeTab}
            onValueChange={setActiveTab}
            className="flex-1 flex flex-col min-h-0"
          >
            <div className="px-6 pt-3 shrink-0">
              <TabsList className="bg-gray-800 border border-gray-700 h-10">
                <TabsTrigger
                  value="map"
                  className="gap-1.5 data-[state=active]:bg-gray-700 data-[state=active]:text-gray-100 text-gray-400"
                >
                  <Map className="h-4 w-4" />
                  地图概览
                </TabsTrigger>
                <TabsTrigger
                  value="sources"
                  className="gap-1.5 data-[state=active]:bg-gray-700 data-[state=active]:text-gray-100 text-gray-400"
                >
                  <Database className="h-4 w-4" />
                  数据源管理
                </TabsTrigger>
                <TabsTrigger
                  value="geo"
                  className="gap-1.5 data-[state=active]:bg-gray-700 data-[state=active]:text-gray-100 text-gray-400"
                >
                  <Globe2 className="h-4 w-4" />
                  国家/地区
                </TabsTrigger>
                <TabsTrigger
                  value="status"
                  className="gap-1.5 data-[state=active]:bg-gray-700 data-[state=active]:text-gray-100 text-gray-400"
                >
                  <Activity className="h-4 w-4" />
                  系统状态
                </TabsTrigger>
                <TabsTrigger
                  value="users"
                  className="gap-1.5 data-[state=active]:bg-gray-700 data-[state=active]:text-gray-100 text-gray-400"
                >
                  <Users className="h-4 w-4" />
                  用户管理
                </TabsTrigger>
                <TabsTrigger
                  value="crawl"
                  className="gap-1.5 data-[state=active]:bg-gray-700 data-[state=active]:text-gray-100 text-gray-400"
                >
                  <Timer className="h-4 w-4" />
                  采集任务
                </TabsTrigger>
                <TabsTrigger
                  value="review"
                  className="gap-1.5 data-[state=active]:bg-gray-700 data-[state=active]:text-gray-100 text-gray-400"
                >
                  <Eye className="h-4 w-4" />
                  通告审核
                </TabsTrigger>
              </TabsList>
            </div>

            {/* -- Tab: Map Overview -------------------------- */}
            <TabsContent value="map" className="flex-1 min-h-0 px-6 pb-6 mt-3">
              <div className="h-full flex flex-col gap-4">
                {/* Controls row */}
                <div className="flex items-center justify-between gap-4 flex-wrap">
                  <div className="flex items-center gap-3">
                    <div className="h-9 w-9 rounded-lg bg-[#0f2744] flex items-center justify-center border border-slate-700/40">
                      <Map className="h-5 w-5 text-cyan-400" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-slate-100">地图概览</h3>
                      <p className="text-[11px] text-slate-400">全局查看通告地理分布</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="px-3 py-1.5 rounded-lg bg-[#0f2744] border border-slate-700/40">
                      <span className="text-xs text-slate-400">通告总数: </span>
                      <span className="text-sm font-semibold text-cyan-400">{mapNotices.length}</span>
                    </div>
                    {filteredMapNotices.length !== mapNotices.length && (
                      <div className="px-3 py-1.5 rounded-lg bg-[#0f2744] border border-slate-700/40">
                        <span className="text-xs text-slate-400">筛选: </span>
                        <span className="text-sm font-semibold text-amber-400">{filteredMapNotices.length}</span>
                      </div>
                    )}
                    <Select value={mapSeverityFilter || '__all'} onValueChange={(v) => setMapSeverityFilter(v === '__all' ? '' : v)}>
                      <SelectTrigger className="h-8 w-[120px] bg-[#0f2744] border-slate-700/40 text-slate-300 text-xs">
                        <MapPin className="h-3 w-3 mr-1 text-slate-500" />
                        <SelectValue placeholder="全部级别" />
                      </SelectTrigger>
                      <SelectContent className="bg-gray-800 border-gray-700">
                        <SelectItem value="__all" className="text-gray-300 text-xs">全部级别</SelectItem>
                        {SEVERITY_LEVELS.map((s) => (
                          <SelectItem key={s.value} value={s.value} className="text-gray-300 text-xs">{s.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button variant="outline" size="sm" onClick={fetchMapNotices} disabled={mapLoading} className="h-8 gap-1.5 text-xs border-gray-600 text-gray-300 hover:bg-gray-800">
                      <RefreshCw className={`h-3.5 w-3.5 ${mapLoading ? 'animate-spin' : ''}`} /> 刷新
                    </Button>
                  </div>
                </div>
                {/* Map container */}
                <div className="flex-1 min-h-[400px] rounded-lg overflow-hidden border border-slate-700/40">
                  {mapLoading ? (
                    <div className="h-full bg-[#0a1929] flex items-center justify-center gap-3">
                      <Loader2 className="h-6 w-6 animate-spin text-cyan-400" />
                      <span className="text-sm text-slate-400">加载地图数据...</span>
                    </div>
                  ) : filteredMapNotices.length === 0 ? (
                    <div className="h-full bg-[#0a1929] flex flex-col items-center justify-center gap-3 text-slate-500">
                      <Map className="h-12 w-12 text-slate-700" />
                      <span className="text-sm">{mapNotices.length === 0 ? '暂无通告数据' : '当前筛选条件下无匹配通告'}</span>
                    </div>
                  ) : (
                    <MaritimeMiniMap
                      items={filteredMapNotices}
                      selectedId={mapSelectedId}
                      onSelectItem={setMapSelectedId}
                      className="w-full h-full"
                      showLegend={true}
                      fitBounds={filteredMapNotices.length > 0}
                      defaultZoom={2}
                      defaultCenter={[20, 110]}
                    />
                  )}
                </div>
              </div>
            </TabsContent>

            {/* -- Tab 1: Data Sources ----------------------- */}
            <TabsContent value="sources" className="flex-1 min-h-0 px-6 pb-6 mt-3">
              <div className="flex items-center justify-between gap-4 mb-4">
                <div className="relative flex-1 max-w-sm">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-500" />
                  <Input
                    placeholder="搜索数据源..."
                    value={sourcesSearch}
                    onChange={(e) => setSourcesSearch(e.target.value)}
                    className="pl-9 bg-gray-800 border-gray-700 text-gray-200 placeholder:text-gray-500 h-9"
                  />
                </div>
                <Button
                  onClick={openAddForm}
                  className="bg-violet-600 hover:bg-violet-700 text-white gap-2 h-9"
                >
                  <Plus className="h-4 w-4" />
                  添加数据源
                </Button>
              </div>

              <div className="border border-gray-700 rounded-lg overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow className="border-gray-700 bg-gray-800/50 hover:bg-gray-800/50">
                      <TableHead className="text-gray-400 font-medium">名称</TableHead>
                      <TableHead className="text-gray-400 font-medium">国家</TableHead>
                      <TableHead className="text-gray-400 font-medium">机构</TableHead>
                      <TableHead className="text-gray-400 font-medium">类型</TableHead>
                      <TableHead className="text-gray-400 font-medium">状态</TableHead>
                      <TableHead className="text-gray-400 font-medium text-center">通告数</TableHead>
                      <TableHead className="text-gray-400 font-medium">最后抓取</TableHead>
                      <TableHead className="text-gray-400 font-medium text-right">操作</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sourcesLoading ? (
                      <TableRow className="border-gray-700">
                        <TableCell colSpan={8} className="h-32">
                          <div className="flex items-center justify-center gap-3 text-gray-400">
                            <Loader2 className="h-5 w-5 animate-spin" />
                            <span>加载中...</span>
                          </div>
                        </TableCell>
                      </TableRow>
                    ) : sources.length === 0 ? (
                      <TableRow className="border-gray-700">
                        <TableCell colSpan={8} className="h-32">
                          <div className="flex flex-col items-center justify-center gap-2 text-gray-500">
                            <Database className="h-8 w-8 text-gray-600" />
                            <span className="text-sm">暂无数据源</span>
                            <span className="text-xs">点击上方按钮添加第一个数据源</span>
                          </div>
                        </TableCell>
                      </TableRow>
                    ) : (
                      sources.map((source) => (
                        <TableRow
                          key={source.id}
                          className="border-gray-700/60 hover:bg-gray-800/30"
                        >
                          <TableCell className="font-medium text-gray-200">
                            <div className="flex items-center gap-2">
                              <span className="truncate max-w-[180px]">{source.name}</span>
                              {source.baseUrl && (
                                <a
                                  href={source.baseUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-gray-500 hover:text-violet-400"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-gray-400">
                            {source.country || '-'}
                          </TableCell>
                          <TableCell className="text-gray-400">
                            {source.organization ? (
                              <span className="truncate max-w-[120px] inline-block">
                                {source.organization}
                              </span>
                            ) : (
                              '-'
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className="text-[10px] px-1.5 py-0 bg-gray-800 border-gray-600 text-gray-300"
                            >
                              {getSourceTypeLabel(source.sourceType)}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <button
                              onClick={() => handleToggle(source)}
                              disabled={togglingId === source.id}
                              className="flex items-center gap-1.5"
                            >
                              {togglingId === source.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-gray-500" />
                              ) : source.enabled ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                              ) : (
                                <XCircle className="h-3.5 w-3.5 text-gray-500" />
                              )}
                              <span
                                className={`text-xs ${source.enabled ? 'text-emerald-400' : 'text-gray-500'}`}
                              >
                                {source.enabled ? '启用' : '禁用'}
                              </span>
                            </button>
                          </TableCell>
                          <TableCell className="text-center">
                            <span className="text-sm text-gray-300">{source.noticeCount}</span>
                          </TableCell>
                          <TableCell className="text-gray-500 text-xs">
                            {formatCrawlTime(source.lastCrawlAt)}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => handleRun(source)}
                                disabled={runningId === source.id || !source.enabled}
                                className="h-7 w-7 text-gray-400 hover:text-emerald-400 hover:bg-emerald-500/10"
                                title="运行抓取"
                              >
                                {runningId === source.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Play className="h-3.5 w-3.5" />
                                )}
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => openEditForm(source)}
                                className="h-7 w-7 text-gray-400 hover:text-violet-400 hover:bg-violet-500/10"
                                title="编辑"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => setDeleteTarget(source)}
                                className="h-7 w-7 text-gray-400 hover:text-red-400 hover:bg-red-500/10"
                                title="删除"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </TabsContent>

            {/* -- Tab 2: Countries/Regions ------------------ */}
            <TabsContent value="geo" className="flex-1 min-h-0 px-6 pb-6 mt-3">
              <div className="relative max-w-sm mb-4">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-500" />
                <Input
                  placeholder="搜索国家或地区..."
                  value={geoSearch}
                  onChange={(e) => setGeoSearch(e.target.value)}
                  className="pl-9 bg-gray-800 border-gray-700 text-gray-200 placeholder:text-gray-500 h-9"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Countries */}
                <div className="border border-gray-700 rounded-lg overflow-hidden">
                  <div className="px-4 py-3 bg-gray-800/50 border-b border-gray-700">
                    <div className="flex items-center gap-2">
                      <Globe2 className="h-4 w-4 text-cyan-400" />
                      <h3 className="text-sm font-medium text-gray-200">国家列表</h3>
                      <Badge variant="outline" className="ml-auto text-[10px] px-1.5 py-0 bg-gray-900 border-gray-600 text-gray-400">
                        {filteredCountries.length}
                      </Badge>
                    </div>
                  </div>
                  <ScrollArea className="max-h-[55vh]">
                    <div className="p-2">
                      {geoLoading ? (
                        <div className="flex items-center justify-center py-8">
                          <Loader2 className="h-5 w-5 animate-spin text-gray-500" />
                        </div>
                      ) : filteredCountries.length === 0 ? (
                        <div className="text-center py-8 text-gray-500 text-sm">暂无国家数据</div>
                      ) : (
                        filteredCountries.map((country) => (
                          <div
                            key={country.name}
                            className="flex items-center justify-between px-3 py-2 rounded hover:bg-gray-800/50 transition-colors"
                          >
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
                              <span className="text-sm text-gray-300">{country.name}</span>
                            </div>
                            <Badge
                              variant="outline"
                              className="text-[10px] px-1.5 py-0 bg-gray-900 border-gray-700 text-gray-500"
                            >
                              {country.noticeCount}
                            </Badge>
                          </div>
                        ))
                      )}
                    </div>
                  </ScrollArea>
                </div>

                {/* Regions */}
                <div className="border border-gray-700 rounded-lg overflow-hidden">
                  <div className="px-4 py-3 bg-gray-800/50 border-b border-gray-700">
                    <div className="flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-teal-400" />
                      <h3 className="text-sm font-medium text-gray-200">区域/海域</h3>
                      <Badge variant="outline" className="ml-auto text-[10px] px-1.5 py-0 bg-gray-900 border-gray-600 text-gray-400">
                        {filteredRegions.length}
                      </Badge>
                    </div>
                  </div>
                  <ScrollArea className="max-h-[55vh]">
                    <div className="p-2">
                      {geoLoading ? (
                        <div className="flex items-center justify-center py-8">
                          <Loader2 className="h-5 w-5 animate-spin text-gray-500" />
                        </div>
                      ) : filteredRegions.length === 0 ? (
                        <div className="text-center py-8 text-gray-500 text-sm">暂无区域数据</div>
                      ) : (
                        filteredRegions.map((region) => (
                          <div
                            key={region.name}
                            className="flex items-center justify-between px-3 py-2 rounded hover:bg-gray-800/50 transition-colors"
                          >
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 w-1.5 rounded-full bg-teal-400" />
                              <span className="text-sm text-gray-300">{region.name}</span>
                            </div>
                            <Badge
                              variant="outline"
                              className="text-[10px] px-1.5 py-0 bg-gray-900 border-gray-700 text-gray-500"
                            >
                              {region.noticeCount}
                            </Badge>
                          </div>
                        ))
                      )}
                    </div>
                  </ScrollArea>
                </div>
              </div>
            </TabsContent>

            {/* -- Tab 4: User Management -------------------- */}
            <TabsContent value="users" className="flex-1 min-h-0 px-6 pb-6 mt-3">
              <ScrollArea className="max-h-[calc(90vh-200px)]">
                <div className="border border-gray-700 rounded-lg overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-gray-700 bg-gray-800/50 hover:bg-gray-800/50">
                        <TableHead className="text-gray-400 font-medium">用户名</TableHead>
                        <TableHead className="text-gray-400 font-medium">邮箱</TableHead>
                        <TableHead className="text-gray-400 font-medium">角色</TableHead>
                        <TableHead className="text-gray-400 font-medium">状态</TableHead>
                        <TableHead className="text-gray-400 font-medium">最后登录</TableHead>
                        <TableHead className="text-gray-400 font-medium">注册时间</TableHead>
                        <TableHead className="text-gray-400 font-medium text-right">操作</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {usersLoading ? (
                        <TableRow className="border-gray-700">
                          <TableCell colSpan={7} className="h-32">
                            <div className="flex items-center justify-center gap-3 text-gray-400">
                              <Loader2 className="h-5 w-5 animate-spin" />
                              <span>加载中...</span>
                            </div>
                          </TableCell>
                        </TableRow>
                      ) : users.length === 0 ? (
                        <TableRow className="border-gray-700">
                          <TableCell colSpan={7} className="h-32">
                            <div className="flex flex-col items-center justify-center gap-2 text-gray-500">
                              <Users className="h-8 w-8 text-gray-600" />
                              <span className="text-sm">暂无注册用户</span>
                              <span className="text-xs">用户可通过页面右上角登录按钮注册</span>
                            </div>
                          </TableCell>
                        </TableRow>
                      ) : (
                        users.map((user) => (
                          <TableRow
                            key={user.id}
                            className="border-gray-700/60 hover:bg-gray-800/30"
                          >
                            <TableCell className="font-medium text-gray-200">
                              <div className="flex items-center gap-2">
                                <div className="h-7 w-7 rounded-full bg-cyan-600/20 flex items-center justify-center shrink-0">
                                  <span className="text-[11px] font-bold text-cyan-300">
                                    {user.name.charAt(0).toUpperCase()}
                                  </span>
                                </div>
                                <span className="truncate max-w-[120px]">{user.name}</span>
                              </div>
                            </TableCell>
                            <TableCell className="text-gray-400 text-xs">
                              <span className="truncate max-w-[180px] inline-block">{user.email}</span>
                            </TableCell>
                            <TableCell>
                              <Select
                                value={user.role}
                                onValueChange={(val) => handleUserRoleChange(user.id, val)}
                                disabled={userRoleChangingId === user.id}
                              >
                                <SelectTrigger className="h-7 w-[120px] bg-gray-800/50 border-gray-600/50 text-gray-300 text-xs">
                                  {userRoleChangingId === user.id ? (
                                    <span className="flex items-center gap-1">
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                    </span>
                                  ) : (
                                    <SelectValue />
                                  )}
                                </SelectTrigger>
                                <SelectContent className="bg-gray-800 border-gray-700">
                                  {ROLE_OPTIONS.map((opt) => (
                                    <SelectItem key={opt.value} value={opt.value} className="text-gray-200 text-xs">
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
                                  <Loader2 className="h-3.5 w-3.5 animate-spin text-gray-500" />
                                ) : user.isActive ? (
                                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                                ) : (
                                  <XCircle className="h-3.5 w-3.5 text-gray-500" />
                                )}
                                <span
                                  className={`text-xs ${user.isActive ? 'text-emerald-400' : 'text-gray-500'}`}
                                >
                                  {user.isActive ? '正常' : '禁用'}
                                </span>
                              </button>
                            </TableCell>
                            <TableCell className="text-gray-500 text-xs">
                              {user.lastLoginAt ? formatRelativeTime(user.lastLoginAt) : '从未登录'}
                            </TableCell>
                            <TableCell className="text-gray-500 text-xs">
                              {formatRelativeTime(user.createdAt)}
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center justify-end gap-1">
                                <Badge
                                  variant="outline"
                                  className={`text-[10px] px-1.5 py-0 border ${getRoleBadgeColor(user.role)}`}
                                >
                                  {getRoleLabel(user.role)}
                                </Badge>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </ScrollArea>
            </TabsContent>

            {/* -- Tab 3: System Status ----------------------- */}
            <TabsContent value="status" className="flex-1 min-h-0 px-6 pb-6 mt-3">
              <ScrollArea className="max-h-[calc(90vh-200px)]">
                <div className="space-y-6">
                  {/* Overview Cards */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="border border-gray-700 rounded-lg bg-gray-800/50 p-4">
                      <div className="flex items-center gap-2 mb-2">
                        <FileText className="h-4 w-4 text-cyan-400" />
                        <span className="text-xs text-gray-400">总通告数</span>
                      </div>
                      <div className="text-2xl font-bold text-gray-100">
                        {stats?.totalNotices ?? '-'}
                      </div>
                    </div>
                    <div className="border border-gray-700 rounded-lg bg-gray-800/50 p-4">
                      <div className="flex items-center gap-2 mb-2">
                        <Cpu className="h-4 w-4 text-emerald-400" />
                        <span className="text-xs text-gray-400">数据源</span>
                      </div>
                      <div className="text-2xl font-bold text-gray-100">
                        {stats?.sources.total ?? '-'}
                        <span className="text-sm font-normal text-emerald-400 ml-1">
                          ({stats?.sources.enabled ?? 0} 启用)
                        </span>
                      </div>
                    </div>
                    <div className="border border-gray-700 rounded-lg bg-gray-800/50 p-4">
                      <div className="flex items-center gap-2 mb-2">
                        <Shield className="h-4 w-4 text-violet-400" />
                        <span className="text-xs text-gray-400">采集代理</span>
                      </div>
                      <div className="text-2xl font-bold text-gray-100">
                        {stats?.agents.total ?? '-'}
                        <span className="text-sm font-normal text-emerald-400 ml-1">
                          ({stats?.agents.active ?? 0} 活跃)
                        </span>
                      </div>
                    </div>
                    <div className="border border-gray-700 rounded-lg bg-gray-800/50 p-4">
                      <div className="flex items-center gap-2 mb-2">
                        <Clock className="h-4 w-4 text-amber-400" />
                        <span className="text-xs text-gray-400">近24h新增</span>
                      </div>
                      <div className="text-2xl font-bold text-gray-100">
                        {stats?.recentNotices ?? '-'}
                      </div>
                    </div>
                  </div>

                  {/* Notices by Type */}
                  {stats?.byType && Object.keys(stats.byType).length > 0 && (
                    <div className="border border-gray-700 rounded-lg overflow-hidden">
                      <div className="px-4 py-3 bg-gray-800/50 border-b border-gray-700">
                        <div className="flex items-center gap-2">
                          <FileText className="h-4 w-4 text-cyan-400" />
                          <h3 className="text-sm font-medium text-gray-200">通告类型分布</h3>
                        </div>
                      </div>
                      <div className="p-4">
                        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                          {Object.entries(stats.byType)
                            .sort(([, a], [, b]) => (b as number) - (a as number))
                            .map(([type, count]) => (
                              <div
                                key={type}
                                className="flex items-center justify-between bg-gray-900/50 rounded px-3 py-2"
                              >
                                <span className="text-xs text-gray-400 truncate max-w-[120px]">
                                  {type}
                                </span>
                                <span className="text-sm font-semibold text-gray-200">{count}</span>
                              </div>
                            ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Notices by Country */}
                  {stats?.byCountry && Object.keys(stats.byCountry).length > 0 && (
                    <div className="border border-gray-700 rounded-lg overflow-hidden">
                      <div className="px-4 py-3 bg-gray-800/50 border-b border-gray-700">
                        <div className="flex items-center gap-2">
                          <Globe2 className="h-4 w-4 text-cyan-400" />
                          <h3 className="text-sm font-medium text-gray-200">国家分布</h3>
                        </div>
                      </div>
                      <div className="p-4">
                        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                          {Object.entries(stats.byCountry)
                            .sort(([, a], [, b]) => (b as number) - (a as number))
                            .map(([country, count]) => (
                              <div
                                key={country}
                                className="flex items-center justify-between bg-gray-900/50 rounded px-3 py-2"
                              >
                                <span className="text-xs text-gray-400 truncate max-w-[120px]">
                                  {country}
                                </span>
                                <span className="text-sm font-semibold text-gray-200">{count}</span>
                              </div>
                            ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Agent Health */}
                  {stats?.agents.health && stats.agents.health.length > 0 && (
                    <div className="border border-gray-700 rounded-lg overflow-hidden">
                      <div className="px-4 py-3 bg-gray-800/50 border-b border-gray-700">
                        <div className="flex items-center gap-2">
                          <Server className="h-4 w-4 text-emerald-400" />
                          <h3 className="text-sm font-medium text-gray-200">代理健康状态</h3>
                        </div>
                      </div>
                      <div className="p-2">
                        {stats.agents.health.map((agent) => (
                          <div
                            key={agent.id}
                            className="flex items-center justify-between px-4 py-2.5 rounded hover:bg-gray-800/50 transition-colors"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              {agent.status === 'active' ? (
                                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                              ) : agent.status === 'error' ? (
                                <XCircle className="h-4 w-4 text-red-400 shrink-0" />
                              ) : (
                                <ToggleLeft className="h-4 w-4 text-gray-500 shrink-0" />
                              )}
                              <div className="min-w-0">
                                <div className="text-sm text-gray-200 truncate">{agent.name}</div>
                                <div className="text-[11px] text-gray-500">
                                  上次运行: {formatRelativeTime(agent.lastRunAt)} - 通告: {agent.noticeCount}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {agent.lastRunError && (
                                <Badge
                                  variant="outline"
                                  className="text-[10px] px-1.5 py-0 bg-red-500/10 border-red-500/20 text-red-400"
                                >
                                  <AlertTriangle className="h-3 w-3 mr-0.5" />
                                  错误
                                </Badge>
                              )}
                              <Badge
                                variant="outline"
                                className={`text-[10px] px-1.5 py-0 ${
                                  agent.status === 'active'
                                    ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                                    : agent.status === 'error'
                                      ? 'bg-red-500/10 border-red-500/20 text-red-400'
                                      : 'bg-gray-800 border-gray-600 text-gray-500'
                                }`}
                              >
                                {agent.status}
                              </Badge>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Recent Audit Logs */}
                  {stats?.recentLogs && stats.recentLogs.length > 0 && (
                    <div className="border border-gray-700 rounded-lg overflow-hidden">
                      <div className="px-4 py-3 bg-gray-800/50 border-b border-gray-700">
                        <div className="flex items-center gap-2">
                          <Activity className="h-4 w-4 text-amber-400" />
                          <h3 className="text-sm font-medium text-gray-200">最近操作日志</h3>
                        </div>
                      </div>
                      <div className="p-2">
                        {stats.recentLogs.map((log) => (
                          <div
                            key={log.id}
                            className="flex items-center justify-between px-4 py-2 rounded hover:bg-gray-800/50 transition-colors"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              {log.level === 'error' ? (
                                <XCircle className="h-3.5 w-3.5 text-red-400 shrink-0" />
                              ) : log.level === 'warn' ? (
                                <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                              ) : (
                                <CheckCircle2 className="h-3.5 w-3.5 text-gray-500 shrink-0" />
                              )}
                              <span className="text-sm text-gray-300 truncate">{log.action}</span>
                            </div>
                            <span className="text-[11px] text-gray-500 shrink-0 ml-4">
                              {formatRelativeTime(log.createdAt)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {statsLoading && (
                    <div className="flex items-center justify-center py-12 gap-3">
                      <Loader2 className="h-5 w-5 animate-spin text-gray-500" />
                      <span className="text-sm text-gray-400">加载系统状态...</span>
                    </div>
                  )}

                  {!statsLoading && !stats && (
                    <div className="flex flex-col items-center justify-center py-12 gap-2 text-gray-500">
                      <Activity className="h-8 w-8 text-gray-600" />
                      <span className="text-sm">暂无系统状态数据</span>
                    </div>
                  )}
                </div>
              </ScrollArea>
            </TabsContent>

            {/* -- Tab 5: Crawl Tasks ----------------------- */}
            <TabsContent value="crawl" className="flex-1 min-h-0 px-6 pb-6 mt-3">
              <ScrollArea className="max-h-[calc(90vh-200px)]">
                <div className="space-y-4">
                  {/* -- Scheduler Status Section ----------- */}
                  <div className="border border-gray-700 rounded-lg overflow-hidden">
                    <div className="px-4 py-3 bg-gray-800/50 border-b border-gray-700">
                      <div className="flex items-center gap-2">
                        <Zap className="h-4 w-4 text-amber-400" />
                        <h3 className="text-sm font-medium text-gray-200">调度器状态</h3>
                        {schedulerLoading && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-gray-500 ml-1" />
                        )}
                      </div>
                    </div>
                    <div className="p-4 space-y-4">
                      {schedulerStatus ? (
                        <>
                          {/* Status row */}
                          <div className="flex flex-wrap items-center gap-6">
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-gray-400">状态:</span>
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
                              <span className="text-xs text-gray-400">已调度源:</span>
                              <span className="text-sm font-semibold text-cyan-400">
                                {schedulerStatus.totalTimers}
                              </span>
                              <span className="text-xs text-gray-500">个</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-gray-400">运行时间:</span>
                              <span className="text-sm font-semibold text-gray-200">
                                {schedulerStatus.uptime >= 3600
                                  ? `${Math.floor(schedulerStatus.uptime / 3600)}h ${Math.floor((schedulerStatus.uptime % 3600) / 60)}m`
                                  : schedulerStatus.uptime >= 60
                                    ? `${Math.floor(schedulerStatus.uptime / 60)}m ${Math.floor(schedulerStatus.uptime % 60)}s`
                                    : `${Math.floor(schedulerStatus.uptime)}s`}
                              </span>
                            </div>
                          </div>

                          {/* Active sources grid */}
                          {schedulerStatus.sources.length > 0 && (
                            <div>
                              <span className="text-xs text-gray-500 mb-2 block">活跃数据源:</span>
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                {schedulerStatus.sources.map((src) => (
                                  <div
                                    key={src.sourceId}
                                    className="border border-gray-700/60 rounded-lg bg-gray-900/50 p-3"
                                  >
                                    <div className="flex items-center gap-2 mb-1">
                                      {src.isActive ? (
                                        <div className="h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
                                      ) : (
                                        <div className="h-1.5 w-1.5 rounded-full bg-gray-600 shrink-0" />
                                      )}
                                      <span className="text-xs font-medium text-gray-200 truncate">
                                        {src.sourceName}
                                      </span>
                                      <Badge
                                        variant="outline"
                                        className="ml-auto text-[9px] px-1 py-0 bg-gray-800 border-gray-600 text-gray-500 shrink-0"
                                      >
                                        {src.sourceType}
                                      </Badge>
                                    </div>
                                    <div className="flex items-center gap-3 text-[11px] text-gray-500 pl-3.5">
                                      <span className="flex items-center gap-1">
                                        <Clock className="h-3 w-3" />
                                        {src.intervalDisplay || '-'}
                                      </span>
                                      {src.nextRunAt && (
                                        <span className="text-gray-500">
                                          下次: {new Date(src.nextRunAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Scheduler action buttons */}
                          <div className="flex items-center gap-2 pt-1">
                            <Button
                              variant="outline"
                              onClick={fetchSchedulerStatus}
                              disabled={schedulerLoading}
                              className="border-gray-600 text-gray-300 hover:bg-gray-800 gap-1.5 h-8 text-xs"
                            >
                              <RefreshCw className={`h-3.5 w-3.5 ${schedulerLoading ? 'animate-spin' : ''}`} />
                              刷新调度
                            </Button>
                            <Button
                              variant="outline"
                              onClick={handleReloadScheduler}
                              disabled={schedulerLoading}
                              className="border-amber-600/50 text-amber-400 hover:bg-amber-500/10 gap-1.5 h-8 text-xs"
                            >
                              <Zap className="h-3.5 w-3.5" />
                              重载调度
                            </Button>
                          </div>
                        </>
                      ) : (
                        !schedulerLoading && (
                          <div className="flex flex-col items-center justify-center py-6 gap-2 text-gray-500">
                            <Zap className="h-7 w-7 text-gray-600" />
                            <span className="text-xs">无法获取调度器状态</span>
                          </div>
                        )
                      )}
                    </div>
                  </div>

                  {/* -- Summary Cards ----------------------- */}
                  <div className="grid grid-cols-3 gap-4">
                    <div className="border border-gray-700 rounded-lg bg-gray-800/50 p-4">
                      <div className="flex items-center gap-2 mb-2">
                        <Timer className="h-4 w-4 text-cyan-400" />
                        <span className="text-xs text-gray-400">总采集次数</span>
                      </div>
                      <div className="text-2xl font-bold text-gray-100">
                        {crawlLogs.length}
                      </div>
                    </div>
                    <div className="border border-gray-700 rounded-lg bg-gray-800/50 p-4">
                      <div className="flex items-center gap-2 mb-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        <span className="text-xs text-gray-400">成功率</span>
                      </div>
                      <div className="text-2xl font-bold text-gray-100">
                        {crawlLogs.length > 0
                          ? `${Math.round((crawlLogs.filter((l) => l.status === 'success').length / crawlLogs.length) * 100)}%`
                          : '-'}
                      </div>
                    </div>
                    <div className="border border-gray-700 rounded-lg bg-gray-800/50 p-4">
                      <div className="flex items-center gap-2 mb-2">
                        <FileText className="h-4 w-4 text-violet-400" />
                        <span className="text-xs text-gray-400">总通告采集</span>
                      </div>
                      <div className="text-2xl font-bold text-gray-100">
                        {crawlLogs.reduce((sum, l) => sum + l.noticeCount, 0)}
                      </div>
                    </div>
                  </div>

                  {/* -- Filter + Action Buttons ------------- */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap">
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
                              ? 'bg-gray-700 text-gray-100 hover:bg-gray-600 gap-1 h-7 text-xs px-2.5'
                              : 'border-gray-600/50 text-gray-400 hover:text-gray-300 hover:bg-gray-800 gap-1 h-7 text-xs px-2.5'
                          }
                        >
                          <Filter className="h-3 w-3" />
                          {f.label}
                        </Button>
                      ))}
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        onClick={fetchCrawlLogs}
                        disabled={crawlLogsLoading}
                        className="border-gray-600 text-gray-300 hover:bg-gray-800 gap-1.5 h-8 text-xs"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${crawlLogsLoading ? 'animate-spin' : ''}`} />
                        刷新日志
                      </Button>
                      <Button
                        variant="outline"
                        onClick={handleClearLogs}
                        disabled={crawlLogs.length === 0}
                        className="border-red-600/30 text-red-400 hover:bg-red-500/10 gap-1.5 h-8 text-xs"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        清空日志
                      </Button>
                    </div>
                  </div>

                  {/* -- Crawl Logs Table -------------------- */}
                  <div className="border border-gray-700 rounded-lg overflow-hidden">
                    <Table>
                      <TableHeader>
                        <TableRow className="border-gray-700 bg-gray-800/50 hover:bg-gray-800/50">
                          <TableHead className="text-gray-400 font-medium">数据源</TableHead>
                          <TableHead className="text-gray-400 font-medium">状态</TableHead>
                          <TableHead className="text-gray-400 font-medium text-center">通告数</TableHead>
                          <TableHead className="text-gray-400 font-medium text-center">跳过数</TableHead>
                          <TableHead className="text-gray-400 font-medium">耗时</TableHead>
                          <TableHead className="text-gray-400 font-medium">解析器</TableHead>
                          <TableHead className="text-gray-400 font-medium">触发方式</TableHead>
                          <TableHead className="text-gray-400 font-medium">时间</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {crawlLogsLoading ? (
                          <TableRow className="border-gray-700">
                            <TableCell colSpan={8} className="h-32">
                              <div className="flex items-center justify-center gap-3 text-gray-400">
                                <Loader2 className="h-5 w-5 animate-spin" />
                                <span>加载中...</span>
                              </div>
                            </TableCell>
                          </TableRow>
                        ) : crawlLogs.filter((l) => !logFilter || l.status === logFilter).length === 0 ? (
                          <TableRow className="border-gray-700">
                            <TableCell colSpan={8} className="h-32">
                              <div className="flex flex-col items-center justify-center gap-2 text-gray-500">
                                <Timer className="h-8 w-8 text-gray-600" />
                                <span className="text-sm">
                                  {logFilter ? '没有匹配的采集日志' : '暂无采集日志'}
                                </span>
                                {!logFilter && (
                                  <span className="text-xs text-gray-600">手动运行数据源或将数据源设为定时采集后将显示</span>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        ) : (
                          crawlLogs
                            .filter((l) => !logFilter || l.status === logFilter)
                            .map((log) => (
                              <TableRow
                                key={log.id}
                                className="border-gray-700/60 hover:bg-gray-800/30"
                              >
                                <TableCell className="font-medium text-gray-200">
                                  <span className="truncate max-w-[140px] inline-block">{log.sourceName}</span>
                                </TableCell>
                                <TableCell>
                                  <CrawlStatusBadge status={log.status} />
                                </TableCell>
                                <TableCell className="text-center text-sm text-gray-300">
                                  {log.noticeCount}
                                </TableCell>
                                <TableCell className="text-center text-sm text-gray-500">
                                  {log.skippedCount > 0 ? log.skippedCount : '-'}
                                </TableCell>
                                <TableCell className="text-gray-400 text-xs">
                                  {log.elapsedMs > 60000
                                    ? `${(log.elapsedMs / 60000).toFixed(1)}m`
                                    : `${(log.elapsedMs / 1000).toFixed(1)}s`}
                                </TableCell>
                                <TableCell className="text-gray-400 text-xs">
                                  <Badge
                                    variant="outline"
                                    className="text-[10px] px-1.5 py-0 bg-gray-800 border-gray-600 text-gray-400"
                                  >
                                    {log.parserUsed || log.sourceType}
                                  </Badge>
                                </TableCell>
                                <TableCell className="text-gray-400 text-xs">
                                  <Badge
                                    variant="outline"
                                    className={`text-[10px] px-1.5 py-0 ${
                                      log.triggeredBy === 'manual'
                                        ? 'bg-violet-500/10 border-violet-500/20 text-violet-400'
                                        : log.triggeredBy === 'scheduled'
                                          ? 'bg-cyan-500/10 border-cyan-500/20 text-cyan-400'
                                          : 'bg-gray-800 border-gray-600 text-gray-400'
                                    }`}
                                  >
                                    {log.triggeredBy === 'manual' ? '手动' : log.triggeredBy === 'scheduled' ? '定时' : 'API'}
                                  </Badge>
                                </TableCell>
                                <TableCell className="text-gray-500 text-xs">
                                  {formatRelativeTime(log.startedAt)}
                                </TableCell>
                              </TableRow>
                            ))
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              </ScrollArea>
            </TabsContent>

            {/* -- Tab 6: Notice Review --------------------- */}
            <TabsContent value="review" className="flex-1 min-h-0 px-6 pb-6 mt-3">
              <ScrollArea className="max-h-[calc(90vh-200px)]">
                <div className="space-y-4">
                  {/* Summary */}
                  <div className="grid grid-cols-2 gap-4">
                    <div className="border border-gray-700 rounded-lg bg-gray-800/50 p-4">
                      <div className="flex items-center gap-2 mb-2">
                        <AlertTriangle className="h-4 w-4 text-amber-400" />
                        <span className="text-xs text-gray-400">待审核</span>
                      </div>
                      <div className="text-2xl font-bold text-gray-100">
                        {reviewNotices.length}
                      </div>
                    </div>
                    <div className="border border-gray-700 rounded-lg bg-gray-800/50 p-4">
                      <div className="flex items-center gap-2 mb-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        <span className="text-xs text-gray-400">已审核总量</span>
                      </div>
                      <div className="text-2xl font-bold text-gray-100">
                        {reviewVerifiedTotal}
                      </div>
                    </div>
                  </div>

                  {/* Filter Bar */}
                  <div className="flex items-center gap-3">
                    <Filter className="h-4 w-4 text-gray-500 shrink-0" />
                    <Select
                      value={reviewFilters.noticeType}
                      onValueChange={(val) => setReviewFilters({ ...reviewFilters, noticeType: val })}
                    >
                      <SelectTrigger className="h-8 w-[140px] bg-gray-800 border-gray-700 text-gray-300 text-xs">
                        <SelectValue placeholder="类型" />
                      </SelectTrigger>
                      <SelectContent className="bg-gray-800 border-gray-700">
                        <SelectItem value="__all" className="text-gray-300 text-xs">全部类型</SelectItem>
                        {NOTICE_TYPES.map((t) => (
                          <SelectItem key={t.value} value={t.value} className="text-gray-300 text-xs">
                            {t.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select
                      value={reviewFilters.severity}
                      onValueChange={(val) => setReviewFilters({ ...reviewFilters, severity: val })}
                    >
                      <SelectTrigger className="h-8 w-[120px] bg-gray-800 border-gray-700 text-gray-300 text-xs">
                        <SelectValue placeholder="级别" />
                      </SelectTrigger>
                      <SelectContent className="bg-gray-800 border-gray-700">
                        <SelectItem value="__all" className="text-gray-300 text-xs">全部级别</SelectItem>
                        {SEVERITY_LEVELS.map((s) => (
                          <SelectItem key={s.value} value={s.value} className="text-gray-300 text-xs">
                            {s.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Input
                      placeholder="来源搜索..."
                      value={reviewFilters.source}
                      onChange={(e) => setReviewFilters({ ...reviewFilters, source: e.target.value })}
                      className="h-8 bg-gray-800 border-gray-700 text-gray-200 placeholder:text-gray-500 text-xs max-w-[160px]"
                    />
                  </div>

                  {/* Notices List */}
                  {reviewLoading ? (
                    <div className="flex items-center justify-center py-12 gap-3">
                      <Loader2 className="h-5 w-5 animate-spin text-gray-500" />
                      <span className="text-sm text-gray-400">加载待审通告...</span>
                    </div>
                  ) : reviewNotices.length === 0 ? (
                    <div className="border border-gray-700 rounded-lg">
                      <div className="flex flex-col items-center justify-center py-16 gap-2 text-gray-500">
                        <Eye className="h-8 w-8 text-gray-600" />
                        <span className="text-sm">暂无待审核通告</span>
                        <span className="text-xs">所有通告均已审核通过</span>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {reviewNotices.map((notice) => (
                        <div
                          key={notice.id}
                          className="border border-gray-700 rounded-lg bg-gray-800/30 p-4 hover:bg-gray-800/50 transition-colors"
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex-1 min-w-0 space-y-2">
                              {/* Title & Badges */}
                              <div className="flex items-center gap-2 flex-wrap">
                                <h4 className="text-sm font-medium text-gray-200 truncate max-w-[400px]">
                                  {notice.title}
                                </h4>
                                <Badge
                                  variant="outline"
                                  className={`text-[10px] px-1.5 py-0 ${
                                    NOTICE_TYPES.find((t) => t.value === notice.noticeType)
                                      ?.bg || 'bg-gray-800'
                                  } border-gray-600 ${
                                    NOTICE_TYPES.find((t) => t.value === notice.noticeType)
                                      ?.color || 'text-gray-300'
                                  }`}
                                >
                                  {getNoticeTypeLabel(notice.noticeType)}
                                </Badge>
                                <Badge
                                  variant="outline"
                                  className={`text-[10px] px-1.5 py-0 ${
                                    SEVERITY_LEVELS.find((s) => s.value === notice.severity)
                                      ?.bg || 'bg-gray-800'
                                  } border-gray-600 ${
                                    SEVERITY_LEVELS.find((s) => s.value === notice.severity)
                                      ?.text || 'text-gray-300'
                                  }`}
                                >
                                  {getSeverityLabel(notice.severity)}
                                </Badge>
                              </div>

                              {/* Meta row */}
                              <div className="flex items-center gap-4 text-[11px] text-gray-500">
                                <span>来源: {notice.sourceName || '-'}</span>
                                <span>国家: {notice.country || '-'}</span>
                                <span>{formatRelativeTime(notice.createdAt)}</span>
                              </div>

                              {/* Summary */}
                              {notice.summary && (
                                <p className="text-xs text-gray-400 line-clamp-2">
                                  {notice.summary}
                                </p>
                              )}

                              {/* Confidence */}
                              <div className="flex items-center gap-2">
                                <span className="text-[11px] text-gray-500">置信度:</span>
                                <ConfidenceBar value={notice.confidence} />
                              </div>
                            </div>

                            {/* Actions */}
                            <div className="flex items-center gap-1.5 shrink-0">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleVerifyNotice(notice.id)}
                                disabled={reviewActionId === notice.id}
                                className="h-7 text-xs gap-1 border-emerald-600/50 text-emerald-400 hover:bg-emerald-500/10 hover:text-emerald-300"
                              >
                                {reviewActionId === notice.id ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <ThumbsUp className="h-3 w-3" />
                                )}
                                通过
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleRejectNotice(notice.id)}
                                disabled={reviewActionId === notice.id}
                                className="h-7 text-xs gap-1 border-red-600/50 text-red-400 hover:bg-red-500/10 hover:text-red-300"
                              >
                                {reviewActionId === notice.id ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <ThumbsDown className="h-3 w-3" />
                                )}
                                驳回
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  onNoticesUpdate?.();
                                  toast.info('请在地图上查看该通告位置');
                                }}
                                disabled={reviewActionId === notice.id || (!notice.latitude && !notice.longitude)}
                                className="h-7 text-xs gap-1 border-cyan-600/50 text-cyan-400 hover:bg-cyan-500/10 hover:text-cyan-300"
                                title="定位"
                              >
                                <Crosshair className="h-3 w-3" />
                                定位
                              </Button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </ScrollArea>
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>

      {/* -- Add/Edit Source Dialog ------------------------ */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="bg-gray-900 border-gray-700 text-gray-100 max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingSource ? '编辑数据源' : '添加数据源'}
            </DialogTitle>
            <DialogDescription className="text-gray-500">
              {editingSource ? '修改数据源配置信息' : '创建新的数据采集来源'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Name */}
            <div className="space-y-2">
              <Label className="text-gray-300 text-sm">名称 *</Label>
              <Input
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="数据源名称"
                className="bg-gray-800 border-gray-700 text-gray-200 placeholder:text-gray-500"
              />
              {formErrors.name && (
                <p className="text-xs text-red-400">{formErrors.name}</p>
              )}
            </div>

            {/* Country & Region */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-gray-300 text-sm">国家</Label>
                <Select
                  value={formData.country}
                  onValueChange={(val) => setFormData({ ...formData, country: val })}
                >
                  <SelectTrigger className="bg-gray-800 border-gray-700 text-gray-200 w-full">
                    <SelectValue placeholder="选择国家" />
                  </SelectTrigger>
                  <SelectContent className="bg-gray-800 border-gray-700">
                    {MARITIME_COUNTRIES.map((c) => (
                      <SelectItem key={c} value={c} className="text-gray-200">
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-gray-300 text-sm">区域/海域</Label>
                <Select
                  value={formData.region}
                  onValueChange={(val) => setFormData({ ...formData, region: val })}
                >
                  <SelectTrigger className="bg-gray-800 border-gray-700 text-gray-200 w-full">
                    <SelectValue placeholder="选择区域" />
                  </SelectTrigger>
                  <SelectContent className="bg-gray-800 border-gray-700">
                    {MARITIME_REGIONS.map((r) => (
                      <SelectItem key={r} value={r} className="text-gray-200">
                        {r}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Organization */}
            <div className="space-y-2">
              <Label className="text-gray-300 text-sm">机构</Label>
              <Input
                value={formData.organization}
                onChange={(e) => setFormData({ ...formData, organization: e.target.value })}
                placeholder="所属机构名称"
                className="bg-gray-800 border-gray-700 text-gray-200 placeholder:text-gray-500"
              />
            </div>

            {/* Source Type */}
            <div className="space-y-2">
              <Label className="text-gray-300 text-sm">来源类型</Label>
              <Select
                value={formData.sourceType}
                onValueChange={(val) => setFormData({ ...formData, sourceType: val })}
              >
                <SelectTrigger className="bg-gray-800 border-gray-700 text-gray-200 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-gray-800 border-gray-700">
                  {SOURCE_TYPE_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value} className="text-gray-200">
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Base URL */}
            <div className="space-y-2">
              <Label className="text-gray-300 text-sm">基础URL</Label>
              <Input
                value={formData.baseUrl}
                onChange={(e) => setFormData({ ...formData, baseUrl: e.target.value })}
                placeholder="https://example.com"
                className="bg-gray-800 border-gray-700 text-gray-200 placeholder:text-gray-500"
              />
            </div>

            {/* Crawl Config */}
            <div className="space-y-2">
              <Label className="text-gray-300 text-sm">抓取配置 (JSON)</Label>
              <Textarea
                value={formData.crawlConfig}
                onChange={(e) => setFormData({ ...formData, crawlConfig: e.target.value })}
                placeholder='{"keywords": [], "regions": []}'
                className="bg-gray-800 border-gray-700 text-gray-200 placeholder:text-gray-500 font-mono text-xs min-h-[120px]"
              />
              {formErrors.crawlConfig && (
                <p className="text-xs text-red-400">{formErrors.crawlConfig}</p>
              )}
            </div>

            {/* -- Schedule Config Section --------------- */}
            <Separator className="bg-gray-700" />
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Timer className="h-4 w-4 text-violet-400" />
                <Label className="text-gray-200 text-sm font-medium">调度配置</Label>
              </div>

              {/* Crawl Interval */}
              <div className="space-y-2">
                <Label className="text-gray-300 text-xs">采集频率</Label>
                <Select
                  value={formData.crawlInterval}
                  onValueChange={(val) => setFormData({ ...formData, crawlInterval: val })}
                >
                  <SelectTrigger className="bg-gray-800 border-gray-700 text-gray-200 w-full h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-gray-800 border-gray-700">
                    {CRAWL_INTERVAL_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value} className="text-gray-200">
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Custom Cron */}
              {formData.crawlInterval === 'custom' && (
                <div className="space-y-2">
                  <Label className="text-gray-300 text-xs">自定义Cron表达式</Label>
                  <Input
                    value={formData.schedule}
                    onChange={(e) => setFormData({ ...formData, schedule: e.target.value })}
                    placeholder="0 */6 * * * (每6小时)"
                    className="bg-gray-800 border-gray-700 text-gray-200 placeholder:text-gray-500 font-mono text-xs"
                  />
                  {formErrors.schedule && (
                    <p className="text-xs text-red-400">{formErrors.schedule}</p>
                  )}
                </div>
              )}

              {/* Timeout & Max Items & Retry */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label className="text-gray-300 text-xs">超时时间 (秒)</Label>
                  <Input
                    type="number"
                    min={10}
                    value={formData.timeoutMs}
                    onChange={(e) => setFormData({ ...formData, timeoutMs: parseInt(e.target.value) || 120 })}
                    className="bg-gray-800 border-gray-700 text-gray-200 h-9 text-xs"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-gray-300 text-xs">最大采集量</Label>
                  <Input
                    type="number"
                    min={1}
                    value={formData.maxItems}
                    onChange={(e) => setFormData({ ...formData, maxItems: parseInt(e.target.value) || 50 })}
                    className="bg-gray-800 border-gray-700 text-gray-200 h-9 text-xs"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-gray-300 text-xs">重试次数</Label>
                  <Input
                    type="number"
                    min={0}
                    max={10}
                    value={formData.retryCount}
                    onChange={(e) => setFormData({ ...formData, retryCount: parseInt(e.target.value) || 0 })}
                    className="bg-gray-800 border-gray-700 text-gray-200 h-9 text-xs"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-gray-300 text-xs">重试延迟 (秒)</Label>
                  <Input
                    type="number"
                    min={1}
                    value={formData.retryDelayMs}
                    onChange={(e) => setFormData({ ...formData, retryDelayMs: parseInt(e.target.value) || 30 })}
                    className="bg-gray-800 border-gray-700 text-gray-200 h-9 text-xs"
                  />
                </div>
              </div>
            </div>

            {/* Enabled */}
            <div className="flex items-center justify-between pt-2">
              <Label className="text-gray-300 text-sm">启用</Label>
              <Switch
                checked={formData.enabled}
                onCheckedChange={(checked) => setFormData({ ...formData, enabled: checked })}
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setFormOpen(false)}
              className="border-gray-600 text-gray-300 hover:bg-gray-800"
              disabled={formSubmitting}
            >
              取消
            </Button>
            <Button
              onClick={handleSubmitForm}
              disabled={formSubmitting}
              className="bg-violet-600 hover:bg-violet-700 text-white"
            >
              {formSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-1" />
                  保存中...
                </>
              ) : editingSource ? (
                '更新'
              ) : (
                '创建'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* -- Delete Confirmation --------------------------- */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent className="bg-gray-900 border-gray-700">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-gray-100">确认删除数据源</AlertDialogTitle>
            <AlertDialogDescription className="text-gray-400">
              确定要删除数据源{' '}
              <span className="text-gray-200 font-medium">&quot;{deleteTarget?.name}&quot;</span>{' '}
              吗？此操作不可撤销-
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
              onClick={(e) => {
                e.preventDefault();
                handleDelete();
              }}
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

// --- Embedded Tab Content (Full Page) -------------------------
// This renders each tab's content directly (without Tabs/TabsContent wrappers)
function EmbeddedTabContent({ activeTab, ...props }: Record<string, unknown> & { activeTab: string }) {
  const p = props as {
    // Map
    mapNotices: Array<{ id: string; title: string; latitude: number; longitude: number; severity?: string; noticeType?: string; sourceName?: string; country?: string; seaArea?: string }>;
    mapLoading: boolean;
    mapSelectedId: string | null;
    setMapSelectedId: (id: string | null) => void;
    mapSeverityFilter: string;
    setMapSeverityFilter: (v: string) => void;
    filteredMapNotices: Array<{ id: string; title: string; latitude: number; longitude: number; severity?: string; noticeType?: string; sourceName?: string; country?: string; seaArea?: string }>;
    fetchMapNotices: () => void;
    // Sources
    sources: DataSource[]; sourcesLoading: boolean; sourcesSearch: string;
    setSourcesSearch: (v: string) => void; openAddForm: () => void;
    getSourceTypeLabel: (t: string) => string; formatCrawlTime: (d: string | null) => string;
    handleToggle: (s: DataSource) => void; handleRun: (s: DataSource) => void;
    openEditForm: (s: DataSource) => void; setDeleteTarget: (s: DataSource | null) => void;
    togglingId: string | null; runningId: string | null;
    // Geo
    geoLoading: boolean; geoSearch: string; setGeoSearch: (v: string) => void;
    filteredCountries: CountryInfo[]; filteredRegions: RegionInfo[];
    // Stats
    stats: SystemStats | null; statsLoading: boolean; fetchStats: () => void;
    // Users
    users: AdminUser[]; usersLoading: boolean;
    getRoleLabel: (r: string) => string; getRoleBadgeColor: (r: string) => string;
    handleUserRoleChange: (id: string, role: string) => void; handleUserToggle: (u: AdminUser) => void;
    userRoleChangingId: string | null; userTogglingId: string | null;
    // Crawl
    crawlLogs: CrawlLog[]; crawlLogsLoading: boolean;
    logFilter: string; setLogFilter: (v: string) => void;
    filteredCrawlLogs: CrawlLog[];
    handleReloadScheduler: () => void; handleClearLogs: () => void;
    schedulerStatus: { initialized: boolean; totalTimers: number; uptime: number; sources: Array<{ sourceId: string; sourceName: string; sourceType: string; intervalDisplay: string; nextRunAt: string | null; lastRunAt: string | null; isActive: boolean }> } | null;
    schedulerLoading: boolean;
    // Review
    reviewNotices: ReviewNotice[]; reviewLoading: boolean;
    reviewVerifiedTotal: number;
    reviewFilters: { noticeType: string; severity: string; source: string };
    setReviewFilters: (f: { noticeType: string; severity: string; source: string }) => void;
    handleVerifyNotice: (id: string) => void; handleRejectNotice: (id: string) => void;
    reviewActionId: string | null;
    // Map-data linkage
    mapHighlightSourceId: string | null;
    setMapHighlightSourceId: (id: string | null) => void;
    mapHighlightCountry: string | null;
    setMapHighlightCountry: (c: string | null) => void;
  };

  const contentClass = "px-6 py-5 max-w-[1400px] mx-auto w-full";

  // --- Map Overview Tab ---
  // Map is always visible at the top; this tab shows an overview info card
  if (activeTab === 'map') {
    return (
      <div className={contentClass}>
        <div className="flex flex-col items-center justify-center py-10 gap-6">
          <div className="h-16 w-16 rounded-2xl bg-gradient-to-br from-cyan-500/20 to-teal-600/20 flex items-center justify-center border border-cyan-500/20">
            <Map className="h-8 w-8 text-cyan-400" />
          </div>
          <div className="text-center">
            <h2 className="text-lg font-semibold text-gray-100 mb-2">地图概览</h2>
            <p className="text-sm text-gray-500 max-w-md">
              地图已在上方持续显示。使用地图工具栏中的筛选器来过滤通告。
              切换到其他管理标签页时，地图会自动显示对应的数据上下文。
            </p>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 w-full max-w-2xl mt-2">
            <div className="border border-gray-700/60 rounded-lg p-4 text-center bg-gray-800/30">
              <div className="text-2xl font-bold text-cyan-400">{p.mapNotices.length}</div>
              <div className="text-[11px] text-gray-500 mt-1">总通告数</div>
            </div>
            <div className="border border-gray-700/60 rounded-lg p-4 text-center bg-gray-800/30">
              <div className="text-2xl font-bold text-emerald-400">{p.mapNotices.filter((n: { severity?: string }) => n.severity === 'emergency').length}</div>
              <div className="text-[11px] text-gray-500 mt-1">紧急通告</div>
            </div>
            <div className="border border-gray-700/60 rounded-lg p-4 text-center bg-gray-800/30">
              <div className="text-2xl font-bold text-amber-400">{p.mapNotices.filter((n: { severity?: string }) => n.severity === 'warning').length}</div>
              <div className="text-[11px] text-gray-500 mt-1">警告通告</div>
            </div>
            <div className="border border-gray-700/60 rounded-lg p-4 text-center bg-gray-800/30">
              <div className="text-2xl font-bold text-violet-400">{new Set(p.mapNotices.map((n: { sourceName?: string }) => n.sourceName).filter(Boolean)).size}</div>
              <div className="text-[11px] text-gray-500 mt-1">数据源</div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (activeTab === 'sources') {
    return (
      <div className={contentClass}>
        <div className="flex items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-lg font-semibold text-gray-100">数据源管理</h2>
            <p className="text-[11px] text-gray-500 mt-0.5">点击数据源行可在上方地图中高亮其覆盖的通告</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-500" />
              <Input placeholder="搜索数据源..." value={p.sourcesSearch} onChange={(e) => p.setSourcesSearch(e.target.value)} className="pl-9 bg-gray-800 border-gray-700 text-gray-200 placeholder:text-gray-500 h-9" />
            </div>
            <Button onClick={p.openAddForm} className="bg-violet-600 hover:bg-violet-700 text-white gap-2 h-9">
              <Plus className="h-4 w-4" /> 添加数据源
            </Button>
          </div>
        </div>
        <div className="border border-gray-700 rounded-lg overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="border-gray-700 bg-gray-800/50 hover:bg-gray-800/50">
                <TableHead className="text-gray-400 font-medium">名称</TableHead>
                <TableHead className="text-gray-400 font-medium">国家</TableHead>
                <TableHead className="text-gray-400 font-medium">机构</TableHead>
                <TableHead className="text-gray-400 font-medium">类型</TableHead>
                <TableHead className="text-gray-400 font-medium">状态</TableHead>
                <TableHead className="text-gray-400 font-medium text-center">通告数</TableHead>
                <TableHead className="text-gray-400 font-medium">最后抓取</TableHead>
                <TableHead className="text-gray-400 font-medium text-right">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {p.sourcesLoading ? (
                <TableRow className="border-gray-700"><TableCell colSpan={8} className="h-32"><div className="flex items-center justify-center gap-3 text-gray-400"><Loader2 className="h-5 w-5 animate-spin" /><span>加载中...</span></div></TableCell></TableRow>
              ) : p.sources.length === 0 ? (
                <TableRow className="border-gray-700"><TableCell colSpan={8} className="h-32"><div className="flex flex-col items-center justify-center gap-2 text-gray-500"><Database className="h-8 w-8 text-gray-600" /><span className="text-sm">暂无数据源</span></div></TableCell></TableRow>
              ) : p.sources.map((source) => (
                <TableRow key={source.id} className={`border-gray-700/60 transition-colors cursor-pointer ${p.mapHighlightSourceId === source.id ? 'bg-cyan-500/5 hover:bg-cyan-500/10 ring-1 ring-inset ring-cyan-500/20' : 'hover:bg-gray-800/30'}`} onClick={() => p.setMapHighlightSourceId(p.mapHighlightSourceId === source.id ? null : source.id)}>
                  <TableCell className="font-medium text-gray-200">
                    <div className="flex items-center gap-2">
                      <span className="truncate max-w-[220px]">{source.name}</span>
                      {source.baseUrl && <a href={source.baseUrl} target="_blank" rel="noopener noreferrer" className="text-gray-500 hover:text-violet-400"><ExternalLink className="h-3 w-3" /></a>}
                    </div>
                  </TableCell>
                  <TableCell className="text-gray-400">{source.country || '-'}</TableCell>
                  <TableCell className="text-gray-400">{source.organization ? <span className="truncate max-w-[140px] inline-block">{source.organization}</span> : '-'}</TableCell>
                  <TableCell><Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-gray-800 border-gray-600 text-gray-300">{p.getSourceTypeLabel(source.sourceType)}</Badge></TableCell>
                  <TableCell>
                    <button onClick={() => p.handleToggle(source)} disabled={p.togglingId === source.id} className="flex items-center gap-1.5">
                      {p.togglingId === source.id ? <Loader2 className="h-3.5 w-3.5 animate-spin text-gray-500" /> : source.enabled ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> : <XCircle className="h-3.5 w-3.5 text-gray-500" />}
                      <span className={`text-xs ${source.enabled ? 'text-emerald-400' : 'text-gray-500'}`}>{source.enabled ? '启用' : '禁用'}</span>
                    </button>
                  </TableCell>
                  <TableCell className="text-center"><span className="text-sm text-gray-300">{source.noticeCount}</span></TableCell>
                  <TableCell className="text-gray-500 text-xs">{p.formatCrawlTime(source.lastCrawlAt)}</TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      <Button size="icon" variant="ghost" onClick={() => p.handleRun(source)} disabled={p.runningId === source.id || !source.enabled} className="h-7 w-7 text-gray-400 hover:text-emerald-400 hover:bg-emerald-500/10" title="运行抓取">
                        {p.runningId === source.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                      </Button>
                      <Button size="icon" variant="ghost" onClick={() => p.openEditForm(source)} className="h-7 w-7 text-gray-400 hover:text-violet-400 hover:bg-violet-500/10" title="编辑"><Pencil className="h-3.5 w-3.5" /></Button>
                      <Button size="icon" variant="ghost" onClick={() => p.setDeleteTarget(source)} className="h-7 w-7 text-gray-400 hover:text-red-400 hover:bg-red-500/10" title="删除"><Trash2 className="h-3.5 w-3.5" /></Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    );
  }

  if (activeTab === 'review') {
    return (
      <div className={contentClass}>
        <div className="flex items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-lg font-semibold text-gray-100">通告审核</h2>
            <p className="text-xs text-gray-500 mt-1">待审核通告 - 已审核通过 {p.reviewVerifiedTotal} 条 · <span className="text-cyan-500">地图上方显示待审核通告位置</span></p>
          </div>
          <div className="flex items-center gap-2">
            <Select value={p.reviewFilters.noticeType} onValueChange={(v) => p.setReviewFilters({ ...p.reviewFilters, noticeType: v })}>
              <SelectTrigger className="w-[140px] h-8 bg-gray-800 border-gray-700 text-gray-300 text-xs"><SelectValue placeholder="通告类型" /></SelectTrigger>
              <SelectContent className="bg-gray-800 border-gray-700"><SelectItem value="__all">全部类型</SelectItem>{NOTICE_TYPES.map((t: { value: string; label: string }) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={p.reviewFilters.severity} onValueChange={(v) => p.setReviewFilters({ ...p.reviewFilters, severity: v })}>
              <SelectTrigger className="w-[120px] h-8 bg-gray-800 border-gray-700 text-gray-300 text-xs"><SelectValue placeholder="严重度" /></SelectTrigger>
              <SelectContent className="bg-gray-800 border-gray-700"><SelectItem value="__all">全部级别</SelectItem>{SEVERITY_LEVELS.map((s: { value: string; label: string }) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
        {p.reviewLoading ? (
          <div className="flex items-center justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-gray-500" /></div>
        ) : p.reviewNotices.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-gray-500"><Eye className="h-10 w-10 text-gray-700 mb-3" /><p className="text-sm">暂无待审核通告</p><p className="text-xs text-gray-600 mt-1">所有通告均已审核完成</p></div>
        ) : (
          <div className="space-y-3">
            {p.reviewNotices.map((notice: ReviewNotice) => (
              <div key={notice.id} className="border border-gray-700 rounded-lg p-4 hover:bg-gray-800/30 transition-colors">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-2">
                      <Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-gray-800 border-gray-600 text-gray-300">{getNoticeTypeLabel(notice.noticeType)}</Badge>
                      <Badge className={`text-[10px] px-1.5 py-0 ${notice.severity === 'emergency' ? 'bg-red-500/15 border-red-500/30 text-red-400' : notice.severity === 'warning' ? 'bg-amber-500/15 border-amber-500/30 text-amber-400' : 'bg-gray-500/15 border-gray-500/30 text-gray-400'}`}>{getSeverityLabel(notice.severity)}</Badge>
                      <ConfidenceBar value={notice.confidence} />
                    </div>
                    <h3 className="text-sm font-medium text-gray-200 mb-1 truncate">{notice.title}</h3>
                    {notice.summary && <p className="text-xs text-gray-500 line-clamp-2">{notice.summary}</p>}
                    <div className="flex items-center gap-3 mt-2 text-[11px] text-gray-600">
                      <span>来源: {notice.sourceName}</span>
                      {notice.country && <span>国家: {notice.country}</span>}
                      {notice.latitude && notice.longitude && <span>坐标: ({notice.latitude.toFixed(2)}, {notice.longitude.toFixed(2)})</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button size="sm" variant="outline" onClick={() => p.handleVerifyNotice(notice.id)} disabled={p.reviewActionId === notice.id} className="h-8 gap-1 text-xs border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10">
                      <ThumbsUp className="h-3.5 w-3.5" /> 通过
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => p.handleRejectNotice(notice.id)} disabled={p.reviewActionId === notice.id} className="h-8 gap-1 text-xs border-red-500/30 text-red-400 hover:bg-red-500/10">
                      <ThumbsDown className="h-3.5 w-3.5" /> 驳回
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (activeTab === 'crawl') {
    return (
      <div className={contentClass}>
        <div className="flex items-center justify-between gap-4 mb-5">
          <h2 className="text-lg font-semibold text-gray-100">采集任务</h2>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={p.handleReloadScheduler} className="h-8 gap-1.5 text-xs border-gray-700 text-gray-400 hover:bg-gray-800">
              <RefreshCw className="h-3.5 w-3.5" /> 重新加载调度器
            </Button>
            <Button variant="outline" size="sm" onClick={p.handleClearLogs} className="h-8 gap-1.5 text-xs border-gray-700 text-gray-400 hover:bg-gray-800">
              <Trash2 className="h-3.5 w-3.5" /> 清空日志
            </Button>
          </div>
        </div>
        {/* Scheduler Status */}
        <div className="border border-gray-700 rounded-lg p-4 mb-5">
          <h3 className="text-sm font-medium text-gray-300 mb-3 flex items-center gap-2"><Timer className="h-4 w-4 text-cyan-400" /> 调度器状态</h3>
          {p.schedulerLoading ? <div className="flex items-center gap-2 text-gray-500"><Loader2 className="h-4 w-4 animate-spin" />加载中...</div> : p.schedulerStatus ? (
            <div className="grid grid-cols-3 gap-4 text-center">
              <div className="bg-gray-800/50 rounded-lg p-3"><div className="text-lg font-bold text-cyan-400">{p.schedulerStatus.totalTimers}</div><div className="text-[10px] text-gray-500">活跃定时任务</div></div>
              <div className="bg-gray-800/50 rounded-lg p-3"><div className="text-lg font-bold text-emerald-400">{p.schedulerStatus.initialized ? '运行中' : '未启动'}</div><div className="text-[10px] text-gray-500">调度器状态</div></div>
              <div className="bg-gray-800/50 rounded-lg p-3"><div className="text-lg font-bold text-amber-400">{Math.round(p.schedulerStatus.uptime / 60)}分</div><div className="text-[10px] text-gray-500">运行时长</div></div>
            </div>
          ) : <p className="text-xs text-gray-500">调度器未启动</p>}
        </div>
        {/* Crawl Logs */}
        <h3 className="text-sm font-medium text-gray-300 mb-3">运行日志</h3>
        <div className="border border-gray-700 rounded-lg overflow-hidden">
          <Table>
            <TableHeader><TableRow className="border-gray-700 bg-gray-800/50 hover:bg-gray-800/50">
              <TableHead className="text-gray-400 font-medium">数据源</TableHead>
              <TableHead className="text-gray-400 font-medium">解析器</TableHead>
              <TableHead className="text-gray-400 font-medium">状态</TableHead>
              <TableHead className="text-gray-400 font-medium text-center">通告数</TableHead>
              <TableHead className="text-gray-400 font-medium">触发方式</TableHead>
              <TableHead className="text-gray-400 font-medium text-right">时间</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {p.crawlLogsLoading ? <TableRow className="border-gray-700"><TableCell colSpan={6} className="h-24"><div className="flex items-center justify-center gap-3 text-gray-400"><Loader2 className="h-5 w-5 animate-spin" /></div></TableCell></TableRow> : p.filteredCrawlLogs.length === 0 ? (
                <TableRow className="border-gray-700"><TableCell colSpan={6} className="h-24 text-center text-gray-500 text-sm">暂无运行日志</TableCell></TableRow>
              ) : p.filteredCrawlLogs.map((log: CrawlLog) => (
                <TableRow key={log.id} className="border-gray-700/60 hover:bg-gray-800/30">
                  <TableCell className="text-gray-300 text-sm">{log.sourceName}</TableCell>
                  <TableCell className="text-gray-500 text-xs">{log.parserUsed || '-'}</TableCell>
                  <TableCell><CrawlStatusBadge status={log.status} /></TableCell>
                  <TableCell className="text-center text-sm text-gray-300">{log.noticeCount}{log.skippedCount > 0 ? <span className="text-gray-600 text-xs ml-1">(跳过{log.skippedCount})</span> : ''}</TableCell>
                  <TableCell><Badge className="text-[10px] px-1.5 py-0 bg-gray-800 border-gray-600 text-gray-500">{log.triggeredBy}</Badge></TableCell>
                  <TableCell className="text-right text-gray-500 text-xs">{formatRelativeTime(log.startedAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    );
  }

  if (activeTab === 'users') {
    return (
      <div className={contentClass}>
        <h2 className="text-lg font-semibold text-gray-100 mb-5">用户管理</h2>
        <div className="border border-gray-700 rounded-lg overflow-hidden">
          <Table>
            <TableHeader><TableRow className="border-gray-700 bg-gray-800/50 hover:bg-gray-800/50">
              <TableHead className="text-gray-400 font-medium">用户</TableHead>
              <TableHead className="text-gray-400 font-medium">邮箱</TableHead>
              <TableHead className="text-gray-400 font-medium">角色</TableHead>
              <TableHead className="text-gray-400 font-medium">状态</TableHead>
              <TableHead className="text-gray-400 font-medium">最后登录</TableHead>
              <TableHead className="text-gray-400 font-medium text-right">操作</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {p.usersLoading ? <TableRow className="border-gray-700"><TableCell colSpan={6} className="h-24"><div className="flex items-center justify-center gap-3 text-gray-400"><Loader2 className="h-5 w-5 animate-spin" /></div></TableCell></TableRow> : p.users.length === 0 ? (
                <TableRow className="border-gray-700"><TableCell colSpan={6} className="h-24 text-center text-gray-500 text-sm">暂无用户</TableCell></TableRow>
              ) : p.users.map((user: AdminUser) => (
                <TableRow key={user.id} className="border-gray-700/60 hover:bg-gray-800/30">
                  <TableCell className="font-medium text-gray-200">{user.name}</TableCell>
                  <TableCell className="text-gray-400 text-sm">{user.email}</TableCell>
                  <TableCell>
                    <Select value={user.role} onValueChange={(v) => p.handleUserRoleChange(user.id, v)} disabled={p.userRoleChangingId === user.id}>
                      <SelectTrigger className={`w-[130px] h-7 text-xs ${p.getRoleBadgeColor(user.role)} border-0 bg-transparent`}><SelectValue /></SelectTrigger>
                      <SelectContent className="bg-gray-800 border-gray-700">{ROLE_OPTIONS.map((o: { value: string; label: string }) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell>
                    <button onClick={() => p.handleUserToggle(user)} disabled={p.userTogglingId === user.id} className="flex items-center gap-1.5">
                      {p.userTogglingId === user.id ? <Loader2 className="h-3.5 w-3.5 animate-spin text-gray-500" /> : user.isActive ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> : <XCircle className="h-3.5 w-3.5 text-gray-500" />}
                      <span className={`text-xs ${user.isActive ? 'text-emerald-400' : 'text-gray-500'}`}>{user.isActive ? '活跃' : '禁用'}</span>
                    </button>
                  </TableCell>
                  <TableCell className="text-gray-500 text-xs">{user.lastLoginAt ? formatRelativeTime(user.lastLoginAt) : '从未登录'}</TableCell>
                  <TableCell className="text-right"><Button size="sm" variant="ghost" onClick={() => p.handleUserToggle(user)} disabled={p.userTogglingId === user.id} className={`h-7 text-xs ${user.isActive ? 'text-gray-500 hover:text-red-400' : 'text-gray-500 hover:text-emerald-400'}`}>{user.isActive ? '禁用' : '启用'}</Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    );
  }

  if (activeTab === 'geo') {
    return (
      <div className={contentClass}>
        <div>
          <h2 className="text-lg font-semibold text-gray-100">国家/地区分布</h2>
          <p className="text-[11px] text-gray-500 mt-0.5">点击国家或海域可在上方地图中筛选对应的通告</p>
        </div>
        <div className="relative max-w-sm mb-4">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-500" />
          <Input placeholder="搜索国家或地区..." value={p.geoSearch} onChange={(e) => p.setGeoSearch(e.target.value)} className="pl-9 bg-gray-800 border-gray-700 text-gray-200 placeholder:text-gray-500 h-9" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="border border-gray-700 rounded-lg overflow-hidden">
            <div className="px-4 py-3 bg-gray-800/50 border-b border-gray-700 flex items-center gap-2">
              <Globe2 className="h-4 w-4 text-cyan-400" /><h3 className="text-sm font-medium text-gray-200">国家列表</h3>
              <Badge variant="outline" className="ml-auto text-[10px] px-1.5 py-0 bg-gray-900 border-gray-600 text-gray-400">{p.filteredCountries.length}</Badge>
            </div>
            <ScrollArea className="max-h-[60vh]"><div className="p-2">
              {p.geoLoading ? <div className="flex items-center justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-gray-500" /></div> : p.filteredCountries.length === 0 ? <div className="text-center py-8 text-gray-500 text-sm">暂无数据</div> : p.filteredCountries.map((c: CountryInfo) => (
                <div key={c.name} className={`flex items-center justify-between px-3 py-2 rounded cursor-pointer transition-colors ${p.mapHighlightCountry === c.name ? 'bg-cyan-500/10 ring-1 ring-inset ring-cyan-500/30' : 'hover:bg-gray-800/50'}`} onClick={() => p.setMapHighlightCountry(p.mapHighlightCountry === c.name ? null : c.name)}><div className="flex items-center gap-2"><div className="h-1.5 w-1.5 rounded-full bg-cyan-400" /><span className="text-sm text-gray-300">{c.name}</span></div><Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-gray-900 border-gray-700 text-gray-500">{c.noticeCount}</Badge></div>
              ))}
            </div></ScrollArea>
          </div>
          <div className="border border-gray-700 rounded-lg overflow-hidden">
            <div className="px-4 py-3 bg-gray-800/50 border-b border-gray-700 flex items-center gap-2">
              <MapPin className="h-4 w-4 text-emerald-400" /><h3 className="text-sm font-medium text-gray-200">海域列表</h3>
              <Badge variant="outline" className="ml-auto text-[10px] px-1.5 py-0 bg-gray-900 border-gray-600 text-gray-400">{p.filteredRegions.length}</Badge>
            </div>
            <ScrollArea className="max-h-[60vh]"><div className="p-2">
              {p.geoLoading ? <div className="flex items-center justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-gray-500" /></div> : p.filteredRegions.length === 0 ? <div className="text-center py-8 text-gray-500 text-sm">暂无数据</div> : p.filteredRegions.map((r: RegionInfo) => (
                <div key={r.name} className="flex items-center justify-between px-3 py-2 rounded hover:bg-gray-800/50 cursor-pointer transition-colors" onClick={() => { p.setMapHighlightCountry(r.name); }}><div className="flex items-center gap-2"><div className="h-1.5 w-1.5 rounded-full bg-emerald-400" /><span className="text-sm text-gray-300">{r.name}</span></div><Badge variant="outline" className="text-[10px] px-1.5 py-0 bg-gray-900 border-gray-700 text-gray-500">{r.noticeCount}</Badge></div>
              ))}
            </div></ScrollArea>
          </div>
        </div>
      </div>
    );
  }

  if (activeTab === 'status') {
    return (
      <div className={contentClass}>
        <div className="flex items-center justify-between gap-4 mb-5">
          <h2 className="text-lg font-semibold text-gray-100">系统状态</h2>
          <Button variant="outline" size="sm" onClick={p.fetchStats} className="h-8 gap-1.5 text-xs border-gray-700 text-gray-400 hover:bg-gray-800"><RefreshCw className="h-3.5 w-3.5" /> 刷新</Button>
        </div>
        {p.statsLoading ? <div className="flex items-center justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-gray-500" /></div> : p.stats ? (
          <div className="space-y-5">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="border border-gray-700 rounded-lg p-4"><div className="text-xs text-gray-500 mb-1">通告总数</div><div className="text-2xl font-bold text-cyan-400">{p.stats.totalNotices}</div></div>
              <div className="border border-gray-700 rounded-lg p-4"><div className="text-xs text-gray-500 mb-1">数据源</div><div className="text-2xl font-bold text-violet-400">{p.stats.sources?.enabled || 0}<span className="text-sm text-gray-600">/{p.stats.sources?.total || 0}</span></div></div>
              <div className="border border-gray-700 rounded-lg p-4"><div className="text-xs text-gray-500 mb-1">采集Agent</div><div className="text-2xl font-bold text-emerald-400">{p.stats.agents?.active || 0}<span className="text-sm text-gray-600">/{p.stats.agents?.total || 0}</span></div></div>
              <div className="border border-gray-700 rounded-lg p-4"><div className="text-xs text-gray-500 mb-1">近期通告</div><div className="text-2xl font-bold text-amber-400">{p.stats.recentNotices || 0}</div></div>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="border border-gray-700 rounded-lg p-4"><h3 className="text-sm font-medium text-gray-300 mb-3">通告类型分布</h3><div className="space-y-2">{Object.entries(p.stats.byType).map(([type, count]) => <div key={type} className="flex items-center justify-between"><span className="text-xs text-gray-400">{getNoticeTypeLabel(type)}</span><div className="flex items-center gap-2"><div className="w-24 h-1.5 bg-gray-800 rounded-full overflow-hidden"><div className="h-full bg-cyan-500 rounded-full" style={{ width: `${Math.round((count / p.stats.totalNotices) * 100)}%` }} /></div><span className="text-xs text-gray-500 w-6 text-right">{count}</span></div></div>)}</div></div>
              <div className="border border-gray-700 rounded-lg p-4"><h3 className="text-sm font-medium text-gray-300 mb-3">严重级别分布</h3><div className="space-y-2">{Object.entries(p.stats.bySeverity).map(([sev, count]) => <div key={sev} className="flex items-center justify-between"><span className="text-xs text-gray-400">{getSeverityLabel(sev)}</span><div className="flex items-center gap-2"><div className="w-24 h-1.5 bg-gray-800 rounded-full overflow-hidden"><div className={`h-full rounded-full ${sev === 'emergency' ? 'bg-red-500' : sev === 'warning' ? 'bg-amber-500' : 'bg-gray-500'}`} style={{ width: `${Math.round((count / p.stats.totalNotices) * 100)}%` }} /></div><span className="text-xs text-gray-500 w-6 text-right">{count}</span></div></div>)}</div></div>
            </div>
          </div>
        ) : <div className="text-center py-20 text-gray-500">无法加载系统状态</div>}
      </div>
    );
  }

  return null;
}
