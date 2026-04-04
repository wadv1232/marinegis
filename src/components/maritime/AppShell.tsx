'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { useSession, signOut } from 'next-auth/react';
import {
  Anchor, Map, Bot, Settings, Menu, LogIn, LogOut,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  Tooltip, TooltipTrigger, TooltipContent,
} from '@/components/ui/tooltip';
import {
  Sheet, SheetContent, SheetTrigger, SheetHeader, SheetTitle,
} from '@/components/ui/sheet';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { LoginDialog } from '@/components/auth/LoginDialog';

// ── Types ──────────────────────────────────────────────────────────────

type PageKey = 'map' | 'collect' | 'admin';

interface AppShellProps {
  currentPage: PageKey;
  children: React.ReactNode;
}

// ── Page Config ────────────────────────────────────────────────────────

const PAGE_CONFIG: Record<PageKey, {
  href: string;
  label: string;
  shortLabel: string;
  icon: typeof Map;
  accentBg: string;
  accentBorder: string;
  accentText: string;
  accentDot: string;
}> = {
  map: {
    href: '/',
    label: '航海地图',
    shortLabel: '地图',
    icon: Map,
    accentBg: 'bg-cyan-500/10',
    accentBorder: 'border-cyan-400',
    accentText: 'text-cyan-400',
    accentDot: 'bg-cyan-400',
  },
  collect: {
    href: '/collect',
    label: '数据采集',
    shortLabel: '采集',
    icon: Bot,
    accentBg: 'bg-emerald-500/10',
    accentBorder: 'border-emerald-400',
    accentText: 'text-emerald-400',
    accentDot: 'bg-emerald-400',
  },
  admin: {
    href: '/admin',
    label: '管理后台',
    shortLabel: '管理',
    icon: Settings,
    accentBg: 'bg-violet-500/10',
    accentBorder: 'border-violet-400',
    accentText: 'text-violet-400',
    accentDot: 'bg-violet-400',
  },
};

const NAV_KEYS: PageKey[] = ['map', 'collect', 'admin'];

const ROLE_LABELS: Record<string, string> = {
  navigator: '航海员',
  fleet_manager: '船舶管理员',
  data_admin: '数据管理员',
  sysadmin: '系统管理员',
};

// ── Component ──────────────────────────────────────────────────────────

