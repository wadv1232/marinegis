'use client';

import { useMemo } from 'react';
import {
  MapPin,
  ChevronDown,
  ChevronRight,
  Bot,
  Anchor,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Checkbox } from '@/components/ui/checkbox';
import { Separator } from '@/components/ui/separator';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { Badge } from '@/components/ui/badge';
import { MaritimeNotice, NOTICE_TYPES, SEVERITY_LEVELS, getNoticeTypeLabel } from './types';

interface LayerPanelProps {
  visibleLayers: Set<string>;
  onToggleLayer: (key: string) => void;
  notices: MaritimeNotice[];
  className?: string;
}

// Build notice type counts from notices data
function countByType(notices: MaritimeNotice[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const n of notices) {
    counts[n.noticeType] = (counts[n.noticeType] || 0) + 1;
  }
  return counts;
}

function countBySeverity(notices: MaritimeNotice[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const n of notices) {
    counts[n.severity] = (counts[n.severity] || 0) + 1;
  }
  return counts;
}

function countBySource(notices: MaritimeNotice[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const n of notices) {
    const src = n.sourceName || '未知来源';
    counts[src] = (counts[src] || 0) + 1;
  }
  return counts;
}

// Severity dot color
function sevDot(sev: string): string {
  switch (sev) {
    case 'emergency': return 'bg-red-500';
    case 'warning': return 'bg-orange-500';
    case 'advisory': return 'bg-yellow-500';
    case 'info': return 'bg-cyan-500';
    default: return 'bg-gray-500';
  }
}

