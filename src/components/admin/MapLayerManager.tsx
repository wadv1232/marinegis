'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  Layers,
  Plus,
  Pencil,
  Trash2,
  GripVertical,
  Eye,
  EyeOff,
  Globe,
  Satellite,
  Map,
  ChevronUp,
  ChevronDown,
  Loader2,
  Database,
  Radio,
  Save,
  X,
  Palette,
  Hexagon,
  Circle,
  Diamond,
  Triangle,
  Info,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Slider } from '@/components/ui/slider';
import { Separator } from '@/components/ui/separator';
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
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { toast } from 'sonner';

// =====================================================================
// Types
// =====================================================================

interface MapTileLayer {
  id: string;
  name: string;
  layerType: string;
  url: string;
  attribution: string;
  maxZoom: number;
  minZoom: number;
  opacity: number;
  isActive: boolean;
  isDefault: boolean;
  sortOrder: number;
  subdomains: string;
  previewUrl: string;
  group: string;
  createdAt: string;
  updatedAt: string;
}

interface MapOverlayLayer {
  id: string;
  name: string;
  providerType: string;
  config: string;
  category: string;
  iconColor: string;
  icon: string;
  isActive: boolean;
  isDefault: boolean;
  sortOrder: number;
  clusteringEnabled: boolean;
  clusterRadius: number;
  visibleByDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

// Tile layer form state
interface TileLayerFormData {
  name: string;
  layerType: string;
  url: string;
  attribution: string;
  maxZoom: number;
  minZoom: number;
  opacity: number;
  isActive: boolean;
  isDefault: boolean;
  subdomains: string;
  group: string;
}

// Overlay layer form state
interface OverlayLayerFormData {
  name: string;
  providerType: string;
  config: string;
  category: string;
  iconColor: string;
  icon: string;
  isActive: boolean;
  isDefault: boolean;
  clusteringEnabled: boolean;
  clusterRadius: number;
  visibleByDefault: boolean;
}

// =====================================================================
// Constants
// =====================================================================

const PROVIDER_TYPE_OPTIONS = [
  { value: 'rest_api', label: 'REST API', icon: Globe },
  { value: 'websocket', label: 'WebSocket', icon: Radio },
  { value: 'static', label: '静态数据', icon: Database },
  { value: 'memory', label: '内存数据', icon: Database },
];

const ICON_OPTIONS = [
  { value: 'circle', label: '圆形', icon: Circle },
  { value: 'marker', label: '标记', icon: Map },
  { value: 'diamond', label: '菱形', icon: Diamond },
  { value: 'triangle', label: '三角形', icon: Triangle },
];

const DEFAULT_TILE_CONFIG: TileLayerFormData = {
  name: '',
  layerType: 'base',
  url: '',
  attribution: '',
  maxZoom: 18,
  minZoom: 0,
  opacity: 1,
  isActive: true,
  isDefault: false,
  subdomains: 'abc',
  group: 'default',
};

const DEFAULT_OVERLAY_CONFIG: OverlayLayerFormData = {
  name: '',
  providerType: 'rest_api',
  config: JSON.stringify({ baseUrl: '/api/', headers: {}, transformKey: 'data' }, null, 2),
  category: '',
  iconColor: '#3b82f6',
  icon: 'circle',
  isActive: true,
  isDefault: false,
  clusteringEnabled: true,
  clusterRadius: 40,
  visibleByDefault: true,
};

const PROVIDER_CONFIG_TEMPLATES: Record<string, string> = {
  rest_api: JSON.stringify({ baseUrl: '/api/', headers: {}, transformKey: 'data' }, null, 2),
  static: JSON.stringify({ items: [] }, null, 2),
  websocket: JSON.stringify({ url: 'ws://localhost:3003' }, null, 2),
  memory: JSON.stringify({}, null, 2),
};

// =====================================================================
// Sub-Component: TileLayerEditDialog
// =====================================================================

function TileLayerEditDialog({
  open,
  onOpenChange,
  editingLayer,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingLayer: MapTileLayer | null;
  onSubmit: () => void;
}) {
  const [form, setForm] = useState<TileLayerFormData>(DEFAULT_TILE_CONFIG);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      if (editingLayer) {
        setForm({
          name: editingLayer.name,
          layerType: editingLayer.layerType,
          url: editingLayer.url,
          attribution: editingLayer.attribution,
          maxZoom: editingLayer.maxZoom,
          minZoom: editingLayer.minZoom,
          opacity: editingLayer.opacity,
          isActive: editingLayer.isActive,
          isDefault: editingLayer.isDefault,
          subdomains: editingLayer.subdomains,
          group: editingLayer.group,
        });
      } else {
        setForm(DEFAULT_TILE_CONFIG);
      }
      setErrors({});
    }
  }, [open, editingLayer]);

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (!form.name.trim()) errs.name = '名称不能为空';
    if (!form.url.trim()) errs.url = 'URL不能为空';
    if (form.maxZoom < form.minZoom) errs.maxZoom = '最大缩放不能小于最小缩放';
    if (form.opacity < 0 || form.opacity > 1) errs.opacity = '不透明度必须在0-1之间';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate() || submitting) return;
    setSubmitting(true);
    try {
      const url = editingLayer
        ? `/api/admin/map-tile-layers/${editingLayer.id}`
        : '/api/admin/map-tile-layers';
      const method = editingLayer ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || '操作失败');
      }

      toast.success(editingLayer ? '底图层已更新' : '底图层已创建');
      onOpenChange(false);
      onSubmit();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '操作失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-gray-900 border-gray-700 text-gray-100 max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-gray-100">
            {editingLayer ? '编辑底图图层' : '添加底图图层'}
          </DialogTitle>
          <DialogDescription className="text-gray-500">
            配置地图瓦片图层参数，包括URL模板、缩放范围和显示设置
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-2">
          {/* Name */}
          <div className="grid gap-2">
            <Label className="text-gray-300">名称 *</Label>
            <Input
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="例如: ESRI Ocean Basemap"
              className="bg-gray-800 border-gray-700 text-gray-200 placeholder:text-gray-500"
            />
            {errors.name && <p className="text-red-400 text-xs">{errors.name}</p>}
          </div>

          {/* Layer Type */}
          <div className="grid gap-2">
            <Label className="text-gray-300">图层类型</Label>
            <div className="flex gap-3">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="layerType"
                  value="base"
                  checked={form.layerType === 'base'}
                  onChange={() => setForm((f) => ({ ...f, layerType: 'base' }))}
                  className="accent-cyan-500"
                />
                <Globe className="h-4 w-4 text-cyan-400" />
                <span className="text-sm text-gray-300">底图</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="layerType"
                  value="overlay"
                  checked={form.layerType === 'overlay'}
                  onChange={() => setForm((f) => ({ ...f, layerType: 'overlay' }))}
                  className="accent-cyan-500"
                />
                <Layers className="h-4 w-4 text-cyan-400" />
                <span className="text-sm text-gray-300">叠加</span>
              </label>
            </div>
          </div>

          {/* URL */}
          <div className="grid gap-2">
            <Label className="text-gray-300">瓦片URL *</Label>
            <Input
              value={form.url}
              onChange={(e) => setForm((f) => ({ ...f, url: e.target.value }))}
              placeholder="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              className="bg-gray-800 border-gray-700 text-gray-200 placeholder:text-gray-500 font-mono text-sm"
            />
            {errors.url && <p className="text-red-400 text-xs">{errors.url}</p>}
            {/* URL Preview */}
            {form.url && (
              <div className="bg-gray-800/50 rounded-md p-2 border border-gray-700/50">
                <p className="text-[11px] text-gray-500 mb-1">URL 预览模板:</p>
                <p className="text-xs text-cyan-400 font-mono break-all">
                  {form.url
                    .replace('{s}', 'a')
                    .replace('{z}', '10')
                    .replace('{x}', '523')
                    .replace('{y}', '380')}
                </p>
              </div>
            )}
          </div>

          {/* Attribution */}
          <div className="grid gap-2">
            <Label className="text-gray-300">版权声明</Label>
            <Input
              value={form.attribution}
              onChange={(e) => setForm((f) => ({ ...f, attribution: e.target.value }))}
              placeholder="&copy; OpenStreetMap contributors"
              className="bg-gray-800 border-gray-700 text-gray-200 placeholder:text-gray-500"
            />
          </div>

          {/* Zoom Range */}
          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label className="text-gray-300">最小缩放 (minZoom)</Label>
              <Input
                type="number"
                min={0}
                max={22}
                value={form.minZoom}
                onChange={(e) => setForm((f) => ({ ...f, minZoom: Number(e.target.value) }))}
                className="bg-gray-800 border-gray-700 text-gray-200"
              />
              {errors.minZoom && <p className="text-red-400 text-xs">{errors.minZoom}</p>}
            </div>
            <div className="grid gap-2">
              <Label className="text-gray-300">最大缩放 (maxZoom)</Label>
              <Input
                type="number"
                min={0}
                max={22}
                value={form.maxZoom}
                onChange={(e) => setForm((f) => ({ ...f, maxZoom: Number(e.target.value) }))}
                className="bg-gray-800 border-gray-700 text-gray-200"
              />
              {errors.maxZoom && <p className="text-red-400 text-xs">{errors.maxZoom}</p>}
            </div>
          </div>

          {/* Opacity Slider */}
          <div className="grid gap-2">
            <div className="flex items-center justify-between">
              <Label className="text-gray-300">不透明度</Label>
              <span className="text-sm text-cyan-400 font-mono">{form.opacity.toFixed(2)}</span>
            </div>
            <Slider
              min={0}
              max={1}
              step={0.05}
              value={[form.opacity]}
              onValueChange={(v) => setForm((f) => ({ ...f, opacity: v[0] }))}
              className="py-2"
            />
            {errors.opacity && <p className="text-red-400 text-xs">{errors.opacity}</p>}
          </div>

          {/* Subdomains & Group */}
          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label className="text-gray-300">子域名</Label>
              <Input
                value={form.subdomains}
                onChange={(e) => setForm((f) => ({ ...f, subdomains: e.target.value }))}
                placeholder="abc"
                className="bg-gray-800 border-gray-700 text-gray-200 placeholder:text-gray-500 font-mono text-sm"
              />
            </div>
            <div className="grid gap-2">
              <Label className="text-gray-300">分组</Label>
              <Input
                value={form.group}
                onChange={(e) => setForm((f) => ({ ...f, group: e.target.value }))}
                placeholder="default"
                className="bg-gray-800 border-gray-700 text-gray-200 placeholder:text-gray-500"
              />
            </div>
          </div>

          <Separator className="bg-gray-700" />

          {/* Toggles */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {form.isActive ? (
                  <Eye className="h-4 w-4 text-emerald-400" />
                ) : (
                  <EyeOff className="h-4 w-4 text-gray-500" />
                )}
                <Label className="text-gray-300">启用图层</Label>
              </div>
              <Switch
                checked={form.isActive}
                onCheckedChange={(v) => setForm((f) => ({ ...f, isActive: v }))}
              />
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Satellite className="h-4 w-4 text-amber-400" />
                <Label className="text-gray-300">设为默认底图</Label>
              </div>
              <Switch
                checked={form.isDefault}
                onCheckedChange={(v) => setForm((f) => ({ ...f, isDefault: v }))}
              />
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            className="text-gray-400 hover:text-gray-200 hover:bg-gray-800"
          >
            取消
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={submitting}
            className="bg-cyan-600 hover:bg-cyan-700 text-white gap-2"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            {editingLayer ? '更新' : '创建'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// =====================================================================
// Sub-Component: OverlayLayerEditDialog
// =====================================================================

function OverlayLayerEditDialog({
  open,
  onOpenChange,
  editingLayer,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingLayer: MapOverlayLayer | null;
  onSubmit: () => void;
}) {
  const [form, setForm] = useState<OverlayLayerFormData>(DEFAULT_OVERLAY_CONFIG);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      if (editingLayer) {
        setForm({
          name: editingLayer.name,
          providerType: editingLayer.providerType,
          config: editingLayer.config || '{}',
          category: editingLayer.category,
          iconColor: editingLayer.iconColor,
          icon: editingLayer.icon,
          isActive: editingLayer.isActive,
          isDefault: editingLayer.isDefault,
          clusteringEnabled: editingLayer.clusteringEnabled,
          clusterRadius: editingLayer.clusterRadius,
          visibleByDefault: editingLayer.visibleByDefault,
        });
      } else {
        setForm(DEFAULT_OVERLAY_CONFIG);
      }
      setErrors({});
    }
  }, [open, editingLayer]);

  const handleProviderTypeChange = (value: string) => {
    const template = PROVIDER_CONFIG_TEMPLATES[value] || '{}';
    setForm((f) => ({ ...f, providerType: value, config: template }));
  };

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (!form.name.trim()) errs.name = '名称不能为空';
    try {
      JSON.parse(form.config);
    } catch {
      errs.config = '必须是有效的JSON格式';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate() || submitting) return;
    setSubmitting(true);
    try {
      const url = editingLayer
        ? `/api/admin/map-overlay-layers/${editingLayer.id}`
        : '/api/admin/map-overlay-layers';
      const method = editingLayer ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || '操作失败');
      }

      toast.success(editingLayer ? '叠加层数据源已更新' : '叠加层数据源已创建');
      onOpenChange(false);
      onSubmit();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '操作失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-gray-900 border-gray-700 text-gray-100 max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-gray-100">
            {editingLayer ? '编辑叠加层数据源' : '添加叠加层数据源'}
          </DialogTitle>
          <DialogDescription className="text-gray-500">
            配置地图叠加层的数据来源、显示样式和聚合设置
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-2">
          {/* Name */}
          <div className="grid gap-2">
            <Label className="text-gray-300">名称 *</Label>
            <Input
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="例如: 航行警告标注"
              className="bg-gray-800 border-gray-700 text-gray-200 placeholder:text-gray-500"
            />
            {errors.name && <p className="text-red-400 text-xs">{errors.name}</p>}
          </div>

          {/* Provider Type & Category */}
          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label className="text-gray-300">数据源类型</Label>
              <Select value={form.providerType} onValueChange={handleProviderTypeChange}>
                <SelectTrigger className="bg-gray-800 border-gray-700 text-gray-200">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-gray-800 border-gray-700">
                  {PROVIDER_TYPE_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value} className="text-gray-200">
                      <span className="flex items-center gap-2">
                        <opt.icon className="h-3.5 w-3.5" />
                        {opt.label}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label className="text-gray-300">分类</Label>
              <Input
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                placeholder="例如: 海事警告"
                className="bg-gray-800 border-gray-700 text-gray-200 placeholder:text-gray-500"
              />
            </div>
          </div>

          {/* Config JSON */}
          <div className="grid gap-2">
            <div className="flex items-center justify-between">
              <Label className="text-gray-300">配置 JSON</Label>
              <Badge variant="outline" className="text-[10px] bg-gray-800 border-gray-600 text-gray-400">
                {form.providerType}
              </Badge>
            </div>
            <Textarea
              value={form.config}
              onChange={(e) => setForm((f) => ({ ...f, config: e.target.value }))}
              rows={8}
              className="bg-gray-800 border-gray-700 text-gray-200 placeholder:text-gray-500 font-mono text-xs"
              placeholder="{}"
            />
            {errors.config && <p className="text-red-400 text-xs">{errors.config}</p>}
            <p className="text-[11px] text-gray-500">
              根据数据源类型填写不同配置。REST API需要baseUrl和headers，WebSocket需要url。
            </p>
          </div>

          <Separator className="bg-gray-700" />

          {/* Icon Color & Icon Type */}
          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label className="text-gray-300">图标颜色</Label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={form.iconColor}
                  onChange={(e) => setForm((f) => ({ ...f, iconColor: e.target.value }))}
                  className="h-9 w-12 rounded border border-gray-700 bg-gray-800 cursor-pointer"
                />
                <Input
                  value={form.iconColor}
                  onChange={(e) => setForm((f) => ({ ...f, iconColor: e.target.value }))}
                  className="bg-gray-800 border-gray-700 text-gray-200 font-mono text-sm"
                />
              </div>
            </div>
            <div className="grid gap-2">
              <Label className="text-gray-300">图标类型</Label>
              <Select value={form.icon} onValueChange={(v) => setForm((f) => ({ ...f, icon: v }))}>
                <SelectTrigger className="bg-gray-800 border-gray-700 text-gray-200">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-gray-800 border-gray-700">
                  {ICON_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value} className="text-gray-200">
                      <span className="flex items-center gap-2">
                        <opt.icon className="h-3.5 w-3.5" />
                        {opt.label}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <Separator className="bg-gray-700" />

          {/* Clustering */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Hexagon className="h-4 w-4 text-violet-400" />
              <Label className="text-gray-300">启用聚合</Label>
            </div>
            <Switch
              checked={form.clusteringEnabled}
              onCheckedChange={(v) => setForm((f) => ({ ...f, clusteringEnabled: v }))}
            />
          </div>
          {form.clusteringEnabled && (
            <div className="grid gap-2 pl-6">
              <div className="flex items-center justify-between">
                <Label className="text-gray-400 text-sm">聚合半径 (px)</Label>
                <span className="text-sm text-cyan-400 font-mono">{form.clusterRadius}</span>
              </div>
              <Slider
                min={10}
                max={100}
                step={5}
                value={[form.clusterRadius]}
                onValueChange={(v) => setForm((f) => ({ ...f, clusterRadius: v[0] }))}
                className="py-1"
              />
            </div>
          )}

          {/* Toggles */}
          <div className="flex flex-col gap-3 mt-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {form.isActive ? (
                  <Eye className="h-4 w-4 text-emerald-400" />
                ) : (
                  <EyeOff className="h-4 w-4 text-gray-500" />
                )}
                <Label className="text-gray-300">启用图层</Label>
              </div>
              <Switch
                checked={form.isActive}
                onCheckedChange={(v) => setForm((f) => ({ ...f, isActive: v }))}
              />
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Map className="h-4 w-4 text-amber-400" />
                <Label className="text-gray-300">设为默认</Label>
              </div>
              <Switch
                checked={form.isDefault}
                onCheckedChange={(v) => setForm((f) => ({ ...f, isDefault: v }))}
              />
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Eye className="h-4 w-4 text-sky-400" />
                <Label className="text-gray-300">默认可见</Label>
              </div>
              <Switch
                checked={form.visibleByDefault}
                onCheckedChange={(v) => setForm((f) => ({ ...f, visibleByDefault: v }))}
              />
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            className="text-gray-400 hover:text-gray-200 hover:bg-gray-800"
          >
            取消
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={submitting}
            className="bg-cyan-600 hover:bg-cyan-700 text-white gap-2"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            {editingLayer ? '更新' : '创建'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// =====================================================================
// Sub-Component: Tile Layer Table (Tab 1)
// =====================================================================

function TileLayersTab({
  layers,
  loading,
  onEdit,
  onToggle,
  onDelete,
  onMoveUp,
  onMoveDown,
}: {
  layers: MapTileLayer[];
  loading: boolean;
  onEdit: (layer: MapTileLayer) => void;
  onToggle: (layer: MapTileLayer) => void;
  onDelete: (layer: MapTileLayer) => void;
  onMoveUp: (layer: MapTileLayer) => void;
  onMoveDown: (layer: MapTileLayer) => void;
}) {
  return (
    <div className="border border-gray-700 rounded-lg overflow-hidden">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="border-gray-700 bg-gray-800/50 hover:bg-gray-800/50">
              <TableHead className="text-gray-400 font-medium w-10" />
              <TableHead className="text-gray-400 font-medium">名称</TableHead>
              <TableHead className="text-gray-400 font-medium">类型</TableHead>
              <TableHead className="text-gray-400 font-medium">URL</TableHead>
              <TableHead className="text-gray-400 font-medium text-center">缩放</TableHead>
              <TableHead className="text-gray-400 font-medium text-center">透明度</TableHead>
              <TableHead className="text-gray-400 font-medium text-center">状态</TableHead>
              <TableHead className="text-gray-400 font-medium text-center">默认</TableHead>
              <TableHead className="text-gray-400 font-medium text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow className="border-gray-700">
                <TableCell colSpan={9} className="h-32">
                  <div className="flex items-center justify-center gap-3 text-gray-400">
                    <Loader2 className="h-5 w-5 animate-spin" />
                    <span>加载中...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : layers.length === 0 ? (
              <TableRow className="border-gray-700">
                <TableCell colSpan={9} className="h-32">
                  <div className="flex flex-col items-center justify-center gap-2 text-gray-500">
                    <Layers className="h-8 w-8 text-gray-600" />
                    <span className="text-sm">暂无底图图层</span>
                    <span className="text-xs">点击上方按钮添加第一个底图图层</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              layers.map((layer, idx) => (
                <TableRow
                  key={layer.id}
                  className={
                    'border-gray-700/60 hover:bg-gray-800/30 transition-colors ' +
                    (!layer.isActive ? 'opacity-50' : '')
                  }
                >
                  {/* Sort handle */}
                  <TableCell className="pr-0">
                    <div className="flex flex-col gap-0.5">
                      <button
                        onClick={() => onMoveUp(layer)}
                        disabled={idx === 0}
                        className="p-0.5 text-gray-500 hover:text-gray-300 disabled:opacity-20 disabled:cursor-not-allowed"
                        title="上移"
                      >
                        <ChevronUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => onMoveDown(layer)}
                        disabled={idx === layers.length - 1}
                        className="p-0.5 text-gray-500 hover:text-gray-300 disabled:opacity-20 disabled:cursor-not-allowed"
                        title="下移"
                      >
                        <ChevronDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </TableCell>

                  {/* Name */}
                  <TableCell className="font-medium text-gray-200">
                    <div className="flex items-center gap-2">
                      {layer.layerType === 'base' ? (
                        <Globe className="h-4 w-4 text-cyan-400 shrink-0" />
                      ) : (
                        <Layers className="h-4 w-4 text-violet-400 shrink-0" />
                      )}
                      <span className="truncate max-w-[160px]">{layer.name}</span>
                    </div>
                  </TableCell>

                  {/* Layer Type */}
                  <TableCell>
                    <Badge
                      variant="outline"
                      className={
                        'text-[10px] px-1.5 py-0 ' +
                        (layer.layerType === 'base'
                          ? 'bg-cyan-500/10 border-cyan-500/30 text-cyan-400'
                          : 'bg-violet-500/10 border-violet-500/30 text-violet-400')
                      }
                    >
                      {layer.layerType === 'base' ? '底图' : '叠加'}
                    </Badge>
                  </TableCell>

                  {/* URL */}
                  <TableCell className="text-gray-400 max-w-[200px]">
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span className="truncate block text-xs font-mono cursor-default">
                            {layer.url}
                          </span>
                        </TooltipTrigger>
                        <TooltipContent side="top" className="max-w-[400px]">
                          <p className="text-xs font-mono break-all">{layer.url}</p>
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  </TableCell>

                  {/* Zoom Range */}
                  <TableCell className="text-center text-gray-400 text-xs">
                    {layer.minZoom}-{layer.maxZoom}
                  </TableCell>

                  {/* Opacity */}
                  <TableCell className="text-center text-gray-400 text-xs">
                    {Math.round(layer.opacity * 100)}%
                  </TableCell>

                  {/* Active Status */}
                  <TableCell className="text-center">
                    <Switch
                      checked={layer.isActive}
                      onCheckedChange={() => onToggle(layer)}
                      className="data-[state=checked]:bg-emerald-600"
                    />
                  </TableCell>

                  {/* Default */}
                  <TableCell className="text-center">
                    {layer.isDefault ? (
                      <Badge className="bg-amber-500/15 border-amber-500/30 text-amber-400 text-[10px] px-1.5 py-0">
                        默认
                      </Badge>
                    ) : (
                      <span className="text-gray-600 text-xs">-</span>
                    )}
                  </TableCell>

                  {/* Actions */}
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      {/* Preview */}
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <a
                              href={layer.url
                                .replace('{s}', 'a')
                                .replace('{z}', '3')
                                .replace('{x}', '3')
                                .replace('{y}', '2')}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1.5 text-gray-500 hover:text-cyan-400 rounded hover:bg-gray-800 transition-colors"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </a>
                          </TooltipTrigger>
                          <TooltipContent>预览瓦片</TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                      {/* Edit */}
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button
                              onClick={() => onEdit(layer)}
                              className="p-1.5 text-gray-500 hover:text-amber-400 rounded hover:bg-gray-800 transition-colors"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent>编辑</TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                      {/* Delete */}
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button
                              onClick={() => onDelete(layer)}
                              className="p-1.5 text-gray-500 hover:text-red-400 rounded hover:bg-gray-800 transition-colors"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent>删除</TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
      {layers.length > 0 && (
        <div className="px-4 py-2 border-t border-gray-700/60 bg-gray-800/30">
          <span className="text-xs text-gray-500">共 {layers.length} 个图层</span>
        </div>
      )}
    </div>
  );
}

// =====================================================================
// Sub-Component: Overlay Layer Table (Tab 2)
// =====================================================================

function OverlayLayersTab({
  layers,
  loading,
  onEdit,
  onToggle,
  onDelete,
}: {
  layers: MapOverlayLayer[];
  loading: boolean;
  onEdit: (layer: MapOverlayLayer) => void;
  onToggle: (layer: MapOverlayLayer) => void;
  onDelete: (layer: MapOverlayLayer) => void;
}) {
  const getProviderLabel = (type: string) => {
    return PROVIDER_TYPE_OPTIONS.find((o) => o.value === type)?.label || type;
  };

  return (
    <div className="border border-gray-700 rounded-lg overflow-hidden">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="border-gray-700 bg-gray-800/50 hover:bg-gray-800/50">
              <TableHead className="text-gray-400 font-medium">名称</TableHead>
              <TableHead className="text-gray-400 font-medium">数据源类型</TableHead>
              <TableHead className="text-gray-400 font-medium">分类</TableHead>
              <TableHead className="text-gray-400 font-medium">图标颜色</TableHead>
              <TableHead className="text-gray-400 font-medium">图标</TableHead>
              <TableHead className="text-gray-400 font-medium text-center">聚合</TableHead>
              <TableHead className="text-gray-400 font-medium text-center">状态</TableHead>
              <TableHead className="text-gray-400 font-medium text-center">默认可见</TableHead>
              <TableHead className="text-gray-400 font-medium text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow className="border-gray-700">
                <TableCell colSpan={9} className="h-32">
                  <div className="flex items-center justify-center gap-3 text-gray-400">
                    <Loader2 className="h-5 w-5 animate-spin" />
                    <span>加载中...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : layers.length === 0 ? (
              <TableRow className="border-gray-700">
                <TableCell colSpan={9} className="h-32">
                  <div className="flex flex-col items-center justify-center gap-2 text-gray-500">
                    <Database className="h-8 w-8 text-gray-600" />
                    <span className="text-sm">暂无叠加层数据源</span>
                    <span className="text-xs">点击上方按钮添加第一个数据源</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              layers.map((layer) => (
                <TableRow
                  key={layer.id}
                  className={
                    'border-gray-700/60 hover:bg-gray-800/30 transition-colors ' +
                    (!layer.isActive ? 'opacity-50' : '')
                  }
                >
                  {/* Name */}
                  <TableCell className="font-medium text-gray-200">
                    <span className="truncate max-w-[180px] block">{layer.name}</span>
                  </TableCell>

                  {/* Provider Type */}
                  <TableCell>
                    <Badge
                      variant="outline"
                      className="text-[10px] px-1.5 py-0 bg-gray-800 border-gray-600 text-gray-300"
                    >
                      {getProviderLabel(layer.providerType)}
                    </Badge>
                  </TableCell>

                  {/* Category */}
                  <TableCell className="text-gray-400 text-sm">
                    {layer.category || '-'}
                  </TableCell>

                  {/* Icon Color */}
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <div
                        className="h-5 w-5 rounded border border-gray-600"
                        style={{ backgroundColor: layer.iconColor }}
                      />
                      <span className="text-xs text-gray-500 font-mono">{layer.iconColor}</span>
                    </div>
                  </TableCell>

                  {/* Icon Type */}
                  <TableCell className="text-gray-400 text-sm">
                    {ICON_OPTIONS.find((o) => o.value === layer.icon)?.label || layer.icon}
                  </TableCell>

                  {/* Clustering */}
                  <TableCell className="text-center">
                    {layer.clusteringEnabled ? (
                      <Badge className="bg-emerald-500/15 border-emerald-500/30 text-emerald-400 text-[10px] px-1.5 py-0">
                        R:{layer.clusterRadius}
                      </Badge>
                    ) : (
                      <span className="text-gray-600 text-xs">关</span>
                    )}
                  </TableCell>

                  {/* Active Status */}
                  <TableCell className="text-center">
                    <Switch
                      checked={layer.isActive}
                      onCheckedChange={() => onToggle(layer)}
                      className="data-[state=checked]:bg-emerald-600"
                    />
                  </TableCell>

                  {/* Visible by default */}
                  <TableCell className="text-center">
                    {layer.visibleByDefault ? (
                      <Badge className="bg-sky-500/15 border-sky-500/30 text-sky-400 text-[10px] px-1.5 py-0">
                        可见
                      </Badge>
                    ) : (
                      <span className="text-gray-600 text-xs">隐藏</span>
                    )}
                  </TableCell>

                  {/* Actions */}
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button
                              onClick={() => onEdit(layer)}
                              className="p-1.5 text-gray-500 hover:text-amber-400 rounded hover:bg-gray-800 transition-colors"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent>编辑</TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button
                              onClick={() => onDelete(layer)}
                              className="p-1.5 text-gray-500 hover:text-red-400 rounded hover:bg-gray-800 transition-colors"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent>删除</TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
      {layers.length > 0 && (
        <div className="px-4 py-2 border-t border-gray-700/60 bg-gray-800/30">
          <span className="text-xs text-gray-500">共 {layers.length} 个数据源</span>
        </div>
      )}
    </div>
  );
}

// =====================================================================
// Main Component: MapLayerManager
// =====================================================================

export default function MapLayerManager() {
  // --- State ---
  const [activeTab, setActiveTab] = useState('tile');

  // Tile layers state
  const [tileLayers, setTileLayers] = useState<MapTileLayer[]>([]);
  const [tileLoading, setTileLoading] = useState(false);
  const [tileEditOpen, setTileEditOpen] = useState(false);
  const [tileEditTarget, setTileEditTarget] = useState<MapTileLayer | null>(null);
  const [tileDeleteTarget, setTileDeleteTarget] = useState<MapTileLayer | null>(null);
  const [tileTogglingId, setTileTogglingId] = useState<string | null>(null);
  const [tileDeleting, setTileDeleting] = useState(false);

  // Overlay layers state
  const [overlayLayers, setOverlayLayers] = useState<MapOverlayLayer[]>([]);
  const [overlayLoading, setOverlayLoading] = useState(false);
  const [overlayEditOpen, setOverlayEditOpen] = useState(false);
  const [overlayEditTarget, setOverlayEditTarget] = useState<MapOverlayLayer | null>(null);
  const [overlayDeleteTarget, setOverlayDeleteTarget] = useState<MapOverlayLayer | null>(null);
  const [overlayTogglingId, setOverlayTogglingId] = useState<string | null>(null);
  const [overlayDeleting, setOverlayDeleting] = useState(false);

  // --- Data Fetching ---
  const fetchTileLayers = useCallback(async () => {
    setTileLoading(true);
    try {
      const res = await fetch('/api/admin/map-tile-layers');
      if (res.ok) {
        const data = await res.json();
        setTileLayers(data.data || []);
      }
    } catch {
      toast.error('加载底图图层失败');
    } finally {
      setTileLoading(false);
    }
  }, []);

  const fetchOverlayLayers = useCallback(async () => {
    setOverlayLoading(true);
    try {
      const res = await fetch('/api/admin/map-overlay-layers');
      if (res.ok) {
        const data = await res.json();
        setOverlayLayers(data.data || []);
      }
    } catch {
      toast.error('加载叠加层数据源失败');
    } finally {
      setOverlayLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'tile') fetchTileLayers();
    else fetchOverlayLayers();
  }, [activeTab, fetchTileLayers, fetchOverlayLayers]);

  // --- Tile Layer Handlers ---
  const handleTileEditOpen = (layer?: MapTileLayer) => {
    setTileEditTarget(layer || null);
    setTileEditOpen(true);
  };

  const handleTileToggle = async (layer: MapTileLayer) => {
    if (tileTogglingId) return;
    setTileTogglingId(layer.id);
    try {
      const res = await fetch(`/api/admin/map-tile-layers/${layer.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !layer.isActive }),
      });
      if (!res.ok) throw new Error('切换失败');
      toast.success(layer.isActive ? '图层已禁用' : '图层已启用');
      await fetchTileLayers();
    } catch {
      toast.error('切换状态失败');
    } finally {
      setTileTogglingId(null);
    }
  };

  const handleTileDelete = async () => {
    if (!tileDeleteTarget || tileDeleting) return;
    setTileDeleting(true);
    try {
      const res = await fetch(`/api/admin/map-tile-layers/${tileDeleteTarget.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || '删除失败');
      }
      toast.success(`底图 "${tileDeleteTarget.name}" 已删除`);
      setTileDeleteTarget(null);
      await fetchTileLayers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除失败');
    } finally {
      setTileDeleting(false);
    }
  };

  const handleTileReorder = async (layer: MapTileLayer, direction: 'up' | 'down') => {
    const idx = tileLayers.findIndex((l) => l.id === layer.id);
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= tileLayers.length) return;

    const items = tileLayers.map((l, i) => {
      if (i === idx) return { id: l.id, sortOrder: targetIdx };
      if (i === targetIdx) return { id: l.id, sortOrder: idx };
      return { id: l.id, sortOrder: i };
    });

    try {
      const res = await fetch('/api/admin/map-tile-layers', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items }),
      });
      if (!res.ok) throw new Error('排序失败');
      await fetchTileLayers();
    } catch {
      toast.error('排序失败');
    }
  };

  // --- Overlay Layer Handlers ---
  const handleOverlayEditOpen = (layer?: MapOverlayLayer) => {
    setOverlayEditTarget(layer || null);
    setOverlayEditOpen(true);
  };

  const handleOverlayToggle = async (layer: MapOverlayLayer) => {
    if (overlayTogglingId) return;
    setOverlayTogglingId(layer.id);
    try {
      const res = await fetch(`/api/admin/map-overlay-layers/${layer.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !layer.isActive }),
      });
      if (!res.ok) throw new Error('切换失败');
      toast.success(layer.isActive ? '数据源已禁用' : '数据源已启用');
      await fetchOverlayLayers();
    } catch {
      toast.error('切换状态失败');
    } finally {
      setOverlayTogglingId(null);
    }
  };

  const handleOverlayDelete = async () => {
    if (!overlayDeleteTarget || overlayDeleting) return;
    setOverlayDeleting(true);
    try {
      const res = await fetch(`/api/admin/map-overlay-layers/${overlayDeleteTarget.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || '删除失败');
      }
      toast.success(`数据源 "${overlayDeleteTarget.name}" 已删除`);
      setOverlayDeleteTarget(null);
      await fetchOverlayLayers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '删除失败');
    } finally {
      setOverlayDeleting(false);
    }
  };

  // --- Render ---
  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex flex-col h-full bg-gray-950 text-gray-100">
        {/* Header */}
        <div className="shrink-0 px-6 pt-5 pb-0">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-cyan-500 to-teal-600 flex items-center justify-center shadow-lg shadow-cyan-500/20">
              <Layers className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-gray-100">地图图层管理</h1>
              <p className="text-xs text-gray-500">管理底图瓦片图层和叠加层数据源配置</p>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="shrink-0 px-6 pt-2">
          <Tabs value={activeTab} onValueChange={setActiveTab} className="flex flex-col flex-1">
            <TabsList className="bg-gray-800 border border-gray-700 h-10">
              <TabsTrigger
                value="tile"
                className="gap-1.5 data-[state=active]:bg-gray-700 data-[state=active]:text-gray-100 text-gray-400"
              >
                <Map className="h-4 w-4" />
                底图管理
                {tileLayers.length > 0 && (
                  <Badge className="ml-1 bg-cyan-500/20 text-cyan-400 text-[10px] px-1 py-0 border-0 h-4 min-w-4 flex items-center justify-center">
                    {tileLayers.length}
                  </Badge>
                )}
              </TabsTrigger>
              <TabsTrigger
                value="overlay"
                className="gap-1.5 data-[state=active]:bg-gray-700 data-[state=active]:text-gray-100 text-gray-400"
              >
                <Database className="h-4 w-4" />
                叠加层数据源
                {overlayLayers.length > 0 && (
                  <Badge className="ml-1 bg-violet-500/20 text-violet-400 text-[10px] px-1 py-0 border-0 h-4 min-w-4 flex items-center justify-center">
                    {overlayLayers.length}
                  </Badge>
                )}
              </TabsTrigger>
            </TabsList>

            {/* Tab 1: Tile Layers */}
            <TabsContent value="tile" className="flex-1 min-h-0 mt-4">
              <div className="flex items-center justify-between gap-4 mb-4">
                <div className="flex items-center gap-2">
                  <Info className="h-4 w-4 text-gray-500" />
                  <span className="text-xs text-gray-500">
                    配置地图底图瓦片图层，包括URL模板、缩放级别和显示选项
                  </span>
                </div>
                <Button
                  onClick={() => handleTileEditOpen()}
                  className="bg-cyan-600 hover:bg-cyan-700 text-white gap-2 h-9"
                >
                  <Plus className="h-4 w-4" />
                  添加图层
                </Button>
              </div>
              <TileLayersTab
                layers={tileLayers}
                loading={tileLoading}
                onEdit={handleTileEditOpen}
                onToggle={handleTileToggle}
                onDelete={(l) => setTileDeleteTarget(l)}
                onMoveUp={(l) => handleTileReorder(l, 'up')}
                onMoveDown={(l) => handleTileReorder(l, 'down')}
              />
            </TabsContent>

            {/* Tab 2: Overlay Layers */}
            <TabsContent value="overlay" className="flex-1 min-h-0 mt-4">
              <div className="flex items-center justify-between gap-4 mb-4">
                <div className="flex items-center gap-2">
                  <Info className="h-4 w-4 text-gray-500" />
                  <span className="text-xs text-gray-500">
                    配置地图叠加层的数据来源、图标样式和聚合参数
                  </span>
                </div>
                <Button
                  onClick={() => handleOverlayEditOpen()}
                  className="bg-violet-600 hover:bg-violet-700 text-white gap-2 h-9"
                >
                  <Plus className="h-4 w-4" />
                  添加数据源
                </Button>
              </div>
              <OverlayLayersTab
                layers={overlayLayers}
                loading={overlayLoading}
                onEdit={handleOverlayEditOpen}
                onToggle={handleOverlayToggle}
                onDelete={(l) => setOverlayDeleteTarget(l)}
              />
            </TabsContent>
          </Tabs>
        </div>

        {/* Tile Layer Edit Dialog */}
        <TileLayerEditDialog
          open={tileEditOpen}
          onOpenChange={setTileEditOpen}
          editingLayer={tileEditTarget}
          onSubmit={fetchTileLayers}
        />

        {/* Overlay Layer Edit Dialog */}
        <OverlayLayerEditDialog
          open={overlayEditOpen}
          onOpenChange={setOverlayEditOpen}
          editingLayer={overlayEditTarget}
          onSubmit={fetchOverlayLayers}
        />

        {/* Tile Layer Delete Confirmation */}
        <AlertDialog open={!!tileDeleteTarget} onOpenChange={(v) => !v && setTileDeleteTarget(null)}>
          <AlertDialogContent className="bg-gray-900 border-gray-700 text-gray-100">
            <AlertDialogHeader>
              <AlertDialogTitle className="text-gray-100">确认删除</AlertDialogTitle>
              <AlertDialogDescription className="text-gray-400">
                确定要删除底图图层 <strong className="text-gray-200">&ldquo;{tileDeleteTarget?.name}&rdquo;</strong> 吗？
                此操作不可撤销。
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel
                onClick={() => setTileDeleteTarget(null)}
                className="text-gray-400 hover:text-gray-200 hover:bg-gray-800"
              >
                取消
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={handleTileDelete}
                disabled={tileDeleting}
                className="bg-red-600 hover:bg-red-700 text-white gap-2"
              >
                {tileDeleting && <Loader2 className="h-4 w-4 animate-spin" />}
                删除
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Overlay Layer Delete Confirmation */}
        <AlertDialog
          open={!!overlayDeleteTarget}
          onOpenChange={(v) => !v && setOverlayDeleteTarget(null)}
        >
          <AlertDialogContent className="bg-gray-900 border-gray-700 text-gray-100">
            <AlertDialogHeader>
              <AlertDialogTitle className="text-gray-100">确认删除</AlertDialogTitle>
              <AlertDialogDescription className="text-gray-400">
                确定要删除叠加层数据源{' '}
                <strong className="text-gray-200">&ldquo;{overlayDeleteTarget?.name}&rdquo;</strong>{' '}
                吗？此操作不可撤销。
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel
                onClick={() => setOverlayDeleteTarget(null)}
                className="text-gray-400 hover:text-gray-200 hover:bg-gray-800"
              >
                取消
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={handleOverlayDelete}
                disabled={overlayDeleting}
                className="bg-red-600 hover:bg-red-700 text-white gap-2"
              >
                {overlayDeleting && <Loader2 className="h-4 w-4 animate-spin" />}
                删除
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </TooltipProvider>
  );
}