export function AppShell({ currentPage, children }: AppShellProps) {
  const { data: session } = useSession();
  const pathname = usePathname();
  const [loginOpen, setLoginOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Resolve active page from actual pathname
  const activeKey: PageKey =
    pathname === '/' ? 'map' :
    pathname === '/collect' ? 'collect' :
    pathname === '/admin' ? 'admin' :
    currentPage;

  const activeConfig = PAGE_CONFIG[activeKey];

  const userInitial = session?.user?.name?.charAt(0)?.toUpperCase() || 'U';
  const userRole = (session?.user as { role?: string })?.role;
  const roleLabel = userRole ? ROLE_LABELS[userRole] : '';

  return (
    <div className="flex flex-col h-screen bg-[#0a1929] text-slate-100 overflow-hidden">
      {/* ── Top Navigation Bar (h-11, compact) ─────────────────── */}
      <header className="h-11 shrink-0 flex items-center px-3 border-b border-slate-700/60 relative z-50 bg-[#0a1929]/95 backdrop-blur-sm">
        {/* Left: Logo */}
        <Link href="/" className="flex items-center gap-2 shrink-0 hover:opacity-90 transition-opacity mr-3">
          <div className="h-6 w-6 rounded-md bg-white/10 flex items-center justify-center">
            <Anchor className="h-3.5 w-3.5 text-white" />
          </div>
          <span className="text-sm font-bold text-white tracking-wide hidden sm:inline">Maritime GIS</span>
        </Link>

        {/* Center: Desktop Navigation Tabs */}
        <nav className="hidden md:flex items-center gap-0.5 mx-auto">
          {NAV_KEYS.map((key) => {
            const config = PAGE_CONFIG[key];
            const isActive = activeKey === key;
            const Icon = config.icon;
            return (
              <Link key={key} href={config.href}>
                <Button
                  variant="ghost"
                  size="sm"
                  className={cn(
                    'h-7 gap-1.5 px-3 text-xs font-medium rounded-md transition-all relative',
                    isActive
                      ? `${config.accentBg} ${config.accentText}`
                      : 'text-slate-400 hover:text-slate-200 hover:bg-white/5',
                  )}
                >
                  <Icon className={cn(
                    'h-3.5 w-3.5 transition-colors',
                    isActive ? config.accentText : 'text-slate-500',
                  )} />
                  <span>{config.shortLabel}</span>
                  {/* Active indicator: bottom bar */}
                  {isActive && (
                    <span className={cn(
                      'absolute bottom-0 left-1/2 -translate-x-1/2 h-0.5 w-5 rounded-full',
                      config.accentDot,
                    )} />
                  )}
                </Button>
              </Link>
            );
          })}
        </nav>

        {/* Right: Mobile menu + Auth */}
        <div className="flex items-center gap-1.5 ml-auto">
          {/* Mobile hamburger menu */}
          <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="md:hidden h-7 w-7 text-slate-400 hover:text-white hover:bg-white/10 rounded-md"
              >
                <Menu className="h-4 w-4" />
              </Button>
            </SheetTrigger>
            <SheetContent
              side="bottom"
              className="bg-[#0f1d32] border-slate-700/60 rounded-t-xl p-0 [&>button]:hidden"
            >
              <SheetHeader className="px-4 pt-3 pb-2">
                <SheetTitle className="text-sm font-semibold text-slate-200 text-left">
                  导航
                </SheetTitle>
              </SheetHeader>
              <nav className="grid grid-cols-3 gap-2 px-4 pb-4">
                {NAV_KEYS.map((key) => {
                  const config = PAGE_CONFIG[key];
                  const isActive = activeKey === key;
                  const Icon = config.icon;
                  return (
                    <Link
                      key={key}
                      href={config.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={cn(
                        'flex flex-col items-center gap-2 py-3 rounded-xl transition-all',
                        isActive
                          ? `${config.accentBg} ${config.accentText}`
                          : 'text-slate-400 hover:text-slate-200 hover:bg-white/5',
                      )}
                    >
                      <div className={cn(
                        'h-10 w-10 rounded-lg flex items-center justify-center',
                        isActive ? config.accentBg : 'bg-slate-800',
                      )}>
                        <Icon className={cn('h-5 w-5', isActive ? config.accentText : 'text-slate-500')} />
                      </div>
                      <span className="text-xs font-medium">{config.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </SheetContent>
          </Sheet>

          {/* Auth: User dropdown or Login button */}
          {session?.user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  className="h-7 gap-1.5 px-2 text-slate-300 hover:text-white hover:bg-white/10 rounded-md"
                >
                  <Avatar className="h-5 w-5">
                    <AvatarFallback className="bg-cyan-600/30 text-cyan-200 text-[9px] font-bold">
                      {userInitial}
                    </AvatarFallback>
                  </Avatar>
                  <span className="text-xs font-medium hidden lg:inline max-w-[72px] truncate">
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
                {NAV_KEYS.map((key) => {
                  const config = PAGE_CONFIG[key];
                  const Icon = config.icon;
                  return (
                    <DropdownMenuItem key={key} asChild className="text-slate-300 hover:bg-slate-700/50 cursor-pointer text-xs">
                      <Link href={config.href}><Icon className="h-3.5 w-3.5 mr-2" />{config.label}</Link>
                    </DropdownMenuItem>
                  );
                })}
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
                  className="h-7 gap-1.5 px-2 text-slate-300 hover:text-white hover:bg-white/10 rounded-md"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span className="text-xs font-medium hidden sm:inline">登录</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="bg-slate-800 text-slate-200 border-slate-700">
                登录系统
              </TooltipContent>
            </Tooltip>
          )}
        </div>
      </header>

      {/* ── Page Content ───────────────────────────────────────── */}
      <div className="flex-1 flex flex-col min-h-0">
        {children}
      </div>

      {/* ── Auth Dialog ───────────────────────────────────────── */}
      <LoginDialog open={loginOpen} onOpenChange={setLoginOpen} />
    </div>
  );
}
