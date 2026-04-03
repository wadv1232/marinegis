'use client';

// =============================================================================
// @marinegis/geo-map - MapToolbar Component
// =============================================================================
// Generic floating toolbar for map controls. Provides zoom, reset, fullscreen,
// and toggle buttons. All labels are passed as props for i18n support.
//
// Does NOT depend on shadcn/ui or lucide-react — uses simple inline SVG icons
// by default. Consumers can override icon rendering via the `renderIcon` prop.
// =============================================================================

import React, { useState } from 'react';
import type { MapToolbarProps } from '../types';

// ---------------------------------------------------------------------------
// Inline SVG Icons (no external dependency)
// ---------------------------------------------------------------------------

/** Layers / grid icon */
function LayersIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <polygon points="12 2 2 7 12 12 22 7 12 2" />
      <polyline points="2 17 12 22 22 17" />
      <polyline points="2 12 12 17 22 12" />
    </svg>
  );
}

/** List / bullet list icon */
function ListIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <line x1="8" y1="6" x2="21" y2="6" />
      <line x1="8" y1="12" x2="21" y2="12" />
      <line x1="8" y1="18" x2="21" y2="18" />
      <line x1="3" y1="6" x2="3.01" y2="6" />
      <line x1="3" y1="12" x2="3.01" y2="12" />
      <line x1="3" y1="18" x2="3.01" y2="18" />
    </svg>
  );
}

/** Zoom in icon */
function ZoomInIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
      <line x1="11" y1="8" x2="11" y2="14" />
      <line x1="8" y1="11" x2="14" y2="11" />
    </svg>
  );
}

/** Zoom out icon */
function ZoomOutIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
      <line x1="8" y1="11" x2="14" y2="11" />
    </svg>
  );
}

/** Home / reset view icon */
function HomeIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <polyline points="9 22 9 12 15 12 15 22" />
    </svg>
  );
}

/** Maximize / fullscreen icon */
function MaximizeIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <polyline points="15 3 21 3 21 9" />
      <polyline points="9 21 3 21 3 15" />
      <line x1="21" y1="3" x2="14" y2="10" />
      <line x1="3" y1="21" x2="10" y2="14" />
    </svg>
  );
}

/** Minimize / exit fullscreen icon */
function MinimizeIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <polyline points="4 14 10 14 10 20" />
      <polyline points="20 10 14 10 14 4" />
      <line x1="14" y1="10" x2="21" y2="3" />
      <line x1="3" y1="21" x2="10" y2="14" />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Default icon map
// ---------------------------------------------------------------------------

const DEFAULT_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  layers: LayersIcon,
  list: ListIcon,
  zoomIn: ZoomInIcon,
  zoomOut: ZoomOutIcon,
  resetView: HomeIcon,
  fullscreen: MaximizeIcon,
  exitFullscreen: MinimizeIcon,
};

// ---------------------------------------------------------------------------
// Toolbar Button (internal)
// ---------------------------------------------------------------------------

interface ToolbarButtonProps {
  /** Icon to render */
  icon: React.ReactNode;
  /** Tooltip text */
  tooltip: string;
  /** Whether the button is in an active/pressed state */
  active?: boolean;
  /** Click handler */
  onClick: () => void;
  /** Whether the button is disabled */
  disabled?: boolean;
}

