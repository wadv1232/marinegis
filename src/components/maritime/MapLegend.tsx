'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp, Crosshair } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface MapLegendProps {
  visibleSeverities: Set<string>;
  onToggleSeverity: (severity: string) => void;
  coords?: string;
  zoomLevel?: number;
  className?: string;
}

const SEVERITY_CONFIG: { key: string; label: string; color: string }[] = [
  { key: 'emergency', label: '紧急 Emergency', color: '#ef4444' },
  { key: 'warning', label: '警告 Warning', color: '#f97316' },
  { key: 'advisory', label: '建议 Advisory', color: '#eab308' },
  { key: 'info', label: '信息 Info', color: '#06b6d4' },
];

export function MapLegend({
  visibleSeverities,
  onToggleSeverity,
  coords,
  zoomLevel,
  className,
}: MapLegendProps) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div
      className={cn(
        'absolute bottom-3 right-14 z-[1000] rounded-lg border border-slate-700/60',
        'bg-slate-900/90 backdrop-blur-md shadow-xl',
        'select-none min-w-[180px]',
        className,
      )}
    >
      {/* Header */}
      <button
        type="button"
        onClick={() => setCollapsed((c) => !c)}
        className="flex w-full items-center justify-between px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 hover:text-slate-200 transition-colors"
      >
        <span>图例 / Legend</span>
        {collapsed ? (
          <ChevronUp className="size-3" />
        ) : (
          <ChevronDown className="size-3" />
        )}
      </button>

      {/* Content */}
      {!collapsed && (
        <div className="border-t border-slate-700/50 px-3 py-2 space-y-2">
          {/* Coordinates & zoom */}
          {(coords || zoomLevel !== undefined) && (
            <div className="flex items-center gap-2 text-[10px] text-slate-500 font-mono pb-1.5 border-b border-slate-700/40">
              {coords && (
                <span className="flex items-center gap-1">
                  <Crosshair className="size-2.5 text-slate-500" />
                  {coords}
                </span>
              )}
              {zoomLevel !== undefined && (
                <span className="ml-auto shrink-0">
                  Z{zoomLevel}
                </span>
              )}
            </div>
          )}

          {/* Severity legend items */}
          {SEVERITY_CONFIG.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => onToggleSeverity(item.key)}
              className={cn(
                'flex w-full items-center gap-2 rounded px-1.5 py-1 transition-colors',
                'hover:bg-slate-800/60',
                visibleSeverities.has(item.key) ? 'opacity-100' : 'opacity-35',
              )}
              aria-label={`Toggle ${item.label}`}
            >
              {/* Colored marker */}
              <span
                className="inline-block size-3 shrink-0 rounded-full ring-1 ring-white/10"
                style={{ backgroundColor: item.color }}
              />
              <span className="text-[11px] font-medium text-slate-300 leading-none">
                {item.label}
              </span>
              {/* Visibility indicator */}
              <span className="ml-auto text-[10px] text-slate-500">
                {visibleSeverities.has(item.key) ? '●' : '○'}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
