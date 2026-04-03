'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Loader2, Plus, X, Globe } from 'lucide-react';
import { toast } from 'sonner';
import type { MaritimeSource } from './types';
import {
  MARITIME_COUNTRIES,
  MARITIME_REGIONS,
  NOTICE_TYPES,
  SOURCE_TYPES,
} from './types';

interface AddAgentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAgentCreated: () => void;
}

export function AddAgentDialog({ open, onOpenChange, onAgentCreated }: AddAgentDialogProps) {
  // Form state
  const [name, setName] = useState('');
  const [country, setCountry] = useState('');
  const [organization, setOrganization] = useState('');
  const [description, setDescription] = useState('');
  const [sourceType, setSourceType] = useState<string>('predefined');
  const [selectedSourceId, setSelectedSourceId] = useState('');
  const [keywordInput, setKeywordInput] = useState('');
  const [keywords, setKeywords] = useState<string[]>([]);
  const [selectedRegions, setSelectedRegions] = useState<string[]>([]);
  const [selectedNoticeTypes, setSelectedNoticeTypes] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sources, setSources] = useState<MaritimeSource[]>([]);
  const [sourcesLoading, setSourcesLoading] = useState(false);

  // Fetch predefined sources
  const fetchSources = useCallback(async () => {
    try {
      setSourcesLoading(true);
      const res = await fetch('/api/maritime/sources');
      if (res.ok) {
        const data = await res.json();
        // API may return sources as an object { [id]: source } or an array
        const raw = data.sources;
        if (Array.isArray(raw)) {
          setSources(raw);
        } else if (raw && typeof raw === 'object') {
          setSources(Object.values(raw));
        } else {
          setSources([]);
        }
      }
    } catch {
      // Sources are optional, silently handle
    } finally {
      setSourcesLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open && sourceType === 'predefined') {
      fetchSources();
    }
  }, [open, sourceType, fetchSources]);

  // Reset form when dialog closes
  useEffect(() => {
    if (!open) {
      setName('');
      setCountry('');
      setOrganization('');
      setDescription('');
      setSourceType('predefined');
      setSelectedSourceId('');
      setKeywordInput('');
      setKeywords([]);
      setSelectedRegions([]);
      setSelectedNoticeTypes([]);
      setIsSubmitting(false);
    }
  }, [open]);

  const handleAddKeyword = () => {
    const trimmed = keywordInput.trim();
    if (trimmed && !keywords.includes(trimmed)) {
      setKeywords([...keywords, trimmed]);
      setKeywordInput('');
    }
  };

  const handleRemoveKeyword = (kw: string) => {
    setKeywords(keywords.filter((k) => k !== kw));
  };

  const handleKeywordKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddKeyword();
    }
  };

  const toggleRegion = (region: string) => {
    setSelectedRegions((prev) =>
      prev.includes(region)
        ? prev.filter((r) => r !== region)
        : [...prev, region]
    );
  };

  const toggleNoticeType = (type: string) => {
    setSelectedNoticeTypes((prev) =>
      prev.includes(type)
        ? prev.filter((t) => t !== type)
        : [...prev, type]
    );
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      toast.error('请输入代理名称');
      return;
    }
    if (sourceType === 'predefined' && !selectedSourceId) {
      toast.error('请选择预定义来源');
      return;
    }
    if (sourceType === 'custom' && keywords.length === 0) {
      toast.error('请至少输入一个搜索关键词');
      return;
    }

    setIsSubmitting(true);
    try {
      const body: Record<string, unknown> = {
        name: name.trim(),
        country,
        organization: organization.trim(),
        description: description.trim(),
        sourceType,
        sourceId: sourceType === 'predefined' ? selectedSourceId : undefined,
        searchConfig:
          sourceType === 'custom'
            ? JSON.stringify({
                keywords,
                regions: selectedRegions,
                noticeTypes: selectedNoticeTypes,
              })
            : undefined,
      };

      const res = await fetch('/api/maritime/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || '创建失败');
      }

      toast.success('代理创建成功');
      onAgentCreated();
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '创建代理失败');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-gray-900 border-gray-700 text-gray-100 max-w-[560px] max-h-[85vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle className="text-gray-100 flex items-center gap-2">
            <Globe className="h-5 w-5 text-emerald-400" />
            添加数据采集代理
          </DialogTitle>
          <DialogDescription className="text-gray-400">
            配置一个新的海事信息采集代理，自动从指定来源获取航海通告。
          </DialogDescription>
        </DialogHeader>

        <Separator className="bg-gray-700" />

        <ScrollArea className="flex-1 pr-3 -mr-3">
          <div className="space-y-4 pb-2">
            {/* Basic Info */}
            <div className="space-y-3">
              <div className="text-sm font-medium text-emerald-400">基本信息</div>

              <div className="space-y-1.5">
                <Label className="text-gray-300 text-xs">代理名称 *</Label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="例如: 中国海事局航行警告采集"
                  className="bg-gray-800 border-gray-600 text-gray-100 placeholder:text-gray-500 text-sm h-8"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-gray-300 text-xs">国家/地区</Label>
                  <Select value={country} onValueChange={setCountry}>
                    <SelectTrigger className="bg-gray-800 border-gray-600 text-gray-100 text-sm h-8">
                      <SelectValue placeholder="选择国家" />
                    </SelectTrigger>
                    <SelectContent className="bg-gray-800 border-gray-600 max-h-60">
                      {MARITIME_COUNTRIES.map((c) => (
                        <SelectItem key={c} value={c} className="text-gray-100">
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-gray-300 text-xs">机构</Label>
                  <Input
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    placeholder="例如: 中国海事局"
                    className="bg-gray-800 border-gray-600 text-gray-100 placeholder:text-gray-500 text-sm h-8"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-gray-300 text-xs">描述</Label>
                <Textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="描述该代理的用途和采集范围..."
                  className="bg-gray-800 border-gray-600 text-gray-100 placeholder:text-gray-500 text-sm min-h-[60px]"
                  rows={2}
                />
              </div>
            </div>

            <Separator className="bg-gray-700/50" />

            {/* Source Type */}
            <div className="space-y-3">
              <div className="text-sm font-medium text-emerald-400">数据来源</div>

              <div className="space-y-1.5">
                <Label className="text-gray-300 text-xs">来源类型</Label>
                <Select value={sourceType} onValueChange={setSourceType}>
                  <SelectTrigger className="bg-gray-800 border-gray-600 text-gray-100 text-sm h-8">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-gray-800 border-gray-600">
                    {SOURCE_TYPES.map((st) => (
                      <SelectItem key={st.value} value={st.value} className="text-gray-100">
                        {st.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {sourceType === 'predefined' && (
                <div className="space-y-1.5">
                  <Label className="text-gray-300 text-xs">预定义来源 *</Label>
                  {sourcesLoading ? (
                    <div className="flex items-center gap-2 text-sm text-gray-400 py-2">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      加载来源列表...
                    </div>
                  ) : (
                    <Select value={selectedSourceId} onValueChange={setSelectedSourceId}>
                      <SelectTrigger className="bg-gray-800 border-gray-600 text-gray-100 text-sm h-8">
                        <SelectValue placeholder="选择预定义来源" />
                      </SelectTrigger>
                      <SelectContent className="bg-gray-800 border-gray-600 max-h-60">
                        {sources.length === 0 ? (
                          <div className="px-2 py-3 text-sm text-gray-500 text-center">
                            暂无预定义来源
                          </div>
                        ) : (
                          sources.map((s) => (
                            <SelectItem key={s.id} value={s.id} className="text-gray-100">
                              <span className="flex items-center gap-2">
                                <span>{s.name}</span>
                                <span className="text-gray-500 text-xs">({s.country})</span>
                              </span>
                            </SelectItem>
                          ))
                        )}
                      </SelectContent>
                    </Select>
                  )}
                  {selectedSourceId && (
                    <p className="text-xs text-gray-500 mt-1">
                      {sources.find((s) => s.id === selectedSourceId)?.description || ''}
                    </p>
                  )}
                </div>
              )}

              {sourceType === 'custom' && (
                <div className="space-y-4">
                  {/* Keywords */}
                  <div className="space-y-1.5">
                    <Label className="text-gray-300 text-xs">搜索关键词 *</Label>
                    <div className="flex gap-2">
                      <Input
                        value={keywordInput}
                        onChange={(e) => setKeywordInput(e.target.value)}
                        onKeyDown={handleKeywordKeyDown}
                        placeholder="输入关键词后回车添加"
                        className="bg-gray-800 border-gray-600 text-gray-100 placeholder:text-gray-500 text-sm h-8 flex-1"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={handleAddKeyword}
                        className="border-gray-600 text-gray-300 hover:bg-gray-700 hover:text-gray-100 h-8"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                    {keywords.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {keywords.map((kw) => (
                          <span
                            key={kw}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs bg-emerald-500/15 text-emerald-400 border border-emerald-500/20"
                          >
                            {kw}
                            <button
                              type="button"
                              onClick={() => handleRemoveKeyword(kw)}
                              className="hover:text-emerald-300 transition-colors"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Regions */}
                  <div className="space-y-1.5">
                    <Label className="text-gray-300 text-xs">
                      海区范围{' '}
                      <span className="text-gray-500 font-normal">(可选多选)</span>
                    </Label>
                    <div className="flex flex-wrap gap-1.5">
                      {MARITIME_REGIONS.map((region) => (
                        <button
                          key={region}
                          type="button"
                          onClick={() => toggleRegion(region)}
                          className={`px-2.5 py-1 rounded text-xs border transition-colors ${
                            selectedRegions.includes(region)
                              ? 'bg-teal-500/15 text-teal-400 border-teal-500/30'
                              : 'bg-gray-800 text-gray-400 border-gray-600 hover:border-gray-500 hover:text-gray-300'
                          }`}
                        >
                          {region}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Notice Types */}
                  <div className="space-y-1.5">
                    <Label className="text-gray-300 text-xs">
                      通告类型{' '}
                      <span className="text-gray-500 font-normal">(可选多选)</span>
                    </Label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {NOTICE_TYPES.map((nt) => (
                        <label
                          key={nt.value}
                          className="flex items-center gap-2 px-2 py-1.5 rounded bg-gray-800 border border-gray-600 hover:border-gray-500 cursor-pointer transition-colors"
                        >
                          <Checkbox
                            checked={selectedNoticeTypes.includes(nt.value)}
                            onCheckedChange={() => toggleNoticeType(nt.value)}
                            className="border-gray-500 data-[state=checked]:bg-teal-500 data-[state=checked]:border-teal-500"
                          />
                          <span className={`text-xs ${nt.color}`}>{nt.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </ScrollArea>

        <Separator className="bg-gray-700" />

        <DialogFooter className="gap-2 pt-2">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="border-gray-600 text-gray-300 hover:bg-gray-700 hover:text-gray-100"
          >
            取消
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                创建中...
              </>
            ) : (
              '创建'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
