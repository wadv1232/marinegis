'use client';

// =============================================================================
// MapToolbar — thin wrapper around @marinegis/geo-map MapToolbar component
// =============================================================================
// Adds maritime-specific icon rendering (lucide-react) and Chinese tooltip
// labels on top of the generic MapToolbar from the module.
// Maintains the original prop interface (noticesVisible / onToggleNotices)
// for backward compatibility with consumer components.
// =============================================================================

import React from 'react';
import {
  Layers,
  List,
  ZoomIn,
  ZoomOut,
  Home,
  Maximize,
  Minimize,
} from 'lucide-react';
import { MapToolbar as GeoMapToolbar } from '@marinegis/geo-map';

// ---------------------------------------------------------------------------
// Public types (backward-compatible API)
// ---------------------------------------------------------------------------

interface MapToolbarProps {
  layersVisible: boolean;
  noticesVisible: boolean;
  isFullscreen: boolean;
  onToggleLayers: () => void;
  onToggleNotices: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetView: () => void;
  onFullscreen: () => void;
  className?: string;
}

// ---------------------------------------------------------------------------
// Icon mapping (lucide-react → module action names)
// ---------------------------------------------------------------------------

const MARITIME_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  layers: Layers,
  list: List,
  zoomIn: ZoomIn,
  zoomOut: ZoomOut,
  resetView: Home,
  fullscreen: Maximize,
  exitFullscreen: Minimize,
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function MapToolbar({
  layersVisible,
  noticesVisible,
  isFullscreen,
  onToggleLayers,
  onToggleNotices,
  onZoomIn,
  onZoomOut,
  onResetView,
  onFullscreen,
  className,
}: MapToolbarProps) {
  return (
    <GeoMapToolbar
      layersVisible={layersVisible}
      listVisible={noticesVisible}
      isFullscreen={isFullscreen}
      onToggleLayers={onToggleLayers}
      onToggleList={onToggleNotices}
      onZoomIn={onZoomIn}
      onZoomOut={onZoomOut}
      onResetView={onResetView}
      onFullscreen={onFullscreen}
      className={className}
      labelLayers="图层面板"
      labelList="通告列表"
      labelZoomIn="放大"
      labelZoomOut="缩小"
      labelResetView="复位视图"
      labelFullscreen="全屏"
      labelExitFullscreen="退出全屏"
      renderIcon={(action) => {
        const Icon = MARITIME_ICONS[action];
        return Icon ? <Icon className="h-4 w-4" /> : null;
      }}
    />
  );
}
