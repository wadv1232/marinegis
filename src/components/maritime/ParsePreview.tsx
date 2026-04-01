'use client';

import { useState, useCallback } from 'react';
import {
  Loader2,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  FileText,
  Eye,
  Download,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Clock,
  MapPin,
  Tag,
  Shield,
  Globe2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { toast } from 'sonner';

// ─── Types ──────────────────────────────────────────────────────

interface ParsedNotice {
  title: string;
  summary: string;
  content: string;
  sourceUrl: string;
  sourceName: string;
  referenceId: string;
  publishedAt: string | null;
  noticeType: string;
  region: string;
  country: string;
  seaArea: string;
  severity: string;
  latitude: number | null;
  longitude: number | null;
  geoType: string;
  geojson: Record<string, unknown> | null;
  keywords: string[];
  confidence: number;
}

interface ParserMetadata {
  sourceUrl: string;
  fetchedAt: string;
  totalItems: number;
  parsedItems: number;
  parserType: string;
  elapsedTimeMs?: number;
}

interface ParseResult {
  success: boolean;
  notices: ParsedNotice[];
  error?: string;
  metadata?: ParserMetadata;
}

interface ParsePreviewProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sourceId: string;
  sourceName: string;
  sourceType: string;
  onNoticesUpdate: () => void;
}

// ─── Status Helpers ─────────────────────────────────────────────

type ParsePhase = 'idle' | 'fetching' | 'parsing' | 'done' | 'error';

function getSeverityDisplay(severity: string): { label: string; className: string } {
  switch (severity) {
    case 'emergency':
      return { label: '紧急', className: 'bg-red-500/20 border-red-500/30 text-red-400' };
    case 'warning':
      return { label: '警告', className: 'bg-orange-500/20 border-orange-500/30 text-orange-400' };
    case 'advisory':
      return { label: '建议', className: 'bg-yellow-500/20 border-yellow-500/30 text-yellow-400' };
    case 'info':
      return { label: '信息', className: 'bg-cyan-500/20 border-cyan-500/30 text-cyan-400' };
    default:
      return { label: severity, className: 'bg-gray-500/20 border-gray-500/30 text-gray-400' };
  }
}

function getNoticeTypeDisplay(type: string): { label: string; className: string } {
  const types: Record<string, { label: string; className: string }> = {
    navigational_warning: { label: '航行警告', className: 'text-red-400' },
    correction_notice: { label: '改正通告', className: 'text-blue-400' },
    maritime_advisory: { label: '海事公告', className: 'text-amber-400' },
    weather_warning: { label: '气象警告', className: 'text-purple-400' },
    restricted_area: { label: '限航区域', className: 'text-orange-400' },
    chart_correction: { label: '海图改正', className: 'text-cyan-400' },
    piracy_warning: { label: '海盗警告', className: 'text-rose-400' },
    search_and_rescue: { label: '搜救信息', className: 'text-green-400' },
    military_exercise: { label: '军事演习', className: 'text-rose-500' },
    environmental: { label: '环境通报', className: 'text-emerald-400' },
  };
  return types[type] || { label: type, className: 'text-gray-400' };
}

function formatConfidence(confidence: number): string {
  return `${Math.round(confidence * 100)}%`;
}

function getConfidenceColor(confidence: number): string {
  if (confidence >= 0.8) return 'text-emerald-400';
  if (confidence >= 0.6) return 'text-amber-400';
  return 'text-red-400';
}

// ─── Main Component ─────────────────────────────────────────────

