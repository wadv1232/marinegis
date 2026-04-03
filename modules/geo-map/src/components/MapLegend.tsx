'use client';

// =============================================================================
// @marinegis/geo-map - MapLegend Component
// =============================================================================
// Generic floating legend for map overlays. Displays configurable legend items
// with color swatches, coordinates, and zoom level.
//
// Does NOT depend on shadcn/ui or lucide-react. Uses simple inline SVGs.
// =============================================================================

import { useState } from 'react';
import type { MapLegendProps } from '../types';

// ---------------------------------------------------------------------------
// Inline SVG Icons
// ---------------------------------------------------------------------------

/** Crosshair icon for coordinates display */
function CrosshairIcon() {
  return (
    <svg
      className="size-2.5 text-slate-500"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="10" />
      <line x1="22" y1="12" x2="18" y2="12" />
      <line x1="6" y1="12" x2="2" y2="12" />
      <line x1="12" y1="6" x2="12" y2="2" />
      <line x1="12" y1="22" x2="12" y2="18" />
    </svg>
  );
}

/** Chevron up icon */
function ChevronUpIcon() {
  return (
    <svg
      className="size-3"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <polyline points="18 15 12 9 6 15" />
    </svg>
  );
}

/** Chevron down icon */
function ChevronDownIcon() {
  return (
    <svg
      className="size-3"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function cn(...classes: (string | undefined | false | null)[]): string {
  return classes.filter(Boolean).join(' ');
}

// ---------------------------------------------------------------------------
// MapLegend Component
// ---------------------------------------------------------------------------

/**
 * Generic floating legend for map overlays.
 *
 * Displays a list of legend items with colored swatches, optional counts,
 * coordinates display, and zoom level. Supports configurable position,
 * collapsible header, and interactive item toggling.
 *
 * @example
 * ```tsx
 * <MapLegend
 *   items={[
 *     { key: 'emergency', label: 'Emergency', color: '#ef4444', count: 12 },
 *     { key: 'warning', label: 'Warning', color: '#f97316', count: 34 },
 *   ]}
 *   onToggleItem={(key) => console.log('Toggle:', key)}
 *   coords="51.5050°N  0.0900°W"
 *   zoomLevel={8}
 *   position="bottom-right"
 * />
 * ```
 */
export function MapLegend({
  items,
  onToggleItem,
  coords,
  zoomLevel,
  position = 'bottom-right',
  className,
  title = 'Legend',
  interactive = true,
}: MapLegendProps) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div
      className={cn(
        'rounded-lg border border-slate-700/60',
        'bg-slate-900/90 backdrop-blur-md shadow-xl',
        'select-none min-w-[180px]',
        className,
      )}
    >
      {/* Header */}
      <button
        type="button"
        onClick={() => setCollapsed((c) => !c)}
        className={cn(
          'flex w-full items-center justify-between px-3 py-1.5',
          'text-[10px] font-semibold uppercase tracking-wider',
          'text-slate-400 hover:text-slate-200 transition-colors',
          interactive ? 'cursor-pointer' : 'cursor-default',
        )}
        disabled={!interactive}
      >
        <span>{title}</span>
        {collapsed ? <ChevronUpIcon /> : <ChevronDownIcon />}
      </button>

      {/* Content */}
      {!collapsed && (
        <div className="border-t border-slate-700/50 px-3 py-2 space-y-2">
          {/* Coordinates & zoom */}
          {(coords || zoomLevel !== undefined) && (
            <div className="flex items-center gap-2 text-[10px] text-slate-500 font-mono pb-1.5 border-b border-slate-700/40">
              {coords && (
                <span className="flex items-center gap-1">
                  <CrosshairIcon />
                  {coords}
                </span>
              )}
              {zoomLevel !== undefined && (
                <span className="ml-auto shrink-0">Z{zoomLevel}</span>
              )}
            </div>
          )}

          {/* Legend items */}
          {items.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => onToggleItem?.(item.key)}
              disabled={!interactive}
              className={cn(
                'flex w-full items-center gap-2 rounded px-1.5 py-1 transition-colors',
                interactive ? 'hover:bg-slate-800/60 cursor-pointer' : 'cursor-default',
                item.visible !== false ? 'opacity-100' : 'opacity-35',
              )}
              aria-label={`Toggle ${item.label}`}
            >
              {/* Colored swatch */}
              <span
                className="inline-block size-3 shrink-0 rounded-full ring-1 ring-white/10"
                style={{ backgroundColor: item.color }}
              />
              {/* Label */}
              <span className="text-[11px] font-medium text-slate-300 leading-none">
                {item.label}
              </span>
              {/* Count badge */}
              {item.count !== undefined && (
                <span className="ml-auto text-[10px] text-slate-500 tabular-nums">
                  {item.count}
                </span>
              )}
              {/* Visibility indicator */}
              {interactive && (
                <span className="text-[10px] text-slate-500">
                  {item.visible !== false ? '●' : '○'}
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default MapLegend;
