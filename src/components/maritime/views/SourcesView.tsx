'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import dynamic from 'next/dynamic';
import {
  Database,
  Globe,
  Globe2,
  Play,
  Pencil,
  Trash2,
  Search,
  Plus,
  Loader2,
  CheckCircle2,
  XCircle,
  ExternalLink,
  Clock,
  Timer,
  RefreshCw,
  Zap,
  AlertTriangle,
} from 'lucide-react';

const MaritimeMiniMap = dynamic(
  () => import('@/components/maritime/MaritimeMiniMap').then((m) => ({ default: m.default })),
  { ssr: false },
);
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Separator } from '@/components/ui/separator';
import { Card, CardContent } from '@/components/ui/card';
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
  formatRelativeTime,
} from '@/components/maritime/types';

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
  schedule: string;
  crawlInterval: string;
  timeoutMs: number;
  maxItems: number;
  retryCount: number;
  retryDelayMs: number;
}

// --- Constants --------------------------------------------------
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

// --- Helper functions ------------------------------------------
function getSourceTypeLabel(type: string) {
  return SOURCE_TYPE_OPTIONS.find((o) => o.value === type)?.label || type;
}

function formatCrawlTime(dateStr: string | null) {
  if (!dateStr) return '从未采集';
  return formatRelativeTime(dateStr);
}

function getSourceTypeIcon(type: string) {
  switch (type) {
    case 'noaa':
      return <Globe2 className="h-4 w-4 text-blue-400" />;
    case 'echart_cn':
      return <Globe2 className="h-4 w-4 text-cyan-400" />;
    case 'pdf_list':
      return <Database className="h-4 w-4 text-amber-400" />;
    case 'rss':
      return <RefreshCw className="h-4 w-4 text-violet-400" />;
    case 'api':
      return <Zap className="h-4 w-4 text-emerald-400" />;
    default:
      return <Search className="h-4 w-4 text-slate-400" />;
  }
}

// --- Country coordinates for map --------------------------------
const COUNTRY_COORDS: Record<string, [number, number]> = {
  '中国': [35, 105],
  '日本': [36, 138],
  '韩国': [36, 128],
  '新加坡': [1.35, 103.8],
  '马来西亚': [4, 102],
  '印度尼西亚': [-2, 118],
  '菲律宾': [13, 122],
  '越南': [16, 108],
  '泰国': [15, 101],
  '印度': [20, 79],
  '斯里兰卡': [7.8, 80.7],
  '孟加拉国': [24, 90],
  '巴基斯坦': [30, 69],
  '伊朗': [32, 53],
  '沙特阿拉伯': [24, 45],
  '阿联酋': [24, 54],
  '阿曼': [21, 57],
  '埃及': [27, 30],
  '土耳其': [39, 35],
  '希腊': [39, 22],
  '意大利': [42, 12],
  '法国': [46, 2],
  '英国': [54, -2],
  '荷兰': [52, 5],
  '德国': [51, 10],
  '西班牙': [40, -4],
  '美国': [39, -98],
  '加拿大': [56, -106],
  '巴西': [-14, -51],
  '澳大利亚': [-25, 134],
  '新西兰': [-41, 174],
  '南非': [-29, 25],
  '尼日利亚': [10, 8],
  '肯尼亚': [0, 38],
  '坦桑尼亚': [-6, 35],
  '莫桑比克': [-19, 35],
  '国际组织': [20, 0],
  'European Union': [50, 10],
  'International': [20, 0],
};

