'use client';

import { useState } from 'react';
import { useSession, signOut } from 'next-auth/react';
import Link from 'next/link';
import { Anchor, Search, Settings, RefreshCw, FileText, AlertTriangle, LogIn, LogOut, User, Bot } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { LoginDialog } from '@/components/auth/LoginDialog';

interface AppHeaderProps {
  totalNotices: number;
  emergencyCount: number;
  isLoading: boolean;
  onSearch: (query: string) => void;
  onRefresh: () => void;
  onOpenAdmin?: () => void;
  onOpenAgentPanel?: () => void;
}

const ROLE_LABELS: Record<string, string> = {
  navigator: '航海员',
  fleet_manager: '船舶管理员',
  data_admin: '数据管理员',
  sysadmin: '系统管理员',
};

export function AppHeader({
  totalNotices,
  emergencyCount,
  isLoading,
  onSearch,
  onRefresh,
  onOpenAdmin,
  onOpenAgentPanel,
}: AppHeaderProps) {
  const { data: session } = useSession();
  const [loginOpen, setLoginOpen] = useState(false);

  const userInitial = session?.user?.name?.charAt(0)?.toUpperCase() || 'U';
  const userRole = (session?.user as { role?: string })?.role;
  const roleLabel = userRole ? ROLE_LABELS[userRole] : '';

  return (
    <>
      <header
        className="h-12 shrink-0 flex items-center gap-3 px-4 border-b border-slate-700/60 relative z-50"
        style={{
          background: 'linear-gradient(135deg, #0c4a6e 0%, #0e7490 100%)',
        }}
      >
        {/* Left: Brand */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="h-7 w-7 rounded-md bg-white/15 backdrop-blur-sm flex items-center justify-center">
            <Anchor className="h-4 w-4 text-white" />
          </div>
          <div className="flex flex-col leading-none">
            <span className="text-sm font-bold text-white tracking-wide">
              Maritime GIS
            </span>
            <span className="text-[9px] text-cyan-200/60 font-medium">
              海事地图
            </span>
          </div>
        </div>

        {/* Center: Search */}
        <div className="flex-1 max-w-md mx-auto">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-300/60" />
            <Input
              placeholder="搜索通告、海域、国家..."
              onChange={(e) => onSearch(e.target.value)}
              className="h-8 pl-8 pr-3 text-xs bg-white/10 border-white/15 text-white placeholder:text-slate-300/50 focus-visible:ring-cyan-400/30 focus-visible:border-cyan-400/40 focus-visible:bg-white/15 rounded-lg backdrop-blur-sm"
            />
          </div>
        </div>

        {/* Right: Stats & Actions */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Total notices badge */}
          <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/10 backdrop-blur-sm">
            <FileText className="h-3 w-3 text-cyan-200/80" />
            <span className="text-[11px] font-semibold text-white">{totalNotices}</span>
            <span className="text-[10px] text-cyan-200/60">通告</span>
          </div>

          {/* Emergency count */}
          {emergencyCount > 0 && (
            <div className="hidden sm:flex items-center gap-1 px-2 py-1 rounded-md bg-red-500/20 backdrop-blur-sm border border-red-400/20">
              <AlertTriangle className="h-3 w-3 text-red-300" />
              <Badge className="text-[10px] px-1.5 py-0 h-4 bg-red-500/25 text-red-200 border-red-400/30 border font-semibold">
                {emergencyCount}
              </Badge>
            </div>
          )}

          {/* Data Collection Agent */}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                onClick={onOpenAgentPanel}
                className="h-8 gap-1.5 px-2.5 text-white/80 hover:text-white hover:bg-emerald-500/15 rounded-lg border border-emerald-400/20 hover:border-emerald-400/40 transition-all"
              >
                <Bot className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-xs font-medium hidden sm:inline">数据采集</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="bg-slate-800 text-slate-200 border-slate-700">
              数据采集代理
            </TooltipContent>
          </Tooltip>

          {/* Refresh */}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                onClick={onRefresh}
                disabled={isLoading}
                className="h-8 w-8 text-white/70 hover:text-white hover:bg-white/10 rounded-lg"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="bg-slate-800 text-slate-200 border-slate-700">
              刷新数据
            </TooltipContent>
          </Tooltip>

          {/* Settings / Admin */}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                asChild
                className="h-8 w-8 text-white/70 hover:text-white hover:bg-white/10 rounded-lg"
              >
                <Link href="/admin">
                  <Settings className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="bg-slate-800 text-slate-200 border-slate-700">
              管理后台
            </TooltipContent>
          </Tooltip>

          {/* Auth: User or Login */}
          {session?.user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  className="h-8 gap-1.5 px-2 text-white/80 hover:text-white hover:bg-white/10 rounded-lg"
                >
                  <Avatar className="h-6 w-6">
                    <AvatarFallback className="bg-cyan-600/30 text-cyan-200 text-[10px] font-bold">
                      {userInitial}
                    </AvatarFallback>
                  </Avatar>
                  <span className="text-xs font-medium hidden md:inline max-w-[80px] truncate">
                    {session.user.name}
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="w-48 bg-[#0f1d32] border-slate-700/60 text-white"
              >
                <div className="px-2 py-1.5">
                  <p className="text-sm font-medium truncate">{session.user.name}</p>
                  <p className="text-[11px] text-slate-400 truncate">{session.user.email}</p>
                  {roleLabel && (
                    <Badge
                      variant="outline"
                      className="mt-1 text-[10px] px-1.5 py-0 border-cyan-500/30 text-cyan-300 bg-cyan-500/10"
                    >
                      {roleLabel}
                    </Badge>
                  )}
                </div>
                <DropdownMenuSeparator className="bg-slate-700/40" />
                <DropdownMenuItem
                  onClick={() => signOut({ callbackUrl: '/' })}
                  className="text-red-300 hover:bg-red-500/10 hover:text-red-200 focus:bg-red-500/10 focus:text-red-200 cursor-pointer text-xs"
                >
                  <LogOut className="h-3.5 w-3.5 mr-2" />
                  退出登录
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setLoginOpen(true)}
                  className="h-8 gap-1.5 px-2.5 text-white/80 hover:text-white hover:bg-white/10 rounded-lg"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span className="text-xs font-medium">登录</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="bg-slate-800 text-slate-200 border-slate-700">
                登录系统
              </TooltipContent>
            </Tooltip>
          )}
        </div>
      </header>

      <LoginDialog open={loginOpen} onOpenChange={setLoginOpen} />
    </>
  );
}
