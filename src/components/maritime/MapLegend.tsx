'use client';

// =============================================================================
// MapLegend — thin wrapper around @marinegis/geo-map MapLegend component
// =============================================================================
// Adds maritime-specific legend items (severity levels with bilingual labels
// and colored swatches) on top of the generic MapLegend from the module.
// =============================================================================

import { useMemo } from 'react';
import { MapLegend as GeoMapLegend } from '@marinegis/geo-map';
import type { LegendItem } from '@marinegis/geo-map';

// ---------------------------------------------------------------------------
// Public types (backward-compatible API)
// ---------------------------------------------------------------------------

export interface MapLegendProps {
  visibleSeverities: Set<string>;
  onToggleSeverity: (severity: string) => void;
  coords?: string;
  zoomLevel?: number;
  className?: string;
}

// ---------------------------------------------------------------------------
// Maritime legend config
// ---------------------------------------------------------------------------

const MARITIME_LEGEND_ITEMS: Omit<LegendItem, 'visible'>[] = [
  { key: 'emergency', label: '紧急 Emergency', color: '#ef4444' },
  { key: 'warning',   label: '警告 Warning',   color: '#f97316' },
  { key: 'advisory',  label: '建议 Advisory',  color: '#eab308' },
  { key: 'info',      label: '信息 Info',      color: '#06b6d4' },
];

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function MapLegend({
  visibleSeverities,
  onToggleSeverity,
  coords,
  zoomLevel,
  className,
}: MapLegendProps) {
  const items: LegendItem[] = useMemo(
    () =>
      MARITIME_LEGEND_ITEMS.map((item) => ({
        ...item,
        visible: visibleSeverities.has(item.key),
      })),
    [visibleSeverities],
  );

  return (
    <GeoMapLegend
      items={items}
      onToggleItem={onToggleSeverity}
      coords={coords}
      zoomLevel={zoomLevel}
      className={className}
      title="图例 / Legend"
    />
  );
}