export function LayerPanel({
  visibleLayers,
  onToggleLayer,
  notices,
  className,
}: LayerPanelProps) {
  const typeCounts = useMemo(() => countByType(notices), [notices]);
  const sevCounts = useMemo(() => countBySeverity(notices), [notices]);
  const sourceCounts = useMemo(() => countBySource(notices), [notices]);

  // Get top sources (sorted by count, max 6)
  const topSources = useMemo(() => {
    return Object.entries(sourceCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [sourceCounts]);

  return (
    <aside
      className={cn(
        'w-[300px] shrink-0 flex flex-col border-r overflow-hidden',
        className,
      )}
      style={{ background: '#0a1929' }}
    >
      {/* Panel Header */}
      <div className="px-4 py-3 border-b border-slate-700/60">
        <div className="flex items-center gap-2">
          <div className="h-6 w-6 rounded bg-cyan-500/15 flex items-center justify-center">
            <MapPin className="h-3.5 w-3.5 text-cyan-400" />
          </div>
          <h2 className="text-sm font-semibold text-slate-100">图层控制</h2>
        </div>
        <p className="text-[10px] text-slate-400 mt-1 ml-8">
          {notices.length} 条通告 · 管理地图上显示的数据
        </p>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-3 space-y-1">
          {/* ── 海事通告类型 ─────────────────────────── */}
          <Collapsible defaultOpen>
            <CollapsibleTrigger className="w-full flex items-center gap-2 px-2 py-2 rounded-md hover:bg-slate-800/60 transition-colors group">
              <ChevronDown className="h-3 w-3 text-slate-500 group-data-[state=closed]:hidden" />
              <ChevronRight className="h-3 w-3 text-slate-500 group-data-[state=open]:hidden" />
              <span className="text-xs font-semibold text-slate-300">海事通告</span>
              <span className="ml-auto text-[10px] text-slate-500">{notices.length}</span>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <div className="ml-1 pl-3 border-l border-slate-700/50 space-y-0.5 py-1">
                {NOTICE_TYPES.map((nt) => {
                  const count = typeCounts[nt.value] || 0;
                  if (count === 0 && !visibleLayers.has(`type:${nt.value}`)) return null;
                  const layerKey = `type:${nt.value}`;
                  const checked = visibleLayers.has(layerKey);
                  return (
                    <label
                      key={nt.value}
                      className={cn(
                        'flex items-center gap-2.5 px-2 py-1.5 rounded-md cursor-pointer transition-colors',
                        checked ? 'bg-slate-800/40' : 'hover:bg-slate-800/30',
                      )}
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={() => onToggleLayer(layerKey)}
                        className="border-slate-600 data-[state=checked]:bg-cyan-600 data-[state=checked]:border-cyan-600"
                      />
                      <span className={cn('text-[11px]', checked ? 'text-slate-200' : 'text-slate-400')}>
                        {nt.label}
                      </span>
                      {count > 0 && (
                        <Badge variant="secondary" className="ml-auto text-[9px] h-4 px-1.5 bg-slate-800 text-slate-400 border-slate-700">
                          {count}
                        </Badge>
                      )}
                    </label>
                  );
                })}
              </div>
            </CollapsibleContent>
          </Collapsible>

          {/* ── 严重程度 ─────────────────────────── */}
          <Collapsible defaultOpen>
            <CollapsibleTrigger className="w-full flex items-center gap-2 px-2 py-2 rounded-md hover:bg-slate-800/60 transition-colors group">
              <ChevronDown className="h-3 w-3 text-slate-500 group-data-[state=closed]:hidden" />
              <ChevronRight className="h-3 w-3 text-slate-500 group-data-[state=open]:hidden" />
              <span className="text-xs font-semibold text-slate-300">严重程度</span>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <div className="ml-1 pl-3 border-l border-slate-700/50 space-y-0.5 py-1">
                {SEVERITY_LEVELS.map((sev) => {
                  const count = sevCounts[sev.value] || 0;
                  const layerKey = `sev:${sev.value}`;
                  const checked = visibleLayers.has(layerKey);
                  return (
                    <label
                      key={sev.value}
                      className={cn(
                        'flex items-center gap-2.5 px-2 py-1.5 rounded-md cursor-pointer transition-colors',
                        checked ? 'bg-slate-800/40' : 'hover:bg-slate-800/30',
                      )}
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={() => onToggleLayer(layerKey)}
                        className="border-slate-600 data-[state=checked]:bg-cyan-600 data-[state=checked]:border-cyan-600"
                      />
                      <span className={cn('inline-block size-2.5 rounded-full shrink-0', sevDot(sev.value))} />
                      <span className={cn('text-[11px]', checked ? 'text-slate-200' : 'text-slate-400')}>
                        {sev.label}
                      </span>
                      {count > 0 && (
                        <Badge
                          variant="secondary"
                          className="ml-auto text-[9px] h-4 px-1.5 border"
                          style={{ backgroundColor: `${sev.color}15`, color: sev.color, borderColor: `${sev.color}30` }}
                        >
                          {count}
                        </Badge>
                      )}
                    </label>
                  );
                })}
              </div>
            </CollapsibleContent>
          </Collapsible>

          {/* ── 数据来源 ─────────────────────────── */}
          {topSources.length > 0 && (
            <Collapsible defaultOpen>
              <CollapsibleTrigger className="w-full flex items-center gap-2 px-2 py-2 rounded-md hover:bg-slate-800/60 transition-colors group">
                <ChevronDown className="h-3 w-3 text-slate-500 group-data-[state=closed]:hidden" />
                <ChevronRight className="h-3 w-3 text-slate-500 group-data-[state=open]:hidden" />
                <span className="text-xs font-semibold text-slate-300">数据来源</span>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <div className="ml-1 pl-3 border-l border-slate-700/50 space-y-0.5 py-1">
                  {topSources.map(([source, count]) => {
                    const layerKey = `source:${source}`;
                    const checked = visibleLayers.has(layerKey);
                    return (
                      <label
                        key={source}
                        className={cn(
                          'flex items-center gap-2.5 px-2 py-1.5 rounded-md cursor-pointer transition-colors',
                          checked ? 'bg-slate-800/40' : 'hover:bg-slate-800/30',
                        )}
                      >
                        <Checkbox
                          checked={checked}
                          onCheckedChange={() => onToggleLayer(layerKey)}
                          className="border-slate-600 data-[state=checked]:bg-cyan-600 data-[state=checked]:border-cyan-600"
                        />
                        <span className={cn('text-[11px] truncate', checked ? 'text-slate-200' : 'text-slate-400')}>
                          {source}
                        </span>
                        <Badge variant="secondary" className="ml-auto text-[9px] h-4 px-1.5 bg-slate-800 text-slate-400 border-slate-700 shrink-0">
                          {count}
                        </Badge>
                      </label>
                    );
                  })}
                </div>
              </CollapsibleContent>
            </Collapsible>
          )}
        </div>
      </ScrollArea>

      <Separator className="bg-slate-700/50" />

      {/* Bottom Actions */}
      <div className="p-3 space-y-2">
        <Button
          asChild
          variant="outline"
          className="w-full h-8 text-xs gap-2 border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-emerald-400 hover:border-emerald-500/30"
        >
          <Link href="/collect">
            <Bot className="h-3.5 w-3.5" />
            数据管道
          </Link>
        </Button>
      </div>
    </aside>
  );
}
