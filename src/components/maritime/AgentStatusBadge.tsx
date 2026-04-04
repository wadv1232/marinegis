'use client';

import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

interface AgentStatusBadgeProps {
  status: string;
}

const statusConfig: Record<string, { label: string; className: string; pulse?: boolean }> = {
  active: {
    label: '活跃',
    className: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  },
  running: {
    label: '运行中',
    className: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
    pulse: true,
  },
  paused: {
    label: '已暂停',
    className: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/30',
  },
  error: {
    label: '错误',
    className: 'bg-red-500/15 text-red-400 border-red-500/30',
  },
  completed: {
    label: '已完成',
    className: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  },
};

export function AgentStatusBadge({ status }: AgentStatusBadgeProps) {
  const config = statusConfig[status] || statusConfig.active;

  return (
    <Badge
      variant="outline"
      className={cn(
        'text-[11px] font-medium px-2 py-0',
        config.className
      )}
    >
      {config.pulse && (
        <span className="relative flex h-1.5 w-1.5 mr-1">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75" />
          <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-blue-400" />
        </span>
      )}
      {config.label}
    </Badge>
  );
}