// --- Main Component --------------------------------------------
export default function SourcesView() {
  // Sources state
  const [sources, setSources] = useState<DataSource[]>([]);
  const [sourcesLoading, setSourcesLoading] = useState(false);
  const [sourcesSearch, setSourcesSearch] = useState('');

  // Action states
  const [deleteTarget, setDeleteTarget] = useState<DataSource | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [runningId, setRunningId] = useState<string | null>(null);

  // Form state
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

  // --- Data Fetching ------------------------------------------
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

  useEffect(() => {
    fetchSources();
  }, [fetchSources]);

  // --- Source CRUD Handlers ------------------------------------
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
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '触发抓取失败');
    } finally {
      setRunningId(null);
    }
  };

  // --- Computed values ----------------------------------------
  const totalSources = sources.length;
  const enabledSources = sources.filter((s) => s.enabled).length;
  const lastCrawlTime = sources.length > 0
    ? sources
        .filter((s) => s.lastCrawlAt)
        .sort((a, b) => new Date(b.lastCrawlAt!).getTime() - new Date(a.lastCrawlAt!).getTime())[0]?.lastCrawlAt || null
    : null;

  // --- Map items (country distribution) ----------------------
  const countryMapItems = useMemo(() => {
    const countryCounts: Record<string, number> = {};
    const displaySources = sourcesSearch
      ? sources.filter((s) => s.name.toLowerCase().includes(sourcesSearch.toLowerCase()))
      : sources;

    for (const source of displaySources) {
      const country = source.country || '未知';
      countryCounts[country] = (countryCounts[country] || 0) + 1;
    }

    return Object.entries(countryCounts)
      .map(([country, count]) => {
        const coords = COUNTRY_COORDS[country];
        if (!coords) return null;
        return {
          id: `country-${country}`,
          title: `${country} (${count}个数据源)`,
          latitude: coords[0],
          longitude: coords[1],
          severity: count >= 3 ? 'emergency' : count >= 2 ? 'warning' : 'info',
          sourceName: `${count}个数据源`,
          country,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [sources, sourcesSearch]);

  // --- Render --------------------------------------------------
  return (
    <div className="bg-[#0a1929] min-h-full">
      <div className="px-4 md:px-6 lg:px-8 py-6 max-w-[1400px] mx-auto w-full">
        {/* Page Header */}
        <div className="mb-6">
          <h1 className="text-lg font-semibold text-slate-100 mb-1">数据源管理</h1>
          <p className="text-sm text-slate-400">配置和管理海事数据采集源</p>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <div className="bg-[#0f2744] border border-slate-700/40 rounded-xl p-4 border-l-4 border-l-cyan-500">
            <div className="flex items-center gap-2 mb-1">
              <Database className="h-4 w-4 text-cyan-400" />
              <span className="text-xs text-slate-400">总数据源</span>
            </div>
            <div className="text-2xl font-bold text-slate-100">{totalSources}</div>
          </div>
          <div className="bg-[#0f2744] border border-slate-700/40 rounded-xl p-4 border-l-4 border-l-emerald-500">
            <div className="flex items-center gap-2 mb-1">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <span className="text-xs text-slate-400">已启用</span>
            </div>
            <div className="text-2xl font-bold text-slate-100">{enabledSources}</div>
          </div>
          <div className="bg-[#0f2744] border border-slate-700/40 rounded-xl p-4 border-l-4 border-l-amber-500">
            <div className="flex items-center gap-2 mb-1">
              <Clock className="h-4 w-4 text-amber-400" />
              <span className="text-xs text-slate-400">最近采集</span>
            </div>
            <div className="text-sm font-semibold text-slate-200 mt-0.5">
              {lastCrawlTime ? formatRelativeTime(lastCrawlTime) : '无记录'}
            </div>
          </div>
        </div>

        {/* Source Distribution Map */}
        <div className="relative rounded-xl overflow-hidden border border-slate-700/40 h-[220px]">
          {countryMapItems.length > 0 ? (
            <MaritimeMiniMap
              items={countryMapItems}
              className="w-full h-full"
              showLegend={true}
              fitBounds={true}
              defaultZoom={2}
              defaultCenter={[25, 80]}
            />
          ) : (
            <div className="flex items-center justify-center h-full bg-[#0f2744]">
              <span className="text-sm text-slate-500">暂无数据源分布数据</span>
            </div>
          )}
          {/* Map label overlay */}
          <div className="absolute top-3 left-3 z-[1000] flex items-center gap-1.5 bg-[#0a1929]/80 backdrop-blur-sm border border-slate-700/50 rounded-lg px-2.5 py-1.5">
            <Globe className="h-3.5 w-3.5 text-cyan-400" />
            <span className="text-[10px] font-medium text-slate-300">
              数据源全球分布
            </span>
          </div>
          <div className="absolute bottom-3 right-3 z-[1000] bg-[#0a1929]/80 backdrop-blur-sm border border-slate-700/50 rounded-lg px-2.5 py-1.5 text-[10px] text-slate-400">
            {countryMapItems.length} 个国家/地区
          </div>
        </div>

        {/* Search + Add */}
        <div className="flex items-center justify-between gap-4 mb-6">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
            <Input
              placeholder="搜索数据源..."
              value={sourcesSearch}
              onChange={(e) => setSourcesSearch(e.target.value)}
              className="pl-9 bg-[#0f2744] border-slate-700/40 text-slate-200 placeholder:text-slate-500 h-9 rounded-lg focus:ring-cyan-500/30 focus:border-cyan-500/50"
            />
          </div>
          <Button
            onClick={openAddForm}
            className="bg-cyan-600 hover:bg-cyan-700 text-white gap-2 h-9 rounded-lg"
          >
            <Plus className="h-4 w-4" />
            添加数据源
          </Button>
        </div>

        {/* Source Cards Grid */}
        {sourcesLoading ? (
          <div className="flex items-center justify-center py-20 gap-3">
            <Loader2 className="h-6 w-6 animate-spin text-slate-500" />
            <span className="text-sm text-slate-400">加载中...</span>
          </div>
        ) : sources.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3">
            <Database className="h-12 w-12 text-slate-700" />
            <span className="text-sm text-slate-400">暂无数据源</span>
            <span className="text-xs text-slate-500">点击上方按钮添加第一个数据源</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {sources.map((source) => (
              <div
                key={source.id}
                className={`bg-[#0f2744] border rounded-xl p-4 transition-colors hover:border-slate-600/60 ${
                  source.enabled
                    ? 'border-emerald-500/20'
                    : 'border-slate-700/40'
                }`}
              >
                {/* Card Header */}
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 ${
                      source.enabled
                        ? 'bg-emerald-500/15'
                        : 'bg-slate-700/40'
                    }`}>
                      {getSourceTypeIcon(source.sourceType)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold text-slate-100 truncate">
                          {source.name}
                        </h3>
                        {source.baseUrl && (
                          <a
                            href={source.baseUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-slate-500 hover:text-cyan-400 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5">
                        <Badge
                          variant="outline"
                          className="text-[10px] px-1.5 py-0 bg-slate-800/60 border-slate-600/40 text-slate-300"
                        >
                          {getSourceTypeLabel(source.sourceType)}
                        </Badge>
                        {source.enabled ? (
                          <span className="text-[10px] text-emerald-400 font-medium">启用中</span>
                        ) : (
                          <span className="text-[10px] text-slate-500 font-medium">已禁用</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card Info */}
                <div className="space-y-2 mb-4">
                  {source.country && (
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500">国家/地区</span>
                      <span className="text-slate-300">
                        {source.country}{source.region ? ` · ${source.region}` : ''}
                      </span>
                    </div>
                  )}
                  {source.organization && (
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500">所属机构</span>
                      <span className="text-slate-300 truncate max-w-[180px]">
                        {source.organization}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500">通告数量</span>
                    <span className="text-sm font-semibold text-slate-200">
                      {source.noticeCount}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500">最后采集</span>
                    <span className="text-slate-400">{formatCrawlTime(source.lastCrawlAt)}</span>
                  </div>
                  {source.crawlInterval && (
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500">采集频率</span>
                      <span className="text-slate-400">
                        {CRAWL_INTERVAL_OPTIONS.find((o) => o.value === source.crawlInterval)?.label || source.crawlInterval}
                      </span>
                    </div>
                  )}
                </div>

                <Separator className="bg-slate-700/40 mb-3" />

                {/* Card Actions */}
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleToggle(source)}
                    disabled={togglingId === source.id}
                    className={`h-7 text-xs gap-1.5 rounded-lg flex-1 ${
                      source.enabled
                        ? 'border-amber-500/30 text-amber-400 hover:bg-amber-500/10'
                        : 'border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10'
                    }`}
                  >
                    {togglingId === source.id ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : source.enabled ? (
                      <XCircle className="h-3 w-3" />
                    ) : (
                      <CheckCircle2 className="h-3 w-3" />
                    )}
                    {source.enabled ? '禁用' : '启用'}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleRun(source)}
                    disabled={runningId === source.id || !source.enabled}
                    className="h-7 text-xs gap-1.5 rounded-lg border-cyan-500/30 text-cyan-400 hover:bg-cyan-500/10 flex-1"
                  >
                    {runningId === source.id ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Play className="h-3 w-3" />
                    )}
                    运行
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => openEditForm(source)}
                    className="h-7 w-7 text-slate-400 hover:text-violet-400 hover:bg-violet-500/10 rounded-lg shrink-0"
                    title="编辑"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => setDeleteTarget(source)}
                    className="h-7 w-7 text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg shrink-0"
                    title="删除"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* --- Add/Edit Source Dialog ---------------------------- */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="bg-[#0f2744] border-slate-700/40 text-slate-100 max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-slate-100">
              {editingSource ? '编辑数据源' : '添加数据源'}
            </DialogTitle>
            <DialogDescription className="text-slate-400">
              {editingSource ? '修改数据源配置信息' : '创建新的数据采集来源'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Name */}
            <div className="space-y-2">
              <Label className="text-slate-300 text-sm">名称 *</Label>
              <Input
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="数据源名称"
                className="bg-[#0a1929] border-slate-700/40 text-slate-200 placeholder:text-slate-500 rounded-lg focus:ring-cyan-500/30 focus:border-cyan-500/50"
              />
              {formErrors.name && (
                <p className="text-xs text-red-400">{formErrors.name}</p>
              )}
            </div>

            {/* Country & Region */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-slate-300 text-sm">国家</Label>
                <Select
                  value={formData.country}
                  onValueChange={(val) => setFormData({ ...formData, country: val })}
                >
                  <SelectTrigger className="bg-[#0a1929] border-slate-700/40 text-slate-200 w-full rounded-lg">
                    <SelectValue placeholder="选择国家" />
                  </SelectTrigger>
                  <SelectContent className="bg-[#0f2744] border-slate-700/40">
                    {MARITIME_COUNTRIES.map((c) => (
                      <SelectItem key={c} value={c} className="text-slate-200">
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-slate-300 text-sm">区域/海域</Label>
                <Select
                  value={formData.region}
                  onValueChange={(val) => setFormData({ ...formData, region: val })}
                >
                  <SelectTrigger className="bg-[#0a1929] border-slate-700/40 text-slate-200 w-full rounded-lg">
                    <SelectValue placeholder="选择区域" />
                  </SelectTrigger>
                  <SelectContent className="bg-[#0f2744] border-slate-700/40">
                    {MARITIME_REGIONS.map((r) => (
                      <SelectItem key={r} value={r} className="text-slate-200">
                        {r}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Organization */}
            <div className="space-y-2">
              <Label className="text-slate-300 text-sm">机构</Label>
              <Input
                value={formData.organization}
                onChange={(e) => setFormData({ ...formData, organization: e.target.value })}
                placeholder="所属机构名称"
                className="bg-[#0a1929] border-slate-700/40 text-slate-200 placeholder:text-slate-500 rounded-lg focus:ring-cyan-500/30 focus:border-cyan-500/50"
              />
            </div>

            {/* Source Type */}
            <div className="space-y-2">
              <Label className="text-slate-300 text-sm">来源类型</Label>
              <Select
                value={formData.sourceType}
                onValueChange={(val) => setFormData({ ...formData, sourceType: val })}
              >
                <SelectTrigger className="bg-[#0a1929] border-slate-700/40 text-slate-200 w-full rounded-lg">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-[#0f2744] border-slate-700/40">
                  {SOURCE_TYPE_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value} className="text-slate-200">
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Base URL */}
            <div className="space-y-2">
              <Label className="text-slate-300 text-sm">基础URL</Label>
              <Input
                value={formData.baseUrl}
                onChange={(e) => setFormData({ ...formData, baseUrl: e.target.value })}
                placeholder="https://example.com"
                className="bg-[#0a1929] border-slate-700/40 text-slate-200 placeholder:text-slate-500 rounded-lg focus:ring-cyan-500/30 focus:border-cyan-500/50"
              />
            </div>

            {/* Crawl Config */}
            <div className="space-y-2">
              <Label className="text-slate-300 text-sm">抓取配置 (JSON)</Label>
              <Textarea
                value={formData.crawlConfig}
                onChange={(e) => setFormData({ ...formData, crawlConfig: e.target.value })}
                placeholder='{"keywords": [], "regions": []}'
                className="bg-[#0a1929] border-slate-700/40 text-slate-200 placeholder:text-slate-500 font-mono text-xs min-h-[120px] rounded-lg focus:ring-cyan-500/30 focus:border-cyan-500/50"
              />
              {formErrors.crawlConfig && (
                <p className="text-xs text-red-400">{formErrors.crawlConfig}</p>
              )}
            </div>

            {/* Schedule Config */}
            <Separator className="bg-slate-700/40" />
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Timer className="h-4 w-4 text-violet-400" />
                <Label className="text-slate-200 text-sm font-medium">调度配置</Label>
              </div>

              <div className="space-y-2">
                <Label className="text-slate-400 text-xs">采集频率</Label>
                <Select
                  value={formData.crawlInterval}
                  onValueChange={(val) => setFormData({ ...formData, crawlInterval: val })}
                >
                  <SelectTrigger className="bg-[#0a1929] border-slate-700/40 text-slate-200 w-full h-9 rounded-lg">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-[#0f2744] border-slate-700/40">
                    {CRAWL_INTERVAL_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value} className="text-slate-200">
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {formData.crawlInterval === 'custom' && (
                <div className="space-y-2">
                  <Label className="text-slate-400 text-xs">自定义Cron表达式</Label>
                  <Input
                    value={formData.schedule}
                    onChange={(e) => setFormData({ ...formData, schedule: e.target.value })}
                    placeholder="0 */6 * * * (每6小时)"
                    className="bg-[#0a1929] border-slate-700/40 text-slate-200 placeholder:text-slate-500 font-mono text-xs rounded-lg"
                  />
                  {formErrors.schedule && (
                    <p className="text-xs text-red-400">{formErrors.schedule}</p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label className="text-slate-400 text-xs">超时时间 (秒)</Label>
                  <Input
                    type="number"
                    min={10}
                    value={formData.timeoutMs}
                    onChange={(e) => setFormData({ ...formData, timeoutMs: parseInt(e.target.value) || 120 })}
                    className="bg-[#0a1929] border-slate-700/40 text-slate-200 h-9 text-xs rounded-lg"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-slate-400 text-xs">最大采集量</Label>
                  <Input
                    type="number"
                    min={1}
                    value={formData.maxItems}
                    onChange={(e) => setFormData({ ...formData, maxItems: parseInt(e.target.value) || 50 })}
                    className="bg-[#0a1929] border-slate-700/40 text-slate-200 h-9 text-xs rounded-lg"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-slate-400 text-xs">重试次数</Label>
                  <Input
                    type="number"
                    min={0}
                    max={10}
                    value={formData.retryCount}
                    onChange={(e) => setFormData({ ...formData, retryCount: parseInt(e.target.value) || 0 })}
                    className="bg-[#0a1929] border-slate-700/40 text-slate-200 h-9 text-xs rounded-lg"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-slate-400 text-xs">重试延迟 (秒)</Label>
                  <Input
                    type="number"
                    min={1}
                    value={formData.retryDelayMs}
                    onChange={(e) => setFormData({ ...formData, retryDelayMs: parseInt(e.target.value) || 30 })}
                    className="bg-[#0a1929] border-slate-700/40 text-slate-200 h-9 text-xs rounded-lg"
                  />
                </div>
              </div>
            </div>

            {/* Enabled */}
            <div className="flex items-center justify-between pt-2">
              <Label className="text-slate-300 text-sm">启用</Label>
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
              className="border-slate-600 text-slate-300 hover:bg-slate-700/40 rounded-lg"
              disabled={formSubmitting}
            >
              取消
            </Button>
            <Button
              onClick={handleSubmitForm}
              disabled={formSubmitting}
              className="bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg"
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

      {/* --- Delete Confirmation ------------------------------- */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent className="bg-[#0f2744] border-slate-700/40 rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-slate-100">确认删除数据源</AlertDialogTitle>
            <AlertDialogDescription className="text-slate-400">
              确定要删除数据源{' '}
              <span className="text-slate-200 font-medium">&quot;{deleteTarget?.name}&quot;</span>{' '}
              吗？此操作不可撤销。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              className="border-slate-600 text-slate-300 hover:bg-slate-700/40 rounded-lg"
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
              className="bg-red-600 hover:bg-red-700 text-white rounded-lg"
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
    </div>
  );
}
