'use client';

import { Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { NOTICE_TYPES, SEVERITY_LEVELS, MARITIME_COUNTRIES } from './types';

interface NoticeFiltersProps {
  search: string;
  onSearchChange: (value: string) => void;
  noticeType: string;
  onNoticeTypeChange: (value: string) => void;
  severity: string;
  onSeverityChange: (value: string) => void;
  country: string;
  onCountryChange: (value: string) => void;
  className?: string;
}

export function NoticeFilters({
  search,
  onSearchChange,
  noticeType,
  onNoticeTypeChange,
  severity,
  onSeverityChange,
  country,
  onCountryChange,
  className,
}: NoticeFiltersProps) {
  const hasFilters = search || noticeType || severity || country;

  const handleClear = () => {
    onSearchChange('');
    onNoticeTypeChange('');
    onSeverityChange('');
    onCountryChange('');
  };

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className || ''}`}>
      {/* 搜索框 */}
      <div className="relative flex-1 min-w-[140px]">
        <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
        <Input
          placeholder="搜索通告..."
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          className="h-8 pl-7 text-xs bg-gray-800 border-gray-700 text-gray-100 placeholder:text-gray-500"
        />
        {search && (
          <button
            onClick={() => onSearchChange('')}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      {/* 类型筛选 */}
      <Select value={noticeType} onValueChange={onNoticeTypeChange}>
        <SelectTrigger className="h-8 w-[120px] text-xs bg-gray-800 border-gray-700 text-gray-100">
          <SelectValue placeholder="通告类型" />
        </SelectTrigger>
        <SelectContent className="bg-gray-800 border-gray-700">
          {NOTICE_TYPES.map((type) => (
            <SelectItem key={type.value} value={type.value} className="text-gray-100 text-xs">
              {type.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {/* 严重程度筛选 */}
      <Select value={severity} onValueChange={onSeverityChange}>
        <SelectTrigger className="h-8 w-[100px] text-xs bg-gray-800 border-gray-700 text-gray-100">
          <SelectValue placeholder="严重程度" />
        </SelectTrigger>
        <SelectContent className="bg-gray-800 border-gray-700">
          {SEVERITY_LEVELS.map((level) => (
            <SelectItem key={level.value} value={level.value} className="text-gray-100 text-xs">
              {level.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {/* 国家筛选 */}
      <Select value={country} onValueChange={onCountryChange}>
        <SelectTrigger className="h-8 w-[110px] text-xs bg-gray-800 border-gray-700 text-gray-100">
          <SelectValue placeholder="国家/地区" />
        </SelectTrigger>
        <SelectContent className="bg-gray-800 border-gray-700 max-h-60">
          {MARITIME_COUNTRIES.map((c) => (
            <SelectItem key={c} value={c} className="text-gray-100 text-xs">
              {c}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {/* 清除按钮 */}
      {hasFilters && (
        <Button
          variant="ghost"
          size="sm"
          onClick={handleClear}
          className="h-8 px-2 text-xs text-gray-400 hover:text-gray-200 hover:bg-gray-700"
        >
          <X className="h-3 w-3 mr-1" />
          清除
        </Button>
      )}
    </div>
  );
}