export function ParsePreview({
  open,
  onOpenChange,
  sourceId,
  sourceName,
  sourceType,
  onNoticesUpdate,
}: ParsePreviewProps) {
  const [phase, setPhase] = useState<ParsePhase>('idle');
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState('');
  const [previewResult, setPreviewResult] = useState<ParseResult | null>(null);
  const [expandedRows, setExpandedRows] = useState<Set<number>>(new Set());

  // Reset state when dialog opens
  const handleOpenChange = useCallback(
    (newOpen: boolean) => {
      if (newOpen && phase === 'idle') {
        // Auto-start preview when dialog opens
        startPreview(true);
      } else if (!newOpen) {
        // Reset state when dialog closes
        setPhase('idle');
        setProgress(0);
        setStatusMessage('');
        setPreviewResult(null);
        setExpandedRows(new Set());
      }
      onOpenChange(newOpen);
    },
    [phase, onOpenChange, sourceId],
  );

  const startPreview = useCallback(
    async (isPreview: boolean = true) => {
      setPhase('fetching');
      setProgress(10);
      setStatusMessage('正在准备解析...');

      try {
        // Animate progress
        setProgress(30);
        setStatusMessage(`正在解析数据源: ${sourceName}`);

        const res = await fetch('/api/admin/parse', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sourceId, preview: isPreview }),
        });

        setProgress(70);
        setStatusMessage('正在处理解析结果...');

        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || `解析请求失败 (${res.status})`);
        }

        const data = await res.json() as { result: ParseResult };

        setProgress(100);
        setStatusMessage('解析完成');

        setPreviewResult(data.result);
        setPhase(data.result.success ? 'done' : 'error');

        if (data.result.success) {
          toast.success(
            `解析完成: ${data.result.notices.length} 条通告`,
          );
        } else {
          toast.error(`解析失败: ${data.result.error}`);
        }
      } catch (error) {
        setPhase('error');
        setStatusMessage(
          error instanceof Error ? error.message : '解析过程发生错误',
        );
        toast.error(
          error instanceof Error ? error.message : '解析失败',
        );
      }
    },
    [sourceId, sourceName],
  );

  const handleSaveToDb = useCallback(async () => {
    if (!previewResult?.notices || previewResult.notices.length === 0) return;

    try {
      setStatusMessage('正在保存到数据库...');
      setPhase('parsing');

      // Create a temporary agent and save notices
      const res = await fetch('/api/maritime/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: `解析-${sourceName}`,
          country: previewResult.notices[0]?.country || '',
          organization: sourceName,
          sourceType: sourceType,
          searchConfig: JSON.stringify({ parserType: previewResult.metadata?.parserType }),
        }),
      });

      if (!res.ok) {
        throw new Error('创建采集代理失败');
      }

      const agentData = await res.json() as { agent: { id: string } };
      const agentId = agentData.agent.id;

      // Save each notice
      for (const notice of previewResult.notices) {
        await fetch('/api/maritime/notices', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            agentId,
            ...notice,
            keywords: JSON.stringify(notice.keywords),
            geojson: JSON.stringify(notice.geojson || {}),
          }),
        });
      }

      setPhase('done');
      setStatusMessage(`已保存 ${previewResult.notices.length} 条通告到数据库`);
      toast.success(`已成功保存 ${previewResult.notices.length} 条通告`);
      onNoticesUpdate();
    } catch (error) {
      setPhase('error');
      setStatusMessage(
        error instanceof Error ? error.message : '保存失败',
      );
      toast.error(error instanceof Error ? error.message : '保存失败');
    }
  }, [previewResult, sourceName, sourceType, onNoticesUpdate]);

  const toggleRow = (index: number) => {
    setExpandedRows((prev) => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  };

  // ─── Render ───────────────────────────────────────────────────

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="bg-gray-900 border-gray-700 text-gray-100 max-w-[90vw] h-[85vh] flex flex-col p-0 gap-0 [&>button]:hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-700 shrink-0">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-cyan-500/15 flex items-center justify-center">
              <Eye className="h-5 w-5 text-cyan-400" />
            </div>
            <div>
              <DialogTitle className="text-lg font-semibold text-gray-100">
                解析预览
              </DialogTitle>
              <DialogDescription className="text-xs text-gray-500">
                {sourceName} ({sourceType})
              </DialogDescription>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {phase === 'done' && previewResult?.notices && previewResult.notices.length > 0 && (
              <Button
                onClick={handleSaveToDb}
                className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2 h-8 text-sm"
              >
                <Download className="h-3.5 w-3.5" />
                保存入库
              </Button>
            )}
            <Button
              onClick={() => startPreview(true)}
              disabled={phase === 'fetching' || phase === 'parsing'}
              variant="outline"
              className="border-gray-600 text-gray-300 hover:text-gray-100 hover:bg-gray-800 h-8 text-sm gap-2"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${phase === 'fetching' || phase === 'parsing' ? 'animate-spin' : ''}`} />
              重新解析
            </Button>
          </div>
        </div>

        {/* Status Bar */}
        <div className="px-6 py-3 border-b border-gray-700/50 bg-gray-800/30 shrink-0">
          <div className="flex items-center gap-3 mb-2">
            {phase === 'fetching' || phase === 'parsing' ? (
              <Loader2 className="h-4 w-4 text-cyan-400 animate-spin" />
            ) : phase === 'done' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            ) : phase === 'error' ? (
              <XCircle className="h-4 w-4 text-red-400" />
            ) : (
              <FileText className="h-4 w-4 text-gray-500" />
            )}
            <span className="text-sm text-gray-300">{statusMessage || '准备就绪'}</span>
            {previewResult?.metadata?.elapsedTimeMs != null && (
              <span className="text-xs text-gray-500 ml-auto">
                耗时 {(previewResult.metadata.elapsedTimeMs / 1000).toFixed(1)}s
              </span>
            )}
          </div>
          {(phase === 'fetching' || phase === 'parsing') && (
            <Progress value={progress} className="h-1 bg-gray-800" />
          )}
        </div>

        {/* Content */}
        <div className="flex-1 min-h-0">
          {(phase === 'done' || phase === 'error') && previewResult ? (
            previewResult.success && previewResult.notices.length > 0 ? (
              <ParseResultTable
                notices={previewResult.notices}
                metadata={previewResult.metadata}
                expandedRows={expandedRows}
                onToggleRow={toggleRow}
              />
            ) : (
              <div className="flex flex-col items-center justify-center h-full gap-4 text-gray-500">
                {phase === 'error' ? (
                  <>
                    <AlertTriangle className="h-12 w-12 text-red-400/50" />
                    <div className="text-center">
                      <p className="text-sm font-medium text-red-400">
                        解析失败
                      </p>
                      <p className="text-xs text-gray-500 mt-1 max-w-md">
                        {previewResult.error || statusMessage}
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    <FileText className="h-12 w-12 text-gray-600" />
                    <div className="text-center">
                      <p className="text-sm">未找到任何通告数据</p>
                      <p className="text-xs text-gray-500 mt-1">
                        请检查数据源配置或尝试更换搜索关键词
                      </p>
                    </div>
                  </>
                )}
              </div>
            )
          ) : (
            <div className="flex flex-col items-center justify-center h-full gap-3">
              <Loader2 className="h-8 w-8 text-cyan-400 animate-spin" />
              <span className="text-sm text-gray-400">正在解析中...</span>
            </div>
          )}
        </div>

        {/* Footer Stats */}
        {previewResult?.metadata && (
          <div className="px-6 py-3 border-t border-gray-700/50 bg-gray-800/30 shrink-0">
            <div className="flex items-center gap-6 text-xs text-gray-500">
              <div className="flex items-center gap-1.5">
                <FileText className="h-3 w-3" />
                解析器: {previewResult.metadata.parserType}
              </div>
              <div className="flex items-center gap-1.5">
                <Shield className="h-3 w-3" />
                总条目: {previewResult.metadata.totalItems}
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3 w-3" />
                成功解析: {previewResult.metadata.parsedItems}
              </div>
              <div className="flex items-center gap-1.5">
                <Globe2 className="h-3 w-3" />
                数据源: {previewResult.metadata.sourceUrl || '-'}
              </div>
              <div className="flex items-center gap-1.5 ml-auto">
                <Clock className="h-3 w-3" />
                {new Date(previewResult.metadata.fetchedAt).toLocaleString('zh-CN')}
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ─── Result Table ───────────────────────────────────────────────

function ParseResultTable({
  notices,
  metadata,
  expandedRows,
  onToggleRow,
}: {
  notices: ParsedNotice[];
  metadata?: ParserMetadata;
  expandedRows: Set<number>;
  onToggleRow: (index: number) => void;
}) {
  return (
    <ScrollArea className="h-full">
      <div className="p-4">
        <Table>
          <TableHeader>
            <TableRow className="border-gray-700 bg-gray-800/50 hover:bg-gray-800/50">
              <TableHead className="text-gray-400 font-medium w-8" />
              <TableHead className="text-gray-400 font-medium">标题</TableHead>
              <TableHead className="text-gray-400 font-medium">类型</TableHead>
              <TableHead className="text-gray-400 font-medium">严重度</TableHead>
              <TableHead className="text-gray-400 font-medium">区域</TableHead>
              <TableHead className="text-gray-400 font-medium">坐标</TableHead>
              <TableHead className="text-gray-400 font-medium text-right">置信度</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {notices.map((notice, index) => {
              const severity = getSeverityDisplay(notice.severity);
              const typeInfo = getNoticeTypeDisplay(notice.noticeType);
              const isExpanded = expandedRows.has(index);

              return (
                <TableRow
                  key={index}
                  className="border-gray-700/60 hover:bg-gray-800/30 cursor-pointer"
                  onClick={() => onToggleRow(index)}
                >
                  <TableCell className="text-gray-500">
                    {isExpanded ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-gray-200 truncate max-w-[280px]">
                        {notice.title}
                      </div>
                      <div className="text-[11px] text-gray-500 truncate max-w-[280px]">
                        {notice.summary || notice.sourceName}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <span className={`text-xs ${typeInfo.className}`}>
                      {typeInfo.label}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      className={`text-[10px] px-1.5 py-0 border ${severity.className}`}
                    >
                      {severity.label}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="text-xs text-gray-400">
                      {notice.seaArea || notice.region || notice.country || '-'}
                    </div>
                  </TableCell>
                  <TableCell>
                    {notice.latitude != null && notice.longitude != null ? (
                      <div className="flex items-center gap-1 text-xs text-gray-400">
                        <MapPin className="h-3 w-3" />
                        <span>
                          {notice.latitude.toFixed(2)}, {notice.longitude.toFixed(2)}
                        </span>
                      </div>
                    ) : (
                      <span className="text-xs text-gray-600">-</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <span className={`text-xs font-medium ${getConfidenceColor(notice.confidence)}`}>
                      {formatConfidence(notice.confidence)}
                    </span>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>

        {/* Expanded Detail Panel */}
        {Array.from(expandedRows).map((index) => {
          const notice = notices[index];
          if (!notice) return null;

          return (
            <div
              key={`detail-${index}`}
              className="mt-2 border border-gray-700 rounded-lg bg-gray-800/50 p-4"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Left Column */}
                <div className="space-y-3">
                  <div>
                    <h4 className="text-xs font-medium text-gray-400 mb-1 flex items-center gap-1.5">
                      <FileText className="h-3 w-3" />
                      标题
                    </h4>
                    <p className="text-sm text-gray-200">{notice.title}</p>
                  </div>
                  <div>
                    <h4 className="text-xs font-medium text-gray-400 mb-1 flex items-center gap-1.5">
                      <FileText className="h-3 w-3" />
                      摘要
                    </h4>
                    <p className="text-xs text-gray-400 leading-relaxed">
                      {notice.summary || '无摘要'}
                    </p>
                  </div>
                  {notice.content && (
                    <div>
                      <h4 className="text-xs font-medium text-gray-400 mb-1 flex items-center gap-1.5">
                        <FileText className="h-3 w-3" />
                        内容 (截取)
                      </h4>
                      <p className="text-xs text-gray-400 leading-relaxed max-h-32 overflow-y-auto">
                        {notice.content.length > 500
                          ? notice.content.slice(0, 500) + '...'
                          : notice.content}
                      </p>
                    </div>
                  )}
                </div>

                {/* Right Column */}
                <div className="space-y-3">
                  <div>
                    <h4 className="text-xs font-medium text-gray-400 mb-1.5 flex items-center gap-1.5">
                      <Tag className="h-3 w-3" />
                      元数据
                    </h4>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-gray-500">来源</span>
                        <span className="text-gray-300">{notice.sourceName || '-'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">参考ID</span>
                        <span className="text-gray-300 truncate max-w-[120px]" title={notice.referenceId}>
                          {notice.referenceId || '-'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">发布时间</span>
                        <span className="text-gray-300">
                          {notice.publishedAt
                            ? new Date(notice.publishedAt).toLocaleDateString('zh-CN')
                            : '-'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">GeoType</span>
                        <span className="text-gray-300">{notice.geoType}</span>
                      </div>
                    </div>
                  </div>

                  <div>
                    <h4 className="text-xs font-medium text-gray-400 mb-1.5 flex items-center gap-1.5">
                      <Globe2 className="h-3 w-3" />
                      地理位置
                    </h4>
                    <div className="text-xs space-y-1">
                      <div className="flex justify-between">
                        <span className="text-gray-500">国家</span>
                        <span className="text-gray-300">{notice.country || '-'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">区域</span>
                        <span className="text-gray-300">{notice.region || '-'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">海域</span>
                        <span className="text-gray-300">{notice.seaArea || '-'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">坐标</span>
                        <span className="text-gray-300">
                          {notice.latitude != null && notice.longitude != null
                            ? `${notice.latitude.toFixed(4)}, ${notice.longitude.toFixed(4)}`
                            : '未提取'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {notice.keywords.length > 0 && (
                    <div>
                      <h4 className="text-xs font-medium text-gray-400 mb-1.5 flex items-center gap-1.5">
                        <Tag className="h-3 w-3" />
                        关键词
                      </h4>
                      <div className="flex flex-wrap gap-1">
                        {notice.keywords.map((kw, i) => (
                          <Badge
                            key={i}
                            variant="outline"
                            className="text-[10px] px-1.5 py-0 bg-gray-900 border-gray-600 text-gray-400"
                          >
                            {kw}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}

                  {notice.sourceUrl && (
                    <div>
                      <span className="text-[10px] text-gray-600 truncate block">
                        来源: {notice.sourceUrl}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </ScrollArea>
  );
}
