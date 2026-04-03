'use client';

import {
  Layers,
  List,
  ZoomIn,
  ZoomOut,
  Home,
  Maximize,
  Minimize,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from '@/components/ui/tooltip';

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

function ToolbarButton({
  icon: Icon,
  tooltip,
  active,
  onClick,
  disabled,
}: {
  icon: React.ComponentType<{ className?: string }>;
  tooltip: string;
  active?: boolean;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          onClick={onClick}
          disabled={disabled}
          className={cn(
            'h-9 w-9 rounded-lg transition-all duration-150 shadow-md',
            'bg-slate-900/90 border border-slate-700/50 backdrop-blur-sm',
            'text-slate-400 hover:text-slate-200 hover:bg-slate-800 hover:border-slate-600',
            active && 'bg-cyan-500/15 border-cyan-500/30 text-cyan-400 hover:bg-cyan-500/25 hover:text-cyan-300',
          )}
        >
          <Icon className="h-4 w-4" />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="left" className="bg-slate-800 text-slate-200 border-slate-700 text-xs">
        {tooltip}
      </TooltipContent>
    </Tooltip>
  );
}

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
    <div
      className={cn(
        'flex flex-col gap-1.5 z-[1000]',
        className,
      )}
    >
      <ToolbarButton
        icon={Layers}
        tooltip="图层面板"
        active={layersVisible}
        onClick={onToggleLayers}
      />
      <ToolbarButton
        icon={List}
        tooltip="通告列表"
        active={noticesVisible}
        onClick={onToggleNotices}
      />

      {/* Separator */}
      <div className="mx-2 h-px bg-slate-700/60" />

      <ToolbarButton
        icon={ZoomIn}
        tooltip="放大"
        onClick={onZoomIn}
      />
      <ToolbarButton
        icon={ZoomOut}
        tooltip="缩小"
        onClick={onZoomOut}
      />
      <ToolbarButton
        icon={Home}
        tooltip="复位视图"
        onClick={onResetView}
      />

      {/* Separator */}
      <div className="mx-2 h-px bg-slate-700/60" />

      <ToolbarButton
        icon={isFullscreen ? Minimize : Maximize}
        tooltip={isFullscreen ? '退出全屏' : '全屏'}
        onClick={onFullscreen}
      />
    </div>
  );
}