function ToolbarButton({
  icon,
  tooltip,
  active,
  onClick,
  disabled,
}: ToolbarButtonProps) {
  const [showTooltip, setShowTooltip] = useState(false);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        onMouseEnter={() => setShowTooltip(true)}
        onMouseLeave={() => setShowTooltip(false)}
        aria-label={tooltip}
        className={`
          flex items-center justify-center
          h-9 w-9 rounded-lg
          transition-all duration-150 shadow-md
          bg-slate-900/90 border border-slate-700/50 backdrop-blur-sm
          text-slate-400 hover:text-slate-200 hover:bg-slate-800 hover:border-slate-600
          disabled:opacity-40 disabled:cursor-not-allowed
          ${active ? 'bg-cyan-500/15 border-cyan-500/30 text-cyan-400 hover:bg-cyan-500/25 hover:text-cyan-300' : ''}
        `}
      >
        {icon}
      </button>
      {showTooltip && (
        <div
          className="
            absolute left-full ml-2 top-1/2 -translate-y-1/2
            whitespace-nowrap rounded px-2 py-1
            bg-slate-800 text-slate-200 border border-slate-700
            text-xs shadow-lg z-50
            pointer-events-none
          "
        >
          {tooltip}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Helper to merge class names
// ---------------------------------------------------------------------------

function cn(...classes: (string | undefined | false | null)[]): string {
  return classes.filter(Boolean).join(' ');
}

// ---------------------------------------------------------------------------
// MapToolbar Component
// ---------------------------------------------------------------------------

/**
 * Generic floating toolbar for map controls.
 *
 * Provides buttons for:
 * - Toggle layers panel
 * - Toggle items list
 * - Zoom in / out
 * - Reset view
 * - Toggle fullscreen
 *
 * All labels are configurable via props for i18n support. The `renderIcon`
 * prop allows consumers to use their own icon library (e.g., lucide-react,
 * heroicons) instead of the built-in inline SVGs.
 *
 * @example
 * ```tsx
 * <MapToolbar
 *   layersVisible={showLayers}
 *   listVisible={showList}
 *   isFullscreen={isFull}
 *   onToggleLayers={() => setShowLayers(v => !v)}
 *   onToggleList={() => setShowList(v => !v)}
 *   onZoomIn={controls.zoomIn}
 *   onZoomOut={controls.zoomOut}
 *   onResetView={controls.resetView}
 *   onFullscreen={controls.toggleFullscreen}
 *   labelLayers="Layers"
 *   labelZoomIn="Zoom In"
 * />
 * ```
 */
export function MapToolbar({
  layersVisible,
  listVisible,
  isFullscreen,
  onToggleLayers,
  onToggleList,
  onZoomIn,
  onZoomOut,
  onResetView,
  onFullscreen,
  className,
  labelLayers = 'Layers',
  labelList = 'List',
  labelZoomIn = 'Zoom In',
  labelZoomOut = 'Zoom Out',
  labelResetView = 'Reset View',
  labelFullscreen = 'Fullscreen',
  labelExitFullscreen = 'Exit Fullscreen',
  renderIcon,
}: MapToolbarProps) {
  /**
   * Render an icon for the given action name.
   * Uses the custom `renderIcon` prop if provided, otherwise falls back
   * to the built-in inline SVG icons.
   */
  function renderActionIcon(action: string): React.ReactNode {
    if (renderIcon) {
      return renderIcon(action);
    }

    const IconComponent = DEFAULT_ICONS[action];
    if (IconComponent) {
      return <IconComponent className="h-4 w-4" />;
    }

    return null;
  }

  return (
    <div className={cn('flex flex-col gap-1.5 z-[1000]', className)}>
      {/* Layers toggle */}
      <ToolbarButton
        icon={renderActionIcon('layers')}
        tooltip={labelLayers}
        active={layersVisible}
        onClick={onToggleLayers}
      />

      {/* List toggle */}
      <ToolbarButton
        icon={renderActionIcon('list')}
        tooltip={labelList}
        active={listVisible}
        onClick={onToggleList}
      />

      {/* Separator */}
      <div className="mx-2 h-px bg-slate-700/60" />

      {/* Zoom in */}
      <ToolbarButton
        icon={renderActionIcon('zoomIn')}
        tooltip={labelZoomIn}
        onClick={onZoomIn}
      />

      {/* Zoom out */}
      <ToolbarButton
        icon={renderActionIcon('zoomOut')}
        tooltip={labelZoomOut}
        onClick={onZoomOut}
      />

      {/* Reset view */}
      <ToolbarButton
        icon={renderActionIcon('resetView')}
        tooltip={labelResetView}
        onClick={onResetView}
      />

      {/* Separator */}
      <div className="mx-2 h-px bg-slate-700/60" />

      {/* Fullscreen */}
      <ToolbarButton
        icon={
          isFullscreen
            ? renderActionIcon('exitFullscreen')
            : renderActionIcon('fullscreen')
        }
        tooltip={isFullscreen ? labelExitFullscreen : labelFullscreen}
        onClick={onFullscreen}
      />
    </div>
  );
}

export default MapToolbar;
