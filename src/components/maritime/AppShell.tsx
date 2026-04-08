'use client';

import { useState, useCallback } from 'react';
import {
  Anchor,
  Map,
  List,
  Workflow,
  Database,
  ShieldCheck,
  Settings,
  Search,
  FileText,
  AlertTriangle,
  MoreHorizontal,
  Menu,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from '@/components/ui/tooltip';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';

// ── Types ────────────────────────────────────────────────────

export type ViewKey = 'map' | 'notices' | 'pipeline' | 'sources' | 'review' | 'system';

interface NavItem {
  key: ViewKey;
  label: string;
  icon: LucideIcon;
  shortLabel: string;
}

interface AppShellProps {
  activeView: ViewKey;
  onViewChange: (view: ViewKey) => void;
  totalNotices?: number;
  emergencyCount?: number;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  onRefresh?: () => void;
  children: React.ReactNode;
}

// ── Constants ────────────────────────────────────────────────

const NAV_ITEMS: NavItem[] = [
  { key: 'map', label: '地图浏览', icon: Map, shortLabel: '地图' },
  { key: 'notices', label: '通告列表', icon: List, shortLabel: '通告' },
  { key: 'pipeline', label: '数据管道', icon: Workflow, shortLabel: '管道' },
  { key: 'sources', label: '数据源', icon: Database, shortLabel: '源' },
  { key: 'review', label: '通告审核', icon: ShieldCheck, shortLabel: '审' },
  { key: 'system', label: '系统管理', icon: Settings, shortLabel: '系统' },
];

// Mobile bottom nav: first 3 main items + "更多"
const MOBILE_MAIN_ITEMS = NAV_ITEMS.slice(0, 3);
const MOBILE_MORE_ITEMS = NAV_ITEMS.slice(3);

// ── Gradient style ──────────────────────────────────────────

const NAV_GRADIENT_STYLE = {
  background: 'linear-gradient(135deg, #0c4a6e 0%, #0e7490 100%)',
};

// ── Component ────────────────────────────────────────────────

export function AppShell({
  activeView,
  onViewChange,
  totalNotices = 0,
  emergencyCount = 0,
  searchQuery = '',
  onSearchChange,
  onRefresh,
  children,
}: AppShellProps) {
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  const handleNavClick = useCallback(
    (key: ViewKey) => {
      onViewChange(key);
    },
    [onViewChange],
  );

  const handleMoreNavClick = useCallback(
    (key: ViewKey) => {
      onViewChange(key);
      setMoreSheetOpen(false);
    },
    [onViewChange],
  );

  return (
    <div className="flex flex-col h-screen bg-[#0a1929] text-slate-100 overflow-hidden">
      {/* ══════════════════════════════════════════════════════
          Desktop Top Navigation Bar
          ══════════════════════════════════════════════════════ */}
      <header
        className="h-12 shrink-0 hidden md:flex items-center gap-3 px-4 border-b border-slate-700/60 relative z-50"
        style={NAV_GRADIENT_STYLE}
      >
        {/* Brand */}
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

        {/* Separator */}
        <div className="w-px h-6 bg-white/15 mx-1" />

        {/* Desktop Navigation Items */}
        <nav className="flex items-center gap-0.5">
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.key;
            return (
              <Tooltip key={item.key}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => handleNavClick(item.key)}
                    className={`
                      flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-medium
                      transition-all duration-200 cursor-pointer
                      ${
                        isActive
                          ? 'bg-white/20 text-cyan-400 shadow-sm'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-white/10'
                      }
                    `}
                  >
                    <item.icon className="h-4 w-4 shrink-0" />
                    <span className="whitespace-nowrap">{item.label}</span>
                  </button>
                </TooltipTrigger>
                <TooltipContent
                  side="bottom"
                  className="bg-slate-800 text-slate-200 border-slate-700"
                >
                  {item.label}
                </TooltipContent>
              </Tooltip>
            );
          })}
        </nav>

        {/* Spacer */}
        <div className="flex-1" />

        {/* Search Input */}
        {onSearchChange && (
          <div className="w-56 lg:w-72">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-300/60" />
              <Input
                placeholder="搜索通告、海域、国家..."
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                className="h-8 pl-8 pr-3 text-xs bg-white/10 border-white/15 text-white placeholder:text-slate-300/50 focus-visible:ring-cyan-400/30 focus-visible:border-cyan-400/40 focus-visible:bg-white/15 rounded-lg backdrop-blur-sm"
              />
            </div>
          </div>
        )}

        {/* Right: Stats & Actions */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Total notices */}
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/10 backdrop-blur-sm">
            <FileText className="h-3 w-3 text-cyan-200/80" />
            <span className="text-[11px] font-semibold text-white">
              {totalNotices}
            </span>
            <span className="text-[10px] text-cyan-200/60">通告</span>
          </div>

          {/* Emergency count */}
          {emergencyCount > 0 && (
            <div className="flex items-center gap-1 px-2 py-1 rounded-md bg-red-500/20 backdrop-blur-sm border border-red-400/20">
              <AlertTriangle className="h-3 w-3 text-red-300" />
              <Badge className="text-[10px] px-1.5 py-0 h-4 bg-red-500/25 text-red-200 border-red-400/30 border font-semibold">
                {emergencyCount}
              </Badge>
            </div>
          )}
        </div>
      </header>

      {/* ══════════════════════════════════════════════════════
          Mobile Top Bar (brand + search toggle)
          ══════════════════════════════════════════════════════ */}
      <header
        className="h-11 shrink-0 flex md:hidden items-center gap-2 px-3 border-b border-slate-700/60 relative z-50"
        style={NAV_GRADIENT_STYLE}
      >
        {/* Brand (compact) */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="h-6 w-6 rounded-md bg-white/15 backdrop-blur-sm flex items-center justify-center">
            <Anchor className="h-3.5 w-3.5 text-white" />
          </div>
          <span className="text-sm font-bold text-white tracking-wide">
            Maritime GIS
          </span>
        </div>

        <div className="flex-1" />

        {/* Mobile search toggle */}
        {onSearchChange && !mobileSearchOpen && (
          <button
            type="button"
            onClick={() => setMobileSearchOpen(true)}
            className="h-9 w-9 flex items-center justify-center rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Search className="h-4 w-4" />
          </button>
        )}
      </header>

      {/* Mobile search bar (collapsible) */}
      {mobileSearchOpen && onSearchChange && (
        <div className="shrink-0 md:hidden px-3 py-2 bg-[#0f1d32] border-b border-slate-700/60">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-300/60" />
            <Input
              autoFocus
              placeholder="搜索通告、海域、国家..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              onBlur={() => {
                if (!searchQuery) setMobileSearchOpen(false);
              }}
              className="h-9 pl-8 pr-3 text-xs bg-white/10 border-white/15 text-white placeholder:text-slate-300/50 focus-visible:ring-cyan-400/30 focus-visible:border-cyan-400/40 rounded-lg"
            />
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════
          View Container
          ══════════════════════════════════════════════════════ */}
      <main className="flex-1 min-h-0 relative flex flex-col">{children}</main>

      {/* ══════════════════════════════════════════════════════
          Desktop Footer Status Bar
          ══════════════════════════════════════════════════════ */}
      <footer
        className="h-7 shrink-0 hidden md:flex items-center justify-between px-4 border-t border-slate-700/60 text-[10px] text-slate-400"
        style={{
          background: 'linear-gradient(135deg, rgba(12,74,110,0.4) 0%, rgba(14,116,144,0.3) 100%)',
        }}
      >
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1">
            <FileText className="h-3 w-3 text-cyan-400/60" />
            通告: {totalNotices}
          </span>
          {emergencyCount > 0 && (
            <>
              <span className="text-slate-600">|</span>
              <span className="flex items-center gap-1 text-red-400/80">
                <AlertTriangle className="h-3 w-3" />
                紧急: {emergencyCount}
              </span>
            </>
          )}
        </div>
        <span className="text-slate-500">v1.0</span>
      </footer>

      {/* ══════════════════════════════════════════════════════
          Mobile Bottom Navigation Bar
          ══════════════════════════════════════════════════════ */}
      <nav
        className="md:hidden shrink-0 flex items-stretch justify-around border-t border-slate-700/60 safe-area-bottom sticky bottom-0 z-50"
        style={NAV_GRADIENT_STYLE}
      >
        {MOBILE_MAIN_ITEMS.map((item) => {
          const isActive = activeView === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => handleNavClick(item.key)}
              className={`
                flex-1 flex flex-col items-center justify-center gap-0.5
                min-h-[44px] py-2 transition-colors duration-200 cursor-pointer
                ${
                  isActive
                    ? 'text-cyan-400'
                    : 'text-slate-400 active:text-slate-200'
                }
              `}
            >
              <item.icon className="h-5 w-5 shrink-0" />
              <span className="text-[10px] font-medium leading-tight">
                {item.shortLabel}
              </span>
              {isActive && (
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 bg-cyan-400 rounded-full" />
              )}
            </button>
          );
        })}

        {/* "更多" button */}
        <button
          type="button"
          onClick={() => setMoreSheetOpen(true)}
          className="flex-1 flex flex-col items-center justify-center gap-0.5 min-h-[44px] py-2 text-slate-400 active:text-slate-200 transition-colors duration-200 cursor-pointer"
        >
          <MoreHorizontal className="h-5 w-5 shrink-0" />
          <span className="text-[10px] font-medium leading-tight">更多</span>
        </button>
      </nav>

      {/* ══════════════════════════════════════════════════════
          Mobile "更多" Sheet
          ══════════════════════════════════════════════════════ */}
      <Sheet open={moreSheetOpen} onOpenChange={setMoreSheetOpen}>
        <SheetContent
          side="bottom"
          className="bg-[#0f1d32] border-t border-slate-700/60 rounded-t-2xl max-h-[60vh] p-0"
        >
          <SheetHeader className="px-5 pt-4 pb-2">
            <SheetTitle className="text-sm font-semibold text-slate-100">
              更多功能
            </SheetTitle>
            <SheetDescription className="text-xs text-slate-400">
              选择要进入的功能模块
            </SheetDescription>
          </SheetHeader>
          <div className="px-3 pb-6">
            {MOBILE_MORE_ITEMS.map((item) => {
              const isActive = activeView === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleMoreNavClick(item.key)}
                  className={`
                    w-full flex items-center gap-3 px-3 py-3 rounded-lg
                    min-h-[48px] transition-colors duration-200 cursor-pointer
                    ${
                      isActive
                        ? 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/20'
                        : 'text-slate-300 hover:bg-white/5 border border-transparent'
                    }
                  `}
                >
                  <item.icon className="h-5 w-5 shrink-0" />
                  <div className="flex flex-col items-start">
                    <span className="text-sm font-medium">{item.label}</span>
                  </div>
                  {isActive && (
                    <div className="ml-auto">
                      <Badge className="text-[10px] px-2 py-0 h-5 bg-cyan-500/20 text-cyan-300 border-cyan-500/30 border">
                        当前
                      </Badge>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
